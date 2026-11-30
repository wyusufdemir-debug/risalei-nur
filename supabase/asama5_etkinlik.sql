-- Aşama 5 · Etkinlikler (kamp, gezi, şehir içi program) ve anketler.
-- Kontenjan dolunca yedek liste; vazgeçen olunca sıradaki otomatik alınır. Ödeme durumu ve özel durum notlarını yalnızca başkan görür.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  kind text not null default 'kamp' check (kind in ('kamp', 'gezi', 'sehir', 'diger')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  start_date date not null,
  end_date date not null,
  place_address text check (place_address is null or char_length(place_address) <= 200),
  place_detail text check (place_detail is null or char_length(place_detail) <= 160),
  place_lat double precision, place_lng double precision,
  group_ids uuid[],
  capacity int check (capacity is null or capacity between 1 and 2000),
  deadline date,
  fee text check (fee is null or char_length(fee) <= 120),
  pay_info text check (pay_info is null or char_length(pay_info) <= 300),
  cars boolean not null default false,
  depart text check (depart is null or char_length(depart) <= 120),
  parent_ok boolean not null default false,
  ask_health boolean not null default false,
  goal_title text check (goal_title is null or char_length(goal_title) <= 120),
  goal_pages int check (goal_pages is null or goal_pages between 1 and 100000),
  program jsonb,
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'taslak' check (status in ('taslak', 'acik', 'iptal')),
  poll_id uuid,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date <= start_date + 30)
);
create index events_vakif_idx on public.events(vakif_id, start_date);

