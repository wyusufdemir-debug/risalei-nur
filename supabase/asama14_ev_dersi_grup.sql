-- Aşama 14 · Grup ev dersi (1 Aralık 2026 akşam, grup yöneticisinin isteği)
-- Her grubun kendi ev dersi olur (duties.group_id). Gruptaki herkes katılır; dersin kimlerin evinde yapılacağını
-- ev dersi sorumlusu (duty_managers) seçer (duties.hosts, sıralı). Sorumlu gün, sıklık, başlama-bitiş saatini belirler
-- ve sırayı oluşturur (duty_slots). Kardeşler kendi aralarında takas edemez; ev sahibi yalnızca mazeretini sorumluya
-- bildirir, sorumlu ev sahibini değiştirir ya da iki tarihi yer değiştirir. Ev sahibi konum, açık adres, kat-daire ve
-- not (ör. kapı şifresi) paylaşır; not da adres gibi yalnızca duty_event ile, grup üyelerine, ders ertesi gününe kadar görünür.
-- Grubu olmayan (eski, vakıf geneli) vazifeler eskisi gibi çalışır.

alter table public.duties add column if not exists group_id uuid references public.groups(id) on delete set null;
alter table public.duties add column if not exists hosts uuid[] not null default '{}';
alter table public.duties add column if not exists ev_gun int check (ev_gun between 1 and 7);
alter table public.duties add column if not exists ev_siklik int not null default 1 check (ev_siklik in (1, 2, 4));
create unique index if not exists duties_group_active_uq on public.duties(group_id) where group_id is not null and active;
alter table public.duty_slots add column if not exists place_note text check (place_note is null or char_length(place_note) <= 300);
-- duty_slots'ta sütun bazlı okuma izni var; place_note'a izin verilmez (yalnızca duty_event gösterir).

-- ---------- İç yardımcılar ----------
create or replace function public.ev_bildir(p_user uuid, p_vakif uuid, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into inbox(vakif_id, user_id, kind, title, body, link) values (p_vakif, p_user, 'vazife', p_title, p_body, p_link)
$$;

-- Kişi bu vazifenin kitlesinde mi? (grup ev dersinde yalnızca grubun etkin üyeleri; eski vazifelerde bütün vakıf)
create or replace function public.ev_kitlede(p_duty uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from duties d join profiles p on p.id = p_user and p.vakif_id = d.vakif_id and p.status = 'active'
                where d.id = p_duty and (d.group_id is null or p.group_id = d.group_id))
$$;

create or replace function public.duty_program_ok(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select p is null or (
    jsonb_typeof(p) = 'object'
    and (p->>'start' is null or p->>'start' = '' or hhmm(p->>'start') is not null)
    and (p->>'end' is null or p->>'end' = '' or hhmm(p->>'end') is not null)
    and jsonb_typeof(coalesce(p->'items', '[]'::jsonb)) = 'array'
    and jsonb_array_length(coalesce(p->'items', '[]'::jsonb)) <= 12
    and not exists (select 1 from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) i
      where char_length(btrim(coalesce(i->>'t', ''))) not between 1 and 40
         or coalesce(i->>'m', '') !~ '^[0-9]{1,3}$' or (i->>'m')::int not between 1 and 300))
$$;

-- ---------- Grup formu: ev dersi var mı, sorumlu kim ----------
create or replace function public.ev_dersi_ayarla(p_group uuid, p_on boolean, p_sorumlu uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare g groups%rowtype; v_id uuid; u uuid; v_name text;
begin
  if not is_baskan() then raise exception 'Bunu yalnızca grup yöneticisi yapabilir.'; end if;
  select * into g from groups where id = p_group and vakif_id = my_vakif();
  if g.id is null then raise exception 'Grup bulunamadı.'; end if;
  update groups set has_home_lesson = coalesce(p_on, false) where id = g.id;
  select id into v_id from duties where group_id = g.id order by active desc, created_at desc limit 1;
  if not coalesce(p_on, false) then
    update duties set active = false where group_id = g.id and active;
    return null;
  end if;
  v_name := left('Ev dersi · ' || g.name, 60);
  if v_id is null then
    insert into duties(vakif_id, name, per_day, has_place, has_rsvp, program, group_id, created_by)
    values (g.vakif_id, v_name, 1, true, true, '{"start":"20:30","end":"21:30","items":[]}'::jsonb, g.id, auth.uid())
    returning id into v_id;
  else
    update duties set name = v_name, active = true, has_place = true, has_rsvp = true, per_day = 1 where id = v_id;
  end if;
  delete from duty_managers where duty_id = v_id and not (user_id = any(coalesce(p_sorumlu, '{}'::uuid[])));
  foreach u in array coalesce(p_sorumlu, '{}'::uuid[]) loop
    if not is_active_member(u) then continue; end if;
    insert into duty_managers(duty_id, user_id, vakif_id) values (v_id, u, g.vakif_id) on conflict do nothing;
    if found and u <> auth.uid() then
      perform ev_bildir(u, g.vakif_id, 'Ev dersi sorumluluğu',
        format('%s grubunun ev dersini sen tanzim edeceksin: dersin günü ve saati, kimlerin evinde yapılacağı ve sırası sende. Hizmetin bereketli olsun.', g.name),
        '/evsira/' || v_id);
    end if;
  end loop;
  return v_id;
end $$;

-- ---------- Sorumlu ekranı ----------
create or replace function public.ev_dersi_yonet(p_duty uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d duties%rowtype; g groups%rowtype;
begin
  select * into d from duties where id = p_duty and vakif_id = my_vakif() and active;
  if d.id is null then return null; end if;
  if not manages_duty(d.id) then raise exception 'Ev dersi sırasını yalnızca sorumlu ve grup yöneticisi düzenleyebilir.'; end if;
  select * into g from groups where id = d.group_id;
  return jsonb_build_object(
    'id', d.id, 'name', d.name, 'group_id', g.id, 'group', g.name, 'today', tr_today(), 'is_baskan', is_baskan(),
    'start', d.program->>'start', 'end', d.program->>'end', 'items', coalesce(d.program->'items', '[]'::jsonb),
    'deadline', to_char(d.rsvp_deadline, 'HH24:MI'), 'gun', d.ev_gun, 'siklik', d.ev_siklik,
    'hosts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by h.o), '[]'::jsonb)
              from unnest(d.hosts) with ordinality h(uid, o) join profiles p on p.id = h.uid and p.status = 'active'
              where d.group_id is null or p.group_id = d.group_id),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name), '[]'::jsonb)
                from profiles p where p.vakif_id = d.vakif_id and p.status = 'active' and (d.group_id is null or p.group_id = d.group_id)),
    'managers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name), '[]'::jsonb)
                 from duty_managers m join profiles p on p.id = m.user_id where m.duty_id = d.id),
    'sira', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'date', s.on_date, 'host_id', s.user_id, 'host', p.full_name,
                 'status', s.status, 'mazeret', s.swap_note, 'place', (s.place_address is not null or s.place_lat is not null),
                 'start', slot_start(s, d), 'logged', exists(select 1 from lesson_logs l where l.duty_slot_id = s.id),
                 'heads', (select count(*) + coalesce(sum(r.guests), 0) from duty_rsvps r where r.slot_id = s.id and r.status = 'geliyor'))
               order by s.on_date), '[]'::jsonb)
             from duty_slots s join profiles p on p.id = s.user_id where s.duty_id = d.id and s.on_date >= tr_today()),
    'gecmis', (select coalesce(jsonb_agg(x order by x->>'date' desc), '[]'::jsonb) from (
               select jsonb_build_object('id', s.id, 'date', s.on_date, 'host_id', s.user_id, 'host', p.full_name) x
               from duty_slots s join profiles p on p.id = s.user_id where s.duty_id = d.id and s.on_date < tr_today()
               order by s.on_date desc limit 4) t)
  );
