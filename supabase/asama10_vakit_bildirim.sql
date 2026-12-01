-- Aşama 10: Vakit bildirimi. Kişi hangi vakitte (ve kaç dk önce) telefonuna bildirim isterse, dakikalık
-- zamanlayıcı (vakit_push) o an geldiğinde push_send_x ile gönderir. Gelen kutusuna yazılmaz.
-- Vakit hesabı vakit_at (Diyanet yöntemi, aşama 7) ile; konum kişinin uygulamada seçtiği yer.
create table if not exists public.vakit_bildirim (
  user_id uuid primary key references auth.users(id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb,
  lat double precision, lng double precision, label text,
  updated_at timestamptz not null default now()
);
alter table public.vakit_bildirim enable row level security;
drop policy if exists vakit_bildirim_own on public.vakit_bildirim;
create policy vakit_bildirim_own on public.vakit_bildirim for select to authenticated using (user_id = auth.uid());

create table if not exists public.vakit_push_state (id int primary key default 1 check (id = 1), last timestamptz);
alter table public.vakit_push_state enable row level security;
insert into public.vakit_push_state(id, last) values (1, null) on conflict do nothing;

create or replace function public.vakit_bildirim_get() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('prefs', prefs, 'lat', lat, 'lng', lng, 'label', label) from vakit_bildirim where user_id = auth.uid()),
                  jsonb_build_object('prefs', '{}'::jsonb))
$$;