create table public.event_regs (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  status text not null check (status in ('kayitli', 'yedek', 'belki', 'gelmiyor')),
  guests int not null default 0 check (guests between 0 and 10),
  transport text check (transport in ('kendim', 'aracim', 'lazim')),
  seats int not null default 0 check (seats between 0 and 8),
  driver_id uuid references public.profiles(id) on delete set null,
  health text check (health is null or char_length(health) <= 300),
  emergency text check (emergency is null or char_length(emergency) <= 120),
  paid text not null default 'bekliyor' check (paid in ('bekliyor', 'odedi', 'vakif')),
  parent_ok boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.event_feedback (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  r_akis int check (r_akis between 1 and 5), r_ders int check (r_ders between 1 and 5), r_konak int check (r_konak between 1 and 5),
  note text check (note is null or char_length(note) <= 400),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  group_ids uuid[],
  deadline date not null,
  questions jsonb not null,
  allow_text boolean not null default true,
  status text not null default 'acik' check (status in ('acik', 'kapandi')),
  event_id uuid references public.events(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.events add constraint events_poll_fk foreign key (poll_id) references public.polls(id) on delete set null;

create table public.poll_votes (
  poll_id uuid not null references public.polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  answers jsonb not null,
  text text check (text is null or char_length(text) <= 300),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

alter table public.events enable row level security;
alter table public.event_regs enable row level security;
alter table public.event_feedback enable row level security;
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;
create policy events_sel on public.events for select to authenticated using (vakif_id = my_vakif() and (status <> 'taslak' or is_baskan()));
create policy event_regs_sel on public.event_regs for select to authenticated using (vakif_id = my_vakif() and (user_id = auth.uid() or is_baskan()));
create policy event_feedback_sel on public.event_feedback for select to authenticated using (vakif_id = my_vakif() and (user_id = auth.uid() or is_baskan()));
create policy polls_sel on public.polls for select to authenticated using (vakif_id = my_vakif());
create policy poll_votes_sel on public.poll_votes for select to authenticated using (vakif_id = my_vakif() and (user_id = auth.uid() or is_baskan()));
revoke all on public.events, public.event_regs, public.event_feedback, public.polls, public.poll_votes from anon, authenticated;
grant select on public.events, public.event_regs, public.event_feedback, public.polls, public.poll_votes to authenticated;

-- ---------- Yardımcılar ----------
create or replace function public.event_member(e events, p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles p where p.id = p_user and p.vakif_id = e.vakif_id and p.status = 'active'
    and (e.group_ids is null or cardinality(e.group_ids) = 0 or p.group_id = any(e.group_ids) or p.role = 'baskan'))
$$;
create or replace function public.poll_member(o polls, p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles p where p.id = p_user and p.vakif_id = o.vakif_id and p.status = 'active'
    and (o.group_ids is null or cardinality(o.group_ids) = 0 or p.group_id = any(o.group_ids) or p.role = 'baskan'))
$$;
create or replace function public.event_heads(p_event uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(1 + guests), 0)::int from event_regs where event_id = p_event and status = 'kayitli'
$$;
create or replace function public.event_open(e events) returns boolean language sql stable set search_path = public as $$
  select e.status = 'acik' and tr_today() <= coalesce(e.deadline, e.end_date)
$$;
create or replace function public.event_when(e events) returns text language sql stable set search_path = public as $$
  select case when e.start_date = e.end_date then tr_date(e.start_date) else tr_date(e.start_date) || ' – ' || tr_date(e.end_date) end
$$;

-- Yedekten kontenjana al (sığdığı sürece, kayıt sırasıyla)
create or replace function public.event_promote(p_event uuid) returns int
language plpgsql security definer set search_path = public as $$
declare e events%rowtype; r record; n int := 0;
begin
  select * into e from events where id = p_event;
  if e.capacity is null then
    update event_regs set status = 'kayitli', updated_at = now() where event_id = p_event and status = 'yedek';
    return 0;
  end if;
  for r in select * from event_regs where event_id = p_event and status = 'yedek' order by created_at loop
    exit when event_heads(p_event) + 1 + r.guests > e.capacity;
    update event_regs set status = 'kayitli', updated_at = now() where event_id = p_event and user_id = r.user_id;
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (e.vakif_id, r.user_id, 'etkinlik', 'Kontenjana alındın',
      format('“%s” için yer açıldı; kaydın onaylandı. %s', e.title, event_when(e)), '/etkinlik/' || e.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- Başkan: etkinlik ----------
create or replace function public.event_save(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_v uuid := my_vakif(); v_old text; v_status text := coalesce(nullif(p->>'status', ''), 'taslak'); v_groups uuid[]; e events%rowtype; m record;
        v_start date := nullif(p->>'start', '')::date; v_end date := coalesce(nullif(p->>'end', '')::date, nullif(p->>'start', '')::date);
begin
  if not is_baskan() then raise exception 'Etkinliği yalnızca başkan düzenleyebilir.'; end if;
  if btrim(coalesce(p->>'title', '')) = '' then raise exception 'Etkinliğin adını yaz.'; end if;
  if v_start is null then raise exception 'Başlangıç tarihini seç.'; end if;
  if v_end < v_start or v_end > v_start + 30 then raise exception 'Bitiş, başlangıçtan sonra ve en fazla 30 gün içinde olmalı.'; end if;
  if v_status not in ('taslak', 'acik') then v_status := 'taslak'; end if;
  select array_agg(g.id) into v_groups from groups g where g.vakif_id = v_v and g.id::text in (select jsonb_array_elements_text(coalesce(p->'group_ids', '[]'::jsonb)));
  if p_id is null then
    insert into events(vakif_id, title, start_date, end_date, created_by) values (v_v, btrim(p->>'title'), v_start, v_end, auth.uid()) returning id into v_id;
    v_old := 'taslak';
  else
    select status into v_old from events where id = p_id and vakif_id = v_v;
    if v_old is null or v_old = 'iptal' then raise exception 'Etkinlik bulunamadı.'; end if;
    v_id := p_id;
  end if;
  update events set kind = coalesce(nullif(p->>'kind', ''), 'kamp'), title = btrim(p->>'title'), start_date = v_start, end_date = v_end,
    place_address = nullif(btrim(coalesce(p->>'place_address', '')), ''), place_detail = nullif(btrim(coalesce(p->>'place_detail', '')), ''),
    place_lat = nullif(p->>'place_lat', '')::double precision, place_lng = nullif(p->>'place_lng', '')::double precision, group_ids = v_groups,
    capacity = nullif(p->>'capacity', '')::int, deadline = nullif(p->>'deadline', '')::date, fee = nullif(btrim(coalesce(p->>'fee', '')), ''),
    pay_info = nullif(btrim(coalesce(p->>'pay_info', '')), ''), cars = coalesce((p->>'cars')::boolean, false), depart = nullif(btrim(coalesce(p->>'depart', '')), ''),
    parent_ok = coalesce((p->>'parent_ok')::boolean, false), ask_health = coalesce((p->>'ask_health')::boolean, false),
    goal_title = nullif(btrim(coalesce(p->>'goal_title', '')), ''), goal_pages = nullif(p->>'goal_pages', '')::int, program = p->'program',
    note = nullif(btrim(coalesce(p->>'note', '')), ''), poll_id = coalesce(nullif(p->>'poll_id', '')::uuid, poll_id),
    status = case when v_old = 'acik' then 'acik' else v_status end
  where id = v_id;
  select * into e from events where id = v_id;
  if e.poll_id is not null then update polls set event_id = v_id, status = 'kapandi' where id = e.poll_id; end if;
  if v_old = 'taslak' and e.status = 'acik' then
    for m in select pr.id from profiles pr where event_member(e, pr.id) and pr.id <> auth.uid() loop
      insert into inbox(vakif_id, user_id, kind, title, body, link) values (v_v, m.id, 'etkinlik', 'Kayıt açıldı: ' || e.title,
        format('%s%s. Katılacak mısın? Kaydını uygulamadan yap.', event_when(e), coalesce(' · son kayıt ' || tr_date(e.deadline), '')), '/etkinlik/' || e.id);
    end loop;
  elsif v_old = 'acik' then
    perform event_promote(v_id);
  end if;
  return v_id;
end $$;

create or replace function public.event_cancel(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare e events%rowtype; m record;
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  select * into e from events where id = p_id and vakif_id = my_vakif();
  if e.id is null then raise exception 'Etkinlik bulunamadı.'; end if;
  if e.status = 'taslak' then delete from events where id = p_id; return; end if;
  update events set status = 'iptal' where id = p_id;
  for m in select user_id from event_regs where event_id = p_id and status in ('kayitli', 'yedek', 'belki') loop
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (e.vakif_id, m.user_id, 'etkinlik', e.title || ' iptal edildi',
      coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Etkinlik bu kez yapılamayacak.'), '/etkinlik/' || e.id);
  end loop;
end $$;

create or replace function public.event_announce(p_id uuid, p_text text, p_all boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare e events%rowtype; n int;
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  select * into e from events where id = p_id and vakif_id = my_vakif();
  if e.id is null or btrim(coalesce(p_text, '')) = '' then raise exception 'Mesajı yaz.'; end if;
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select e.vakif_id, r.user_id, 'etkinlik', e.title, left(btrim(p_text), 1000), '/etkinlik/' || e.id
  from event_regs r where r.event_id = p_id and (r.status = 'kayitli' or (p_all and r.status in ('yedek', 'belki'))) and r.user_id <> auth.uid();
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- Talebe: kayıt ----------
create or replace function public.event_register(p_id uuid, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare e events%rowtype; r event_regs%rowtype; v_want text := p->>'status'; v_guests int := greatest(0, least(10, coalesce((p->>'guests')::int, 0)));
        v_new text; v_was text;
begin
  select * into e from events where id = p_id and vakif_id = my_vakif();
  if e.id is null or e.status <> 'acik' then raise exception 'Bu etkinliğe kayıt açık değil.'; end if;
  if not event_member(e, auth.uid()) then raise exception 'Bu etkinlik senin grubuna açılmadı.'; end if;
  if v_want not in ('geliyor', 'belki', 'gelmiyor') then raise exception 'Seçim yap.'; end if;
  select * into r from event_regs where event_id = p_id and user_id = auth.uid();
  v_was := r.status;
  if v_want <> 'gelmiyor' and not event_open(e) then raise exception 'Son kayıt günü geçti; başkanla konuş.'; end if;
  if v_want = 'gelmiyor' then v_new := 'gelmiyor'; v_guests := 0;
  elsif v_want = 'belki' then v_new := 'belki';
  elsif v_was = 'kayitli' then
    v_new := 'kayitli';
    if e.capacity is not null and event_heads(p_id) - (1 + r.guests) + 1 + v_guests > e.capacity then raise exception 'Kontenjan dolu; misafir sayısını artıramazsın.'; end if;
  elsif e.capacity is not null and (event_heads(p_id) + 1 + v_guests > e.capacity or exists(select 1 from event_regs where event_id = p_id and status = 'yedek')) then
    v_new := 'yedek';
  else v_new := 'kayitli';
  end if;
  insert into event_regs(event_id, user_id, vakif_id, status, guests, transport, seats, health, emergency)
  values (p_id, auth.uid(), e.vakif_id, v_new, v_guests, nullif(p->>'transport', ''), case when p->>'transport' = 'aracim' then greatest(0, least(8, coalesce((p->>'seats')::int, 0))) else 0 end,
          nullif(btrim(coalesce(p->>'health', '')), ''), nullif(btrim(coalesce(p->>'emergency', '')), ''))
  on conflict (event_id, user_id) do update set status = excluded.status, guests = excluded.guests, transport = excluded.transport, seats = excluded.seats,
    health = excluded.health, emergency = excluded.emergency, updated_at = now(),
    driver_id = case when excluded.transport = 'lazim' and excluded.status = 'kayitli' then event_regs.driver_id end,
    created_at = case when event_regs.status in ('kayitli', 'yedek') and excluded.status in ('kayitli', 'yedek') then event_regs.created_at else now() end;
  -- Sürücü vazgeçerse yolcuları boşa çıkar
  if v_new <> 'kayitli' or coalesce(p->>'transport', '') <> 'aracim' then
    update event_regs set driver_id = null where event_id = p_id and driver_id = auth.uid();
  end if;
  if v_was = 'kayitli' and v_new <> 'kayitli' then perform event_promote(p_id); end if;
  return v_new;
end $$;

create or replace function public.event_feedback_save(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e events%rowtype;
begin
  select * into e from events where id = p_id and vakif_id = my_vakif();
  if e.id is null or not exists(select 1 from event_regs where event_id = p_id and user_id = auth.uid() and status = 'kayitli') then raise exception 'Bu etkinliğe katılanlar değerlendirebilir.'; end if;
  if tr_today() < e.end_date then raise exception 'Etkinlik bitince değerlendirebilirsin.'; end if;
  insert into event_feedback(event_id, user_id, vakif_id, r_akis, r_ders, r_konak, note)
  values (p_id, auth.uid(), e.vakif_id, nullif(p->>'akis', '')::int, nullif(p->>'ders', '')::int, nullif(p->>'konak', '')::int, nullif(btrim(coalesce(p->>'note', '')), ''))
  on conflict (event_id, user_id) do update set r_akis = excluded.r_akis, r_ders = excluded.r_ders, r_konak = excluded.r_konak, note = excluded.note, created_at = now();
end $$;

-- ---------- Başkan: kayıt düzenleme, ödeme, araç ----------
create or replace function public.event_set_reg(p_id uuid, p_user uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e events%rowtype; r event_regs%rowtype;
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  select * into e from events where id = p_id and vakif_id = my_vakif();
  select * into r from event_regs where event_id = p_id and user_id = p_user;
  if e.id is null or r.user_id is null then raise exception 'Kayıt bulunamadı.'; end if;
  if p ? 'paid' then update event_regs set paid = p->>'paid' where event_id = p_id and user_id = p_user; end if;
  if p ? 'parent_ok' then update event_regs set parent_ok = (p->>'parent_ok')::boolean where event_id = p_id and user_id = p_user; end if;
  if p ? 'driver_id' then
    if nullif(p->>'driver_id', '') is not null and not exists(select 1 from event_regs where event_id = p_id and user_id = (p->>'driver_id')::uuid and transport = 'aracim' and status = 'kayitli') then
      raise exception 'Seçilen kardeşin aracı yok.'; end if;
    update event_regs set driver_id = nullif(p->>'driver_id', '')::uuid where event_id = p_id and user_id = p_user;
    if nullif(p->>'driver_id', '') is not null then
      insert into inbox(vakif_id, user_id, kind, title, body, link) values (e.vakif_id, p_user, 'etkinlik', e.title || ' · aracın belli oldu',
        format('%s kardeşimizin aracıyla gideceksin.%s', (select full_name from profiles where id = (p->>'driver_id')::uuid), coalesce(' Kalkış: ' || e.depart, '')), '/etkinlik/' || e.id);
    end if;
  end if;
  if p->>'status' = 'kayitli' and r.status = 'yedek' then
    update event_regs set status = 'kayitli', updated_at = now() where event_id = p_id and user_id = p_user;
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (e.vakif_id, p_user, 'etkinlik', 'Kontenjana alındın',
      format('“%s” kaydın onaylandı. %s', e.title, event_when(e)), '/etkinlik/' || e.id);
  end if;
end $$;

create or replace function public.event_auto_cars(p_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare e events%rowtype; r record; d record; n int := 0;
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  select * into e from events where id = p_id and vakif_id = my_vakif();
  if e.id is null then raise exception 'Etkinlik bulunamadı.'; end if;
  for r in select x.*, p.group_id from event_regs x join profiles p on p.id = x.user_id
           where x.event_id = p_id and x.status = 'kayitli' and x.transport = 'lazim' and x.driver_id is null order by x.created_at loop
    select dr.user_id into d from event_regs dr join profiles dp on dp.id = dr.user_id
      where dr.event_id = p_id and dr.status = 'kayitli' and dr.transport = 'aracim'
        and dr.seats > (select coalesce(sum(1 + y.guests), 0) from event_regs y where y.event_id = p_id and y.driver_id = dr.user_id and y.status = 'kayitli') + r.guests
      order by (dp.group_id is not distinct from r.group_id) desc, dr.created_at limit 1;
    if d.user_id is not null then
      update event_regs set driver_id = d.user_id where event_id = p_id and user_id = r.user_id;
      insert into inbox(vakif_id, user_id, kind, title, body, link) values (e.vakif_id, r.user_id, 'etkinlik', e.title || ' · aracın belli oldu',
        format('%s kardeşimizin aracıyla gideceksin.%s', (select full_name from profiles where id = d.user_id), coalesce(' Kalkış: ' || e.depart, '')), '/etkinlik/' || e.id);
      n := n + 1;
    end if;
  end loop;
  if n > 0 then
    insert into inbox(vakif_id, user_id, kind, title, body, link)
    select e.vakif_id, dr.user_id, 'etkinlik', e.title || ' · yolcuların',
      (select string_agg(p.full_name || case when y.guests > 0 then ' (+' || y.guests || ')' else '' end, ', ') from event_regs y join profiles p on p.id = y.user_id where y.event_id = p_id and y.driver_id = dr.user_id)
        || coalesce('. Kalkış: ' || e.depart, ''), '/etkinlik/' || e.id
    from event_regs dr where dr.event_id = p_id and dr.transport = 'aracim' and dr.status = 'kayitli'
      and exists(select 1 from event_regs y where y.event_id = p_id and y.driver_id = dr.user_id);
  end if;
  return n;
end $$;

create or replace function public.event_remind_pay(p_id uuid, p_user uuid) returns int
language plpgsql security definer set search_path = public as $$
declare e events%rowtype; n int;
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  select * into e from events where id = p_id and vakif_id = my_vakif();
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select e.vakif_id, r.user_id, 'etkinlik', e.title || ' · katılım ücreti',
    format('Katılım ücreti: %s.%s Allah razı olsun.', coalesce(e.fee, 'belirtilmedi'), coalesce(' ' || e.pay_info, '')), '/etkinlik/' || e.id
  from event_regs r where r.event_id = p_id and r.status = 'kayitli' and r.paid = 'bekliyor' and (p_user is null or r.user_id = p_user);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- Ekranlar ----------
create or replace function public.event_view(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; e events%rowtype; r event_regs%rowtype; v_mgr boolean; v_today date := tr_today(); v_parts uuid[];
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  select * into e from events where id = p_id and vakif_id = me.vakif_id;
  v_mgr := is_baskan();
  if e.id is null or (e.status = 'taslak' and not v_mgr) then return null; end if;
  select * into r from event_regs where event_id = p_id and user_id = me.id;
  select array_agg(user_id) into v_parts from event_regs where event_id = p_id and status = 'kayitli';
  return jsonb_build_object(
    'id', e.id, 'kind', e.kind, 'title', e.title, 'start', e.start_date, 'end', e.end_date, 'today', v_today, 'status', e.status, 'when', event_when(e),
    'phase', case when e.status = 'iptal' then 'iptal' when v_today < e.start_date then 'once' when v_today > e.end_date then 'sonra' else 'simdi' end,
    'place', case when e.place_address is not null or e.place_lat is not null then jsonb_build_object('address', e.place_address, 'detail', e.place_detail, 'lat', e.place_lat, 'lng', e.place_lng) end,
    'groups', (select coalesce(jsonb_agg(g.name order by g.name), '[]'::jsonb) from groups g where g.id = any(coalesce(e.group_ids, '{}'))), 'group_ids', to_jsonb(e.group_ids),
    'capacity', e.capacity, 'deadline', e.deadline, 'open', event_open(e), 'fee', e.fee, 'pay_info', e.pay_info, 'cars', e.cars, 'depart', e.depart,
    'parent_ok', e.parent_ok, 'ask_health', e.ask_health, 'goal_title', e.goal_title, 'goal_pages', e.goal_pages, 'program', e.program, 'note', e.note, 'poll_id', e.poll_id,
    'is_member', event_member(e, me.id), 'is_minor', me.is_minor, 'can_manage', v_mgr,
    'heads', event_heads(p_id),
    'counts', jsonb_build_object(
      'kayitli', (select count(*) from event_regs where event_id = p_id and status = 'kayitli'),
      'yedek', (select count(*) from event_regs where event_id = p_id and status = 'yedek'),
      'belki', (select count(*) from event_regs where event_id = p_id and status = 'belki'),
      'gelmiyor', (select count(*) from event_regs where event_id = p_id and status = 'gelmiyor'),
      'yanitsiz', (select count(*) from profiles p where event_member(e, p.id) and not exists(select 1 from event_regs x where x.event_id = p_id and x.user_id = p.id))),
    'mine', case when r.user_id is not null then jsonb_build_object('status', r.status, 'guests', r.guests, 'transport', r.transport, 'seats', r.seats, 'health', r.health, 'emergency', r.emergency,
      'paid', r.paid, 'parent_ok', r.parent_ok,
      'queue', case when r.status = 'yedek' then (select count(*) + 1 from event_regs y where y.event_id = p_id and y.status = 'yedek' and y.created_at < r.created_at) end,
      'driver', (select full_name from profiles where id = r.driver_id),
      'passengers', case when r.transport = 'aracim' then (select coalesce(jsonb_agg(p.full_name || case when y.guests > 0 then ' (+' || y.guests || ')' else '' end order by p.full_name), '[]'::jsonb) from event_regs y join profiles p on p.id = y.user_id where y.event_id = p_id and y.driver_id = me.id) end) end,
    'goal_done', (select coalesce(sum(pages), 0) from reading_logs where user_id = any(coalesce(v_parts, '{}')) and content = 'risale' and read_on between e.start_date and least(e.end_date, v_today)),
    'my_pages', (select coalesce(sum(pages), 0) from reading_logs where user_id = me.id and content = 'risale' and read_on between e.start_date and least(e.end_date, v_today)),
    'my_duty', (select string_agg(d.name, ', ') from duty_slots s join duties d on d.id = s.duty_id where s.user_id = me.id and s.on_date = v_today),
    'feedback', (select jsonb_build_object('akis', r_akis, 'ders', r_ders, 'konak', r_konak, 'note', note) from event_feedback where event_id = p_id and user_id = me.id),
    'admin', case when v_mgr then jsonb_build_object(
      'regs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.user_id, 'name', p.full_name, 'group_id', p.group_id, 'status', x.status, 'guests', x.guests, 'transport', x.transport, 'seats', x.seats,
          'driver_id', x.driver_id, 'paid', x.paid, 'parent_ok', x.parent_ok, 'minor', p.is_minor, 'parent_phone', p.parent_phone, 'phone', p.phone, 'health', x.health, 'emergency', x.emergency, 'at', x.created_at)
          order by x.created_at), '[]'::jsonb) from event_regs x join profiles p on p.id = x.user_id where x.event_id = p_id),
      'silent', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name), '[]'::jsonb) from profiles p where event_member(e, p.id) and not exists(select 1 from event_regs x where x.event_id = p_id and x.user_id = p.id)),
      'feedback', (select jsonb_build_object('n', count(*), 'akis', round(avg(r_akis), 1), 'ders', round(avg(r_ders), 1), 'konak', round(avg(r_konak), 1),
          'notes', coalesce(jsonb_agg(note) filter (where note is not null), '[]'::jsonb)) from event_feedback where event_id = p_id),
      'duties_today', (select count(*) from duty_slots s where s.vakif_id = e.vakif_id and s.on_date between e.start_date and e.end_date),
      'duties_done', (select count(*) from duty_slots s where s.vakif_id = e.vakif_id and s.on_date between e.start_date and e.end_date and s.status = 'tamam')) end
  );
end $$;

create or replace function public.event_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; v_mgr boolean := is_baskan();
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  return jsonb_build_object('today', tr_today(),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'title', e.title, 'start', e.start_date, 'end', e.end_date, 'when', event_when(e), 'status', e.status,
        'place', e.place_address, 'capacity', e.capacity, 'heads', event_heads(e.id), 'deadline', e.deadline, 'open', event_open(e),
        'groups', (select coalesce(jsonb_agg(g.name order by g.name), '[]'::jsonb) from groups g where g.id = any(coalesce(e.group_ids, '{}'))),
        'yedek', (select count(*) from event_regs y where y.event_id = e.id and y.status = 'yedek'),
        'mine', (select status from event_regs r where r.event_id = e.id and r.user_id = me.id),
        'my_pages', case when e.end_date < tr_today() then (select coalesce(sum(pages), 0) from reading_logs l where l.user_id = me.id and l.content = 'risale' and l.read_on between e.start_date and e.end_date) end,
        'rated', exists(select 1 from event_feedback f where f.event_id = e.id and f.user_id = me.id),
        'paid_wait', case when v_mgr then (select count(*) from event_regs r where r.event_id = e.id and r.status = 'kayitli' and r.paid = 'bekliyor') end)
      order by e.start_date), '[]'::jsonb)
      from events e where e.vakif_id = me.vakif_id and e.status <> 'iptal' and (e.status = 'acik' or v_mgr)
        and (v_mgr or event_member(e, me.id)) and e.end_date >= tr_today() - 120),
    'polls', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'deadline', o.deadline, 'status', o.status, 'event_id', o.event_id,
        'voted', exists(select 1 from poll_votes v where v.poll_id = o.id and v.user_id = me.id),
        'votes', case when v_mgr then (select count(*) from poll_votes v where v.poll_id = o.id) end,
        'members', case when v_mgr then (select count(*) from profiles p where poll_member(o, p.id)) end) order by o.created_at desc), '[]'::jsonb)
      from polls o where o.vakif_id = me.vakif_id and (v_mgr or poll_member(o, me.id)) and (o.status = 'acik' and o.deadline >= tr_today() or (v_mgr and o.created_at > now() - interval '60 days'))));