end $$;

create or replace function public.ev_dersi_kaydet(p_duty uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare d duties%rowtype; v_start time; v_end time; v_prog jsonb; v_hosts uuid[]; v_gun int; v_sik int;
begin
  select * into d from duties where id = p_duty and vakif_id = my_vakif() and active;
  if d.id is null or not manages_duty(d.id) then raise exception 'Ev dersini yalnızca sorumlu ve grup yöneticisi düzenleyebilir.'; end if;
  v_start := hhmm(p->>'start'); v_end := hhmm(p->>'end');
  if v_start is null or v_end is null then raise exception 'Başlama ve bitiş saatini yaz.'; end if;
  if v_end <= v_start then raise exception 'Bitiş saati başlamadan sonra olmalı.'; end if;
  v_prog := jsonb_build_object('start', to_char(v_start, 'HH24:MI'), 'end', to_char(v_end, 'HH24:MI'), 'items', coalesce(p->'items', '[]'::jsonb));
  if not duty_program_ok(v_prog) then raise exception 'Akış bilgisi geçersiz (en çok 12 bölüm, her biri 1-300 dk).'; end if;
  if (select coalesce(sum((i->>'m')::int), 0) from jsonb_array_elements(v_prog->'items') i) > extract(epoch from (v_end - v_start)) / 60 then
    raise exception 'Akış, başlama ile bitiş arasına sığmıyor.'; end if;
  v_gun := nullif(p->>'gun', '')::int;
  if v_gun is not null and v_gun not between 1 and 7 then raise exception 'Gün geçersiz.'; end if;
  v_sik := coalesce(nullif(p->>'siklik', '')::int, 1);
  if v_sik not in (1, 2, 4) then raise exception 'Sıklık geçersiz.'; end if;
  if nullif(p->>'deadline', '') is not null and hhmm(p->>'deadline') is null then raise exception 'Katılım son saatini SS:DD biçiminde yaz.'; end if;
  select coalesce(array_agg(h.u::uuid order by h.o), '{}'::uuid[]) into v_hosts
  from jsonb_array_elements_text(coalesce(p->'hosts', '[]'::jsonb)) with ordinality h(u, o);
  if coalesce(array_length(v_hosts, 1), 0) > 80 then raise exception 'Liste çok uzun.'; end if;
  if (select count(distinct x) from unnest(v_hosts) x) <> coalesce(array_length(v_hosts, 1), 0) then raise exception 'Bir kardeş listede iki kez olamaz.'; end if;
  if exists(select 1 from unnest(v_hosts) x where not ev_kitlede(d.id, x)) then raise exception 'Ev sahipleri gruptaki kardeşlerden seçilmeli.'; end if;
  update duties set program = v_prog, rsvp_deadline = hhmm(nullif(p->>'deadline', '')), ev_gun = v_gun, ev_siklik = v_sik, hosts = v_hosts
  where id = d.id;
end $$;

-- Sırayı oluştur / uzat: p_from ve sonrasındaki (ders kaydı girilmemiş) sıra silinir, yeniden yazılır.
create or replace function public.ev_sira_olustur(p_duty uuid, p_from date, p_count int, p_first uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d duties%rowtype; v_list uuid[]; n int; idx int; v_date date; v_last date; v_created int := 0; i int; r record; v_old uuid[];
begin
  select * into d from duties where id = p_duty and vakif_id = my_vakif() and active;
  if d.id is null or not manages_duty(d.id) then raise exception 'Sırayı yalnızca sorumlu ve grup yöneticisi oluşturabilir.'; end if;
  if d.ev_gun is null then raise exception 'Önce dersin gününü seç.'; end if;
  select coalesce(array_agg(h.u order by h.o), '{}'::uuid[]) into v_list from unnest(d.hosts) with ordinality h(u, o) where ev_kitlede(d.id, h.u);
  n := coalesce(array_length(v_list, 1), 0);
  if n = 0 then raise exception 'Önce evinde ders yapılacak kardeşleri seç.'; end if;
  if p_from is null or p_from < tr_today() then raise exception 'Başlangıç bugün ya da sonrası olmalı.'; end if;
  if p_count is null or p_count not between 1 and 52 then raise exception 'Ders sayısı 1 ile 52 arasında olmalı.'; end if;
  idx := coalesce(array_position(v_list, p_first), 1);
  select coalesce(array_agg(distinct user_id), '{}'::uuid[]) into v_old from duty_slots where duty_id = d.id and on_date >= p_from;
  delete from duty_slots s where s.duty_id = d.id and s.on_date >= p_from
    and not exists(select 1 from lesson_logs l where l.duty_slot_id = s.id);
  v_date := p_from + ((d.ev_gun - extract(isodow from p_from)::int + 7) % 7);
  for i in 1..p_count loop
    if not exists(select 1 from duty_slots where duty_id = d.id and on_date = v_date) then
      insert into duty_slots(vakif_id, duty_id, on_date, user_id, created_by) values (d.vakif_id, d.id, v_date, v_list[idx], auth.uid());
      v_created := v_created + 1;
    end if;
    v_last := v_date;
    idx := idx % n + 1;
    v_date := v_date + 7 * d.ev_siklik;
  end loop;
  for r in select s.user_id, string_agg(tr_date(s.on_date), ', ' order by s.on_date) ds, (array_agg(s.id order by s.on_date))[1] sid
           from duty_slots s where s.duty_id = d.id and s.on_date >= p_from group by s.user_id loop
    if r.user_id <> auth.uid() then
      perform ev_bildir(r.user_id, d.vakif_id, 'Ev dersi sırası',
        format('%s: ders senin evinde · %s. Sıran gelince konumunu, kat-daire bilgisini ve notunu ders sayfasından paylaşırsın. Hizmetin kabul olsun.', d.name, r.ds),
        '/ev/' || r.sid);
    end if;
  end loop;
  for r in select x.u from unnest(v_old) x(u)
           where x.u <> auth.uid() and not exists(select 1 from duty_slots s where s.duty_id = d.id and s.on_date >= p_from and s.user_id = x.u) loop
    perform ev_bildir(r.u, d.vakif_id, 'Ev dersi sırası değişti',
      format('%s sırası yeniden düzenlendi; %s sonrasında şimdilik ders senin evinde değil.', d.name, tr_date(p_from)), '/program');
  end loop;
  return jsonb_build_object('created', v_created, 'last', v_last);
end $$;

-- Bir tarihin ev sahibini değiştir (aynı kişiyi seçmek mazereti kapatır)
create or replace function public.ev_sira_degistir(p_slot uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; d duties%rowtype; v_old text; v_new text; m record;
begin
  select * into s from duty_slots where id = p_slot;
  if s.id is null or not manages_duty(s.duty_id) then raise exception 'Sırayı yalnızca sorumlu ve grup yöneticisi değiştirebilir.'; end if;
  if s.on_date < tr_today() then raise exception 'Geçmiş ders değiştirilemez.'; end if;
  select * into d from duties where id = s.duty_id;
  if p_user = s.user_id then
    update duty_slots set status = 'atandi', swap_to = null, swap_note = null where id = s.id;
    return;
  end if;
  if not ev_kitlede(d.id, p_user) then raise exception 'Gruptaki bir kardeşi seç.'; end if;
  if exists(select 1 from duty_slots where duty_id = s.duty_id and on_date = s.on_date and user_id = p_user) then raise exception 'Bu kardeş o gün zaten ev sahibi.'; end if;
  update duty_slots set user_id = p_user, status = 'atandi', swap_to = null, swap_note = null, place_address = null, place_detail = null,
    place_note = null, place_lat = null, place_lng = null, announced_at = null, show_phone = false where id = s.id;
  delete from duty_rsvps where slot_id = s.id and user_id = p_user;
  select full_name into v_old from profiles where id = s.user_id;
  select full_name into v_new from profiles where id = p_user;
  if s.user_id <> auth.uid() then
    perform ev_bildir(s.user_id, s.vakif_id, 'Ev dersi sırası değişti', format('%s · %s dersi artık %s kardeşimizin evinde.', d.name, tr_date(s.on_date), v_new), '/ev/' || s.id);
  end if;
  if p_user <> auth.uid() then
    perform ev_bildir(p_user, s.vakif_id, 'Ev dersi sende', format('%s · %s dersi senin evinde. Konumunu, kat-daire bilgisini ve notunu ders sayfasından paylaşmayı unutma. Hizmetin kabul olsun.', d.name, tr_date(s.on_date)), '/ev/' || s.id);
  end if;
  for m in select r.user_id from duty_rsvps r where r.slot_id = s.id and r.status = 'geliyor' and r.user_id <> auth.uid() loop
    perform ev_bildir(m.user_id, s.vakif_id, 'Ev dersinin yeri değişti', format('%s · %s dersi %s kardeşimizin evinde olacak; adres ders sayfasında.', d.name, tr_date(s.on_date), v_new), '/ev/' || s.id);
  end loop;
end $$;

-- İki tarihin ev sahiplerini yer değiştir (yalnızca sorumlu)
create or replace function public.ev_sira_takas(p_a uuid, p_b uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a duty_slots%rowtype; b duty_slots%rowtype; d duties%rowtype; na text; nb text;
begin
  select * into a from duty_slots where id = p_a;
  select * into b from duty_slots where id = p_b;
  if a.id is null or b.id is null or a.duty_id <> b.duty_id or a.id = b.id then raise exception 'İki ayrı tarih seç.'; end if;
  if not manages_duty(a.duty_id) then raise exception 'Sırayı yalnızca sorumlu ve grup yöneticisi değiştirebilir.'; end if;
  if least(a.on_date, b.on_date) < tr_today() then raise exception 'Geçmiş ders değiştirilemez.'; end if;
  if a.user_id = b.user_id then raise exception 'İki tarih de aynı kardeşte.'; end if;
  select * into d from duties where id = a.duty_id;
  update duty_slots set user_id = b.user_id, status = 'atandi', swap_to = null, swap_note = null, place_address = null, place_detail = null,
    place_note = null, place_lat = null, place_lng = null, announced_at = null, show_phone = false where id = a.id;
  update duty_slots set user_id = a.user_id, status = 'atandi', swap_to = null, swap_note = null, place_address = null, place_detail = null,
    place_note = null, place_lat = null, place_lng = null, announced_at = null, show_phone = false where id = b.id;
  delete from duty_rsvps where (slot_id = a.id and user_id = b.user_id) or (slot_id = b.id and user_id = a.user_id);
  select full_name into na from profiles where id = a.user_id;
  select full_name into nb from profiles where id = b.user_id;
  if a.user_id <> auth.uid() then
    perform ev_bildir(a.user_id, a.vakif_id, 'Ev dersi tarihin değişti', format('%s: ders senin evinde artık %s (önce %s idi; %s kardeşimizle yer değişti).', d.name, tr_date(b.on_date), tr_date(a.on_date), nb), '/ev/' || b.id);
  end if;
  if b.user_id <> auth.uid() then
    perform ev_bildir(b.user_id, b.vakif_id, 'Ev dersi tarihin değişti', format('%s: ders senin evinde artık %s (önce %s idi; %s kardeşimizle yer değişti).', d.name, tr_date(a.on_date), tr_date(b.on_date), na), '/ev/' || a.id);
  end if;
end $$;

-- Ev sahibinin adres, konum, kat-daire ve notu
create or replace function public.ev_adres_kaydet(p_slot uuid, p_address text, p_detail text, p_note text, p_lat double precision, p_lng double precision, p_show_phone boolean)
returns void language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; d duties%rowtype;
begin
  select * into s from duty_slots where id = p_slot and vakif_id = my_vakif();
  if s.id is null then raise exception 'Ders bulunamadı.'; end if;
  select * into d from duties where id = s.duty_id and active;
  if d.id is null or not d.has_place then raise exception 'Bu vazifede adres bilgisi yok.'; end if;
  if s.user_id <> auth.uid() and not manages_duty(d.id) then raise exception 'Adresi yalnızca ev sahibi ya da sorumlu girebilir.'; end if;
  if s.on_date < tr_today() then raise exception 'Geçmiş dersin adresi değiştirilemez.'; end if;
  if (p_lat is null) <> (p_lng is null) then raise exception 'Konum eksik.'; end if;
  if p_lat is not null and (p_lat not between -90 and 90 or p_lng not between -180 and 180) then raise exception 'Konum geçersiz.'; end if;
  if nullif(btrim(coalesce(p_address, '')), '') is null and p_lat is null then raise exception 'Konumunu ya da açık adresini ekle.'; end if;
  update duty_slots set place_address = left(nullif(btrim(coalesce(p_address, '')), ''), 200), place_detail = left(nullif(btrim(coalesce(p_detail, '')), ''), 120),
    place_note = left(nullif(btrim(coalesce(p_note, '')), ''), 300), place_lat = p_lat, place_lng = p_lng, show_phone = coalesce(p_show_phone, show_phone)
  where id = p_slot;
end $$;

-- ---------- Mevcut işlevler: grup kitlesi ve takas yasağı ----------
create or replace function public.duty_event(p_slot uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; s duty_slots%rowtype; d duties%rowtype; v_mgr boolean; v_host boolean; v_show boolean; v_members int; v_last jsonb; v_group text;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  select * into s from duty_slots where id = p_slot and vakif_id = me.vakif_id;
  if s.id is null then return null; end if;
  select * into d from duties where id = s.duty_id;
  v_mgr := manages_duty(d.id); v_host := s.user_id = me.id;
  if d.group_id is not null and not (v_mgr or v_host or me.group_id = d.group_id) then return null; end if;
  select name into v_group from groups where id = d.group_id;
  v_show := s.on_date >= tr_today() - 1 or v_mgr or v_host;
  select count(*) into v_members from profiles where vakif_id = me.vakif_id and status = 'active' and id <> s.user_id and (d.group_id is null or group_id = d.group_id);
  if (v_host or v_mgr) and s.place_address is null and s.place_lat is null then
    select jsonb_build_object('address', x.place_address, 'detail', x.place_detail, 'note', x.place_note, 'lat', x.place_lat, 'lng', x.place_lng) into v_last
    from duty_slots x where x.user_id = s.user_id and x.id <> s.id and (x.place_address is not null or x.place_lat is not null)
    order by x.on_date desc limit 1;
  end if;
  return jsonb_build_object(
    'id', s.id, 'date', s.on_date, 'today', tr_today(), 'duty_id', d.id, 'duty', d.name, 'note', d.note,
    'group_id', d.group_id, 'group', v_group, 'is_group', d.group_id is not null,
    'has_place', d.has_place, 'has_rsvp', d.has_rsvp, 'active', d.active,
    'host_id', s.user_id, 'host', (select full_name from profiles where id = s.user_id),
    'host_phone', case when v_mgr or s.show_phone then (select phone from profiles where id = s.user_id) end,
    'status', s.status, 'mazeret', case when v_host or v_mgr then s.swap_note end,
    'is_host', v_host, 'can_manage', v_mgr, 'can_place', (v_host or v_mgr) and s.on_date >= tr_today(),
    'start', slot_start(s, d), 'end', case when s.start_time is null then d.program->>'end' end,
    'start_override', s.start_time is not null, 'default_start', d.program->>'start', 'default_end', d.program->>'end',
    'program', coalesce(d.program->'items', '[]'::jsonb),
    'place', case when v_show and (s.place_address is not null or s.place_lat is not null)
      then jsonb_build_object('address', s.place_address, 'detail', s.place_detail, 'note', s.place_note, 'lat', s.place_lat, 'lng', s.place_lng) end,
    'place_hidden', not v_show, 'last_place', v_last, 'announced_at', s.announced_at, 'show_phone', s.show_phone,
    'rsvp_deadline', to_char(d.rsvp_deadline, 'HH24:MI'),
    'rsvp_closed', s.on_date < tr_today() or (s.on_date = tr_today() and d.rsvp_deadline is not null and (now() at time zone 'Europe/Istanbul')::time > d.rsvp_deadline),
    'reading', duty_reading(d.id),
    'queue', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'date', q.on_date, 'name', qp.full_name, 'mine', q.user_id = me.id, 'status', q.status) order by q.on_date), '[]'::jsonb)
               from (select * from duty_slots where duty_id = d.id and on_date >= tr_today() order by on_date limit 8) q join profiles qp on qp.id = q.user_id),
    'can_record', (v_host or v_mgr) and s.on_date <= tr_today() and s.on_date >= tr_today() - 14,
    'log', (select jsonb_build_object('book_id', x.book_id, 'section_id', x.section_id, 'page', x.page, 'finished', x.finished, 'pages', x.pages, 'attendees', to_jsonb(x.attendees), 'guests', x.guests, 'note', x.note, 'text', reading_pos(x.book_id, x.section_id, x.page)) from lesson_logs x where x.duty_slot_id = s.id),
    'attendee_ids', case when v_host or v_mgr then (select coalesce(jsonb_agg(r.user_id), '[]'::jsonb) from duty_rsvps r where r.slot_id = s.id and r.status = 'geliyor') end,
    'member_list', case when v_host or v_mgr then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name), '[]'::jsonb)
        from profiles p where p.vakif_id = me.vakif_id and p.status = 'active' and (d.group_id is null or p.group_id = d.group_id)) end,
    'rsvp', jsonb_build_object(
      'mine', (select jsonb_build_object('status', status, 'guests', guests) from duty_rsvps where slot_id = s.id and user_id = me.id),
      'coming', (select count(*) from duty_rsvps where slot_id = s.id and status = 'geliyor'),
      'guests', (select coalesce(sum(guests), 0) from duty_rsvps where slot_id = s.id and status = 'geliyor'),
      'not_coming', (select count(*) from duty_rsvps where slot_id = s.id and status = 'gelmiyor'),
      'silent', greatest(0, v_members - (select count(*) from duty_rsvps where slot_id = s.id)),
      'list', (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'status', r.status, 'guests', r.guests) order by r.status, p.full_name), '[]'::jsonb)
               from duty_rsvps r join profiles p on p.id = r.user_id where r.slot_id = s.id))
  );
