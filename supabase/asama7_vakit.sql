-- Aşama 7: namaz vaktine bağlı ders saati ("yatsıdan 15 dk sonra").
-- Vakitler Diyanet yöntemiyle hesaplanır: imsak 18°, yatsı 17°, ikindi asr-ı evvel;
-- temkin güneş -7, öğle +5, ikindi +4, akşam +7 dk. Diyanet tablolarıyla ±1 dk uyumlu (6 ilçe, Kasım ve Ağustos 2026 ile karşılaştırıldı).
-- Konum: dersin konumu girildiyse o, yoksa vakfın şehrinin merkezi.

create table if not exists city_coords (name text primary key, lat double precision not null, lng double precision not null);
alter table city_coords enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'city_coords' and policyname = 'city_coords_read') then
    create policy city_coords_read on city_coords for select to authenticated using (true);
  end if;
end $$;

insert into city_coords(name, lat, lng) values
('Adana',37.000,35.321),('Adıyaman',37.764,38.276),('Afyonkarahisar',38.757,30.538),('Ağrı',39.720,43.051),('Aksaray',38.369,34.037),
('Amasya',40.653,35.833),('Ankara',39.925,32.837),('Antalya',36.897,30.713),('Ardahan',41.111,42.702),('Artvin',41.183,41.818),
('Aydın',37.845,27.845),('Balıkesir',39.648,27.883),('Bartın',41.636,32.338),('Batman',37.887,41.132),('Bayburt',40.255,40.225),
('Bilecik',40.142,29.979),('Bingöl',38.885,40.498),('Bitlis',38.401,42.108),('Bolu',40.735,31.606),('Burdur',37.720,30.290),
('Bursa',40.183,29.067),('Çanakkale',40.155,26.414),('Çankırı',40.601,33.613),('Çorum',40.550,34.955),('Denizli',37.784,29.096),
('Diyarbakır',37.910,40.240),('Düzce',40.844,31.157),('Edirne',41.677,26.556),('Elazığ',38.675,39.222),('Erzincan',39.750,39.493),
('Erzurum',39.904,41.268),('Eskişehir',39.776,30.520),('Gaziantep',37.066,37.383),('Giresun',40.913,38.390),('Gümüşhane',40.460,39.481),
('Hakkari',37.574,43.740),('Hatay',36.202,36.160),('Iğdır',39.920,44.045),('Isparta',37.765,30.556),('İstanbul',41.008,28.978),
('İzmir',38.423,27.143),('Kahramanmaraş',37.576,36.937),('Karabük',41.200,32.627),('Karaman',37.181,33.215),('Kars',40.602,43.097),
('Kastamonu',41.376,33.776),('Kayseri',38.734,35.467),('Kilis',36.716,37.115),('Kırıkkale',39.847,33.515),('Kırklareli',41.735,27.225),
('Kırşehir',39.146,34.161),('Kocaeli',40.766,29.917),('Konya',37.874,32.493),('Kütahya',39.420,29.983),('Malatya',38.355,38.309),
('Manisa',38.619,27.429),('Mardin',37.313,40.735),('Mersin',36.812,34.641),('Muğla',37.215,28.364),('Muş',38.746,41.506),
('Nevşehir',38.625,34.712),('Niğde',37.966,34.682),('Ordu',40.984,37.876),('Osmaniye',37.074,36.247),('Rize',41.025,40.517),
('Sakarya',40.774,30.394),('Samsun',41.287,36.330),('Siirt',37.933,41.945),('Sinop',42.026,35.155),('Sivas',39.748,37.017),
('Şanlıurfa',37.159,38.796),('Şırnak',37.518,42.454),('Tekirdağ',40.978,27.511),('Tokat',40.314,36.554),('Trabzon',41.002,39.717),
('Tunceli',39.108,39.548),('Uşak',38.682,29.408),('Van',38.494,43.380),('Yalova',40.655,29.277),('Yozgat',39.820,34.808),
('Zonguldak',41.456,31.799)
on conflict (name) do update set lat = excluded.lat, lng = excluded.lng;