end $$;

-- ---------- Anket ----------
create or replace function public.poll_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_v uuid := my_vakif(); v_groups uuid[]; o polls%rowtype; m record; q jsonb;
begin
  if not is_baskan() then raise exception 'Anketi yalnızca başkan açabilir.'; end if;
  if btrim(coalesce(p->>'title', '')) = '' then raise exception 'Anketin başlığını yaz.'; end if;
  if nullif(p->>'deadline', '') is null or (p->>'deadline')::date < tr_today() then raise exception 'Son günü seç.'; end if;
  if jsonb_typeof(p->'questions') <> 'array' or jsonb_array_length(p->'questions') not between 1 and 5 then raise exception 'En az bir soru ekle.'; end if;
  for q in select * from jsonb_array_elements(p->'questions') loop
    if btrim(coalesce(q->>'q', '')) = '' or jsonb_typeof(q->'options') <> 'array' or jsonb_array_length(q->'options') not between 2 and 8 then
      raise exception 'Her soruya metin ve en az iki seçenek yaz.'; end if;
  end loop;
  select array_agg(g.id) into v_groups from groups g where g.vakif_id = v_v and g.id::text in (select jsonb_array_elements_text(coalesce(p->'group_ids', '[]'::jsonb)));
  insert into polls(vakif_id, title, group_ids, deadline, questions, allow_text, created_by)
  values (v_v, btrim(p->>'title'), v_groups, (p->>'deadline')::date, p->'questions', coalesce((p->>'allow_text')::boolean, true), auth.uid()) returning * into o;
  for m in select pr.id from profiles pr where poll_member(o, pr.id) and pr.id <> auth.uid() loop
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (v_v, m.id, 'anket', 'Anket: ' || o.title,
      format('%s gününe kadar fikrini bildir.', tr_date(o.deadline)), '/anket/' || o.id);
  end loop;
  return o.id;