end $$;

create or replace function public.duty_rsvp(p_slot uuid, p_status text, p_guests integer) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; d duties%rowtype;
begin
  select * into s from duty_slots where id = p_slot and vakif_id = my_vakif();
  if s.id is null then raise exception 'Ders bulunamadı.'; end if;
  select * into d from duties where id = s.duty_id and active;
  if d.id is null or not d.has_rsvp then raise exception 'Bu vazifede katılım bildirimi yok.'; end if;
  if d.group_id is not null and not ev_kitlede(d.id, auth.uid()) then raise exception 'Bu ev dersi başka bir grubun.'; end if;
  if s.on_date < tr_today() then raise exception 'Geçmiş derse katılım bildirilemez.'; end if;
  if s.user_id = auth.uid() then raise exception 'Ev sahibisin; katılım bildirmen gerekmiyor.'; end if;
  if s.on_date = tr_today() and d.rsvp_deadline is not null and (now() at time zone 'Europe/Istanbul')::time > d.rsvp_deadline then raise exception 'Katılım bildirme saati geçti; ev sahibine haber ver.'; end if;
  if p_status not in ('geliyor', 'gelmiyor') then raise exception 'Geçersiz seçim.'; end if;
  insert into duty_rsvps(slot_id, user_id, vakif_id, status, guests, updated_at)
  values (p_slot, auth.uid(), s.vakif_id, p_status, case when p_status = 'geliyor' then greatest(0, least(coalesce(p_guests, 0), 10)) else 0 end, now())
  on conflict (slot_id, user_id) do update set status = excluded.status, guests = excluded.guests, updated_at = now();