alter table lessons add column if not exists vakit text;
alter table lessons add column if not exists vakit_offset integer not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'lessons_vakit_chk') then
    alter table lessons add constraint lessons_vakit_chk check (vakit is null or vakit in ('imsak','gunes','ogle','ikindi','aksam','yatsi'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lessons_vakit_offset_chk') then
    alter table lessons add constraint lessons_vakit_offset_chk check (vakit_offset between -180 and 180);
  end if;
end $$;

-- Vaktin UT saati (ondalık saat), temkin dahil
create or replace function vakit_utc(p_lat double precision, p_lng double precision, p_date date, p_kind text)
returns double precision language plpgsql immutable set search_path = public as $$
declare jd0 double precision := (p_date - date '1970-01-01') + 2440587.5; phi double precision := radians(p_lat);
  t double precision; dd double precision; g double precision; q double precision; lam double precision; e double precision;
  ra double precision; eqt double precision; decl double precision; noon double precision; alt double precision; ch double precision; h double precision;
begin
  t := (case p_kind when 'imsak' then 3 when 'gunes' then 4.5 when 'ogle' then 10 when 'ikindi' then 12.5 when 'aksam' then 15 else 16.5 end) - p_lng / 15 + 2;
  for i in 1..3 loop
    dd := jd0 + t / 24 - 2451545.0;
    g := radians(357.529 + 0.98560028 * dd);
    q := 280.459 + 0.98564736 * dd;
    lam := radians(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
    e := radians(23.439 - 0.00000036 * dd);
    ra := degrees(atan2(cos(e) * sin(lam), cos(lam))) / 15;
    eqt := q / 15 - ra; eqt := eqt - 24 * round(eqt / 24);
    decl := asin(sin(e) * sin(lam));
    noon := 12 - eqt - p_lng / 15;
    if p_kind = 'ogle' then t := noon; continue; end if;
    alt := case p_kind when 'imsak' then -18 when 'yatsi' then -17 when 'ikindi' then degrees(atan(1 / (1 + tan(abs(phi - decl))))) else -0.833 end;
    ch := (sin(radians(alt)) - sin(decl) * sin(phi)) / (cos(decl) * cos(phi));
    h := degrees(acos(greatest(-1::double precision, least(1::double precision, ch)))) / 15;
    t := case when p_kind in ('imsak', 'gunes') then noon - h else noon + h end;
  end loop;
  return t + (case p_kind when 'gunes' then -7 when 'ogle' then 5 when 'ikindi' then 4 when 'aksam' then 7 else 0 end)::double precision / 60;
end $$;

-- Yerel (İstanbul) saat, dakikaya yukarı yuvarlanmış: Diyanet takvimiyle aynı
create or replace function vakit_at(p_lat double precision, p_lng double precision, p_date date, p_kind text)
returns time language sql stable set search_path = public as $$
  select ((p_date::timestamp + make_interval(mins => ceil(vakit_utc(p_lat, p_lng, p_date, p_kind) * 60)::int)) at time zone 'UTC' at time zone 'Europe/Istanbul')::time
$$;

-- Dersin konumu: önce dersin kendi konumu, yoksa vakfın şehri
create or replace function lesson_coords(l lessons, out lat double precision, out lng double precision)
language sql stable set search_path = public as $$
  select coalesce(l.place_lat, c.lat), case when l.place_lat is not null then l.place_lng else c.lng end
  from vakifs v left join city_coords c on c.name = v.city where v.id = l.vakif_id
$$;

-- O tarihteki başlangıç saati: vakte bağlıysa vakit + fark, 5 dakikaya yukarı yuvarlanır
create or replace function lesson_start(l lessons, d date)
returns time language plpgsql stable set search_path = public as $$
declare c record; v time; m int;
begin
  if l.vakit is null then return l.start_time; end if;
  select * into c from lesson_coords(l);
  if c.lat is null or c.lng is null then return l.start_time; end if;
  v := vakit_at(c.lat, c.lng, d, l.vakit);
  m := extract(hour from v)::int * 60 + extract(minute from v)::int + l.vakit_offset;
  m := ((ceil(m / 5.0) * 5)::int % 1440 + 1440) % 1440;
  return make_time(m / 60, m % 60, 0);
end $$;

-- "yatsıdan 15 dk sonra" gibi okunur metin
create or replace function lesson_when(l lessons)
returns text language sql immutable set search_path = public as $$
  select case when l.vakit is null then to_char(l.start_time, 'HH24:MI')
    when l.vakit_offset = 0 then (array['imsak','güneş doğuşu','öğle','ikindi','akşam','yatsı'])[array_position(array['imsak','gunes','ogle','ikindi','aksam','yatsi'], l.vakit)] || ' vaktinde'
    else (array['imsaktan','güneş doğuşundan','öğleden','ikindiden','akşamdan','yatsıdan'])[array_position(array['imsak','gunes','ogle','ikindi','aksam','yatsi'], l.vakit)]
      || ' ' || abs(l.vakit_offset) || ' dk ' || case when l.vakit_offset > 0 then 'sonra' else 'önce' end end
$$;

-- Ders formundaki önizleme için günün vakitleri
create or replace function vakitler(p_date date default null, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_lat double precision := p_lat; v_lng double precision := p_lng; v_city text; d date := coalesce(p_date, tr_today());
begin
  select v.city into v_city from vakifs v where v.id = my_vakif();
  if v_lat is null or v_lng is null then
    select c.lat, c.lng into v_lat, v_lng from city_coords c where c.name = v_city;
  end if;
  if v_lat is null then return jsonb_build_object('ok', false, 'city', v_city); end if;
  return jsonb_build_object('ok', true, 'date', d, 'city', v_city, 'own', p_lat is not null,
    'imsak', to_char(vakit_at(v_lat, v_lng, d, 'imsak'), 'HH24:MI'), 'gunes', to_char(vakit_at(v_lat, v_lng, d, 'gunes'), 'HH24:MI'),
    'ogle', to_char(vakit_at(v_lat, v_lng, d, 'ogle'), 'HH24:MI'), 'ikindi', to_char(vakit_at(v_lat, v_lng, d, 'ikindi'), 'HH24:MI'),
    'aksam', to_char(vakit_at(v_lat, v_lng, d, 'aksam'), 'HH24:MI'), 'yatsi', to_char(vakit_at(v_lat, v_lng, d, 'yatsi'), 'HH24:MI'));
end $$;
grant execute on function vakitler(date, double precision, double precision) to authenticated;

-- Mevcut fonksiyonlarda ders saati artık tarihe göre hesaplanıyor
do $$
declare d text;
begin
  -- lesson_save: vakit alanları
  d := pg_get_functiondef('public.lesson_save'::regproc);
  if strpos(d, 'v_start := hhmm(p->>''start'');') = 0 then raise exception 'lesson_save: start satırı yok'; end if;
  d := replace(d, 'v_start := hhmm(p->>''start'');',
    'v_start := coalesce(hhmm(p->>''start''), case when nullif(p->>''vakit'', '''') is not null then time ''20:00'' end);
  if nullif(p->>''vakit'', '''') is not null and p->>''vakit'' not in (''imsak'',''gunes'',''ogle'',''ikindi'',''aksam'',''yatsi'') then raise exception ''Vakit geçersiz.''; end if;
  if coalesce(nullif(p->>''vakit_offset'', '''')::int, 0) not between -180 and 180 then raise exception ''Vakitten fark en çok 3 saat olabilir.''; end if;');
  if strpos(d, '  if coalesce((p->>''announce'')::boolean, false) then') = 0 then raise exception 'lesson_save: announce satırı yok'; end if;
  d := replace(d, '  if coalesce((p->>''announce'')::boolean, false) then',
    '  update lessons set vakit = nullif(p->>''vakit'', ''''), vakit_offset = case when nullif(p->>''vakit'', '''') is null then 0 else coalesce(nullif(p->>''vakit_offset'', '''')::int, 0) end where id = v_id;
  update lessons x set start_time = coalesce(lesson_start(x, tr_today()), x.start_time) where x.id = v_id;
  if coalesce((p->>''announce'')::boolean, false) then');
  if strpos(d, 'to_char(v_start, ''HH24:MI'')))') = 0 then raise exception 'lesson_save: duyuru saati yok'; end if;
  d := replace(d, 'to_char(v_start, ''HH24:MI'')))', '(select lesson_when(x) from lessons x where x.id = v_id)))');
  execute d;

  -- lesson_event
  d := pg_get_functiondef('public.lesson_event(uuid,date)'::regprocedure);
  if strpos(d, 'v_start := coalesce(e.start_time, l.start_time);') = 0 then raise exception 'lesson_event: v_start yok'; end if;
  d := replace(d, 'v_start := coalesce(e.start_time, l.start_time);', 'v_start := coalesce(e.start_time, lesson_start(l, p_date));');
  if strpos(d, '''default_start'', to_char(l.start_time, ''HH24:MI'')') = 0 then raise exception 'lesson_event: default_start yok'; end if;
  d := replace(d, '''default_start'', to_char(l.start_time, ''HH24:MI'')',
    '''default_start'', to_char(lesson_start(l, p_date), ''HH24:MI''), ''vakit'', l.vakit, ''vakit_offset'', l.vakit_offset, ''when'', lesson_when(l)');
  execute d;

  -- lesson_remind_tomorrow
  d := pg_get_functiondef('public.lesson_remind_tomorrow'::regproc);
  if strpos(d, 'to_char(coalesce(e.start_time, l.start_time), ''HH24:MI'')') = 0 then raise exception 'lesson_remind_tomorrow: saat yok'; end if;
  d := replace(d, 'to_char(coalesce(e.start_time, l.start_time), ''HH24:MI'')', 'to_char(coalesce(e.start_time, lesson_start(l, r.on_date)), ''HH24:MI'')');
  execute d;

  -- program_feed
  d := pg_get_functiondef('public.program_feed'::regproc);
  if strpos(d, '''time'', to_char(coalesce(e.start_time, l.start_time), ''HH24:MI'')') = 0 then raise exception 'program_feed: ders saati yok'; end if;
  d := replace(d, '''time'', to_char(coalesce(e.start_time, l.start_time), ''HH24:MI'')', '''time'', to_char(coalesce(e.start_time, lesson_start(l, d::date)), ''HH24:MI'')');
  if strpos(d, '(select to_char(start_time, ''HH24:MI'') from lessons where id = d.lesson_id)') = 0 then raise exception 'program_feed: vazife saati yok'; end if;
  d := replace(d, '(select to_char(start_time, ''HH24:MI'') from lessons where id = d.lesson_id)', '(select to_char(lesson_start(lx, s.on_date), ''HH24:MI'') from lessons lx where lx.id = d.lesson_id)');
  execute d;

  -- program_admin
  d := pg_get_functiondef('public.program_admin'::regproc);
  if strpos(d, '''start'', to_char(l.start_time, ''HH24:MI''), ''end'', to_char(prog_end(l.start_time, l.program), ''HH24:MI'')') = 0 then raise exception 'program_admin: saat yok'; end if;
  d := replace(d, '''start'', to_char(l.start_time, ''HH24:MI''), ''end'', to_char(prog_end(l.start_time, l.program), ''HH24:MI'')',
    '''start'', to_char(lesson_start(l, v_today), ''HH24:MI''), ''end'', to_char(prog_end(lesson_start(l, v_today), l.program), ''HH24:MI''), ''vakit'', l.vakit, ''vakit_offset'', l.vakit_offset, ''when'', lesson_when(l)');
  execute d;
end $$;