end $$;

create or replace function public.poll_vote(p_id uuid, p_answers jsonb, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare o polls%rowtype; i int; q jsonb; a jsonb;
begin
  select * into o from polls where id = p_id and vakif_id = my_vakif();
  if o.id is null or o.status <> 'acik' or o.deadline < tr_today() then raise exception 'Bu anket kapandı.'; end if;
  if not poll_member(o, auth.uid()) then raise exception 'Bu anket senin grubuna açılmadı.'; end if;
  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) <> jsonb_array_length(o.questions) then raise exception 'Her soruyu yanıtla.'; end if;
  for i in 0 .. jsonb_array_length(o.questions) - 1 loop
    q := o.questions->i; a := p_answers->i;
    if jsonb_typeof(a) <> 'array' or jsonb_array_length(a) = 0 then raise exception '%. soruyu yanıtla.', i + 1; end if;
    if not coalesce((q->>'multi')::boolean, false) and jsonb_array_length(a) > 1 then raise exception '%. soruda bir seçenek seç.', i + 1; end if;
    if exists(select 1 from jsonb_array_elements_text(a) x where x !~ '^\d+$' or x::int >= jsonb_array_length(q->'options')) then raise exception 'Geçersiz seçim.'; end if;
  end loop;
  insert into poll_votes(poll_id, user_id, vakif_id, answers, text) values (p_id, auth.uid(), o.vakif_id, p_answers, case when o.allow_text then nullif(btrim(coalesce(p_text, '')), '') end)
  on conflict (poll_id, user_id) do update set answers = excluded.answers, text = excluded.text, created_at = now();