end $$;

create or replace function public.duty_announce(p_slot uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; d duties%rowtype; v_host text; v_start text; n int;
begin
  select * into s from duty_slots where id = p_slot and vakif_id = my_vakif();
  if s.id is null then raise exception 'Ders bulunamadı.'; end if;
  select * into d from duties where id = s.duty_id and active;
  if s.user_id <> auth.uid() and not manages_duty(d.id) then raise exception 'Duyuruyu ev sahibi ya da sorumlu yapabilir.'; end if;
  if s.on_date < tr_today() then raise exception 'Geçmiş ders duyurulamaz.'; end if;
  select full_name into v_host from profiles where id = s.user_id;
  v_start := slot_start(s, d);
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select s.vakif_id, p.id, 'vazife', d.name || ' duyurusu',
    format('%s%s · %s kardeşimizin evinde.%s Katılımını ve yanında kaç kişi geleceğini uygulamadan bildir.',
      tr_date(s.on_date), coalesce(' ' || v_start, ''), v_host,
      case when s.place_address is not null or s.place_lat is not null then ' Adres ve yol tarifi uygulamada.' else '' end),
    '/ev/' || s.id
  from profiles p where p.vakif_id = s.vakif_id and p.status = 'active' and p.id <> auth.uid() and (d.group_id is null or p.group_id = d.group_id);
  get diagnostics n = row_count;
  update duty_slots set announced_at = now() where id = p_slot;
  return n;
end $$;

create or replace function public.duty_remind_rsvp(p_slot uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; d duties%rowtype; n int; v_host text;
begin
  select * into s from duty_slots where id = p_slot and vakif_id = my_vakif();
  if s.id is null or not (s.user_id = auth.uid() or manages_duty(s.duty_id)) then raise exception 'Yetkin yok.'; end if;
  select * into d from duties where id = s.duty_id;
  select full_name into v_host from profiles where id = s.user_id;
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select s.vakif_id, p.id, 'vazife', d.name || ': katılımını bildir', format('%s %s · %s kardeşimizin evinde. Gelip gelmeyeceğini ve yanında kaç kişi olacağını bildirir misin?', tr_date(s.on_date), coalesce(slot_start(s, d), ''), v_host), '/ev/' || s.id
  from profiles p where p.vakif_id = s.vakif_id and p.status = 'active' and p.id <> s.user_id and (d.group_id is null or p.group_id = d.group_id)
    and not exists(select 1 from duty_rsvps r where r.slot_id = s.id and r.user_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.duty_respond(p_slot uuid, p_action text, p_swap_to uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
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
    if exists(select 1 from duties where id = s.duty_id and group_id is not null) then
      raise exception 'Ev dersi sırası kardeşler arasında değiştirilemez. Mazeretin varsa ders sayfasındaki "Bu dersi yapamıyorum" ile sorumluya bildir.';
    end if;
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

create or replace function public.duty_host_cancel(p_slot uuid, p_reason text, p_mode text) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; d duties%rowtype; v_next duty_slots%rowtype; v_host text; v_addr text; m record; v_body text; v_why text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into s from duty_slots where id = p_slot and user_id = auth.uid();
  if s.id is null then raise exception 'Bu ders senin evinde değil.'; end if;
  if s.on_date < tr_today() then raise exception 'Geçmiş ders değiştirilemez.'; end if;
  select * into d from duties where id = s.duty_id;
  select full_name into v_host from profiles where id = s.user_id;
  if d.group_id is not null then
    -- Grup ev dersi: kardeşler takas edemez; mazeret sorumluya gider, yeni ev sahibini sorumlu belirler.
    if p_mode <> 'bildir' then raise exception 'Ev dersi sırası kardeşler arasında değiştirilemez; mazeretini sorumluya bildir.'; end if;
    update duty_slots set status = 'degisim', swap_to = null, swap_note = left(v_why, 200) where id = s.id;
    v_body := format('%s, %s ev dersini yapamayacağını bildirdi%s. Yeni ev sahibini sıra ekranından belirleyebilirsin.', v_host, tr_date(s.on_date), coalesce(' (' || v_why || ')', ''));
    for m in select distinct x.uid from (
        select user_id uid from duty_managers where duty_id = s.duty_id
        union select id from profiles where vakif_id = s.vakif_id and status = 'active' and role = 'baskan') x where x.uid <> auth.uid() loop
      perform ev_bildir(m.uid, s.vakif_id, 'Acil: ' || d.name, v_body, '/evsira/' || d.id);
    end loop;
    return;
  end if;
  if p_mode = 'sira' then
    select * into v_next from duty_slots where duty_id = s.duty_id and on_date > s.on_date and user_id <> s.user_id order by on_date limit 1;
    if v_next.id is null then raise exception 'Sırada başka kardeş yok; "Dershanede yapılsın" seçeneğini kullan.'; end if;
    update duty_slots set status = 'degisim', swap_to = v_next.user_id, swap_note = left(coalesce(p_reason, ''), 200) where id = s.id;
    perform duty_notify(v_next.user_id, s.vakif_id, 'Acil: ev dersi devri', format('%s, %s ev dersini yapamıyor (%s). Dersin bu kez sende yapılması isteniyor; sorumlu onaylayınca tarihleriniz yer değiştirir.', v_host, tr_date(s.on_date), coalesce(v_why, 'mazeret')));
    v_body := format('%s, %s ev dersini yapamıyor (%s). Sıradaki kardeşe devir istendi; onayını bekliyor.', v_host, tr_date(s.on_date), coalesce(v_why, 'mazeret'));
  elsif p_mode = 'dershane' then
    select place_address into v_addr from lessons where vakif_id = s.vakif_id and active and place_address is not null order by created_at limit 1;
    update duty_slots set place_address = coalesce(v_addr, 'Dershane'), place_detail = 'Ders bu kez dershanede', place_note = null, place_lat = null, place_lng = null where id = s.id;
    v_body := format('%s ev dersi bu kez dershanede yapılacak (ev sahibi %s kardeşimizin mazereti var); saat aynı.', tr_date(s.on_date), v_host);
    for m in select r.user_id from duty_rsvps r where r.slot_id = s.id and r.status = 'geliyor' and r.user_id <> auth.uid() loop
      insert into inbox(vakif_id, user_id, kind, title, body, link) values (s.vakif_id, m.user_id, 'vazife', 'Ev dersi yeri değişti', v_body, '/ev/' || s.id);
    end loop;
  else
    raise exception 'Geçersiz seçim.';
  end if;
  for m in select distinct x.uid from (
      select user_id uid from duty_managers where duty_id = s.duty_id
      union select id from profiles where vakif_id = s.vakif_id and status = 'active' and role = 'baskan') x where x.uid <> auth.uid() loop
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (s.vakif_id, m.uid, 'vazife', 'Acil: ' || d.name, v_body, '/ev/' || s.id);
  end loop;
end $$;

create or replace function public.duty_assign(p_duty uuid, p_date date, p_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; d duties%rowtype;
begin
  if not manages_duty(p_duty) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve grup yöneticisi düzenleyebilir.'; end if;
  if p_date < tr_today() then raise exception 'Geçmiş bir tarihe vazife verilemez.'; end if;
  if p_date > tr_today() + 366 then raise exception 'En fazla bir yıl ilerisi için vazife verilebilir.'; end if;
  if not is_active_member(p_user) then raise exception 'Bu kişi vakfın aktif üyesi değil.'; end if;
  select * into d from duties where id = p_duty;
  if d.group_id is not null and not ev_kitlede(d.id, p_user) then raise exception 'Ev dersi gruptaki bir kardeşe verilebilir.'; end if;
  if d.group_id is not null and exists(select 1 from duty_slots where duty_id = p_duty and on_date = p_date) then raise exception 'O gün zaten bir ev sahibi var; sıra ekranından değiştir.'; end if;
  insert into duty_slots(vakif_id, duty_id, on_date, user_id, created_by)
  values (d.vakif_id, p_duty, p_date, p_user, auth.uid()) on conflict do nothing returning id into v_id;
  if v_id is null then raise exception 'Bu kardeş o gün zaten bu vazifede.'; end if;
  if p_user <> auth.uid() then
    perform duty_notify(p_user, d.vakif_id, 'Yeni vazife', format('%s · %s. Hizmetin kabul olsun.', d.name, tr_date(p_date)));
  end if;
  return v_id;
end $$;

create or replace function public.duty_decide_swap(p_slot uuid, p_approve boolean, p_new_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; v_new uuid; v_back duty_slots%rowtype; v_name text; v_new_name text;
begin
  select * into s from duty_slots where id = p_slot;
  if s.id is null or not manages_duty(s.duty_id) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve grup yöneticisi düzenleyebilir.'; end if;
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
  if not ev_kitlede(s.duty_id, v_new) then raise exception 'Ev dersi gruptaki bir kardeşe verilebilir.'; end if;
  if exists(select 1 from duty_slots where duty_id = s.duty_id and on_date = s.on_date and user_id = v_new) then
    raise exception 'Seçilen kardeş o gün zaten bu vazifede.'; end if;
  update duty_slots set user_id = v_new, status = 'atandi', swap_to = null, swap_note = null,
    read_book_id = null, read_section_id = null, read_note = null, read_at = null, place_address = null, place_detail = null, place_note = null, place_lat = null, place_lng = null, announced_at = null where id = p_slot;
  select full_name into v_new_name from profiles where id = v_new;
  delete from duty_rsvps where slot_id = s.id and user_id = v_new;
  if (select has_place from duties where id = s.duty_id) then
    select * into v_back from duty_slots where duty_id = s.duty_id and user_id = v_new and on_date > s.on_date and on_date >= tr_today() order by on_date limit 1;
    if v_back.id is not null and not exists(select 1 from duty_slots where duty_id = s.duty_id and user_id = s.user_id and on_date = v_back.on_date) then
      update duty_slots set user_id = s.user_id, status = 'atandi', swap_to = null, swap_note = null, place_address = null, place_detail = null, place_note = null, place_lat = null, place_lng = null, announced_at = null where id = v_back.id;
      delete from duty_rsvps where slot_id = v_back.id and user_id = s.user_id;
      perform duty_notify(s.user_id, s.vakif_id, 'Yeni tarihin', format('%s için sıra sende: %s. Tarihleriniz %s ile yer değiştirdi.', v_name, tr_date(v_back.on_date), v_new_name));
    end if;
  end if;
  perform duty_notify(s.user_id, s.vakif_id, 'Değişim onaylandı',
    format('%s · %s vazifen %s kardeşimize geçti.', v_name, tr_date(s.on_date), v_new_name));
  if v_new <> auth.uid() then
    perform duty_notify(v_new, s.vakif_id, 'Yeni vazife', format('%s · %s. Hizmetin kabul olsun.', v_name, tr_date(s.on_date)));
  end if;
end $$;

create or replace function public.duty_rotate(p_duty uuid, p_from date, p_to date, p_weekdays integer[], p_users uuid[], p_per_day integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare dd duties%rowtype; v_list uuid[]; n int; ptr int := 1; v_per int; d date; have int; need int; tries int;
        u uuid; v_created int := 0; v_short int := 0; v_dates int := 0; r record; v_id uuid;
begin
  if not manages_duty(p_duty) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve grup yöneticisi düzenleyebilir.'; end if;
  if (select group_id from duties where id = p_duty) is not null then raise exception 'Grubun ev dersi sırası ev dersi ekranından oluşturulur.'; end if;
  if p_from is null or p_to is null or p_from < tr_today() then raise exception 'Başlangıç bugün ya da sonrası olmalı.'; end if;
  if p_to < p_from then raise exception 'Bitiş tarihi başlangıçtan önce olamaz.'; end if;
  if p_to - p_from > 92 then raise exception 'Tek seferde en fazla 3 aylık dağıtım yapılabilir.'; end if;
  if coalesce(array_length(p_weekdays, 1), 0) = 0 then raise exception 'En az bir gün seç.'; end if;
  select * into dd from duties where id = p_duty;
  v_per := greatest(1, least(coalesce(p_per_day, dd.per_day), 10));
  select array_agg(x.id order by x.load, x.last nulls first, random()) into v_list from (
    select p.id,
           (select count(*) from duty_slots s where s.duty_id = p_duty and s.user_id = p.id and s.on_date between tr_today() - 90 and p_to) load,
           (select max(on_date) from duty_slots s where s.duty_id = p_duty and s.user_id = p.id and s.on_date < p_from) last
    from profiles p where p.id = any(coalesce(p_users, '{}'::uuid[])) and p.vakif_id = dd.vakif_id and p.status = 'active') x;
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

create or replace function public.duty_overview(p_from date default null, p_days integer default 28) returns jsonb
language plpgsql stable security definer set search_path = public as $$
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
        'id', d.id, 'name', d.name, 'note', d.note, 'per_day', d.per_day, 'ask_reading', d.ask_reading, 'has_place', d.has_place, 'has_rsvp', d.has_rsvp, 'program', d.program,
        'group_id', d.group_id, 'group', (select name from groups where id = d.group_id),
        'i_manage', v_b or exists(select 1 from duty_managers m where m.duty_id = d.id and m.user_id = me.id),
        'managers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name), '[]'::jsonb)
                     from duty_managers m join profiles p on p.id = m.user_id where m.duty_id = d.id),
        'recent', case when d.ask_reading then (select coalesce(jsonb_agg(r order by r->>'date' desc), '[]'::jsonb) from (
            select jsonb_build_object('date', s.on_date, 'name', p.full_name, 'text', duty_read_text(s.read_book_id, s.read_section_id, s.read_note),
                   'book_id', s.read_book_id, 'section_id', s.read_section_id) r
            from duty_slots s join profiles p on p.id = s.user_id
            where s.duty_id = d.id and s.read_at is not null order by s.on_date desc limit 6) t) else '[]'::jsonb end
      ) order by d.created_at), '[]'::jsonb) from duties d where d.vakif_id = me.vakif_id and d.active
        and (d.group_id is null or d.group_id = me.group_id or v_b or exists(select 1 from duty_managers m where m.duty_id = d.id and m.user_id = me.id))),
    'slots', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'duty_id', s.duty_id, 'date', s.on_date, 'user_id', s.user_id, 'name', p.full_name,
        'status', s.status, 'swap_to', s.swap_to, 'swap_to_name', q.full_name, 'swap_note', s.swap_note, 'mine', s.user_id = me.id, 'thanked', s.thanked_at is not null, 'start', slot_start(s, d), 'place', (s.place_address is not null or s.place_lat is not null), 'heads', (select count(*) + coalesce(sum(r.guests), 0) from duty_rsvps r where r.slot_id = s.id and r.status = 'geliyor'),
        'read', case when s.read_at is not null then duty_read_text(s.read_book_id, s.read_section_id, s.read_note) end
      ) order by s.on_date, d.created_at, p.full_name), '[]'::jsonb)
      from duty_slots s join duties d on d.id = s.duty_id and d.active join profiles p on p.id = s.user_id
      left join profiles q on q.id = s.swap_to
      where s.vakif_id = me.vakif_id and s.on_date between v_from and v_to
        and (d.group_id is null or d.group_id = me.group_id or s.user_id = me.id or v_b or exists(select 1 from duty_managers m where m.duty_id = d.id and m.user_id = me.id))),
    'mine', (select coalesce(jsonb_agg(x order by x->>'date'), '[]'::jsonb) from (
      select jsonb_build_object('id', s.id, 'duty_id', s.duty_id, 'duty', d.name, 'date', s.on_date, 'status', s.status, 'is_group', d.group_id is not null,
             'swap_to_name', q.full_name, 'swap_note', s.swap_note, 'done_at', s.done_at, 'thanked', s.thanked_at is not null, 'note', d.note, 'ask_reading', d.ask_reading, 'has_place', d.has_place, 'has_rsvp', d.has_rsvp, 'place', (s.place_address is not null or s.place_lat is not null), 'start', slot_start(s, d),
             'read', case when s.read_at is not null then duty_read_text(s.read_book_id, s.read_section_id, s.read_note) end,
             'read_book_id', s.read_book_id, 'read_section_id', s.read_section_id, 'read_note', s.read_note) x
      from duty_slots s join duties d on d.id = s.duty_id and d.active left join profiles q on q.id = s.swap_to
      where s.user_id = me.id and (s.on_date >= tr_today() or (s.on_date >= tr_today() - 30 and s.status = 'tamam') or (s.on_date >= tr_today() - 7 and s.status <> 'tamam')) order by s.on_date limit 20) t),
    'swaps', case when v_mgr then (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'duty_id', s.duty_id, 'duty', d.name, 'date', s.on_date, 'user_id', s.user_id, 'name', p.full_name, 'is_group', d.group_id is not null,
        'swap_to', s.swap_to, 'swap_to_name', q.full_name, 'swap_note', s.swap_note) order by s.on_date), '[]'::jsonb)
      from duty_slots s join duties d on d.id = s.duty_id and d.active join profiles p on p.id = s.user_id
      left join profiles q on q.id = s.swap_to
      where s.vakif_id = me.vakif_id and s.status = 'degisim' and s.on_date >= tr_today()
        and (v_b or exists(select 1 from duty_managers m where m.duty_id = s.duty_id and m.user_id = me.id)))
      else '[]'::jsonb end,
    'members', (select coalesce(jsonb_agg(case when v_mgr
        then jsonb_build_object('id', p.id, 'name', p.full_name, 'phone', p.phone, 'minor', p.is_minor, 'group_id', p.group_id)
        else jsonb_build_object('id', p.id, 'name', p.full_name) end order by p.full_name), '[]'::jsonb)
      from profiles p where p.vakif_id = me.vakif_id and p.status = 'active')
  );
