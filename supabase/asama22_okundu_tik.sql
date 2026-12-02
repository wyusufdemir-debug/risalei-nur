-- Aşama 22: Mesaj tikleri ve "kimler gördü" (2 Aralık 2026, grup yöneticisi istedi)
-- Yalnız özel, grup, vakıf ve duyuru odalarında; ders ve etkinlik yorumlarında tik yok.
--   Tek gri tik  : gönderildi (sunucuya yazıldı)
--   Çift gri tik : herkese ulaştı (kardeşin uygulaması açıldı ya da bu sohbetin bildirimi telefonuna düştü)
--   Mavi çift tik: herkes gördü (sohbeti açtı; duyuruda Bildirimler'de okuması da sayılır)
-- Grupta tik herkese göre hesaplanır (WhatsApp gibi); ayrıca balonda "kaç kişi gördü" sayısı ve
-- mesaj_gorenler ile isim isim liste (yalnız mesajı yazan; duyuruda bütün grup yöneticileri).
-- "Gördü" bilgisi mevcut sohbet_okundu.okundu_at'ten (oda bazında son okuma) çıkar; mesaj başına satır yok.
-- Alıcı: mesaj yazıldığında üye olan etkin kardeşler (grup odasında yalnız grubun üyeleri ve rehberi;
-- grubu dışarıdan gören grup yöneticisi sayılmaz).

-- ---------- Tablolar ----------
-- Uygulamanın en son açıldığı an (sohbet sayacı ve sohbet listesi çağrılınca yazılır)
create table if not exists public.son_acilis (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.son_acilis enable row level security;

-- Bu sohbetin bildirimi telefona ne zaman düştü (service worker bildirir)
create table if not exists public.sohbet_ulasti (
  sohbet_id uuid not null references public.sohbet(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (sohbet_id, user_id)
);
create index if not exists sohbet_ulasti_user_i on public.sohbet_ulasti (user_id);
alter table public.sohbet_ulasti enable row level security;

-- Canlı akış için dürtme: odada biri okuyunca ya da bildirim düşünce güncellenir; kim olduğu yazılmaz.
-- Gönderenin ekranı bunu duyunca tikleri yeniler.
create table if not exists public.sohbet_durt (
  sohbet_id uuid primary key references public.sohbet(id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.sohbet_durt enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'sohbet_durt' and policyname = 'sohbet_durt_canli') then
    create policy sohbet_durt_canli on public.sohbet_durt for select to authenticated using (public.sohbet_gorur(sohbet_id));
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'sohbet_durt') then
    alter publication supabase_realtime add table public.sohbet_durt;
  end if;
end $$;
revoke all on public.sohbet_durt from anon;
grant select on public.sohbet_durt to authenticated;
revoke all on public.son_acilis, public.sohbet_ulasti from anon, authenticated;

-- ---------- Yardımcılar ----------
create or replace function public.acilis_yaz(p_user uuid) returns void
language sql security definer set search_path = public as $$
  insert into son_acilis (user_id, at) values (p_user, now())
  on conflict (user_id) do update set at = excluded.at where son_acilis.at < now() - interval '5 seconds'
$$;

-- Odadaki mesajları görmesi beklenenler ve her birinin son okuma / ulaşma anı
create or replace function public.sohbet_alicilar(p_sohbet uuid)
returns table (user_id uuid, ad text, since timestamptz, okundu timestamptz, ulasti timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, coalesce(p.approved_at, p.created_at), o.okundu_at, greatest(o.okundu_at, u.at, a.at)
  from sohbet s
  join profiles p on p.vakif_id = s.vakif_id and p.status = 'active'
  left join sohbet_okundu o on o.sohbet_id = s.id and o.user_id = p.id
  left join sohbet_ulasti u on u.sohbet_id = s.id and u.user_id = p.id
  left join son_acilis a on a.user_id = p.id
  where s.id = p_sohbet and case s.tur
    when 'ozel' then p.id in (s.a, s.b)
    when 'grup' then grup_uyesi(s.group_id, p.id)
    when 'vakif' then true
    when 'duyuru' then true
    else false end
$$;

-- Duyuru mesajını Bildirimler'de (gelen kutusu) okudu mu: duyuru ile gelen kutusu satırı aynı anda yazılır
create or replace function public.duyuru_inboxta_okudu(p_user uuid, p_at timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from inbox i where i.user_id = p_user and i.read and i.kind in ('duyuru', 'duyuru_onemli') and i.created_at = p_at)
$$;

-- ---------- Kimler gördü ----------
create or replace function public.mesaj_gorenler(p_mesaj uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; m mesaj%rowtype; s sohbet%rowtype; r jsonb;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  select * into m from mesaj where id = p_mesaj;
  select * into s from sohbet where id = m.sohbet_id;
  if me.id is null or m.id is null or s.id is null or not sohbet_gorur(s.id) or s.tur not in ('ozel', 'grup', 'vakif', 'duyuru')
     or not (m.user_id is not distinct from me.id or coalesce(m.ek->>'t' = 'duyuru' and me.role = 'baskan', false)) then
    raise exception 'Bunu yalnızca mesajı yazan görebilir.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.user_id, 'ad', x.ad, 'd', x.d)
           order by case x.d when 'o' then 1 when 'u' then 2 else 3 end, x.ad), '[]'::jsonb)
    into r
  from (
    select a.user_id, a.ad,
      case when a.okundu >= m.created_at or (m.ek->>'t' = 'duyuru' and duyuru_inboxta_okudu(a.user_id, m.created_at)) then 'o'
           when a.ulasti >= m.created_at then 'u' else 'g' end d
    from sohbet_alicilar(s.id) a
    where a.user_id is distinct from m.user_id and a.since <= m.created_at
  ) x;
  return jsonb_build_object('liste', r, 'duyuru', coalesce(m.ek->>'t' = 'duyuru', false));
end $$;

-- ---------- Bildirim telefona düştü (service worker çağırır; giriş gerekmez) ----------
-- Kimlik: tarayıcının bildirim aboneliği adresi (yalnız o telefon ve bizim veritabanımız bilir).
create or replace function public.bildirim_ulasti(p_endpoint text, p_sohbet uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if p_endpoint is null or length(p_endpoint) > 1000 or p_sohbet is null then return; end if;
  select ps.user_id into v_user
  from push_subs ps
  join profiles p on p.id = ps.user_id and p.status = 'active'
  join sohbet s on s.id = p_sohbet and s.vakif_id = p.vakif_id
  where ps.endpoint = p_endpoint;
  if v_user is null then return; end if;
  insert into sohbet_ulasti (sohbet_id, user_id, at) values (p_sohbet, v_user, now())
    on conflict (sohbet_id, user_id) do update set at = excluded.at;
  insert into sohbet_durt (sohbet_id, at) values (p_sohbet, now())
    on conflict (sohbet_id) do update set at = excluded.at;
end $$;

-- ---------- Okudum: dürt + aynı duyuru Bildirimler'de de okunmuş olsun ----------
create or replace function public.sohbet_okudum(p_sohbet uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not sohbet_gorur(p_sohbet) then return; end if;
  insert into sohbet_okundu (sohbet_id, user_id, okundu_at) values (p_sohbet, auth.uid(), now())
    on conflict (sohbet_id, user_id) do update set okundu_at = now();
  -- Duyuruyu odada gören, Bildirimler'de aynı duyuruyu bir daha okunmamış görmesin (sayaç iki kez saymasın)
  update inbox i set read = true
    where i.user_id = auth.uid() and not i.read and i.kind in ('duyuru', 'duyuru_onemli')
      and exists (select 1 from mesaj m where m.sohbet_id = p_sohbet and m.ek->>'t' = 'duyuru' and m.created_at = i.created_at);
  insert into sohbet_durt (sohbet_id, at) values (p_sohbet, now())
    on conflict (sohbet_id) do update set at = excluded.at;
end $$;

-- ---------- Canlı tanımlara yama (sonraki aşamalarda değişmiş olabilir; metin üzerinden, tam bir kez) ----------
create or replace function pg_temp.yama(d text, a text, b text) returns text language plpgsql as $$
declare n int := (length(d) - length(replace(d, a, ''))) / greatest(length(a), 1);
begin
  if n <> 1 then raise exception 'Yama yeri % kez bulundu: %', n, left(a, 60); end if;
  return replace(d, a, b);
end $$;

do $$
declare d text;
begin
  -- Mesaj listesi: kendi mesajlarında tik bilgisi (t: alıcı, u: ulaşan, o: gören)
  d := pg_get_functiondef('public.sohbet_mesajlar(uuid,timestamptz,timestamptz)'::regprocedure);
  if position('sohbet_alicilar' in d) = 0 then
    d := pg_temp.yama(d, '  with m as (', '  with al as materialized (select * from sohbet_alicilar(s.id)), m as (');
    d := pg_temp.yama(d, '''cevaplandi'', case when m.soru',
      '''d'', case when m.user_id = me.id and not m.silindi and s.tur in (''ozel'', ''grup'', ''vakif'', ''duyuru'') then ('
      || 'select jsonb_build_object(''t'', count(*), ''u'', count(*) filter (where x.gordu or x.ulasti >= m.created_at), ''o'', count(*) filter (where x.gordu)) '
      || 'from (select al.ulasti, coalesce(al.okundu >= m.created_at, false) or (m.ek->>''t'' = ''duyuru'' and duyuru_inboxta_okudu(al.user_id, m.created_at)) gordu '
      || 'from al where al.user_id <> m.user_id and al.since <= m.created_at) x) end, '
      || '''cevaplandi'', case when m.soru');
    execute d;
  end if;

  -- Sayaç: uygulama açık demektir (ulaştı); artık yazdığı için STABLE değil
  d := pg_get_functiondef('public.sohbet_sayac()'::regprocedure);
  if position('acilis_yaz' in d) = 0 then
    d := pg_temp.yama(d, ' STABLE SECURITY DEFINER', ' SECURITY DEFINER');
    d := pg_temp.yama(d, 'v_since := coalesce(me.approved_at, me.created_at);', 'v_since := coalesce(me.approved_at, me.created_at); perform acilis_yaz(me.id);');
    execute d;
  end if;

  -- Sohbet listesi: uygulama açık + özel sohbette son mesajım için tik
  d := pg_get_functiondef('public.sohbet_listem()'::regprocedure);
  if position('acilis_yaz' in d) = 0 then
    d := pg_temp.yama(d, 'perform sohbet_hazirla(me.vakif_id);', 'perform sohbet_hazirla(me.vakif_id); perform acilis_yaz(me.id);');
    d := pg_temp.yama(d, '''son_ben'', s.son_kim = me.id,',
      '''son_ben'', s.son_kim = me.id, '
      || '''son_d'', case when s.tur = ''ozel'' and s.son_kim = me.id and s.son_at is not null then ('
      || 'select case when a.okundu >= s.son_at then ''o'' when a.ulasti >= s.son_at then ''u'' else ''g'' end '
      || 'from sohbet_alicilar(s.id) a where a.user_id <> me.id limit 1) end,');
    execute d;
  end if;
end $$;

-- ---------- Yetkiler ----------
revoke all on function public.acilis_yaz(uuid) from public, anon, authenticated;
revoke all on function public.sohbet_alicilar(uuid) from public, anon, authenticated;
revoke all on function public.duyuru_inboxta_okudu(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.mesaj_gorenler(uuid) from public, anon;
grant execute on function public.mesaj_gorenler(uuid) to authenticated;
revoke all on function public.bildirim_ulasti(text, uuid) from public;
grant execute on function public.bildirim_ulasti(text, uuid) to anon, authenticated;
revoke all on function public.sohbet_okudum(uuid) from public, anon;
grant execute on function public.sohbet_okudum(uuid) to authenticated;