end $$;

create or replace function public.poll_view(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; o polls%rowtype; v_mgr boolean := is_baskan();
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  select * into o from polls where id = p_id and vakif_id = me.vakif_id;
  if o.id is null then return null; end if;
  return jsonb_build_object('id', o.id, 'title', o.title, 'deadline', o.deadline, 'today', tr_today(), 'status', o.status, 'open', o.status = 'acik' and o.deadline >= tr_today(),
    'questions', o.questions, 'allow_text', o.allow_text, 'event_id', o.event_id, 'is_member', poll_member(o, me.id), 'can_manage', v_mgr,
    'by', (select full_name from profiles where id = o.created_by),
    'mine', (select jsonb_build_object('answers', answers, 'text', text) from poll_votes where poll_id = p_id and user_id = me.id),
    'results', case when v_mgr then jsonb_build_object(
      'votes', (select count(*) from poll_votes where poll_id = p_id),
      'members', (select count(*) from profiles p where poll_member(o, p.id)),
      'counts', (select jsonb_agg((select jsonb_agg((select count(*) from poll_votes v where v.poll_id = p_id and (v.answers->qi.i) @> to_jsonb(oi.i)) order by oi.i)
                   from generate_series(0, jsonb_array_length(o.questions->qi.i->'options') - 1) oi(i)) order by qi.i)
                 from generate_series(0, jsonb_array_length(o.questions) - 1) qi(i)),
      'texts', (select coalesce(jsonb_agg(text order by created_at desc), '[]'::jsonb) from poll_votes where poll_id = p_id and text is not null)) end);
end $$;

create or replace function public.poll_close(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  update polls set status = 'kapandi' where id = p_id and vakif_id = my_vakif();
end $$;

create or replace function public.poll_remind(p_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare o polls%rowtype; n int;
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  select * into o from polls where id = p_id and vakif_id = my_vakif();
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select o.vakif_id, p.id, 'anket', 'Anket: ' || o.title, format('Fikrin önemli; %s gününe kadar bildirebilirsin.', tr_date(o.deadline)), '/anket/' || o.id
  from profiles p where poll_member(o, p.id) and p.id <> auth.uid() and not exists(select 1 from poll_votes v where v.poll_id = o.id and v.user_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;

-- Program akışına etkinlikler: kayıtlı olduğun ya da kaydı açık olanlar
do $$
declare f text;
begin
  f := pg_get_functiondef('public.program_feed(int)'::regprocedure);
  if position('  return jsonb_build_object(''today'', v_today, ''items'',' in f) = 0 then raise exception 'feed metni yok'; end if;
  execute replace(f, '  return jsonb_build_object(''today'', v_today, ''items'',', '  select v_items || coalesce(jsonb_agg(x), ''[]''::jsonb) into v_items from (
    select jsonb_build_object(''date'', greatest(e.start_date, v_today), ''time'', case when e.start_date < v_today then ''Sürüyor'' else ''Gün boyu'' end, ''kind'', ''etkinlik'', ''title'', e.title,
      ''sub'', concat_ws('' · '', event_when(e), e.place_address),
      ''tag'', case r.status when ''kayitli'' then ''Kaydın onaylı'' when ''yedek'' then ''Yedektesin'' when ''belki'' then ''Belki'' else case when event_open(e) then ''Kayıt açık'' else '''' end end,
      ''tone'', case r.status when ''kayitli'' then ''ok'' when ''yedek'' then ''gold'' else ''blue'' end, ''href'', ''/etkinlik/'' || e.id, ''mine'', true) x
    from events e left join event_regs r on r.event_id = e.id and r.user_id = me.id
    where e.vakif_id = me.vakif_id and e.status = ''acik'' and e.end_date >= v_today and e.start_date <= v_to and event_member(e, me.id)
      and coalesce(r.status, '''') <> ''gelmiyor'') t;

  return jsonb_build_object(''today'', v_today, ''items'',');
end $$;

-- Ayrılan kişinin ileri tarihli etkinlik kayıtları silinir (yedek sıradaki alınır)
do $$
declare f text;
begin
  f := pg_get_functiondef('public.duty_cleanup()'::regprocedure);
  if position('update lessons set recorder_id = null where recorder_id = old.id;' in f) = 0 then raise exception 'cleanup metni yok'; end if;
  execute replace(f, 'update lessons set recorder_id = null where recorder_id = old.id;', 'update lessons set recorder_id = null where recorder_id = old.id;
    update event_regs set driver_id = null where driver_id = old.id and event_id in (select id from events where end_date >= tr_today());
    delete from event_regs where user_id = old.id and event_id in (select id from events where end_date >= tr_today());');
end $$;

revoke execute on function public.event_member(events, uuid), public.poll_member(polls, uuid), public.event_heads(uuid), public.event_open(events), public.event_when(events),
  public.event_promote(uuid) from public, anon, authenticated;
revoke execute on function public.event_save(uuid, jsonb), public.event_cancel(uuid, text), public.event_announce(uuid, text, boolean), public.event_register(uuid, jsonb),
  public.event_feedback_save(uuid, jsonb), public.event_set_reg(uuid, uuid, jsonb), public.event_auto_cars(uuid), public.event_remind_pay(uuid, uuid), public.event_view(uuid),
  public.event_list(), public.poll_save(jsonb), public.poll_vote(uuid, jsonb, text), public.poll_view(uuid), public.poll_close(uuid), public.poll_remind(uuid) from public, anon;
grant execute on function public.event_save(uuid, jsonb), public.event_cancel(uuid, text), public.event_announce(uuid, text, boolean), public.event_register(uuid, jsonb),
  public.event_feedback_save(uuid, jsonb), public.event_set_reg(uuid, uuid, jsonb), public.event_auto_cars(uuid), public.event_remind_pay(uuid, uuid), public.event_view(uuid),
  public.event_list(), public.poll_save(jsonb), public.poll_vote(uuid, jsonb, text), public.poll_view(uuid), public.poll_close(uuid), public.poll_remind(uuid) to authenticated;
