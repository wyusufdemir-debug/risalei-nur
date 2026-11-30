-- Aşama 2 · Vazifeler (çay-ikram, temizlik, nöbet, ders okutma ...)
-- Rol: "vazife sorumlusu" = duty_managers'ta kaydı olan kişi. Yalnızca o vazifenin takvimini yönetir;
-- okuma verisi göremez. Başkan her vazifeyi yönetebilir. Takvimi tüm cemaat görür.
-- Not: duty_overview sonradan 'asama2_vazife_uye_listesi' migration'ıyla güncellendi: 'members' herkes için
-- {id, name} döner (değişim isteğinde kardeş seçebilmek için); telefon ve yaş yalnızca sorumlu ve başkana.

create table public.duties (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  note text check (note is null or char_length(note) <= 300),
  per_day int not null default 1 check (per_day between 1 and 10),
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index duties_vakif_idx on public.duties(vakif_id);

create table public.duty_managers (
  duty_id uuid not null references public.duties(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  primary key (duty_id, user_id)
);
create index duty_managers_user_idx on public.duty_managers(user_id);

create table public.duty_slots (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  duty_id uuid not null references public.duties(id) on delete cascade,
  on_date date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'atandi' check (status in ('atandi', 'kabul', 'degisim')),
  swap_to uuid references public.profiles(id) on delete set null,
  swap_note text check (swap_note is null or char_length(swap_note) <= 200),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (duty_id, on_date, user_id)
);
create index duty_slots_vakif_date_idx on public.duty_slots(vakif_id, on_date);
create index duty_slots_user_date_idx on public.duty_slots(user_id, on_date);

alter table public.duties enable row level security;
alter table public.duty_managers enable row level security;
alter table public.duty_slots enable row level security;
create policy duties_sel on public.duties for select to authenticated using (vakif_id = my_vakif());
create policy duty_managers_sel on public.duty_managers for select to authenticated using (vakif_id = my_vakif());
create policy duty_slots_sel on public.duty_slots for select to authenticated using (vakif_id = my_vakif());
revoke all on public.duties, public.duty_managers, public.duty_slots from anon, authenticated;
grant select on public.duties, public.duty_managers, public.duty_slots to authenticated;

-- ---------- Yardımcılar (iç kullanım) ----------
create or replace function public.tr_date(d date) returns text language sql immutable set search_path = public as $$
  select extract(day from d)::int || ' '
    || (array['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'])[extract(month from d)::int]
    || ' ' || (array['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'])[extract(isodow from d)::int]
$$;

create or replace function public.duty_notify(p_user uuid, p_vakif uuid, p_title text, p_body text)
returns void language sql security definer set search_path = public as $$
  insert into inbox(vakif_id, user_id, kind, title, body) values (p_vakif, p_user, 'vazife', p_title, p_body)
$$;

create or replace function public.manages_duty(p_duty uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from duties d where d.id = p_duty and d.vakif_id = my_vakif() and d.active
    and (is_baskan() or exists(select 1 from duty_managers m where m.duty_id = d.id and m.user_id = auth.uid())))
$$;

create or replace function public.is_active_member(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = p_user and vakif_id = my_vakif() and status = 'active')
$$;

-- Vakıftan ayrılan ya da çıkarılan kişinin ileri tarihli vazifeleri ve sorumlulukları silinir.
create or replace function public.duty_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'active' and (new.status <> 'active' or new.vakif_id is distinct from old.vakif_id) then
    delete from duty_slots where user_id = old.id and on_date >= tr_today();
    delete from duty_managers where user_id = old.id;
  end if;
  return new;
end $$;
create trigger profiles_duty_cleanup after update of status, vakif_id on public.profiles
  for each row execute function public.duty_cleanup();

-- ---------- Okuma: takvim ----------
create or replace function public.duty_overview(p_from date default null, p_days int default 28)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; v_from date; v_to date; v_mgr boolean; v_b boolean;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  v_b := is_baskan();
  v_from := coalesce(p_from, tr_today());
  v_to := v_from + greatest(1, least(coalesce(p_days, 28), 120)) - 1;
  v_mgr := v_b or exists(select 1 from duty_managers m join duties d on d.id = m.duty_id and d.active where m.user_id = me.id);
  return jsonb_build_object(
    'today', tr_today(), 'from', v_from, 'to', v_to, 'is_baskan', v_b, 'is_manager', v_mgr,
    'duties', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'name', d.name, 'note', d.note, 'per_day', d.per_day,
        'i_manage', v_b or exists(select 1 from duty_managers m where m.duty_id = d.id and m.user_id = me.id),
        'managers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name), '[]'::jsonb)
                     from duty_managers m join profiles p on p.id = m.user_id where m.duty_id = d.id)
      ) order by d.created_at), '[]'::jsonb) from duties d where d.vakif_id = me.vakif_id and d.active),
    'slots', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'duty_id', s.duty_id, 'date', s.on_date, 'user_id', s.user_id, 'name', p.full_name,
        'status', s.status, 'swap_to', s.swap_to, 'swap_to_name', q.full_name, 'swap_note', s.swap_note, 'mine', s.user_id = me.id
      ) order by s.on_date, d.created_at, p.full_name), '[]'::jsonb)
      from duty_slots s join duties d on d.id = s.duty_id and d.active join profiles p on p.id = s.user_id
      left join profiles q on q.id = s.swap_to
      where s.vakif_id = me.vakif_id and s.on_date between v_from and v_to),
    'mine', (select coalesce(jsonb_agg(x order by x->>'date'), '[]'::jsonb) from (
      select jsonb_build_object('id', s.id, 'duty_id', s.duty_id, 'duty', d.name, 'date', s.on_date, 'status', s.status,
             'swap_to_name', q.full_name, 'swap_note', s.swap_note) x
      from duty_slots s join duties d on d.id = s.duty_id and d.active left join profiles q on q.id = s.swap_to
      where s.user_id = me.id and s.on_date >= tr_today() order by s.on_date limit 12) t),
    'swaps', case when v_mgr then (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'duty_id', s.duty_id, 'duty', d.name, 'date', s.on_date, 'user_id', s.user_id, 'name', p.full_name,
        'swap_to', s.swap_to, 'swap_to_name', q.full_name, 'swap_note', s.swap_note) order by s.on_date), '[]'::jsonb)
      from duty_slots s join duties d on d.id = s.duty_id and d.active join profiles p on p.id = s.user_id
      left join profiles q on q.id = s.swap_to
      where s.vakif_id = me.vakif_id and s.status = 'degisim' and s.on_date >= tr_today()
        and (v_b or exists(select 1 from duty_managers m where m.duty_id = s.duty_id and m.user_id = me.id)))
      else '[]'::jsonb end,
    'members', case when v_mgr then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'phone', p.phone, 'minor', p.is_minor) order by p.full_name), '[]'::jsonb)
      from profiles p where p.vakif_id = me.vakif_id and p.status = 'active') else null end
  );