end $$;

-- Grup silinirse ev dersi kapanır (yoksa group_id boşalıp bütün vakfa açık vazifeye dönerdi)
create or replace function public.grup_silinince() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update duties set active = false where group_id = old.id;
  return old;
end $$;
drop trigger if exists grup_silinince on public.groups;
create trigger grup_silinince before delete on public.groups for each row execute function public.grup_silinince();
revoke all on function public.grup_silinince() from public, anon, authenticated;

-- Program akışında grup ev dersi yalnızca grubun üyelerine (ve ev sahibine) görünür
do $$ declare f text; begin
  f := pg_get_functiondef('public.program_feed(int)'::regprocedure);
  if position('d.group_id is null or d.group_id = me.group_id' in f) = 0 then
    f := replace(f, 'where s.vakif_id = me.vakif_id and s.on_date between v_today and v_to) t;',
                    'where s.vakif_id = me.vakif_id and s.on_date between v_today and v_to and (d.group_id is null or d.group_id = me.group_id or s.user_id = me.id)) t;');
    if position('d.group_id is null or d.group_id = me.group_id' in f) = 0 then raise exception 'program_feed yaması tutmadı'; end if;
    execute f;
  end if;
end $$;

-- Ev dersi işaretli mevcut gruplara ev dersi açılır (sorumlu: grup rehberi, yoksa grup yöneticisi yönetir). Bildirim gönderilmez.
insert into duties(vakif_id, name, per_day, has_place, has_rsvp, program, group_id)
select g.vakif_id, left('Ev dersi · ' || g.name, 60), 1, true, true, '{"start":"20:30","end":"21:30","items":[]}'::jsonb, g.id
from groups g where g.has_home_lesson and not exists(select 1 from duties d where d.group_id = g.id);
insert into duty_managers(duty_id, user_id, vakif_id)
select d.id, g.lead_id, g.vakif_id from duties d join groups g on g.id = d.group_id
join profiles p on p.id = g.lead_id and p.status = 'active' and p.vakif_id = g.vakif_id
where d.active on conflict do nothing;

revoke all on function public.ev_bildir(uuid, uuid, text, text, text), public.ev_kitlede(uuid, uuid) from public, anon, authenticated;
revoke all on function public.ev_dersi_ayarla(uuid, boolean, uuid[]), public.ev_dersi_yonet(uuid), public.ev_dersi_kaydet(uuid, jsonb),
  public.ev_sira_olustur(uuid, date, int, uuid), public.ev_sira_degistir(uuid, uuid), public.ev_sira_takas(uuid, uuid),
  public.ev_adres_kaydet(uuid, text, text, text, double precision, double precision, boolean) from public, anon;
grant execute on function public.ev_dersi_ayarla(uuid, boolean, uuid[]), public.ev_dersi_yonet(uuid), public.ev_dersi_kaydet(uuid, jsonb),
  public.ev_sira_olustur(uuid, date, int, uuid), public.ev_sira_degistir(uuid, uuid), public.ev_sira_takas(uuid, uuid),
  public.ev_adres_kaydet(uuid, text, text, text, double precision, double precision, boolean) to authenticated;
