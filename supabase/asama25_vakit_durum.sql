-- Aşama 25: Durum çubuğunda sıradaki vakit (2 Aralık 2026 gece, grup yöneticisi istedi)
-- vakit_bildirim.prefs.durum = {on}: her vakit girince (ve gece yarısı, "(yarın)" düşsün diye) sessiz bir bildirim
-- tag 'vakit-durum' ile aynı bildirimi yeniler: "Sıradaki: Akşam 17:41" / "Yatsı 19:05 · İmsak 06:26 · Eskişehir".
-- Metin istemcideki vakit.ts durumMetni ile aynı; birini değiştirirsen ötekini de değiştir.
-- Bütün vakit bildirimlerine 'badge' = 'vakit' (telefonda durum çubuğunda cami simgesi; diğer bildirimler yıldız).
-- push fonksiyonu silent ve badge alanlarını telefona geçirir (aynı gün güncellendi). iPhone'da istemci anahtarı kapalı tutar.

-- Ayar kaydı 'durum' anahtarını da kabul etsin
create or replace function pg_temp.yama(d text, a text, b text) returns text language plpgsql as $$
declare n int := (length(d) - length(replace(d, a, ''))) / greatest(length(a), 1);
begin
  if n <> 1 then raise exception 'Yama yeri % kez bulundu: %', n, left(a, 60); end if;
  return replace(d, a, b);
end $$;
do $$
declare d text;
begin
  d := pg_get_functiondef('public.vakit_bildirim_save(jsonb,double precision,double precision,text)'::regprocedure);
  if position('''durum''' in d) = 0 then
    d := pg_temp.yama(d, 'if k not in (''imsak'',''gunes'',''ogle'',''ikindi'',''aksam'',''yatsi'',''cuma'') then continue; end if;',
                         'if k not in (''imsak'',''gunes'',''ogle'',''ikindi'',''aksam'',''yatsi'',''cuma'',''durum'') then continue; end if;');
    execute d;
  end if;
end $$;

-- p_at anından sonraki üç vakit: başlık, alt satır ve bildirimin geçerlilik süresi (sıradaki vakte kadar)
create or replace function public.vakit_durum_metni(p_lat double precision, p_lng double precision, p_label text, p_at timestamptz) returns jsonb
language plpgsql stable set search_path = public as $$
declare d date := (p_at at time zone 'Europe/Istanbul')::date; dd date; k text; t time; ts timestamptz; l jsonb := '[]'::jsonb;
  names jsonb := '{"imsak":"İmsak","gunes":"Güneş","ogle":"Öğle","ikindi":"İkindi","aksam":"Akşam","yatsi":"Yatsı"}';
begin
  foreach dd in array array[d, d + 1] loop
    foreach k in array array['imsak','gunes','ogle','ikindi','aksam','yatsi'] loop
      t := vakit_at(p_lat, p_lng, dd, k);
      ts := (dd + t) at time zone 'Europe/Istanbul';
      if ts > p_at then l := l || jsonb_build_array(jsonb_build_object('k', names->>k, 't', to_char(t, 'HH24:MI'), 'y', dd > d, 'ts', ts)); end if;
    end loop;
  end loop;
  return jsonb_build_object(
    'title', 'Sıradaki: ' || (l->0->>'k') || ' ' || (l->0->>'t') || case when (l->0->>'y')::boolean then ' (yarın)' else '' end,
    'body', concat_ws(' · ', (l->1->>'k') || ' ' || (l->1->>'t'), (l->2->>'k') || ' ' || (l->2->>'t'), nullif(btrim(coalesce(p_label, '')), '')),
    'ttl', greatest(300, least(86400, extract(epoch from ((l->0->>'ts')::timestamptz - p_at))::int)));
end $$;
revoke all on function public.vakit_durum_metni(double precision, double precision, text, timestamptz) from public, anon, authenticated;