end $$;

-- ---------- Başkan: vazife türü ve sorumlular ----------
create or replace function public.duty_save(p_id uuid, p_name text, p_note text, p_per_day int, p_managers uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_vakif uuid := my_vakif(); v_name text := btrim(coalesce(p_name, '')); u uuid;
begin
  if not is_baskan() then raise exception 'Vazifeleri yalnızca başkan tanımlayabilir.'; end if;
  if v_name = '' then raise exception 'Vazifenin adını yaz.'; end if;
  if p_id is null then
    insert into duties(vakif_id, name, note, per_day, created_by)
    values (v_vakif, v_name, nullif(btrim(coalesce(p_note, '')), ''), greatest(1, least(coalesce(p_per_day, 1), 10)), auth.uid())
    returning id into v_id;
  else
    update duties set name = v_name, note = nullif(btrim(coalesce(p_note, '')), ''), per_day = greatest(1, least(coalesce(p_per_day, 1), 10))
    where id = p_id and vakif_id = v_vakif and active returning id into v_id;
    if v_id is null then raise exception 'Vazife bulunamadı.'; end if;
  end if;
  delete from duty_managers where duty_id = v_id and not (user_id = any(coalesce(p_managers, '{}')));
  foreach u in array coalesce(p_managers, '{}') loop
    if not is_active_member(u) then continue; end if;
    insert into duty_managers(duty_id, user_id, vakif_id) values (v_id, u, v_vakif) on conflict do nothing;
    if found and u <> auth.uid() then
      perform duty_notify(u, v_vakif, 'Vazife sorumluluğu',
        format('“%s” vazifesinin takvimini sen tanzim edeceksin. Hizmetin bereketli olsun.', v_name));
    end if;
  end loop;
  return v_id;
end $$;

create or replace function public.duty_remove(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_baskan() then raise exception 'Vazifeleri yalnızca başkan kaldırabilir.'; end if;
  update duties set active = false where id = p_id and vakif_id = my_vakif();
  delete from duty_slots where duty_id = p_id and on_date >= tr_today();
  delete from duty_managers where duty_id = p_id;
end $$;

-- ---------- Sorumlu: atama, kaldırma, sırayla dağıtma ----------
create or replace function public.duty_assign(p_duty uuid, p_date date, p_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; d duties%rowtype;
begin
  if not manages_duty(p_duty) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve başkan düzenleyebilir.'; end if;
  if p_date < tr_today() then raise exception 'Geçmiş bir tarihe vazife verilemez.'; end if;
  if p_date > tr_today() + 366 then raise exception 'En fazla bir yıl ilerisi için vazife verilebilir.'; end if;
  if not is_active_member(p_user) then raise exception 'Bu kişi vakfın aktif üyesi değil.'; end if;
  select * into d from duties where id = p_duty;
  insert into duty_slots(vakif_id, duty_id, on_date, user_id, created_by)
  values (d.vakif_id, p_duty, p_date, p_user, auth.uid()) on conflict do nothing returning id into v_id;
  if v_id is null then raise exception 'Bu kardeş o gün zaten bu vazifede.'; end if;
  if p_user <> auth.uid() then
    perform duty_notify(p_user, d.vakif_id, 'Yeni vazife', format('%s · %s. Hizmetin kabul olsun.', d.name, tr_date(p_date)));
  end if;
  return v_id;
end $$;

create or replace function public.duty_unassign(p_slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; v_name text;
begin
  select * into s from duty_slots where id = p_slot;
  if s.id is null or not manages_duty(s.duty_id) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve başkan düzenleyebilir.'; end if;
  select name into v_name from duties where id = s.duty_id;
  delete from duty_slots where id = p_slot;
  if s.on_date >= tr_today() and s.user_id <> auth.uid() then
    perform duty_notify(s.user_id, s.vakif_id, 'Vazife değişikliği', format('%s · %s vazifen kaldırıldı.', v_name, tr_date(s.on_date)));
  end if;
end $$;

create or replace function public.duty_rotate(p_duty uuid, p_from date, p_to date, p_weekdays int[], p_users uuid[], p_per_day int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare dd duties%rowtype; v_list uuid[]; n int; ptr int := 1; v_per int; d date; have int; need int; tries int;
        u uuid; v_created int := 0; v_short int := 0; v_dates int := 0; r record; v_id uuid;
begin
  if not manages_duty(p_duty) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve başkan düzenleyebilir.'; end if;
  if p_from is null or p_to is null or p_from < tr_today() then raise exception 'Başlangıç bugün ya da sonrası olmalı.'; end if;
  if p_to < p_from then raise exception 'Bitiş tarihi başlangıçtan önce olamaz.'; end if;
  if p_to - p_from > 92 then raise exception 'Tek seferde en fazla 3 aylık dağıtım yapılabilir.'; end if;
  if coalesce(array_length(p_weekdays, 1), 0) = 0 then raise exception 'En az bir gün seç.'; end if;
  select * into dd from duties where id = p_duty;
  v_per := greatest(1, least(coalesce(p_per_day, dd.per_day), 10));

  -- Adalet: son 90 gün + bu aralıkta zaten verilmiş vazifesi az olan ve en uzun süredir vazife almamış olan öne.
  select array_agg(x.id order by x.load, x.last nulls first, random()) into v_list from (
    select p.id,
           (select count(*) from duty_slots s where s.duty_id = p_duty and s.user_id = p.id and s.on_date between tr_today() - 90 and p_to) load,
           (select max(on_date) from duty_slots s where s.duty_id = p_duty and s.user_id = p.id and s.on_date < p_from) last
    from profiles p where p.id = any(coalesce(p_users, '{}')) and p.vakif_id = dd.vakif_id and p.status = 'active') x;
  n := coalesce(array_length(v_list, 1), 0);
  if n = 0 then raise exception 'En az bir kardeş seç.'; end if;

  for d in select g::date from generate_series(p_from, p_to, interval '1 day') g loop
    continue when not (extract(isodow from d)::int = any(p_weekdays));
    v_dates := v_dates + 1;
    select count(*) into have from duty_slots where duty_id = p_duty and on_date = d;
    need := v_per - have; tries := 0;
    while need > 0 and tries < n loop
      u := v_list[ptr]; ptr := ptr % n + 1; tries := tries + 1;
      v_id := null;
      insert into duty_slots(vakif_id, duty_id, on_date, user_id, created_by)
      values (dd.vakif_id, p_duty, d, u, auth.uid()) on conflict do nothing returning id into v_id;
      if v_id is not null then need := need - 1; v_created := v_created + 1; end if;
    end loop;
    if need > 0 then v_short := v_short + need; end if;
  end loop;

  for r in select s.user_id, string_agg(tr_date(s.on_date), ', ' order by s.on_date) ds, count(*) c
           from duty_slots s where s.duty_id = p_duty and s.created_by = auth.uid() and s.created_at = now()
           group by s.user_id loop
    if r.user_id <> auth.uid() then
      perform duty_notify(r.user_id, dd.vakif_id, case when r.c > 1 then 'Yeni vazifeler' else 'Yeni vazife' end,
        format('%s: %s. Hizmetin kabul olsun.', dd.name, r.ds));
    end if;
  end loop;
  return jsonb_build_object('created', v_created, 'short', v_short, 'dates', v_dates, 'people', n);
end $$;

-- ---------- Görevli: kabul, değişim isteği ----------
create or replace function public.duty_respond(p_slot uuid, p_action text, p_swap_to uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; v_name text; v_me text; v_to text; m record; v_any boolean := false;
begin
  select * into s from duty_slots where id = p_slot and user_id = auth.uid();
  if s.id is null then raise exception 'Bu vazife sana ait değil.'; end if;
  if s.on_date < tr_today() then raise exception 'Geçmiş vazife değiştirilemez.'; end if;
  if p_action = 'kabul' then
    update duty_slots set status = 'kabul', swap_to = null, swap_note = null where id = p_slot;
  elsif p_action = 'vazgec' then
    update duty_slots set status = 'atandi', swap_to = null, swap_note = null where id = p_slot;
  elsif p_action = 'degisim' then
    if p_swap_to is not null then
      if p_swap_to = auth.uid() or not is_active_member(p_swap_to) then raise exception 'Geçerli bir kardeş seç.'; end if;
      if exists(select 1 from duty_slots where duty_id = s.duty_id and on_date = s.on_date and user_id = p_swap_to) then
        raise exception 'Seçtiğin kardeş o gün zaten bu vazifede.'; end if;
    end if;
    update duty_slots set status = 'degisim', swap_to = p_swap_to, swap_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_slot;
    select name into v_name from duties where id = s.duty_id;
    select full_name into v_me from profiles where id = auth.uid();
    select full_name into v_to from profiles where id = p_swap_to;
    for m in select user_id from duty_managers where duty_id = s.duty_id and user_id <> auth.uid() loop
      v_any := true;
      perform duty_notify(m.user_id, s.vakif_id, 'Vazife değişim isteği',
        format('%s, %s · %s vazifesi için değişim istiyor%s.', v_me, v_name, tr_date(s.on_date), coalesce(' (yerine: ' || v_to || ')', '')));
    end loop;
    if not v_any then
      for m in select id user_id from profiles where vakif_id = s.vakif_id and status = 'active' and role = 'baskan' and id <> auth.uid() loop
        perform duty_notify(m.user_id, s.vakif_id, 'Vazife değişim isteği',
          format('%s, %s · %s vazifesi için değişim istiyor%s.', v_me, v_name, tr_date(s.on_date), coalesce(' (yerine: ' || v_to || ')', '')));
      end loop;
    end if;
  else
    raise exception 'Geçersiz işlem.';
  end if;
end $$;

create or replace function public.duty_decide_swap(p_slot uuid, p_approve boolean, p_new_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; v_new uuid; v_name text; v_new_name text;
begin
  select * into s from duty_slots where id = p_slot;
  if s.id is null or not manages_duty(s.duty_id) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve başkan düzenleyebilir.'; end if;
  if s.status <> 'degisim' then raise exception 'Bekleyen bir değişim isteği yok.'; end if;
  select name into v_name from duties where id = s.duty_id;
  if not p_approve then
    update duty_slots set status = 'atandi', swap_to = null, swap_note = null where id = p_slot;
    perform duty_notify(s.user_id, s.vakif_id, 'Değişim isteği',
      format('%s · %s vazifen sende kaldı. Bir sorun varsa sorumlunla konuşabilirsin.', v_name, tr_date(s.on_date)));
    return;
  end if;
  v_new := coalesce(p_new_user, s.swap_to);
  if v_new is null then raise exception 'Vazifeyi alacak kardeşi seç.'; end if;
  if v_new = s.user_id or not is_active_member(v_new) then raise exception 'Geçerli bir kardeş seç.'; end if;
  if exists(select 1 from duty_slots where duty_id = s.duty_id and on_date = s.on_date and user_id = v_new) then
    raise exception 'Seçilen kardeş o gün zaten bu vazifede.'; end if;
  update duty_slots set user_id = v_new, status = 'atandi', swap_to = null, swap_note = null where id = p_slot;
  select full_name into v_new_name from profiles where id = v_new;
  perform duty_notify(s.user_id, s.vakif_id, 'Değişim onaylandı',
    format('%s · %s vazifen %s kardeşimize geçti.', v_name, tr_date(s.on_date), v_new_name));
  if v_new <> auth.uid() then
    perform duty_notify(v_new, s.vakif_id, 'Yeni vazife', format('%s · %s. Hizmetin kabul olsun.', v_name, tr_date(s.on_date)));
  end if;
end $$;

-- ---------- Üyelik ve özet: vazife bilgisi ----------
create or replace function public.my_membership()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', p.status, 'role', p.role, 'full_name', p.full_name, 'vakif_id', p.vakif_id,
    'vakif_name', v.name, 'city', v.city, 'group_id', p.group_id, 'group_name', g.name,
    'is_lead', exists(select 1 from groups x where x.lead_id = p.id),
    'daily_target', p.daily_target, 'is_minor', p.is_minor,
    'invite_code', case when p.role = 'baskan' and p.status = 'active' then v.invite_code end,
    'backfill_days', v.backfill_days, 'prefs', p.prefs,
    'has_groups', exists(select 1 from groups x where x.vakif_id = p.vakif_id),
    'duty_manager', p.status = 'active' and exists(select 1 from duty_managers m join duties d on d.id = m.duty_id and d.active where m.user_id = p.id),
    'has_duties', p.status = 'active' and exists(select 1 from duties d where d.vakif_id = p.vakif_id and d.active))
  from profiles p left join vakifs v on v.id = p.vakif_id left join groups g on g.id = p.group_id
  where p.id = auth.uid()
$$;

create or replace function public.my_summary(p_week_start date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me profiles%rowtype; v_today date := tr_today(); v_ws date; v_days int;
  v_week int[]; v_scope text; v_dname text; v_ddays int[]; v_dtarget bigint; v_dcontrib int; v_dmembers int;
  v_quote jsonb; v_book text; v_section text; v_total bigint; v_duty jsonb; v_dpending int;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  v_ws := coalesce(p_week_start, week_start_of(v_today));
  v_days := days_elapsed(v_ws);

  select array_agg(coalesce(x.s,0)::int order by d) into v_week
  from generate_series(v_ws, v_ws + 6, interval '1 day') d
  left join (select read_on, sum(pages) s from reading_logs where user_id = me.id and content = 'risale'
             and read_on between v_ws and v_ws + 6 group by read_on) x on x.read_on = d::date;

  if me.group_id is not null then
    v_scope := 'group'; select name into v_dname from groups where id = me.group_id;
  else
    v_scope := 'vakif'; select name into v_dname from vakifs where id = me.vakif_id;
  end if;

  with mem as (select id, daily_target from profiles where vakif_id = me.vakif_id and status = 'active'
               and (v_scope = 'vakif' or group_id = me.group_id))
  select (select sum(daily_target) * 7 from mem), (select count(*) from mem),
         (select count(distinct l.user_id) from reading_logs l join mem on mem.id = l.user_id
           where l.content = 'risale' and l.read_on between v_ws and v_ws + 6)
  into v_dtarget, v_dmembers, v_dcontrib;

  with mem as (select id from profiles where vakif_id = me.vakif_id and status = 'active'
               and (v_scope = 'vakif' or group_id = me.group_id))
  select array_agg(coalesce(x.s,0)::int order by d) into v_ddays
  from generate_series(v_ws, v_ws + 6, interval '1 day') d
  left join (select l.read_on, sum(l.pages) s from reading_logs l join mem on mem.id = l.user_id
             where l.content = 'risale' and l.read_on between v_ws and v_ws + 6 group by l.read_on) x on x.read_on = d::date;

  select jsonb_build_object('text', text, 'source', source) into v_quote from daily_quotes
  where vakif_id = me.vakif_id order by ord, id
  offset (select case when count(*) = 0 then 0 else (v_today - date '2026-01-05') % count(*) end from daily_quotes where vakif_id = me.vakif_id)
  limit 1;

  select name into v_book from books where id = me.current_book_id;
  select title into v_section from sections where id = me.current_section_id;
  select coalesce(sum(pages),0) into v_total from reading_logs where user_id = me.id and content = 'risale';

  select jsonb_build_object('id', s.id, 'duty', d.name, 'date', s.on_date, 'status', s.status) into v_duty
  from duty_slots s join duties d on d.id = s.duty_id and d.active
  where s.user_id = me.id and s.on_date between v_today and v_today + 14 order by s.on_date limit 1;

  select count(*) into v_dpending from duty_slots s join duties d on d.id = s.duty_id and d.active
  where s.vakif_id = me.vakif_id and s.status = 'degisim' and s.on_date >= v_today
    and (me.role = 'baskan' or exists(select 1 from duty_managers m where m.duty_id = s.duty_id and m.user_id = me.id));

  return jsonb_build_object(
    'today', v_today, 'week_start', v_ws, 'days_elapsed', v_days,
    'daily_target', me.daily_target, 'week', to_jsonb(v_week),
    'today_pages', coalesce((select sum(pages) from reading_logs where user_id = me.id and content = 'risale' and read_on = v_today),0),
    'quran_today', coalesce((select sum(pages) from reading_logs where user_id = me.id and content = 'kuran' and read_on = v_today),0),
    'streak', streak_cur(me.id), 'longest', streak_longest(me.id), 'total_pages', v_total,
    'current', jsonb_build_object('book_id', me.current_book_id, 'book', v_book, 'section_id', me.current_section_id, 'section', v_section),
    'dershane', jsonb_build_object('scope', v_scope, 'name', v_dname, 'days', to_jsonb(v_ddays),
       'pages', (select coalesce(sum(u),0) from unnest(v_ddays) u), 'target', coalesce(v_dtarget,0),
       'daily_target', coalesce(v_dtarget,0) / 7, 'contributors', coalesce(v_dcontrib,0), 'members', coalesce(v_dmembers,0)),
    'quote', v_quote,
    'unread', (select count(*) from inbox where user_id = me.id and not read),
    'pending', case when me.role = 'baskan' then (select count(*) from requests where vakif_id = me.vakif_id and status = 'pending') else 0 end,
    'next_duty', v_duty,
    'duty_pending', v_dpending
  );
end $function$;

-- ---------- Yarın hatırlatması (her gün 18:00 TR) ----------
create or replace function public.duty_remind_tomorrow() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into inbox(vakif_id, user_id, kind, title, body)
  select s.vakif_id, s.user_id, 'vazife', 'Yarın vazifen var',
         format('%s · %s. Allah kolaylık versin.', d.name, tr_date(s.on_date))
  from duty_slots s join duties d on d.id = s.duty_id and d.active
  join profiles p on p.id = s.user_id and p.status = 'active' and p.vakif_id = s.vakif_id
  where s.on_date = tr_today() + 1;
  get diagnostics n = row_count;
  return n;
end $$;

create extension if not exists pg_cron;
select cron.schedule('nur-takip-vazife-hatirlat', '0 15 * * *', $$select public.duty_remind_tomorrow()$$);

-- ---------- Yetkiler ----------
revoke execute on function public.tr_date(date), public.duty_notify(uuid, uuid, text, text), public.manages_duty(uuid),
  public.is_active_member(uuid), public.duty_cleanup(), public.duty_remind_tomorrow() from public, anon, authenticated;
revoke execute on function public.duty_overview(date, int), public.duty_save(uuid, text, text, int, uuid[]), public.duty_remove(uuid),
  public.duty_assign(uuid, date, uuid), public.duty_unassign(uuid), public.duty_rotate(uuid, date, date, int[], uuid[], int),
  public.duty_respond(uuid, text, uuid, text), public.duty_decide_swap(uuid, boolean, uuid) from public, anon;
grant execute on function public.duty_overview(date, int), public.duty_save(uuid, text, text, int, uuid[]), public.duty_remove(uuid),
  public.duty_assign(uuid, date, uuid), public.duty_unassign(uuid), public.duty_rotate(uuid, date, date, int[], uuid[], int),
  public.duty_respond(uuid, text, uuid, text), public.duty_decide_swap(uuid, boolean, uuid) to authenticated;

-- Sonraki eklemeler (Supabase migration geçmişinde):
-- asama2_vazife_okuma_bildirimi: duties.ask_reading; duty_slots.read_book_id/read_section_id/read_note/read_at;
--   duty_report_reading(slot, book, section, note) — görevli okuyacağı bölümü sorumluya bildirir (bildirmek kabul sayılır);
--   duty_save'e p_ask_reading; duty_overview'a 'recent' (son 6 okunan) ve slot 'read'; değişim onayında okuma bilgisi temizlenir;
--   hatırlatmada "bölümü bildirmeyi unutma".
-- asama2_ozet_okuma_bildirimi: my_summary.next_duty'ye ask_reading ve reported.
-- asama2_ev_dersi: duties.has_place/has_rsvp/program (akış: {start:'20:30', items:[{t,m}]});
--   duty_slots.place_address/place_detail/place_lat/place_lng/start_time/announced_at (adres sütunları doğrudan okunamaz, yalnızca duty_event);
--   duty_rsvps (geliyor/gelmiyor + misafir 0-10); inbox.link;
--   RPC: duty_event, duty_set_place, duty_set_start, duty_set_program, duty_rsvp, duty_announce; duty_save'e p_has_place/p_has_rsvp/p_program;
--   my_summary.next_event; hatırlatma: ev sahibine son sayı, katılımcılara adres; değişimde adres temizlenir; ders geçince adres gizlenir.
