-- Aşama 13: Sohbet ve yorumlar (1 Aralık 2026)
-- Odalar: duyuru (yalnızca grup yöneticisi yazar; announcements tablosundan beslenir), vakif (herkes), grup (her grup),
-- ders (o günkü derse yorum), etkinlik (soru-cevap), ozel (iki kişi). Bütün erişim SECURITY DEFINER RPC'lerle;
-- mesaj tablosunda yalnızca canlı akış (Realtime) için okuma kuralı var.
-- Kural: 18 yaşından küçük kardeşler özel mesaj gönderemez ve alamaz (ayarla değişmez).

create table if not exists public.sohbet_ayar (
  vakif_id uuid primary key references public.vakifs(id) on delete cascade,
  vakif_acik boolean not null default true,
  grup_acik boolean not null default true,
  yorum_acik boolean not null default true,
  ozel text not null default 'rehber' check (ozel in ('herkes', 'rehber', 'kapali')),
  updated_at timestamptz not null default now()
);
alter table public.sohbet_ayar enable row level security;

create table if not exists public.sohbet (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  tur text not null check (tur in ('duyuru', 'vakif', 'grup', 'ders', 'etkinlik', 'ozel')),
  group_id uuid references public.groups(id) on delete cascade,
  ref_id uuid,
  ref_date date,
  a uuid references public.profiles(id) on delete cascade,
  b uuid references public.profiles(id) on delete cascade,
  son_at timestamptz,
  son_metin text,
  son_kim uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists sohbet_vakif_tek on public.sohbet (vakif_id, tur) where tur in ('duyuru', 'vakif');
create unique index if not exists sohbet_grup_tek on public.sohbet (group_id) where tur = 'grup';
create unique index if not exists sohbet_ders_tek on public.sohbet (ref_id, ref_date) where tur = 'ders';
create unique index if not exists sohbet_etkinlik_tek on public.sohbet (ref_id) where tur = 'etkinlik';
create unique index if not exists sohbet_ozel_tek on public.sohbet (a, b) where tur = 'ozel';
create index if not exists sohbet_vakif_i on public.sohbet (vakif_id);
alter table public.sohbet enable row level security;

create table if not exists public.mesaj (
  id uuid primary key default gen_random_uuid(),
  sohbet_id uuid not null references public.sohbet(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  metin text not null default '' check (length(metin) <= 2000),
  yanit_id uuid references public.mesaj(id) on delete set null,
  ek jsonb,
  anilan uuid[],
  soru boolean not null default false,
  sabit boolean not null default false,
  silindi boolean not null default false,
  created_at timestamptz not null default now(),
  degisti_at timestamptz
);
create index if not exists mesaj_oda_i on public.mesaj (sohbet_id, created_at desc);
create index if not exists mesaj_yanit_i on public.mesaj (yanit_id) where yanit_id is not null;
create index if not exists mesaj_kim_i on public.mesaj (user_id, created_at desc);
alter table public.mesaj enable row level security;

create table if not exists public.tepki (
  mesaj_id uuid not null references public.mesaj(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (mesaj_id, user_id)
);
alter table public.tepki enable row level security;

create table if not exists public.sohbet_okundu (
  sohbet_id uuid not null references public.sohbet(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  okundu_at timestamptz not null default now(),
  bildirim text not null default 'varsayilan' check (bildirim in ('varsayilan', 'hepsi', 'anilinca', 'kapali')),
  primary key (sohbet_id, user_id)
);
alter table public.sohbet_okundu enable row level security;

create table if not exists public.sikayet (
  id uuid primary key default gen_random_uuid(),
  mesaj_id uuid not null references public.mesaj(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  neden text,
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'kapandi')),
  created_at timestamptz not null default now(),
  unique (mesaj_id, user_id)
);
alter table public.sikayet enable row level security;

-- ---------- Erişim ----------
create or replace function public.sohbet_gorur(p_sohbet uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; s sohbet%rowtype; va boolean; ga boolean; ya boolean;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return false; end if;
  select * into s from sohbet where id = p_sohbet;
  if s.id is null or s.vakif_id is distinct from me.vakif_id then return false; end if;
  select coalesce(a.vakif_acik, true), coalesce(a.grup_acik, true), coalesce(a.yorum_acik, true) into va, ga, ya
    from (select 1) x left join sohbet_ayar a on a.vakif_id = s.vakif_id;
  -- Dikkat: NULL "yasak değil" sayılmasın diye sonuç her zaman true/false (grubu olmayan kişide me.group_id NULL)
  return coalesce(case s.tur
    when 'duyuru' then true
    when 'vakif' then va
    when 'grup' then ga and (me.role = 'baskan' or me.group_id is not distinct from s.group_id and me.group_id is not null or exists (select 1 from groups g where g.id = s.group_id and g.lead_id = me.id))
    when 'ders' then ya
    when 'etkinlik' then ya and exists (select 1 from events e where e.id = s.ref_id and (e.status <> 'taslak' or me.role = 'baskan'))
    when 'ozel' then me.id = s.a or me.id = s.b
    else false end, false);
end $$;

-- Grubun üyesi mi (grup odasında bildirim ve okunmamış sayımı için; grup yöneticisi her grubu görür ama üye sayılmaz)
create or replace function public.grup_uyesi(p_group uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_user and group_id = p_group) or exists (select 1 from groups where id = p_group and lead_id = p_user)
$$;

create or replace function public.sohbet_mod(p_sohbet uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from sohbet s join profiles me on me.id = auth.uid() and me.status = 'active' and me.vakif_id = s.vakif_id
    where s.id = p_sohbet and s.tur <> 'ozel' and (
      me.role = 'baskan'
      or (s.tur = 'grup' and exists (select 1 from groups g where g.id = s.group_id and g.lead_id = me.id))
      or (s.tur = 'ders' and exists (select 1 from lessons l where l.id = s.ref_id and l.recorder_id = me.id))
      or (s.tur = 'etkinlik' and exists (select 1 from events e where e.id = s.ref_id and e.created_by = me.id))))
$$;

-- Özel mesaj izni: null = serbest, yoksa sebep
create or replace function public.ozel_izin(p_me uuid, p_other uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare a profiles%rowtype; b profiles%rowtype; v_mod text;
begin
  select * into a from profiles where id = p_me and status = 'active';
  select * into b from profiles where id = p_other and status = 'active';
  if a.id is null or b.id is null or a.vakif_id is distinct from b.vakif_id or a.id = b.id then return 'Bu kişiye yazılamaz.'; end if;
  if coalesce(a.is_minor, false) or coalesce(b.is_minor, false) then
    return '18 yaşından küçük kardeşlerle özel mesaj kapalı; grup sohbetinde yazışabilirsiniz.';
  end if;
  select coalesce((select ozel from sohbet_ayar where vakif_id = a.vakif_id), 'rehber') into v_mod;
  if v_mod = 'kapali' then return 'Özel mesaj bu vakıfta kapalı.'; end if;
  if v_mod = 'herkes' then return null; end if;
  if a.role = 'baskan' or b.role = 'baskan'
     or exists (select 1 from groups g where g.lead_id = a.id and g.id = b.group_id)
     or exists (select 1 from groups g where g.lead_id = b.id and g.id = a.group_id) then return null; end if;
  return 'Özel mesaj yalnızca grup rehberi ve grup yöneticisiyle açık.';
end $$;

create or replace function public.sohbet_yazma_engeli(p_sohbet uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; s sohbet%rowtype;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  select * into s from sohbet where id = p_sohbet;
  if me.id is null or s.id is null or not sohbet_gorur(s.id) then return 'Bu sohbete erişimin yok.'; end if;
  if s.tur = 'duyuru' and me.role <> 'baskan' then return 'Duyurulara yalnızca grup yöneticileri yazar.'; end if;
  if s.tur = 'ozel' then return ozel_izin(me.id, case when s.a = me.id then s.b else s.a end); end if;
  return null;
end $$;

-- Vakfın sabit odalarını hazırla (duyuru, herkes, her grup)
create or replace function public.sohbet_hazirla(p_vakif uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into sohbet (vakif_id, tur) values (p_vakif, 'duyuru') on conflict do nothing;
  insert into sohbet (vakif_id, tur) values (p_vakif, 'vakif') on conflict do nothing;
  insert into sohbet (vakif_id, tur, group_id) select vakif_id, 'grup', id from groups where vakif_id = p_vakif on conflict do nothing;
end $$;

create or replace function public.rol_adi(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p.role = 'baskan' then 'grup yöneticisi' when exists (select 1 from groups where lead_id = p.id) then 'grup rehberi' else null end
  from profiles p where p.id = p_user
$$;

create or replace function public.sohbet_bilgi(p_sohbet uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s sohbet%rowtype; me uuid := auth.uid(); o profiles%rowtype;
begin
  select * into s from sohbet where id = p_sohbet;
  if s.tur = 'duyuru' then return jsonb_build_object('baslik', 'Vakıf duyuruları', 'alt', 'Yalnızca grup yöneticileri yazar');
  elsif s.tur = 'vakif' then
    return jsonb_build_object('baslik', (select name from vakifs where id = s.vakif_id) || ' · herkes',
      'alt', (select count(*) from profiles where vakif_id = s.vakif_id and status = 'active') || ' kardeş');
  elsif s.tur = 'grup' then
    return (select jsonb_build_object('baslik', g.name, 'alt', (select count(*) from profiles p where p.group_id = g.id and p.status = 'active') || ' kardeş'
      || coalesce(' · rehber ' || (select full_name from profiles where id = g.lead_id), '')) from groups g where g.id = s.group_id);
  elsif s.tur = 'ders' then
    return (select jsonb_build_object('baslik', l.name, 'alt', 'Ders yorumları', 'href', '/ders/' || l.id || '/' || s.ref_date) from lessons l where l.id = s.ref_id);
  elsif s.tur = 'etkinlik' then
    return (select jsonb_build_object('baslik', e.title, 'alt', 'Soru-cevap', 'href', '/etkinlik/' || e.id) from events e where e.id = s.ref_id);
  end if;
  select * into o from profiles where id = case when s.a = me then s.b else s.a end;
  return jsonb_build_object('baslik', o.full_name,
    'alt', coalesce(rol_adi(o.id), (select name from groups where id = o.group_id), 'özel mesaj'),
    'karsi', jsonb_build_object('id', o.id, 'ad', o.full_name, 'tel', o.phone));
end $$;

create or replace function public.sohbet_okunmamis(p_sohbet uuid, p_me uuid, p_since timestamptz) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from mesaj m
  where m.sohbet_id = p_sohbet and m.user_id is distinct from p_me and not m.silindi
    and m.created_at > coalesce((select okundu_at from sohbet_okundu where sohbet_id = p_sohbet and user_id = p_me), p_since)
$$;

-- Okunmamış sayımı bu odada yapılır mı (ders/etkinlik ve üyesi olunmayan grup: yalnızca kişi odaya bir kez girdiyse)
create or replace function public.sohbet_sayilir(s sohbet, p_me uuid, p_has_row boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when s.tur in ('ders', 'etkinlik') then p_has_row
    when s.tur = 'grup' then p_has_row or grup_uyesi(s.group_id, p_me)
    else true end
$$;

-- ---------- Okuma ----------
create or replace function public.sohbet_listem() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype; v_since timestamptz; r jsonb; ay jsonb;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then raise exception 'Üyelik gerekli'; end if;
  perform sohbet_hazirla(me.vakif_id);
  v_since := coalesce(me.approved_at, me.created_at);
  select jsonb_build_object('vakif_acik', coalesce(a.vakif_acik, true), 'grup_acik', coalesce(a.grup_acik, true), 'yorum_acik', coalesce(a.yorum_acik, true), 'ozel', coalesce(a.ozel, 'rehber'))
    into ay from (select 1) x left join sohbet_ayar a on a.vakif_id = me.vakif_id;
  select coalesce(jsonb_agg(x order by (x->>'sira')::int, coalesce(x->>'son_at', '') desc), '[]'::jsonb) into r from (
    select jsonb_build_object('id', s.id, 'tur', s.tur,
        'sira', case s.tur when 'duyuru' then 1 when 'grup' then case when grup_uyesi(s.group_id, me.id) then 2 else 4 end when 'vakif' then 3 when 'ders' then 5 when 'etkinlik' then 5 else 6 end,
        'son_at', s.son_at, 'son_metin', s.son_metin, 'son_kim', (select split_part(full_name, ' ', 1) from profiles where id = s.son_kim), 'son_ben', s.son_kim = me.id,
        'okunmamis', case when sohbet_sayilir(s, me.id, o.user_id is not null) then sohbet_okunmamis(s.id, me.id, v_since) else 0 end,
        'bildirim', coalesce(o.bildirim, 'varsayilan'), 'ref_id', s.ref_id, 'ref_date', s.ref_date, 'group_id', s.group_id,
        'uye', s.tur <> 'grup' or grup_uyesi(s.group_id, me.id)) || sohbet_bilgi(s.id) x
    from sohbet s left join sohbet_okundu o on o.sohbet_id = s.id and o.user_id = me.id
    where s.vakif_id = me.vakif_id and sohbet_gorur(s.id)
      and (s.tur in ('duyuru', 'vakif', 'grup')
        or (s.tur = 'ozel' and s.son_at is not null)
        or (s.tur in ('ders', 'etkinlik') and s.son_at is not null
            and (s.son_at > now() - interval '14 days' or (o.user_id is not null and s.son_at > now() - interval '60 days'))))
  ) q;
  return jsonb_build_object('ben', jsonb_build_object('id', me.id, 'kucuk', coalesce(me.is_minor, false), 'baskan', me.role = 'baskan'), 'ayar', ay, 'odalar', r);
end $$;

-- Başlıktaki sayaç: okunmamış sohbet mesajı + okunmamış bildirim
create or replace function public.sohbet_sayac() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; v_since timestamptz; n int;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return jsonb_build_object('sohbet', 0, 'gelen', 0); end if;
  v_since := coalesce(me.approved_at, me.created_at);
  select coalesce(sum(case when coalesce(o.bildirim, 'varsayilan') = 'kapali' then 0
                           when sohbet_sayilir(s, me.id, o.user_id is not null) then sohbet_okunmamis(s.id, me.id, v_since) else 0 end), 0)
    into n
    from sohbet s left join sohbet_okundu o on o.sohbet_id = s.id and o.user_id = me.id
    where s.vakif_id = me.vakif_id and (s.tur <> 'ozel' or me.id in (s.a, s.b)) and s.son_at is not null and sohbet_gorur(s.id);
  return jsonb_build_object('sohbet', n, 'gelen', (select count(*) from inbox where user_id = me.id and not read));
end $$;

create or replace function public.sohbet_mesajlar(p_sohbet uuid, p_from timestamptz default null, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; s sohbet%rowtype; v_msgs jsonb; v_lim int; v_n int; v_min timestamptz; v_bas uuid[]; v_org uuid;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  select * into s from sohbet where id = p_sohbet;
  if me.id is null or s.id is null or not sohbet_gorur(s.id) then raise exception 'Bu sohbete erişimin yok.'; end if;
  v_lim := case when p_from is not null then 500 else 60 end;
  select array_agg(id) into v_bas from profiles where vakif_id = s.vakif_id and role = 'baskan';
  if s.tur = 'etkinlik' then select created_by into v_org from events where id = s.ref_id; end if;
  with m as (
    select * from mesaj where sohbet_id = s.id
      and (p_before is null or created_at < p_before) and (p_from is null or created_at >= p_from)
    order by created_at desc limit v_lim
  )
  select count(*), min(m.created_at), coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'uid', m.user_id, 'ad', coalesce(p.full_name, 'Silinmiş hesap'), 'rol', rol_adi(m.user_id),
      'metin', case when m.silindi then '' else m.metin end, 'ek', case when m.silindi then null else m.ek end,
      'yanit', (select jsonb_build_object('id', y.id, 'ad', coalesce(yp.full_name, 'Silinmiş hesap'), 'metin', case when y.silindi then 'Silinen mesaj' else left(coalesce(nullif(y.metin, ''), 'Paylaşım'), 140) end)
                from mesaj y left join profiles yp on yp.id = y.user_id where y.id = m.yanit_id),
      'soru', m.soru, 'sabit', m.sabit, 'silindi', m.silindi, 'at', m.created_at,
      'tepki', (select jsonb_agg(jsonb_build_object('e', t.emoji, 'n', t.n, 'ben', t.ben, 'kim', t.kim) order by t.n desc, t.ilk) from (
                  select tk.emoji, count(*) n, bool_or(tk.user_id = me.id) ben, min(tk.created_at) ilk,
                         string_agg(split_part(tp.full_name, ' ', 1), ', ' order by tk.created_at) kim
                  from tepki tk join profiles tp on tp.id = tk.user_id where tk.mesaj_id = m.id group by tk.emoji) t),
      'cevaplandi', case when m.soru then exists (select 1 from mesaj c where c.yanit_id = m.id and not c.silindi and (c.user_id = any(v_bas) or c.user_id = v_org)) end
    ) order by m.created_at), '[]'::jsonb)
    into v_n, v_min, v_msgs
  from m left join profiles p on p.id = m.user_id;
  return jsonb_build_object(
    'oda', jsonb_build_object('id', s.id, 'tur', s.tur, 'mod', sohbet_mod(s.id), 'yazamaz', sohbet_yazma_engeli(s.id), 'ben', me.id,
            'bildirim', coalesce((select bildirim from sohbet_okundu where sohbet_id = s.id and user_id = me.id), 'varsayilan'),
            'ref_id', s.ref_id, 'ref_date', s.ref_date, 'group_id', s.group_id, 'org', v_org,
            'uyeler', case when s.tur = 'grup' then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'ad', p.full_name) order by p.full_name), '[]'::jsonb) from profiles p where p.status = 'active' and p.id <> me.id and (p.group_id = s.group_id or p.id = (select lead_id from groups where id = s.group_id)))
                           when s.tur in ('vakif', 'ders', 'etkinlik') then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'ad', p.full_name) order by p.full_name), '[]'::jsonb) from profiles p where p.vakif_id = s.vakif_id and p.status = 'active' and p.id <> me.id) end)
          || sohbet_bilgi(s.id),
    'sabit', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'metin', left(coalesce(nullif(metin, ''), 'Paylaşım'), 160)) order by created_at desc), '[]'::jsonb) from mesaj where sohbet_id = s.id and sabit and not silindi),
    'mesajlar', v_msgs,
    'daha', p_from is null and v_n >= v_lim and exists (select 1 from mesaj where sohbet_id = s.id and created_at < v_min));
