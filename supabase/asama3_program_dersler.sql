-- Aşama 3 · Program merkezi ve dersler (medrese dersi, sohbet), ders sonu kaydı, ev dersi ekleri
-- Ev dersi mevcut vazife yapısında kalır (duties.has_place/has_rsvp); dersler ayrı tabloda.

-- ---------- Vazife: "Yaptım" ve teşekkür ----------
alter table public.duty_slots drop constraint if exists duty_slots_status_check;
alter table public.duty_slots add constraint duty_slots_status_check check (status in ('atandi', 'kabul', 'degisim', 'tamam'));
alter table public.duty_slots add column done_at timestamptz, add column thanked_at timestamptz, add column show_phone boolean not null default false;
alter table public.duties add column rsvp_deadline time, add column lesson_id uuid;

-- ---------- Dersler ----------
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null default 'medrese' check (kind in ('medrese', 'sohbet', 'diger')),
  weekdays int[] not null check (array_length(weekdays, 1) between 1 and 7),
  freq text not null default 'hafta' check (freq in ('hafta', 'iki', 'ay')),
  anchor_date date not null default (now() at time zone 'Europe/Istanbul')::date,
  start_time time not null,
  place_address text check (place_address is null or char_length(place_address) <= 200),
  place_detail text check (place_detail is null or char_length(place_detail) <= 120),
  place_lat double precision, place_lng double precision,
  group_ids uuid[],
  program jsonb,
  rsvp boolean not null default true,
  rsvp_deadline time,
  recorder_id uuid references public.profiles(id) on delete set null,
  cur_book_id uuid references public.books(id) on delete set null,
  cur_section_id uuid references public.sections(id) on delete set null,
  cur_page int,
  note text check (note is null or char_length(note) <= 300),
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index lessons_vakif_idx on public.lessons(vakif_id);
alter table public.duties add constraint duties_lesson_fk foreign key (lesson_id) references public.lessons(id) on delete set null;

create table public.lesson_exceptions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  on_date date not null,
  kind text not null check (kind in ('iptal', 'degisiklik', 'ozel')),
  start_time time,
  place_address text check (place_address is null or char_length(place_address) <= 200),
  title text check (title is null or char_length(title) <= 80),
  program jsonb,
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (lesson_id, on_date)
);

create table public.lesson_rsvps (
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  on_date date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  status text not null check (status in ('geliyor', 'gelmiyor')),
  guests int not null default 0 check (guests between 0 and 10),
  updated_at timestamptz not null default now(),
  primary key (lesson_id, on_date, user_id)
);

create table public.lesson_logs (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  lesson_id uuid references public.lessons(id) on delete cascade,
  duty_slot_id uuid references public.duty_slots(id) on delete cascade,
  duty_id uuid references public.duties(id) on delete cascade,
  on_date date not null,
  book_id uuid references public.books(id) on delete set null,
  section_id uuid references public.sections(id) on delete set null,
  page int check (page is null or page between 1 and 2000),
  finished boolean not null default false,
  pages int check (pages is null or pages between 1 and 300),
  attendees uuid[] not null default '{}',
  guests int not null default 0 check (guests between 0 and 200),
  note text check (note is null or char_length(note) <= 300),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((lesson_id is not null) <> (duty_slot_id is not null))
);
create unique index lesson_logs_lesson_date_uq on public.lesson_logs(lesson_id, on_date) where lesson_id is not null;
create unique index lesson_logs_slot_uq on public.lesson_logs(duty_slot_id) where duty_slot_id is not null;
create index lesson_logs_duty_idx on public.lesson_logs(duty_id, on_date);

alter table public.lessons enable row level security;
alter table public.lesson_exceptions enable row level security;
alter table public.lesson_rsvps enable row level security;
alter table public.lesson_logs enable row level security;
create policy lessons_sel on public.lessons for select to authenticated using (vakif_id = my_vakif());
create policy lesson_exceptions_sel on public.lesson_exceptions for select to authenticated using (vakif_id = my_vakif());
create policy lesson_rsvps_sel on public.lesson_rsvps for select to authenticated using (vakif_id = my_vakif());
create policy lesson_logs_sel on public.lesson_logs for select to authenticated using (vakif_id = my_vakif());
revoke all on public.lessons, public.lesson_exceptions, public.lesson_rsvps, public.lesson_logs from anon, authenticated;
grant select on public.lessons, public.lesson_exceptions, public.lesson_rsvps, public.lesson_logs to authenticated;

-- ---------- Yardımcılar ----------
create or replace function public.lesson_on(l lessons, d date) returns boolean language sql stable set search_path = public as $$
  select extract(isodow from d)::int = any(l.weekdays)
    and case l.freq
      when 'iki' then ((week_start_of(d) - week_start_of(l.anchor_date)) / 7) % 2 = 0
      when 'ay' then extract(day from d) <= 7
      else true end
$$;

create or replace function public.lesson_member(l lessons, p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles p where p.id = p_user and p.vakif_id = l.vakif_id and p.status = 'active'
    and (l.group_ids is null or cardinality(l.group_ids) = 0 or p.group_id = any(l.group_ids) or p.role = 'baskan'))
$$;

create or replace function public.lesson_can_manage(l lessons) returns boolean language sql stable security definer set search_path = public as $$
  select l.vakif_id = my_vakif() and (is_baskan() or l.recorder_id = auth.uid())
$$;

create or replace function public.prog_end(p_start time, p_program jsonb) returns time language sql immutable set search_path = public as $$
  select p_start + make_interval(mins => coalesce((select sum((i->>'m')::int) from jsonb_array_elements(coalesce(p_program->'items', '[]'::jsonb)) i), 0)::int)
$$;

-- Bir dersin kaldığı yer metni
create or replace function public.reading_pos(p_book uuid, p_section uuid, p_page int) returns text language sql stable security definer set search_path = public as $$
  select nullif(concat_ws(' · ', (select name from books where id = p_book), (select title from sections where id = p_section),
    case when p_page is not null then 'sayfa ' || p_page end), '')
$$;