create or replace function public.vakit_push()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare hi timestamptz := date_trunc('minute', now()); lo timestamptz; d date := (now() at time zone 'Europe/Istanbul')::date;
  r record; k text; p jsonb; t time; ts timestamptz; pre timestamptz; b int; cuma boolean; n int := 0;
  names jsonb := '{"imsak":"İmsak","gunes":"Güneş","ogle":"Öğle","ikindi":"İkindi","aksam":"Akşam","yatsi":"Yatsı"}';
  title text; body text; durum boolean; m jsonb; gece timestamptz := (d::timestamp) at time zone 'Europe/Istanbul';
begin
  select last into lo from vakit_push_state where id = 1 for update;
  lo := greatest(coalesce(lo, hi - interval '1 minute'), hi - interval '10 minutes');
  if lo >= hi then return 0; end if;
  update vakit_push_state set last = hi where id = 1;
  for r in select v.* from vakit_bildirim v where v.lat is not null and exists(select 1 from push_subs s where s.user_id = v.user_id)
             and exists(select 1 from jsonb_each(v.prefs) e where (e.value->>'on')::boolean) loop
    durum := coalesce((r.prefs->'durum'->>'on')::boolean, false);
    -- Durum çubuğu: gece yarısı ("(yarın)" düşsün)
    if durum and gece > lo and gece <= hi then
      m := vakit_durum_metni(r.lat, r.lng, r.label, gece);
      perform push_send_x(array[r.user_id], m->>'title', m->>'body', '/vakit', jsonb_build_object('loud', true, 'silent', true, 'tag', 'vakit-durum', 'ttl', (m->>'ttl')::int, 'badge', 'vakit'));
      n := n + 1;
    end if;
    foreach k in array array['imsak','gunes','ogle','ikindi','aksam','yatsi'] loop
      t := vakit_at(r.lat, r.lng, d, k);
      ts := (d + t) at time zone 'Europe/Istanbul';
      -- Durum çubuğu: vakit girince sıradakini göster
      if durum and ts > lo and ts <= hi then
        m := vakit_durum_metni(r.lat, r.lng, r.label, ts);
        perform push_send_x(array[r.user_id], m->>'title', m->>'body', '/vakit', jsonb_build_object('loud', true, 'silent', true, 'tag', 'vakit-durum', 'ttl', (m->>'ttl')::int, 'badge', 'vakit'));
        n := n + 1;
      end if;
      p := r.prefs->k; cuma := false;
      if k = 'ogle' and extract(isodow from d) = 5 and coalesce((r.prefs->'cuma'->>'on')::boolean, false) then p := r.prefs->'cuma'; cuma := true; end if;
      if p is null or not coalesce((p->>'on')::boolean, false) then continue; end if;
      b := coalesce((p->>'before')::int, 0);
      if ts > lo and ts <= hi then
        title := case when cuma then 'Cuma vakti girdi' when k = 'imsak' then 'İmsak vakti' when k = 'gunes' then 'Güneş doğdu' else (names->>k) || ' vakti girdi' end;
        body := case when k = 'gunes' then 'Sabah namazının vakti çıktı. ' || to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '')
                     when k = 'imsak' then 'Sabah namazının vakti girdi; oruç tutacaksan sahur sona erdi. ' || to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '')
                     else to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '') || ' — Haydin namaza, haydin kurtuluşa.' end;
        perform push_send_x(array[r.user_id], title, body, '/vakit', jsonb_build_object('loud', true, 'ttl', 1200, 'urgency', 'high', 'tag', 'vakit', 'badge', 'vakit'));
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
          perform push_send_x(array[r.user_id], title, body, '/vakit', jsonb_build_object('loud', true, 'ttl', greatest(300, b * 60), 'urgency', 'high', 'tag', 'vakit', 'badge', 'vakit'));
          n := n + 1;
        end if;
      end if;
    end loop;
  end loop;
  return n;
end $function$;