create or replace function public.vakit_bildirim_save(p_prefs jsonb, p_lat double precision, p_lng double precision, p_label text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v jsonb; clean jsonb := '{}'::jsonb; b int;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'Konum geçersiz'; end if;
  for k, v in select * from jsonb_each(coalesce(p_prefs, '{}'::jsonb)) loop
    if k not in ('imsak','gunes','ogle','ikindi','aksam','yatsi','cuma') then continue; end if;
    b := least(120, greatest(0, coalesce((v->>'before')::int, 0)));
    clean := clean || jsonb_build_object(k, jsonb_build_object('on', coalesce((v->>'on')::boolean, false), 'before', b));
  end loop;
  insert into vakit_bildirim(user_id, prefs, lat, lng, label, updated_at)
  values (auth.uid(), clean, round(p_lat::numeric, 3), round(p_lng::numeric, 3), left(coalesce(p_label, ''), 60), now())
  on conflict (user_id) do update set prefs = excluded.prefs, lat = excluded.lat, lng = excluded.lng, label = excluded.label, updated_at = now();
  return vakit_bildirim_get();
end $$;

-- Seçenekli gönderim: loud (gece sessizinden etkilenmez), ttl, urgency, tag (aynı etiketli bekleyen bildirimin yerine geçer)
create or replace function public.push_send_x(p_users uuid[], p_title text, p_body text, p_link text, p_opts jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare k push_keys%rowtype;
begin
  if p_users is null or cardinality(p_users) = 0 then return; end if;
  select * into k from push_keys where id = 1;
  if k.public_key is null or not exists(select 1 from push_subs where user_id = any(p_users)) then return; end if;
  perform net.http_post(
    url := 'https://pgkoackeueinxkfyoikd.supabase.co/functions/v1/push',
    body := jsonb_build_object('action', 'send', 'users', to_jsonb(p_users), 'title', left(coalesce(p_title, 'Nur Takip'), 120),
              'body', left(coalesce(p_body, ''), 300), 'link', p_link) || coalesce(p_opts, '{}'::jsonb),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook', k.hook_secret),
    timeout_milliseconds := 5000);
exception when others then
  raise warning 'push_send_x: %', sqlerrm;
end $$;

-- Dakikalık: son çalışmadan bu yana (en çok 10 dk geriye) düşen vakit ve ön uyarıları gönderir
create or replace function public.vakit_push() returns int
language plpgsql security definer set search_path = public as $$
declare hi timestamptz := date_trunc('minute', now()); lo timestamptz; d date := (now() at time zone 'Europe/Istanbul')::date;
  r record; k text; p jsonb; t time; ts timestamptz; pre timestamptz; b int; cuma boolean; n int := 0;
  names jsonb := '{"imsak":"İmsak","gunes":"Güneş","ogle":"Öğle","ikindi":"İkindi","aksam":"Akşam","yatsi":"Yatsı"}';
  title text; body text;
begin
  select last into lo from vakit_push_state where id = 1 for update;
  lo := greatest(coalesce(lo, hi - interval '1 minute'), hi - interval '10 minutes');
  if lo >= hi then return 0; end if;
  update vakit_push_state set last = hi where id = 1;
  for r in select v.* from vakit_bildirim v where v.lat is not null and exists(select 1 from push_subs s where s.user_id = v.user_id)
             and exists(select 1 from jsonb_each(v.prefs) e where (e.value->>'on')::boolean) loop
    foreach k in array array['imsak','gunes','ogle','ikindi','aksam','yatsi'] loop
      p := r.prefs->k; cuma := false;
      if k = 'ogle' and extract(isodow from d) = 5 and coalesce((r.prefs->'cuma'->>'on')::boolean, false) then p := r.prefs->'cuma'; cuma := true; end if;
      if p is null or not coalesce((p->>'on')::boolean, false) then continue; end if;
      t := vakit_at(r.lat, r.lng, d, k);
      ts := (d + t) at time zone 'Europe/Istanbul';
      b := coalesce((p->>'before')::int, 0);
      if ts > lo and ts <= hi then
        title := case when cuma then 'Cuma vakti girdi' when k = 'imsak' then 'İmsak vakti' when k = 'gunes' then 'Güneş doğdu' else (names->>k) || ' vakti girdi' end;
        body := case when k = 'gunes' then 'Sabah namazının vakti çıktı. ' || to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '')
                     when k = 'imsak' then 'Sabah namazının vakti girdi; oruç tutacaksan sahur sona erdi. ' || to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '')
                     else to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '') || ' — Haydin namaza, haydin kurtuluşa.' end;
        perform push_send_x(array[r.user_id], title, body, '/vakit', jsonb_build_object('loud', true, 'ttl', 1200, 'urgency', 'high', 'tag', 'vakit'));
        n := n + 1;
      end if;
      if b > 0 then
        pre := ts - make_interval(mins => b);
        if pre > lo and pre <= hi then
          title := case when cuma then 'Cuma namazına ' || b || ' dk' when k = 'gunes' then 'Güneşin doğmasına ' || b || ' dk' when k = 'imsak' then 'İmsaka ' || b || ' dk' else (names->>k) || ' vaktine ' || b || ' dk' end;
          body := case when cuma then 'Cuma vakti ' || to_char(t, 'HH24:MI') || '. Cumaya erken gitmenin fazileti büyüktür.'
                       when k = 'gunes' then 'Sabah namazını kılmadıysan vakit daralıyor; güneş ' || to_char(t, 'HH24:MI') || '''de doğuyor.'
                       when k = 'imsak' then 'İmsak ' || to_char(t, 'HH24:MI') || '. Sahur için son dakikalar.'
                       else (names->>k) || ' vakti ' || to_char(t, 'HH24:MI') || '''de giriyor · ' || coalesce(r.label, '') end;
          perform push_send_x(array[r.user_id], title, body, '/vakit', jsonb_build_object('loud', true, 'ttl', greatest(300, b * 60), 'urgency', 'high', 'tag', 'vakit'));
          n := n + 1;
        end if;
      end if;
    end loop;
  end loop;
  return n;
end $$;

revoke all on function public.vakit_bildirim_get() from public, anon;
revoke all on function public.vakit_bildirim_save(jsonb, double precision, double precision, text) from public, anon;
revoke all on function public.push_send_x(uuid[], text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.vakit_push() from public, anon, authenticated;
grant execute on function public.vakit_bildirim_get() to authenticated;
grant execute on function public.vakit_bildirim_save(jsonb, double precision, double precision, text) to authenticated;

select cron.unschedule('nur-takip-vakit') where exists (select 1 from cron.job where jobname = 'nur-takip-vakit');
select cron.schedule('nur-takip-vakit', '* * * * *', 'select public.vakit_push()');