-- Ev dersi (vazife) için en son ders sonu kaydından "kaldığımız yer"
create or replace function public.duty_reading(p_duty uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('book_id', x.book_id, 'section_id', x.section_id, 'page', x.page, 'finished', x.finished,
    'text', reading_pos(x.book_id, x.section_id, x.page), 'date', x.on_date,
    'next', case when x.finished then (select title from sections s2 where s2.book_id = x.book_id and s2.ord > (select ord from sections where id = x.section_id) order by s2.ord limit 1) end)
  from lesson_logs x where x.duty_id = p_duty order by x.on_date desc limit 1
$$;

-- ---------- Ders yönetimi ----------
create or replace function public.lesson_save(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_v uuid := my_vakif(); v_name text := btrim(coalesce(p->>'name', '')); v_days int[]; v_start time;
        v_groups uuid[]; v_new boolean := p_id is null; m record; v_rec uuid := nullif(p->>'recorder_id', '')::uuid; v_old_rec uuid;
begin
  if not is_baskan() then raise exception 'Dersleri yalnızca başkan düzenleyebilir.'; end if;
  if v_name = '' then raise exception 'Dersin adını yaz.'; end if;
  select array_agg(distinct x::int order by x::int) into v_days from jsonb_array_elements_text(coalesce(p->'weekdays', '[]'::jsonb)) x where x::int between 1 and 7;
  if coalesce(array_length(v_days, 1), 0) = 0 then raise exception 'En az bir gün seç.'; end if;
  v_start := hhmm(p->>'start');
  if v_start is null then raise exception 'Başlangıç saatini SS:DD biçiminde yaz.'; end if;
  if not duty_program_ok(p->'program') then raise exception 'Akış bilgisi geçersiz.'; end if;
  select array_agg(g.id) into v_groups from groups g where g.vakif_id = v_v and g.id::text in (select jsonb_array_elements_text(coalesce(p->'group_ids', '[]'::jsonb)));
  if v_rec is not null and not is_active_member(v_rec) then v_rec := null; end if;
  if v_new then
    insert into lessons(vakif_id, name, kind, weekdays, freq, start_time, place_address, place_detail, place_lat, place_lng, group_ids, program,
      rsvp, rsvp_deadline, recorder_id, note, created_by)
    values (v_v, v_name, coalesce(nullif(p->>'kind', ''), 'medrese'), v_days, coalesce(nullif(p->>'freq', ''), 'hafta'), v_start,
      nullif(btrim(coalesce(p->>'place_address', '')), ''), nullif(btrim(coalesce(p->>'place_detail', '')), ''),
      nullif(p->>'place_lat', '')::double precision, nullif(p->>'place_lng', '')::double precision, v_groups, p->'program',
      coalesce((p->>'rsvp')::boolean, true), hhmm(p->>'rsvp_deadline'), v_rec, nullif(btrim(coalesce(p->>'note', '')), ''), auth.uid())
    returning id into v_id;
  else
    select recorder_id into v_old_rec from lessons where id = p_id;
    update lessons set name = v_name, kind = coalesce(nullif(p->>'kind', ''), kind), weekdays = v_days, freq = coalesce(nullif(p->>'freq', ''), freq),
      start_time = v_start, place_address = nullif(btrim(coalesce(p->>'place_address', '')), ''), place_detail = nullif(btrim(coalesce(p->>'place_detail', '')), ''),
      place_lat = nullif(p->>'place_lat', '')::double precision, place_lng = nullif(p->>'place_lng', '')::double precision, group_ids = v_groups,
      program = coalesce(p->'program', program), rsvp = coalesce((p->>'rsvp')::boolean, rsvp), rsvp_deadline = hhmm(p->>'rsvp_deadline'),
      recorder_id = v_rec, note = nullif(btrim(coalesce(p->>'note', '')), '')
    where id = p_id and vakif_id = v_v and active returning id into v_id;
    if v_id is null then raise exception 'Ders bulunamadı.'; end if;
  end if;
  if coalesce((p->>'announce')::boolean, false) then
    for m in select pr.id from profiles pr join lessons l on l.id = v_id where lesson_member(l, pr.id) and pr.id <> auth.uid() loop
      perform duty_notify(m.id, v_v, case when v_new then 'Yeni ders: ' else 'Ders güncellendi: ' end || v_name,
        format('%s · %s. Ayrıntılar Program sekmesinde.', (select string_agg((array['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'])[d], ', ' order by d) from unnest(v_days) d), to_char(v_start, 'HH24:MI')));
    end loop;
  end if;
  if v_rec is not null and v_rec <> auth.uid() and v_rec is distinct from v_old_rec then
    perform duty_notify(v_rec, v_v, 'Ders sonu kaydı sende', format('“%s” dersi bitince nerede kaldığınızı ve kimlerin geldiğini sen gireceksin. Allah razı olsun.', v_name));
  end if;
  return v_id;
end $$;

create or replace function public.lesson_remove(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_baskan() then raise exception 'Dersleri yalnızca başkan kaldırabilir.'; end if;
  update lessons set active = false where id = p_id and vakif_id = my_vakif();
  update duties set lesson_id = null where lesson_id = p_id;
end $$;

create or replace function public.lesson_exception_save(p_lesson uuid, p_date date, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare l lessons%rowtype; v_kind text := p->>'kind'; m record; v_body text;
begin
  select * into l from lessons where id = p_lesson and active;
  if l.id is null or not lesson_can_manage(l) then raise exception 'Bu dersi yalnızca başkan ve ders sorumlusu değiştirebilir.'; end if;
  if p_date < tr_today() then raise exception 'Geçmiş tarih değiştirilemez.'; end if;
  if not lesson_on(l, p_date) then raise exception 'Bu tarihte bu ders yok.'; end if;
  if v_kind not in ('iptal', 'degisiklik', 'ozel') then raise exception 'Değişiklik türünü seç.'; end if;
  if v_kind <> 'iptal' and nullif(p->>'start', '') is not null and hhmm(p->>'start') is null then raise exception 'Saati SS:DD biçiminde yaz.'; end if;
  if v_kind = 'ozel' and not duty_program_ok(p->'program') then raise exception 'Akış bilgisi geçersiz.'; end if;
  insert into lesson_exceptions(lesson_id, vakif_id, on_date, kind, start_time, place_address, title, program, note, created_by)
  values (p_lesson, l.vakif_id, p_date, v_kind, hhmm(p->>'start'), nullif(btrim(coalesce(p->>'place_address', '')), ''),
          nullif(btrim(coalesce(p->>'title', '')), ''), case when v_kind = 'ozel' then p->'program' end, nullif(btrim(coalesce(p->>'note', '')), ''), auth.uid())
  on conflict (lesson_id, on_date) do update set kind = excluded.kind, start_time = excluded.start_time, place_address = excluded.place_address,
    title = excluded.title, program = excluded.program, note = excluded.note, created_by = excluded.created_by, created_at = now();
  v_body := case v_kind
    when 'iptal' then format('%s günü ders yapılmayacak.%s', tr_date(p_date), coalesce(' ' || nullif(btrim(coalesce(p->>'note', '')), ''), ''))
    when 'degisiklik' then format('%s günü ders %s%s.', tr_date(p_date), coalesce(to_char(hhmm(p->>'start'), 'HH24:MI') || '''da', 'aynı saatte'),
      coalesce(', ' || nullif(btrim(coalesce(p->>'place_address', '')), '') || ' adresinde', ''))
    else format('%s günü özel program: %s.', tr_date(p_date), coalesce(nullif(btrim(coalesce(p->>'title', '')), ''), l.name)) end;
  for m in select pr.id from profiles pr where lesson_member(l, pr.id) and pr.id <> auth.uid() loop
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (l.vakif_id, m.id, 'program', l.name || ' · değişiklik', v_body, '/ders/' || l.id || '/' || p_date);
  end loop;
end $$;

create or replace function public.lesson_exception_remove(p_lesson uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare l lessons%rowtype;
begin
  select * into l from lessons where id = p_lesson;
  if l.id is null or not lesson_can_manage(l) then raise exception 'Yetkin yok.'; end if;
  delete from lesson_exceptions where lesson_id = p_lesson and on_date = p_date;
end $$;

-- ---------- Ders sayfası ----------
create or replace function public.lesson_event(p_lesson uuid, p_date date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; l lessons%rowtype; e lesson_exceptions%rowtype; v_mgr boolean; v_start time; v_prog jsonb; v_log lesson_logs%rowtype;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  select * into l from lessons where id = p_lesson and vakif_id = me.vakif_id;
  if l.id is null then return null; end if;
  select * into e from lesson_exceptions where lesson_id = l.id and on_date = p_date;
  select * into v_log from lesson_logs where lesson_id = l.id and on_date = p_date;
  v_mgr := lesson_can_manage(l);
  v_start := coalesce(e.start_time, l.start_time);
  v_prog := case when e.kind = 'ozel' and e.program is not null then e.program else l.program end;
  return jsonb_build_object(
    'id', l.id, 'name', l.name, 'kind', l.kind, 'date', p_date, 'today', tr_today(), 'active', l.active, 'valid', lesson_on(l, p_date),
    'weekdays', l.weekdays, 'freq', l.freq, 'default_start', to_char(l.start_time, 'HH24:MI'),
    'start', to_char(v_start, 'HH24:MI'), 'end', to_char(prog_end(v_start, v_prog), 'HH24:MI'),
    'program', coalesce(v_prog->'items', '[]'::jsonb),
    'exception', case when e.id is not null then jsonb_build_object('kind', e.kind, 'title', e.title, 'note', e.note, 'start', to_char(e.start_time, 'HH24:MI'), 'place_address', e.place_address) end,
    'place', case when coalesce(e.place_address, l.place_address) is not null or l.place_lat is not null then jsonb_build_object(
      'address', coalesce(e.place_address, l.place_address), 'detail', case when e.place_address is null then l.place_detail end,
      'lat', case when e.place_address is null then l.place_lat end, 'lng', case when e.place_address is null then l.place_lng end) end,
    'rsvp_on', l.rsvp, 'rsvp_deadline', to_char(l.rsvp_deadline, 'HH24:MI'),
    'rsvp_closed', p_date < tr_today() or (p_date = tr_today() and l.rsvp_deadline is not null and (now() at time zone 'Europe/Istanbul')::time > l.rsvp_deadline),
    'is_member', lesson_member(l, me.id), 'can_manage', v_mgr, 'is_baskan', is_baskan(),
    'can_record', v_mgr and p_date <= tr_today(),
    'recorder', (select full_name from profiles where id = l.recorder_id),
    'reading', jsonb_build_object('text', reading_pos(l.cur_book_id, l.cur_section_id, l.cur_page), 'book_id', l.cur_book_id, 'section_id', l.cur_section_id, 'page', l.cur_page),
    'duties', (select coalesce(jsonb_agg(jsonb_build_object('duty', d.name, 'names', (select string_agg(p.full_name, ', ' order by p.full_name) from duty_slots s join profiles p on p.id = s.user_id where s.duty_id = d.id and s.on_date = p_date))), '[]'::jsonb)
               from duties d where d.lesson_id = l.id and d.active),
    'rsvp', jsonb_build_object(
      'mine', (select jsonb_build_object('status', status, 'guests', guests) from lesson_rsvps where lesson_id = l.id and on_date = p_date and user_id = me.id),
      'coming', (select count(*) from lesson_rsvps where lesson_id = l.id and on_date = p_date and status = 'geliyor'),
      'guests', (select coalesce(sum(guests), 0) from lesson_rsvps where lesson_id = l.id and on_date = p_date and status = 'geliyor'),
      'not_coming', (select count(*) from lesson_rsvps where lesson_id = l.id and on_date = p_date and status = 'gelmiyor'),
      'list', case when v_mgr then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'status', r.status, 'guests', r.guests) order by r.status, p.full_name), '[]'::jsonb)
               from lesson_rsvps r join profiles p on p.id = r.user_id where r.lesson_id = l.id and r.on_date = p_date) end),
    'members', case when v_mgr then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name), '[]'::jsonb) from profiles p where lesson_member(l, p.id)) end,
    'log', case when v_log.id is not null then jsonb_build_object('book_id', v_log.book_id, 'section_id', v_log.section_id, 'page', v_log.page, 'finished', v_log.finished,
      'pages', v_log.pages, 'attendees', to_jsonb(v_log.attendees), 'guests', v_log.guests, 'note', v_log.note, 'text', reading_pos(v_log.book_id, v_log.section_id, v_log.page)) end
  );
end $$;

create or replace function public.lesson_rsvp(p_lesson uuid, p_date date, p_status text, p_guests int) returns void
language plpgsql security definer set search_path = public as $$
declare l lessons%rowtype; e lesson_exceptions%rowtype;
begin
  select * into l from lessons where id = p_lesson and vakif_id = my_vakif() and active;
  if l.id is null or not l.rsvp then raise exception 'Bu derste katılım bildirimi yok.'; end if;
  if not lesson_member(l, auth.uid()) then raise exception 'Bu ders senin grubuna ait değil.'; end if;
  if not lesson_on(l, p_date) then raise exception 'Bu tarihte ders yok.'; end if;
  select * into e from lesson_exceptions where lesson_id = l.id and on_date = p_date;
  if e.kind = 'iptal' then raise exception 'Bu tarihte ders yapılmayacak.'; end if;
  if p_date < tr_today() or (p_date = tr_today() and l.rsvp_deadline is not null and (now() at time zone 'Europe/Istanbul')::time > l.rsvp_deadline) then
    raise exception 'Katılım bildirme saati geçti; değişiklik için ders sorumlusuna haber ver.'; end if;
  if p_status not in ('geliyor', 'gelmiyor') then raise exception 'Geçersiz seçim.'; end if;
  insert into lesson_rsvps(lesson_id, on_date, user_id, vakif_id, status, guests)
  values (l.id, p_date, auth.uid(), l.vakif_id, p_status, case when p_status = 'geliyor' then greatest(0, least(coalesce(p_guests, 0), 10)) else 0 end)
  on conflict (lesson_id, on_date, user_id) do update set status = excluded.status, guests = excluded.guests, updated_at = now();
end $$;

-- ---------- Ders sonu kaydı (ders ya da ev dersi) ----------
create or replace function public.lesson_log_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_lesson uuid := nullif(p->>'lesson_id', '')::uuid; v_slot uuid := nullif(p->>'slot_id', '')::uuid; v_date date;
        l lessons%rowtype; s duty_slots%rowtype; v_v uuid := my_vakif(); v_ok boolean := false; v_id uuid; v_old uuid[]; v_att uuid[];
        v_book uuid := nullif(p->>'book_id', '')::uuid; v_sec uuid := nullif(p->>'section_id', '')::uuid; v_pages int := nullif(p->>'pages', '')::int;
        v_label text; u uuid; n int := 0;
begin
  if v_lesson is not null then
    select * into l from lessons where id = v_lesson and vakif_id = v_v;
    v_date := (p->>'date')::date;
    v_ok := l.id is not null and lesson_can_manage(l) and lesson_on(l, v_date);
    v_label := l.name;
  elsif v_slot is not null then
    select * into s from duty_slots where id = v_slot and vakif_id = v_v;
    v_date := s.on_date;
    v_ok := s.id is not null and (s.user_id = auth.uid() or manages_duty(s.duty_id));
    select name into v_label from duties where id = s.duty_id;
  end if;
  if not coalesce(v_ok, false) then raise exception 'Ders kaydını yalnızca ders sorumlusu, ev sahibi ya da başkan girebilir.'; end if;
  if v_date > tr_today() then raise exception 'Ders yapılmadan kayıt girilemez.'; end if;
  if v_date < tr_today() - 14 then raise exception 'En fazla iki hafta öncesinin kaydı girilebilir.'; end if;
  if v_book is not null and not exists(select 1 from books where id = v_book and vakif_id = v_v) then raise exception 'Kitap bulunamadı.'; end if;
  if v_sec is not null and not exists(select 1 from sections where id = v_sec and book_id = v_book) then raise exception 'Bölüm bu kitaba ait değil.'; end if;
  select array_agg(distinct x::uuid) into v_att from jsonb_array_elements_text(coalesce(p->'attendees', '[]'::jsonb)) x
    where exists(select 1 from profiles where id = x::uuid and vakif_id = v_v and status = 'active');
  v_att := coalesce(v_att, '{}');

  select id, attendees into v_id, v_old from lesson_logs where (v_lesson is not null and lesson_id = v_lesson and on_date = v_date) or (v_slot is not null and duty_slot_id = v_slot);
  if v_id is null then
    insert into lesson_logs(vakif_id, lesson_id, duty_slot_id, duty_id, on_date, book_id, section_id, page, finished, pages, attendees, guests, note, recorded_by)
    values (v_v, v_lesson, v_slot, s.duty_id, v_date, v_book, v_sec, nullif(p->>'page', '')::int, coalesce((p->>'finished')::boolean, false), v_pages,
            v_att, greatest(0, coalesce(nullif(p->>'guests', '')::int, 0)), nullif(btrim(coalesce(p->>'note', '')), ''), auth.uid())
    returning id into v_id;
  else
    update lesson_logs set book_id = v_book, section_id = v_sec, page = nullif(p->>'page', '')::int, finished = coalesce((p->>'finished')::boolean, false),
      pages = v_pages, attendees = v_att, guests = greatest(0, coalesce(nullif(p->>'guests', '')::int, 0)), note = nullif(btrim(coalesce(p->>'note', '')), ''), recorded_by = auth.uid()
    where id = v_id;
    -- Listeden çıkarılanların (ya da sayfa sayısı silindiyse herkesin) "Derste" kaydı silinir
    delete from reading_logs where id in (select md5(v_id::text || o::text)::uuid from unnest(coalesce(v_old, '{}')) o where v_pages is null or not (o = any(v_att)));
  end if;

  if v_pages is not null then
    foreach u in array v_att loop
      insert into reading_logs(id, vakif_id, user_id, read_on, pages, kind, content, book_id, section_id)
      values (md5(v_id::text || u::text)::uuid, v_v, u, v_date, v_pages, 'derste', 'risale', v_book, v_sec)
      on conflict (id) do update set pages = excluded.pages, book_id = excluded.book_id, section_id = excluded.section_id, read_on = excluded.read_on;
      n := n + 1;
    end loop;
  end if;
  if v_lesson is not null and v_book is not null then
    update lessons set cur_book_id = v_book, cur_section_id = case when coalesce((p->>'finished')::boolean, false)
        then coalesce((select s2.id from sections s2 where s2.book_id = v_book and s2.ord > (select ord from sections where id = v_sec) order by s2.ord limit 1), v_sec) else v_sec end,
      cur_page = case when coalesce((p->>'finished')::boolean, false) then null else nullif(p->>'page', '')::int end where id = v_lesson and on_date_ok(v_lesson, v_date);
  end if;
  return jsonb_build_object('id', v_id, 'logged', n);
end $$;

-- Sadece en son tarihli kayıt dersin "kaldığımız yer"ini günceller
create or replace function public.on_date_ok(p_lesson uuid, p_date date) returns boolean language sql stable security definer set search_path = public as $$
  select not exists(select 1 from lesson_logs where lesson_id = p_lesson and on_date > p_date)
$$;

-- ---------- Ev dersi ekleri ----------
-- Dersi yapamıyorum: sıradaki kardeşe devir isteği ya da dershanede yapılması
create or replace function public.duty_host_cancel(p_slot uuid, p_reason text, p_mode text) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; d duties%rowtype; v_next duty_slots%rowtype; v_host text; v_addr text; m record; v_body text;
begin
  select * into s from duty_slots where id = p_slot and user_id = auth.uid();
  if s.id is null then raise exception 'Bu ders senin evinde değil.'; end if;
  if s.on_date < tr_today() then raise exception 'Geçmiş ders değiştirilemez.'; end if;
  select * into d from duties where id = s.duty_id;
  select full_name into v_host from profiles where id = s.user_id;
  if p_mode = 'sira' then
    select * into v_next from duty_slots where duty_id = s.duty_id and on_date > s.on_date and user_id <> s.user_id order by on_date limit 1;
    if v_next.id is null then raise exception 'Sırada başka kardeş yok; "Dershanede yapılsın" seçeneğini kullan.'; end if;
    update duty_slots set status = 'degisim', swap_to = v_next.user_id, swap_note = left(coalesce(p_reason, ''), 200) where id = s.id;
    perform duty_notify(v_next.user_id, s.vakif_id, 'Acil: ev dersi devri', format('%s, %s ev dersini yapamıyor (%s). Dersin bu kez sende yapılması isteniyor; sorumlu onaylayınca tarihleriniz yer değiştirir.', v_host, tr_date(s.on_date), coalesce(nullif(p_reason, ''), 'mazeret')));
    v_body := format('%s, %s ev dersini yapamıyor (%s). Sıradaki kardeşe devir istendi; onayını bekliyor.', v_host, tr_date(s.on_date), coalesce(nullif(p_reason, ''), 'mazeret'));
  elsif p_mode = 'dershane' then
    select place_address into v_addr from lessons where vakif_id = s.vakif_id and active and place_address is not null order by created_at limit 1;
    update duty_slots set place_address = coalesce(v_addr, 'Dershane'), place_detail = 'Ders bu kez dershanede', place_lat = null, place_lng = null where id = s.id;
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

-- Cevap vermeyenlere hatırlat (ev sahibi ya da sorumlu)
create or replace function public.duty_remind_rsvp(p_slot uuid) returns int
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; d duties%rowtype; n int; v_host text;
begin
  select * into s from duty_slots where id = p_slot and vakif_id = my_vakif();
  if s.id is null or not (s.user_id = auth.uid() or manages_duty(s.duty_id)) then raise exception 'Yetkin yok.'; end if;
  select * into d from duties where id = s.duty_id;
  select full_name into v_host from profiles where id = s.user_id;
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select s.vakif_id, p.id, 'vazife', d.name || ': katılımını bildir', format('%s %s · %s kardeşimizin evinde. Gelip gelmeyeceğini ve yanında kaç kişi olacağını bildirir misin?', tr_date(s.on_date), coalesce(slot_start(s, d), ''), v_host), '/ev/' || s.id
  from profiles p where p.vakif_id = s.vakif_id and p.status = 'active' and p.id <> s.user_id
    and not exists(select 1 from duty_rsvps r where r.slot_id = s.id and r.user_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;

-- Vazife: yaptım / teşekkür
create or replace function public.duty_done(p_slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; v_name text; v_me text; m record;
begin
  select * into s from duty_slots where id = p_slot and user_id = auth.uid();
  if s.id is null then raise exception 'Bu vazife sana ait değil.'; end if;
  if s.on_date < tr_today() - 14 then raise exception 'Çok eski bir vazife.'; end if;
  if s.on_date > tr_today() then raise exception 'Vazife günü gelmeden tamamlandı denemez.'; end if;
  update duty_slots set status = 'tamam', done_at = now(), swap_to = null, swap_note = null where id = p_slot;
  select name into v_name from duties where id = s.duty_id;
  select full_name into v_me from profiles where id = auth.uid();
  for m in select user_id from duty_managers where duty_id = s.duty_id and user_id <> auth.uid() loop
    perform duty_notify(m.user_id, s.vakif_id, 'Vazife tamamlandı', format('%s, %s · %s vazifesini tamamladı.', v_me, v_name, tr_date(s.on_date)));
  end loop;
end $$;

create or replace function public.duty_thank(p_slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype; v_name text; v_me text;
begin
  select * into s from duty_slots where id = p_slot and vakif_id = my_vakif();
  if s.id is null or not manages_duty(s.duty_id) then raise exception 'Yetkin yok.'; end if;
  if s.thanked_at is not null then raise exception 'Zaten teşekkür edildi.'; end if;
  select name into v_name from duties where id = s.duty_id;
  select full_name into v_me from profiles where id = auth.uid();
  update duty_slots set thanked_at = now() where id = p_slot;
  insert into inbox(vakif_id, user_id, kind, title, body) values (s.vakif_id, s.user_id, 'tesekkur', 'Teşekkür ve tebrik',
    format('%s: Allah razı olsun kardeşim. · %s', v_me, v_name));
end $$;

-- ---------- Program akışı (talebe "Önümüzdeki günler" ve ana sayfa "Senin için bu hafta") ----------
create or replace function public.program_feed(p_days int default 21) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; v_today date := tr_today(); v_to date; v_items jsonb := '[]'::jsonb;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  v_to := v_today + greatest(1, least(coalesce(p_days, 21), 60));

  -- Dersler
  select v_items || coalesce(jsonb_agg(x order by x->>'date', x->>'time'), '[]'::jsonb) into v_items from (
    select jsonb_build_object('date', d::date, 'time', to_char(coalesce(e.start_time, l.start_time), 'HH24:MI'), 'kind', 'ders',
      'title', case when e.kind = 'ozel' then coalesce(e.title, l.name) else l.name end,
      'sub', case when e.kind = 'iptal' then 'Bu tarihte ders yok' || coalesce(' · ' || e.note, '')
                  else concat_ws(' · ', coalesce(e.place_address, l.place_address),
                    (select string_agg(dd.name || ' sende', ', ') from duties dd join duty_slots ss on ss.duty_id = dd.id where dd.lesson_id = l.id and ss.on_date = d::date and ss.user_id = me.id),
                    reading_pos(l.cur_book_id, l.cur_section_id, null)) end,
      'tag', case when e.kind = 'iptal' then 'Ders yok' when e.kind = 'ozel' then 'Özel'
                  when (select status from lesson_rsvps r where r.lesson_id = l.id and r.on_date = d::date and r.user_id = me.id) = 'geliyor' then 'Katılıyorsun'
                  when exists(select 1 from duties dd join duty_slots ss on ss.duty_id = dd.id where dd.lesson_id = l.id and ss.on_date = d::date and ss.user_id = me.id) then 'Nöbet'
                  else '' end,
      'tone', case when e.kind = 'iptal' then 'none' when e.kind = 'ozel' then 'gold' when exists(select 1 from duties dd join duty_slots ss on ss.duty_id = dd.id where dd.lesson_id = l.id and ss.on_date = d::date and ss.user_id = me.id) then 'gold' else 'ok' end,
      'href', '/ders/' || l.id || '/' || d::date, 'mine', true, 'cancelled', e.kind = 'iptal') x
    from lessons l cross join generate_series(v_today, v_to, interval '1 day') d
    left join lesson_exceptions e on e.lesson_id = l.id and e.on_date = d::date
    where l.vakif_id = me.vakif_id and l.active and lesson_on(l, d::date) and lesson_member(l, me.id)) t;

  -- Ev dersi ve katılım istenen vazifeler (herkes görür)
  select v_items || coalesce(jsonb_agg(x), '[]'::jsonb) into v_items from (
    select jsonb_build_object('date', s.on_date, 'time', slot_start(s, d), 'kind', 'ders', 'title', d.name,
      'sub', case when s.user_id = me.id then 'Senin evinde' else 'Ev sahibi: ' || hp.full_name end
             || coalesce(' · ' || (duty_reading(d.id)->>'text'), ''),
      'tag', case when s.user_id = me.id then 'Ev sahibi' when r.status = 'geliyor' then 'Katılıyorsun' when r.status = 'gelmiyor' then 'Gelemiyorsun' else 'Bildir' end,
      'tone', case when s.user_id = me.id then 'gold' when r.status = 'geliyor' then 'ok' when r.status = 'gelmiyor' then 'none' else 'gold' end,
      'href', '/ev/' || s.id, 'mine', true) x
    from duty_slots s join duties d on d.id = s.duty_id and d.active and (d.has_place or d.has_rsvp)
    join profiles hp on hp.id = s.user_id
    left join duty_rsvps r on r.slot_id = s.id and r.user_id = me.id
    where s.vakif_id = me.vakif_id and s.on_date between v_today and v_to) t;

  -- Benim vazifelerim
  select v_items || coalesce(jsonb_agg(x), '[]'::jsonb) into v_items from (
    select jsonb_build_object('date', s.on_date, 'time', case when d.lesson_id is not null then (select to_char(start_time, 'HH24:MI') from lessons where id = d.lesson_id) else 'Gün içi' end,
      'kind', case when d.lesson_id is not null or d.name ilike '%nöbet%' then 'nobet' else 'vazife' end, 'title', d.name,
      'sub', concat_ws(' · ', 'Vazife', (select 'birlikte: ' || string_agg(p.full_name, ', ') from duty_slots o join profiles p on p.id = o.user_id where o.duty_id = s.duty_id and o.on_date = s.on_date and o.user_id <> me.id),
             case when s.status = 'degisim' then 'değişim istedin' end),
      'tag', case s.status when 'kabul' then 'Kabul' when 'degisim' then 'Değişim' when 'tamam' then 'Yapıldı' else 'Yeni' end,
      'tone', case s.status when 'kabul' then 'blue' when 'tamam' then 'ok' when 'degisim' then 'none' else 'gold' end,
      'href', '/vazife', 'mine', true) x
    from duty_slots s join duties d on d.id = s.duty_id and d.active and not d.has_place and not d.has_rsvp
    where s.user_id = me.id and s.on_date between v_today and v_to) t;

  return jsonb_build_object('today', v_today, 'items',
    (select coalesce(jsonb_agg(i order by i->>'date', case when i->>'time' ~ '^\d' then i->>'time' else '99' end), '[]'::jsonb) from jsonb_array_elements(v_items) i),
    'counts', jsonb_build_object(
      'duties_pending', (select count(*) from duty_slots s join duties d on d.id = s.duty_id and d.active where s.user_id = me.id and s.status in ('atandi', 'degisim') and s.on_date >= v_today),
      'lessons', (select count(*) from lessons l where l.vakif_id = me.vakif_id and l.active)));
end $$;

-- Yönetici program özeti (Program yönetimi ekranı)
create or replace function public.program_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_v uuid := my_vakif(); v_today date := tr_today();
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  return jsonb_build_object('today', v_today,
    'lessons', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'kind', l.kind, 'weekdays', l.weekdays, 'freq', l.freq,
        'start', to_char(l.start_time, 'HH24:MI'), 'end', to_char(prog_end(l.start_time, l.program), 'HH24:MI'), 'place_address', l.place_address, 'place_detail', l.place_detail,
        'place_lat', l.place_lat, 'place_lng', l.place_lng, 'group_ids', to_jsonb(l.group_ids), 'program', l.program, 'rsvp', l.rsvp,
        'rsvp_deadline', to_char(l.rsvp_deadline, 'HH24:MI'), 'recorder_id', l.recorder_id, 'recorder', (select full_name from profiles where id = l.recorder_id), 'note', l.note,
        'duties', (select coalesce(jsonb_agg(d.name), '[]'::jsonb) from duties d where d.lesson_id = l.id and d.active),
        'next', (select min(g::date) from generate_series(v_today, v_today + 62, interval '1 day') g where lesson_on(l, g::date)
                   and not exists(select 1 from lesson_exceptions e where e.lesson_id = l.id and e.on_date = g::date and e.kind = 'iptal'))
      ) order by l.created_at), '[]'::jsonb) from lessons l where l.vakif_id = v_v and l.active),
    'exceptions', (select coalesce(jsonb_agg(jsonb_build_object('lesson_id', e.lesson_id, 'lesson', l.name, 'date', e.on_date, 'kind', e.kind, 'title', e.title, 'note', e.note,
        'start', to_char(e.start_time, 'HH24:MI'), 'place_address', e.place_address, 'program', e.program) order by e.on_date), '[]'::jsonb)
      from lesson_exceptions e join lessons l on l.id = e.lesson_id and l.active where e.vakif_id = v_v and e.on_date >= v_today),
    'home', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'program', d.program, 'rsvp_deadline', to_char(d.rsvp_deadline, 'HH24:MI'),
        'next', (select jsonb_build_object('id', s.id, 'date', s.on_date, 'host', p.full_name) from duty_slots s join profiles p on p.id = s.user_id where s.duty_id = d.id and s.on_date >= v_today order by s.on_date limit 1),
        'hosts', (select count(distinct user_id) from duty_slots where duty_id = d.id and on_date >= v_today - 90))), '[]'::jsonb)
      from duties d where d.vakif_id = v_v and d.active and (d.has_place or d.has_rsvp)),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from groups where vakif_id = v_v),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', full_name) order by full_name), '[]'::jsonb) from profiles where vakif_id = v_v and status = 'active'),
    'duties', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'lesson_id', lesson_id) order by created_at), '[]'::jsonb) from duties where vakif_id = v_v and active and not has_place and not has_rsvp)
  );
end $$;

-- Vazifeyi derse bağla (başkan)
create or replace function public.duty_link_lesson(p_duty uuid, p_lesson uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  update duties set lesson_id = (select id from lessons where id = p_lesson and vakif_id = my_vakif() and active) where id = p_duty and vakif_id = my_vakif();
end $$;

-- Ev dersi ayarı: katılım son saati
create or replace function public.duty_set_deadline(p_duty uuid, p_deadline text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not manages_duty(p_duty) then raise exception 'Yetki yok'; end if;
  if nullif(btrim(coalesce(p_deadline, '')), '') is not null and hhmm(btrim(p_deadline)) is null then raise exception 'Saati SS:DD biçiminde yaz.'; end if;
  update duties set rsvp_deadline = hhmm(btrim(coalesce(p_deadline, ''))) where id = p_duty;
end $$;

-- ---------- Mevcut fonksiyonlara eklemeler ----------
do $$
declare f text;
begin
  -- Ev dersi katılımına son saat
  f := pg_get_functiondef('public.duty_rsvp(uuid, text, int)'::regprocedure);
  if position('if p_status not in (''geliyor'', ''gelmiyor'') then' in f) = 0 then raise exception 'rsvp metni yok'; end if;
  f := replace(f, 'if p_status not in (''geliyor'', ''gelmiyor'') then',
    'if s.on_date = tr_today() and d.rsvp_deadline is not null and (now() at time zone ''Europe/Istanbul'')::time > d.rsvp_deadline then raise exception ''Katılım bildirme saati geçti; ev sahibine haber ver.''; end if;
  if p_status not in (''geliyor'', ''gelmiyor'') then');
  execute f;

  -- Ev dersi sayfasına: telefon (izinliyse), ev sırası, okunacak bölüm, ders sonu kaydı, son saat
  f := pg_get_functiondef('public.duty_event(uuid)'::regprocedure);
  if position('''host_phone'', case when v_mgr then' in f) = 0 or position('''announced_at'', s.announced_at,' in f) = 0 then raise exception 'event metni yok'; end if;
  f := replace(f, '''host_phone'', case when v_mgr then', '''host_phone'', case when v_mgr or s.show_phone then');
  f := replace(f, '''announced_at'', s.announced_at,', '''announced_at'', s.announced_at, ''show_phone'', s.show_phone,
    ''rsvp_deadline'', to_char(d.rsvp_deadline, ''HH24:MI''),
    ''rsvp_closed'', s.on_date < tr_today() or (s.on_date = tr_today() and d.rsvp_deadline is not null and (now() at time zone ''Europe/Istanbul'')::time > d.rsvp_deadline),
    ''reading'', duty_reading(d.id),
    ''queue'', (select coalesce(jsonb_agg(jsonb_build_object(''id'', q.id, ''date'', q.on_date, ''name'', qp.full_name, ''mine'', q.user_id = me.id, ''status'', q.status) order by q.on_date), ''[]''::jsonb)
               from (select * from duty_slots where duty_id = d.id and on_date >= tr_today() order by on_date limit 8) q join profiles qp on qp.id = q.user_id),
    ''can_record'', (v_host or v_mgr) and s.on_date <= tr_today() and s.on_date >= tr_today() - 14,
    ''log'', (select jsonb_build_object(''book_id'', x.book_id, ''section_id'', x.section_id, ''page'', x.page, ''finished'', x.finished, ''pages'', x.pages, ''attendees'', to_jsonb(x.attendees), ''guests'', x.guests, ''note'', x.note, ''text'', reading_pos(x.book_id, x.section_id, x.page)) from lesson_logs x where x.duty_slot_id = s.id),
    ''attendee_ids'', case when v_host or v_mgr then (select coalesce(jsonb_agg(r.user_id), ''[]''::jsonb) from duty_rsvps r where r.slot_id = s.id and r.status = ''geliyor'') end,
    ''member_list'', case when v_host or v_mgr then (select coalesce(jsonb_agg(jsonb_build_object(''id'', p.id, ''name'', p.full_name) order by p.full_name), ''[]''::jsonb) from profiles p where p.vakif_id = me.vakif_id and p.status = ''active'') end,');
  execute f;

  -- Yer bilgisine "telefonum görünsün"
  f := pg_get_functiondef('public.duty_set_place(uuid, text, text, double precision, double precision)'::regprocedure);
  if position('place_lat = p_lat, place_lng = p_lng where id = p_slot;' in f) = 0 then raise exception 'place metni yok'; end if;
  drop function public.duty_set_place(uuid, text, text, double precision, double precision);
  execute replace(replace(f, 'p_lat double precision, p_lng double precision)', 'p_lat double precision, p_lng double precision, p_show_phone boolean DEFAULT NULL)'),
    'place_lat = p_lat, place_lng = p_lng where id = p_slot;', 'place_lat = p_lat, place_lng = p_lng, show_phone = coalesce(p_show_phone, show_phone) where id = p_slot;');

  -- Ev dersinde sıradaki kardeşe devir onaylanınca tarihler yer değiştirir
  f := pg_get_functiondef('public.duty_decide_swap(uuid, boolean, uuid)'::regprocedure);
  if position('declare s duty_slots%rowtype; v_new uuid;' in f) = 0 or position('select full_name into v_new_name from profiles where id = v_new;' in f) = 0 then raise exception 'swap metni yok'; end if;
  f := replace(f, 'declare s duty_slots%rowtype; v_new uuid;', 'declare s duty_slots%rowtype; v_new uuid; v_back duty_slots%rowtype;');
  f := replace(f, 'select full_name into v_new_name from profiles where id = v_new;', 'select full_name into v_new_name from profiles where id = v_new;
  delete from duty_rsvps where slot_id = s.id and user_id = v_new;
  if (select has_place from duties where id = s.duty_id) then
    select * into v_back from duty_slots where duty_id = s.duty_id and user_id = v_new and on_date > s.on_date and on_date >= tr_today() order by on_date limit 1;
    if v_back.id is not null and not exists(select 1 from duty_slots where duty_id = s.duty_id and user_id = s.user_id and on_date = v_back.on_date) then
      update duty_slots set user_id = s.user_id, status = ''atandi'', swap_to = null, swap_note = null, place_address = null, place_detail = null, place_lat = null, place_lng = null, announced_at = null where id = v_back.id;
      delete from duty_rsvps where slot_id = v_back.id and user_id = s.user_id;
      perform duty_notify(s.user_id, s.vakif_id, ''Yeni tarihin'', format(''%s için sıra sende: %s. Tarihleriniz %s ile yer değiştirdi.'', v_name, tr_date(v_back.on_date), v_new_name));
    end if;
  end if;');
  execute f;

  -- Panelde hâl-hatır için telefon
  f := pg_get_functiondef('public.admin_overview(date, uuid)'::regprocedure);
  if position('''role'', m.role,' in f) = 0 then raise exception 'overview metni yok'; end if;
  execute replace(f, '''role'', m.role,', '''role'', m.role, ''phone'', (select phone from profiles where id = m.id),');

  -- Vazifelerim: tamamlananlar da görünsün (son 30 gün), bekleyen geçmiş vazifeler de
  f := pg_get_functiondef('public.duty_overview(date, int)'::regprocedure);
  if position('where s.user_id = me.id and s.on_date >= tr_today() order by s.on_date limit 12) t)' in f) = 0 then raise exception 'mine metni yok'; end if;
  f := replace(f, 'where s.user_id = me.id and s.on_date >= tr_today() order by s.on_date limit 12) t)',
    'where s.user_id = me.id and (s.on_date >= tr_today() or (s.on_date >= tr_today() - 30 and s.status = ''tamam'') or (s.on_date >= tr_today() - 7 and s.status <> ''tamam'')) order by s.on_date limit 20) t)');
  f := replace(f, '''swap_to_name'', q.full_name, ''swap_note'', s.swap_note, ''ask_reading'', d.ask_reading,',
    '''swap_to_name'', q.full_name, ''swap_note'', s.swap_note, ''done_at'', s.done_at, ''thanked'', s.thanked_at is not null, ''note'', d.note, ''ask_reading'', d.ask_reading,');
  f := replace(f, '''status'', s.status, ''swap_to'', s.swap_to, ''swap_to_name'', q.full_name, ''swap_note'', s.swap_note, ''mine'', s.user_id = me.id,',
    '''status'', s.status, ''swap_to'', s.swap_to, ''swap_to_name'', q.full_name, ''swap_note'', s.swap_note, ''mine'', s.user_id = me.id, ''thanked'', s.thanked_at is not null,');
  execute f;

  -- Ana sayfa özetinde "tamam" vazifeler sıradaki vazife sayılmasın
  f := pg_get_functiondef('public.my_summary(date)'::regprocedure);
  if position('where s.user_id = me.id and s.on_date between v_today and v_today + 14 order by s.on_date limit 1;' in f) = 0 then raise exception 'özet metni yok'; end if;
  execute replace(f, 'where s.user_id = me.id and s.on_date between v_today and v_today + 14 order by s.on_date limit 1;',
    'where s.user_id = me.id and s.status <> ''tamam'' and s.on_date between v_today and v_today + 14 order by s.on_date limit 1;');
end $$;

-- Ders hatırlatması: yarın derse geleceğini bildirenlere
create or replace function public.lesson_remind_tomorrow() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select l.vakif_id, r.user_id, 'program', 'Yarın: ' || l.name,
    format('%s %s%s.', tr_date(r.on_date), to_char(coalesce(e.start_time, l.start_time), 'HH24:MI'), coalesce(' · ' || coalesce(e.place_address, l.place_address), '')),
    '/ders/' || l.id || '/' || r.on_date
  from lesson_rsvps r join lessons l on l.id = r.lesson_id and l.active
  left join lesson_exceptions e on e.lesson_id = l.id and e.on_date = r.on_date
  where r.on_date = tr_today() + 1 and r.status = 'geliyor' and coalesce(e.kind, '') <> 'iptal';
  get diagnostics n = row_count;
  return n;
end $$;
select cron.schedule('nur-takip-ders-hatirlat', '5 15 * * *', $$select public.lesson_remind_tomorrow()$$);

-- Ayrılan kişinin ders katılımları da silinir
create or replace function public.duty_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'active' and (new.status <> 'active' or new.vakif_id is distinct from old.vakif_id) then
    delete from duty_rsvps where user_id = old.id and slot_id in (select id from duty_slots where on_date >= tr_today());
    delete from lesson_rsvps where user_id = old.id and on_date >= tr_today();
    delete from duty_slots where user_id = old.id and on_date >= tr_today();
    delete from duty_managers where user_id = old.id;
    update lessons set recorder_id = null where recorder_id = old.id;
  end if;
  return new;
end $$;

-- ---------- Yetkiler ----------
revoke execute on function public.lesson_on(lessons, date), public.lesson_member(lessons, uuid), public.lesson_can_manage(lessons), public.prog_end(time, jsonb),
  public.reading_pos(uuid, uuid, int), public.duty_reading(uuid), public.on_date_ok(uuid, date), public.lesson_remind_tomorrow(), public.duty_cleanup() from public, anon, authenticated;
revoke execute on function public.lesson_save(uuid, jsonb), public.lesson_remove(uuid), public.lesson_exception_save(uuid, date, jsonb), public.lesson_exception_remove(uuid, date),
  public.lesson_event(uuid, date), public.lesson_rsvp(uuid, date, text, int), public.lesson_log_save(jsonb), public.duty_host_cancel(uuid, text, text),
  public.duty_remind_rsvp(uuid), public.duty_done(uuid), public.duty_thank(uuid), public.program_feed(int), public.program_admin(), public.duty_link_lesson(uuid, uuid),
  public.duty_set_deadline(uuid, text), public.duty_set_place(uuid, text, text, double precision, double precision, boolean) from public, anon;
grant execute on function public.lesson_save(uuid, jsonb), public.lesson_remove(uuid), public.lesson_exception_save(uuid, date, jsonb), public.lesson_exception_remove(uuid, date),
  public.lesson_event(uuid, date), public.lesson_rsvp(uuid, date, text, int), public.lesson_log_save(jsonb), public.duty_host_cancel(uuid, text, text),
  public.duty_remind_rsvp(uuid), public.duty_done(uuid), public.duty_thank(uuid), public.program_feed(int), public.program_admin(), public.duty_link_lesson(uuid, uuid),
  public.duty_set_deadline(uuid, text), public.duty_set_place(uuid, text, text, double precision, double precision, boolean) to authenticated;

-- Sonradan uygulanan küçük yamalar (Supabase migration olarak):
-- asama3_ders_gecmis_tarihler: lesson_event'e 'recent' (son 14 günün ders tarihleri, kayıt girildi mi) ve 'next'; can_record 14 günle sınırlı.
-- asama3_program_admin_tarihler: program_admin derslerine 'duty_ids' ve 'upcoming' (sonraki 10 ders tarihi).