end $$;

-- ---------- Yazma ----------
create or replace function public.sohbet_bildir(p_sohbet uuid, p_mesaj uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s sohbet%rowtype; m mesaj%rowtype; v_ad text; v_users uuid[]; v_baslik text; v_govde text; v_yanit uuid; v_org uuid;
begin
  select * into s from sohbet where id = p_sohbet;
  select * into m from mesaj where id = p_mesaj;
  if s.id is null or m.id is null then return; end if;
  select full_name into v_ad from profiles where id = m.user_id;
  select user_id into v_yanit from mesaj where id = m.yanit_id;
  if s.tur = 'etkinlik' then select created_by into v_org from events where id = s.ref_id; end if;
  select array_agg(t.id) into v_users from (
    select p.id, coalesce(o.bildirim, 'varsayilan') b
    from profiles p left join sohbet_okundu o on o.sohbet_id = s.id and o.user_id = p.id
    where p.vakif_id = s.vakif_id and p.status = 'active' and p.id <> m.user_id
      and case s.tur when 'ozel' then p.id in (s.a, s.b)
                     when 'grup' then p.role = 'baskan' or grup_uyesi(s.group_id, p.id)
                     else true end
  ) t
  where t.b <> 'kapali' and (
    t.b = 'hepsi'
    or (s.tur = 'ozel' and t.b = 'varsayilan')
    or t.id = any(coalesce(m.anilan, '{}'))
    or t.id = v_yanit
    or (m.soru and (t.id = v_org or t.id in (select id from profiles where vakif_id = s.vakif_id and role = 'baskan'))));
  if v_users is null then return; end if;
  v_govde := left(coalesce(nullif(m.metin, ''), case m.ek->>'t' when 'alinti' then 'Okuma ekranından alıntı paylaştı' when 'program' then 'Program paylaştı' else 'Paylaşım' end), 140);
  v_baslik := case s.tur
    when 'ozel' then v_ad
    when 'grup' then (select name from groups where id = s.group_id)
    when 'vakif' then (select name from vakifs where id = s.vakif_id)
    when 'ders' then (select name from lessons where id = s.ref_id) || ' · yorum'
    when 'etkinlik' then (select title from events where id = s.ref_id) || case when m.soru then ' · yeni soru' else ' · yorum' end
    else 'Nur Takip' end;
  if s.tur <> 'ozel' then v_govde := split_part(coalesce(v_ad, ''), ' ', 1) || ': ' || v_govde; end if;
  perform push_send_x(v_users, v_baslik, v_govde, '/sohbet/' || s.id, jsonb_build_object('tag', 'sohbet-' || s.id));
exception when others then raise warning 'sohbet_bildir: %', sqlerrm;
end $$;

create or replace function public.sohbet_yaz(p_sohbet uuid, p_metin text, p_yanit uuid default null, p_ek jsonb default null, p_soru boolean default false, p_anilan uuid[] default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype; s sohbet%rowtype; v_engel text; v_id uuid; v_t text := btrim(coalesce(p_metin, '')); v_ek jsonb; v_y uuid; v_an uuid[];
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  select * into s from sohbet where id = p_sohbet;
  if me.id is null or s.id is null then raise exception 'Bu sohbete erişimin yok.'; end if;
  v_engel := sohbet_yazma_engeli(s.id);
  if v_engel is not null then raise exception '%', v_engel; end if;
  if p_ek is not null then
    if p_ek->>'t' = 'alinti' then
      v_ek := jsonb_build_object('t', 'alinti', 'kitap', left(p_ek->>'kitap', 80), 'bolum', left(p_ek->>'bolum', 120), 'metin', left(p_ek->>'metin', 700), 'href', left(p_ek->>'href', 120));
    elsif p_ek->>'t' = 'ayet' then
      v_ek := jsonb_build_object('t', 'ayet', 'metin', left(p_ek->>'metin', 700), 'kaynak', left(p_ek->>'kaynak', 120), 'href', left(p_ek->>'href', 120));
    elsif p_ek->>'t' = 'program' then
      v_ek := jsonb_build_object('t', 'program', 'tur', left(p_ek->>'tur', 20), 'baslik', left(p_ek->>'baslik', 120), 'alt', left(p_ek->>'alt', 160), 'href', left(p_ek->>'href', 120));
    end if;
  end if;
  if v_t = '' and v_ek is null then raise exception 'Boş mesaj gönderilemez.'; end if;
  if length(v_t) > 2000 then raise exception 'Mesaj en çok 2000 harf olabilir.'; end if;
  if (select count(*) from mesaj where user_id = me.id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Çok hızlı yazıyorsun; biraz bekle.';
  end if;
  if s.tur = 'duyuru' then
    if v_t = '' then raise exception 'Duyuru metni boş olamaz.'; end if;
    insert into announcements (vakif_id, created_by, body, important) values (s.vakif_id, me.id, v_t, false);
    select id into v_id from mesaj where sohbet_id = s.id and user_id = me.id order by created_at desc limit 1;
    insert into sohbet_okundu (sohbet_id, user_id, okundu_at) values (s.id, me.id, now())
      on conflict (sohbet_id, user_id) do update set okundu_at = now();
    return v_id;
  end if;
  if p_yanit is not null then select id into v_y from mesaj where id = p_yanit and sohbet_id = s.id; end if;
  if p_anilan is not null then
    select array_agg(id) into v_an from profiles where id = any(p_anilan) and vakif_id = s.vakif_id and status = 'active';
  end if;
  insert into mesaj (sohbet_id, user_id, metin, yanit_id, ek, soru, anilan)
  values (s.id, me.id, v_t, v_y, v_ek, coalesce(p_soru, false) and s.tur = 'etkinlik', v_an) returning id into v_id;
  update sohbet set son_at = now(), son_kim = me.id,
    son_metin = left(coalesce(nullif(v_t, ''), case v_ek->>'t' when 'alinti' then 'Okuma ekranından alıntı' when 'program' then 'Program paylaşımı' else 'Paylaşım' end), 140)
  where id = s.id;
  insert into sohbet_okundu (sohbet_id, user_id, okundu_at) values (s.id, me.id, now())
    on conflict (sohbet_id, user_id) do update set okundu_at = now();
  perform sohbet_bildir(s.id, v_id);
  return v_id;
end $$;

create or replace function public.sohbet_ac(p_tur text, p_ref uuid default null, p_date date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype; v uuid; v_a uuid; v_b uuid; v_e text;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then raise exception 'Üyelik gerekli'; end if;
  if p_tur = 'ozel' then
    v_a := least(me.id, p_ref); v_b := greatest(me.id, p_ref);
    select id into v from sohbet where tur = 'ozel' and a = v_a and b = v_b;
    if v is null then
      v_e := ozel_izin(me.id, p_ref);
      if v_e is not null then raise exception '%', v_e; end if;
      insert into sohbet (vakif_id, tur, a, b) values (me.vakif_id, 'ozel', v_a, v_b) on conflict do nothing;
      select id into v from sohbet where tur = 'ozel' and a = v_a and b = v_b;
    end if;
  elsif p_tur = 'ders' then
    if p_date is null or not exists (select 1 from lessons where id = p_ref and vakif_id = me.vakif_id) then raise exception 'Ders bulunamadı.'; end if;
    insert into sohbet (vakif_id, tur, ref_id, ref_date) values (me.vakif_id, 'ders', p_ref, p_date) on conflict do nothing;
    select id into v from sohbet where tur = 'ders' and ref_id = p_ref and ref_date = p_date;
  elsif p_tur = 'etkinlik' then
    if not exists (select 1 from events where id = p_ref and vakif_id = me.vakif_id) then raise exception 'Etkinlik bulunamadı.'; end if;
    insert into sohbet (vakif_id, tur, ref_id) values (me.vakif_id, 'etkinlik', p_ref) on conflict do nothing;
    select id into v from sohbet where tur = 'etkinlik' and ref_id = p_ref;
  elsif p_tur = 'grup' then
    perform sohbet_hazirla(me.vakif_id);
    select id into v from sohbet where tur = 'grup' and group_id = coalesce(p_ref, me.group_id) and vakif_id = me.vakif_id;
  elsif p_tur in ('vakif', 'duyuru') then
    perform sohbet_hazirla(me.vakif_id);
    select id into v from sohbet where tur = p_tur and vakif_id = me.vakif_id;
  end if;
  if v is null or not sohbet_gorur(v) then raise exception 'Bu sohbet açık değil.'; end if;
  return v;
end $$;

create or replace function public.sohbet_okudum(p_sohbet uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not sohbet_gorur(p_sohbet) then return; end if;
  insert into sohbet_okundu (sohbet_id, user_id, okundu_at) values (p_sohbet, auth.uid(), now())
    on conflict (sohbet_id, user_id) do update set okundu_at = now();
end $$;

create or replace function public.sohbet_bildirim(p_sohbet uuid, p_mod text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not sohbet_gorur(p_sohbet) then raise exception 'Bu sohbete erişimin yok.'; end if;
  if p_mod not in ('varsayilan', 'hepsi', 'anilinca', 'kapali') then raise exception 'Geçersiz seçim'; end if;
  insert into sohbet_okundu (sohbet_id, user_id, okundu_at, bildirim) values (p_sohbet, auth.uid(), now(), p_mod)
    on conflict (sohbet_id, user_id) do update set bildirim = p_mod;
end $$;

create or replace function public.sohbet_tepki(p_mesaj uuid, p_emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare m mesaj%rowtype; v_cur text;
begin
  select * into m from mesaj where id = p_mesaj;
  if m.id is null or m.silindi or not sohbet_gorur(m.sohbet_id) then raise exception 'Mesaj bulunamadı.'; end if;
  if length(coalesce(p_emoji, '')) not between 1 and 16 then raise exception 'Geçersiz tepki.'; end if;
  select emoji into v_cur from tepki where mesaj_id = m.id and user_id = auth.uid();
  if v_cur = p_emoji then
    delete from tepki where mesaj_id = m.id and user_id = auth.uid();
  else
    insert into tepki (mesaj_id, user_id, emoji) values (m.id, auth.uid(), p_emoji)
      on conflict (mesaj_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
  update mesaj set degisti_at = now() where id = m.id;
end $$;

create or replace function public.mesaj_sil(p_mesaj uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m mesaj%rowtype;
begin
  select * into m from mesaj where id = p_mesaj;
  if m.id is null or not sohbet_gorur(m.sohbet_id) then raise exception 'Mesaj bulunamadı.'; end if;
  if m.user_id is distinct from auth.uid() and not sohbet_mod(m.sohbet_id) then raise exception 'Bu mesajı silemezsin.'; end if;
  update mesaj set silindi = true, metin = '', ek = null, sabit = false, degisti_at = now() where id = m.id;
  delete from tepki where mesaj_id = m.id;
  update sikayet set durum = 'kapandi' where mesaj_id = m.id;
end $$;

create or replace function public.mesaj_sabitle(p_mesaj uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare m mesaj%rowtype;
begin
  select * into m from mesaj where id = p_mesaj;
  if m.id is null or m.silindi or not sohbet_mod(m.sohbet_id) then raise exception 'Yalnızca grup yöneticisi ve rehber sabitleyebilir.'; end if;
  if p_on and (select count(*) from mesaj where sohbet_id = m.sohbet_id and sabit) >= 3 then
    raise exception 'En çok 3 mesaj sabitlenebilir; önce birini kaldır.';
  end if;
  update mesaj set sabit = p_on, degisti_at = now() where id = m.id;
end $$;

create or replace function public.mesaj_bildir(p_mesaj uuid, p_neden text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m mesaj%rowtype; s sohbet%rowtype;
begin
  select * into m from mesaj where id = p_mesaj;
  if m.id is null or not sohbet_gorur(m.sohbet_id) then raise exception 'Mesaj bulunamadı.'; end if;
  select * into s from sohbet where id = m.sohbet_id;
  insert into sikayet (mesaj_id, user_id, vakif_id, neden) values (m.id, auth.uid(), s.vakif_id, left(p_neden, 300))
    on conflict (mesaj_id, user_id) do nothing;
  if found then
    insert into inbox (vakif_id, user_id, kind, title, body, link)
    select s.vakif_id, p.id, 'sohbet', 'Bir mesaj bildirildi', 'Bir kardeş bir mesajı uygunsuz diye bildirdi. Sohbet ayarlarından bakabilirsin.', '/y/sohbet'
    from profiles p where p.vakif_id = s.vakif_id and p.status = 'active' and p.role = 'baskan' and p.id <> auth.uid();
  end if;
end $$;

-- Özel mesaj yazılabilecek kişiler
create or replace function public.sohbet_kisiler() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; v_mod text;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then raise exception 'Üyelik gerekli'; end if;
  select coalesce((select ozel from sohbet_ayar where vakif_id = me.vakif_id), 'rehber') into v_mod;
  return jsonb_build_object(
    'mod', v_mod,
    'neden', case when coalesce(me.is_minor, false) then '18 yaşından küçük kardeşler için özel mesaj kapalı; grup sohbetinde yazışabilirsin.'
                  when v_mod = 'kapali' then 'Özel mesaj bu vakıfta kapalı.' end,
    'kisiler', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'ad', p.full_name, 'rol', rol_adi(p.id), 'grup', g.name) order by (p.role = 'baskan') desc, p.full_name), '[]'::jsonb)
                from profiles p left join groups g on g.id = p.group_id
                where p.vakif_id = me.vakif_id and p.status = 'active' and p.id <> me.id and ozel_izin(me.id, p.id) is null));
end $$;

-- ---------- Yönetici ayarları ----------
create or replace function public.sohbet_ayar_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null or me.role <> 'baskan' then raise exception 'Yetki yok'; end if;
  return jsonb_build_object(
    'ayar', (select jsonb_build_object('vakif_acik', coalesce(a.vakif_acik, true), 'grup_acik', coalesce(a.grup_acik, true), 'yorum_acik', coalesce(a.yorum_acik, true), 'ozel', coalesce(a.ozel, 'rehber'))
             from (select 1) x left join sohbet_ayar a on a.vakif_id = me.vakif_id),
    'kucuk', (select count(*) from profiles where vakif_id = me.vakif_id and status = 'active' and is_minor),
    'sikayetler', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'mesaj_id', m.id, 'metin', case when m.silindi then 'Silinen mesaj' else left(coalesce(nullif(m.metin, ''), 'Paylaşım'), 300) end,
                     'yazan', wp.full_name, 'bildiren', bp.full_name, 'neden', k.neden, 'at', k.created_at, 'sohbet', m.sohbet_id, 'oda', sohbet_bilgi(m.sohbet_id)->>'baslik') order by k.created_at desc), '[]'::jsonb)
                   from sikayet k join mesaj m on m.id = k.mesaj_id left join profiles wp on wp.id = m.user_id left join profiles bp on bp.id = k.user_id
                   where k.vakif_id = me.vakif_id and k.durum = 'bekliyor'));
end $$;

create or replace function public.sohbet_ayar_kaydet(p_vakif_acik boolean, p_grup_acik boolean, p_yorum_acik boolean, p_ozel text) returns void
language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null or me.role <> 'baskan' then raise exception 'Yetki yok'; end if;
  if p_ozel not in ('herkes', 'rehber', 'kapali') then raise exception 'Geçersiz seçim'; end if;
  insert into sohbet_ayar (vakif_id, vakif_acik, grup_acik, yorum_acik, ozel, updated_at)
  values (me.vakif_id, p_vakif_acik, p_grup_acik, p_yorum_acik, p_ozel, now())
  on conflict (vakif_id) do update set vakif_acik = excluded.vakif_acik, grup_acik = excluded.grup_acik, yorum_acik = excluded.yorum_acik, ozel = excluded.ozel, updated_at = now();
end $$;

create or replace function public.sikayet_kapat(p_id uuid, p_sil boolean) returns void
language plpgsql security definer set search_path = public as $$
declare k sikayet%rowtype;
begin
  select * into k from sikayet where id = p_id;
  if k.id is null or not exists (select 1 from profiles where id = auth.uid() and status = 'active' and role = 'baskan' and vakif_id = k.vakif_id) then raise exception 'Yetki yok'; end if;
  if p_sil then perform mesaj_sil(k.mesaj_id); end if;
  update sikayet set durum = 'kapandi' where mesaj_id = k.mesaj_id;
end $$;

-- ---------- Duyurular odaya ----------
create or replace function public.duyuru_odaya() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_s uuid;
begin
  if new.group_id is null then
    insert into sohbet (vakif_id, tur) values (new.vakif_id, 'duyuru') on conflict do nothing;
    select id into v_s from sohbet where vakif_id = new.vakif_id and tur = 'duyuru';
  else
    insert into sohbet (vakif_id, tur, group_id) values (new.vakif_id, 'grup', new.group_id) on conflict do nothing;
    select id into v_s from sohbet where group_id = new.group_id and tur = 'grup';
  end if;
  insert into mesaj (sohbet_id, user_id, metin, ek, created_at)
  values (v_s, (select id from profiles where id = new.created_by), left(new.body, 2000), jsonb_build_object('t', 'duyuru', 'onemli', coalesce(new.important, false)), new.created_at);
  update sohbet set son_at = new.created_at, son_metin = left(new.body, 140), son_kim = new.created_by where id = v_s;
  return null;
exception when others then raise warning 'duyuru_odaya: %', sqlerrm; return null;
end $$;
drop trigger if exists duyuru_odaya on public.announcements;
create trigger duyuru_odaya after insert on public.announcements for each row execute function public.duyuru_odaya();

-- ---------- Canlı akış: yalnızca mesaj tablosu, görebilene ----------
drop policy if exists mesaj_canli on public.mesaj;
create policy mesaj_canli on public.mesaj for select to authenticated using (public.sohbet_gorur(sohbet_id));
grant select on public.mesaj to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mesaj') then
    alter publication supabase_realtime add table public.mesaj;
  end if;
end $$;

-- ---------- Yetkiler ----------
do $$ declare f text; begin
  foreach f in array array['sohbet_gorur(uuid)', 'grup_uyesi(uuid,uuid)', 'sohbet_mod(uuid)', 'ozel_izin(uuid,uuid)', 'sohbet_yazma_engeli(uuid)', 'sohbet_hazirla(uuid)',
    'rol_adi(uuid)', 'sohbet_bilgi(uuid)', 'sohbet_okunmamis(uuid,uuid,timestamptz)', 'sohbet_sayilir(sohbet,uuid,boolean)', 'sohbet_bildir(uuid,uuid)',
    'sohbet_listem()', 'sohbet_sayac()', 'sohbet_mesajlar(uuid,timestamptz,timestamptz)', 'sohbet_yaz(uuid,text,uuid,jsonb,boolean,uuid[])', 'sohbet_ac(text,uuid,date)',
    'sohbet_okudum(uuid)', 'sohbet_bildirim(uuid,text)', 'sohbet_tepki(uuid,text)', 'mesaj_sil(uuid)', 'mesaj_sabitle(uuid,boolean)', 'mesaj_bildir(uuid,text)',
    'sohbet_kisiler()', 'sohbet_ayar_get()', 'sohbet_ayar_kaydet(boolean,boolean,boolean,text)', 'sikayet_kapat(uuid,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
  end loop;
  foreach f in array array['sohbet_listem()', 'sohbet_sayac()', 'sohbet_mesajlar(uuid,timestamptz,timestamptz)', 'sohbet_yaz(uuid,text,uuid,jsonb,boolean,uuid[])', 'sohbet_ac(text,uuid,date)',
    'sohbet_okudum(uuid)', 'sohbet_bildirim(uuid,text)', 'sohbet_tepki(uuid,text)', 'mesaj_sil(uuid)', 'mesaj_sabitle(uuid,boolean)', 'mesaj_bildir(uuid,text)',
    'sohbet_kisiler()', 'sohbet_ayar_get()', 'sohbet_ayar_kaydet(boolean,boolean,boolean,text)', 'sikayet_kapat(uuid,boolean)', 'sohbet_gorur(uuid)'] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- Eski duyuruları odalara taşı ----------
do $$ declare a record; v_s uuid; begin
  for a in select * from announcements order by created_at loop
    if a.group_id is null then
      insert into sohbet (vakif_id, tur) values (a.vakif_id, 'duyuru') on conflict do nothing;
      select id into v_s from sohbet where vakif_id = a.vakif_id and tur = 'duyuru';
    else
      insert into sohbet (vakif_id, tur, group_id) values (a.vakif_id, 'grup', a.group_id) on conflict do nothing;
      select id into v_s from sohbet where group_id = a.group_id and tur = 'grup';
    end if;
    if not exists (select 1 from mesaj where sohbet_id = v_s and created_at = a.created_at and metin = left(a.body, 2000)) then
      insert into mesaj (sohbet_id, user_id, metin, ek, created_at)
      values (v_s, (select id from profiles where id = a.created_by), left(a.body, 2000), jsonb_build_object('t', 'duyuru', 'onemli', coalesce(a.important, false)), a.created_at);
      update sohbet set son_at = a.created_at, son_metin = left(a.body, 140), son_kim = a.created_by where id = v_s and (son_at is null or son_at < a.created_at);
    end if;
  end loop;
end $$;

-- ---------- Verilerimi indir: kendi mesajlarım da gelsin ----------
create or replace function public.my_data_export()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); p profiles%rowtype;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into p from profiles where id = me;
  return jsonb_build_object(
    'uygulama', 'Nur Takip', 'indirildi', now(),
    'hesap', jsonb_build_object('eposta', (select email from auth.users where id = me), 'olusturuldu', (select created_at from auth.users where id = me)),
    'profil', to_jsonb(p) - 'vakif_id' - 'current_book_id' - 'current_section_id',
    'vakif', (select jsonb_build_object('ad', v.name, 'sehir', v.city) from vakifs v where v.id = p.vakif_id),
    'grup', (select g.name from groups g where g.id = p.group_id),
    'okumalar', (select coalesce(jsonb_agg(jsonb_build_object('tarih', r.read_on, 'sayfa', r.pages, 'tur', r.kind, 'icerik', r.content,
        'kitap', (select b.name from books b where b.id = r.book_id), 'bolum', (select s.title from sections s where s.id = r.section_id)) order by r.read_on), '[]'::jsonb)
      from reading_logs r where r.user_id = me),
    'gelen_kutusu', (select coalesce(jsonb_agg(jsonb_build_object('tarih', i.created_at, 'baslik', i.title, 'metin', i.body, 'okundu', i.read) order by i.created_at), '[]'::jsonb) from inbox i where i.user_id = me),
    'istekler', (select coalesce(jsonb_agg(to_jsonb(x) - 'vakif_id' - 'user_id' order by x.created_at), '[]'::jsonb) from requests x where x.user_id = me),
    'vazifeler', (select coalesce(jsonb_agg(jsonb_build_object('tarih', s.on_date, 'vazife', d.name, 'durum', s.status) order by s.on_date), '[]'::jsonb)
      from duty_slots s join duties d on d.id = s.duty_id where s.user_id = me),
    'ev_dersi_katilim', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id'), '[]'::jsonb) from duty_rsvps x where x.user_id = me),
    'ders_katilim', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id'), '[]'::jsonb) from lesson_rsvps x where x.user_id = me),
    'hatim_cuzleri', (select coalesce(jsonb_agg(jsonb_build_object('hatim', h.title, 'cuz', c.n, 'sayfa', c.pages, 'bitti', c.done_at)), '[]'::jsonb)
      from hatim_cuz c join hatims h on h.id = c.hatim_id where c.user_id = me),
    'etkinlik_kayitlari', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id' - 'driver_id'), '[]'::jsonb) from event_regs x where x.user_id = me),
    'etkinlik_degerlendirme', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id'), '[]'::jsonb) from event_feedback x where x.user_id = me),
    'anket_oylari', (select coalesce(jsonb_agg(to_jsonb(x) - 'user_id'), '[]'::jsonb) from poll_votes x where x.user_id = me),
    'bildirim_cihazlari', (select coalesce(jsonb_agg(jsonb_build_object('cihaz', x.ua, 'eklendi', x.created_at)), '[]'::jsonb) from push_subs x where x.user_id = me),
    'mesajlarim', (select coalesce(jsonb_agg(jsonb_build_object('tarih', m.created_at, 'sohbet', sohbet_bilgi(m.sohbet_id)->>'baslik', 'metin', m.metin, 'paylasim', m.ek, 'silindi', m.silindi) order by m.created_at), '[]'::jsonb)
      from mesaj m where m.user_id = me)
  );
end $$;
