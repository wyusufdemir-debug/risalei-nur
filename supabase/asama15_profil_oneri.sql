-- Aşama 15 · Zorunlu telefon, ad soyad düzeltme, öneri kutusu (1 Aralık 2026 gece, grup yöneticisinin isteği)
-- Telefon: 0 ile başlayan 11 hane (0555 123 45 67) olarak saklanır; +90/90/başında 0 olmayan 10 hane kendiliğinden düzeltilir.
-- Ad soyad: en az iki kelime; her kelimenin baş harfi büyük, kalanı küçük (Türkçe i/İ, ı/I kurallarıyla).
-- Kurallar profiles tetikleyicisiyle her yazımda uygulanır; mevcut kayıtlar da düzeltilir.

create or replace function public.ad_duzelt(p text) returns text
language sql immutable set search_path = public as $$
  select nullif(string_agg(
    (select string_agg(case when h = '' then '' else
        upper(translate(left(h, 1), 'iı', 'İI')) || lower(translate(substr(h, 2), 'Iİ', 'ıi')) end, '-' order by o2)
     from regexp_split_to_table(w, '-') with ordinality y(h, o2)), ' ' order by o), '')
  from regexp_split_to_table(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'), ' ') with ordinality x(w, o)
  where w <> ''
$$;

-- Rakamları ayıklar ve 0 ile başlayan 11 haneye çevirir; boşsa NULL. Geçersiz olabilir (tetikleyici denetler).
create or replace function public.tel_duzelt(p text) returns text
language sql immutable set search_path = public as $$
  select case
    when d = '' then null
    when d ~ '^90[0-9]{10}$' then '0' || substr(d, 3)
    when d ~ '^[1-9][0-9]{9}$' then '0' || d
    else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) t
$$;

create or replace function public.tel_gecerli(p text) returns boolean
language sql immutable set search_path = public as $$ select p ~ '^0[2-5][0-9]{9}$' $$;

create or replace function public.profil_duzelt() returns trigger
language plpgsql set search_path = public as $$
begin
  new.full_name := coalesce(ad_duzelt(new.full_name), new.full_name);
  new.phone := tel_duzelt(new.phone);
  new.parent_phone := tel_duzelt(new.parent_phone);
  if tg_op = 'UPDATE' then
    if new.full_name is distinct from coalesce(ad_duzelt(old.full_name), old.full_name)
       and coalesce(array_length(regexp_split_to_array(btrim(coalesce(new.full_name, '')), '\s+'), 1), 0) < 2 then
      raise exception 'Adını ve soyadını birlikte yaz.';
    end if;
    if old.phone is not null and new.phone is null then raise exception 'Telefon numarası zorunlu; silinemez.'; end if;
    if new.phone is distinct from tel_duzelt(old.phone) and new.phone is not null and not tel_gecerli(new.phone) then
      raise exception 'Telefonu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).';
    end if;
    if new.parent_phone is distinct from tel_duzelt(old.parent_phone) and new.parent_phone is not null and not tel_gecerli(new.parent_phone) then
      raise exception 'Velinin telefonunu 0 ile başlayan 11 haneli yaz.';
    end if;
  else
    if new.phone is not null and not tel_gecerli(new.phone) then new.phone := null; end if;
    if new.parent_phone is not null and not tel_gecerli(new.parent_phone) then new.parent_phone := null; end if;
  end if;
  return new;
end $$;
create or replace trigger profil_duzelt before insert or update on public.profiles for each row execute function public.profil_duzelt();

-- Mevcut kayıtlar: ad ve telefon biçimi (tetikleyici düzeltir)
update public.profiles set full_name = full_name, phone = phone, parent_phone = parent_phone;

-- Katılım: ad soyad ve telefon zorunlu
create or replace function public.request_join(p_code text, p_full_name text, p_phone text, p_is_minor boolean, p_parent_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v vakifs%rowtype; v_ad text := ad_duzelt(p_full_name); v_tel text := tel_duzelt(p_phone); v_veli text := tel_duzelt(p_parent_phone);
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  select * into v from vakifs where invite_code = trim(p_code);
  if v.id is null then raise exception 'Davet kodu bulunamadı'; end if;
  if exists (select 1 from profiles where id = auth.uid() and status = 'active') then raise exception 'Zaten bir vakfa bağlısın'; end if;
  if coalesce(array_length(regexp_split_to_array(coalesce(v_ad, ''), '\s+'), 1), 0) < 2 or char_length(coalesce(v_ad, '')) < 4 then raise exception 'Adını ve soyadını birlikte yaz.'; end if;
  if v_tel is null then raise exception 'Telefon numaranı yaz.'; end if;
  if not tel_gecerli(v_tel) then raise exception 'Telefonu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).'; end if;
  if coalesce(p_is_minor, false) and (v_veli is null or not tel_gecerli(v_veli)) then raise exception 'Velinin telefonunu 0 ile başlayan 11 haneli yaz.'; end if;
  update profiles set vakif_id = v.id, status = 'pending', role = 'talebe', group_id = null,
         full_name = v_ad, phone = v_tel, is_minor = coalesce(p_is_minor, false),
         parent_phone = case when coalesce(p_is_minor, false) then v_veli end, parent_approved = false
  where id = auth.uid();
  update requests set status = 'rejected', decided_at = now() where user_id = auth.uid() and type = 'join' and status = 'pending';
  insert into requests (vakif_id, user_id, type, payload)
  values (v.id, auth.uid(), 'join', jsonb_build_object('full_name', v_ad, 'is_minor', coalesce(p_is_minor, false)));
  return jsonb_build_object('vakif_name', v.name);
end $$;

-- Üyelik bilgisine telefon (eksikse uygulama "Bilgilerini tamamla" ekranını açar)
create or replace function public.my_membership() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', p.status, 'role', p.role, 'full_name', p.full_name, 'phone', p.phone, 'vakif_id', p.vakif_id,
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

-- ---------- Öneri kutusu ----------
create table if not exists public.oneri (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  tur text not null check (tur in ('oneri', 'sorun', 'tesekkur')),
  alan text check (alan is null or char_length(alan) <= 40),
  metin text not null check (char_length(btrim(metin)) between 5 and 1500),
  isimsiz boolean not null default false,
  durum text not null default 'yeni' check (durum in ('yeni', 'okundu', 'planlandi', 'yapildi', 'olmayacak')),
  cevap text check (cevap is null or char_length(cevap) <= 600),
  cevap_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists oneri_vakif_idx on public.oneri(vakif_id, created_at desc);
create index if not exists oneri_user_idx on public.oneri(user_id);
alter table public.oneri enable row level security;
revoke all on public.oneri from anon, authenticated;

create or replace function public.oneri_gonder(p_tur text, p_alan text, p_metin text, p_isimsiz boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype; v_id uuid; v_metin text := btrim(coalesce(p_metin, '')); m record; v_kim text;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then raise exception 'Önce vakfa katılmalısın.'; end if;
  if p_tur not in ('oneri', 'sorun', 'tesekkur') then raise exception 'Türü seç.'; end if;
  if char_length(v_metin) < 5 then raise exception 'Biraz daha açık yaz (en az 5 harf).'; end if;
  if char_length(v_metin) > 1500 then raise exception 'En çok 1500 harf yazabilirsin.'; end if;
  if (select count(*) from oneri where user_id = me.id and created_at > now() - interval '1 day') >= 10 then raise exception 'Bugün için yeterince yazdın; yarın devam edebilirsin. Allah razı olsun.'; end if;
  insert into oneri(vakif_id, user_id, tur, alan, metin, isimsiz)
  values (me.vakif_id, me.id, p_tur, left(nullif(btrim(coalesce(p_alan, '')), ''), 40), v_metin, coalesce(p_isimsiz, false))
  returning id into v_id;
  v_kim := case when coalesce(p_isimsiz, false) then 'Bir kardeş' else me.full_name end;
  for m in select id from profiles where vakif_id = me.vakif_id and status = 'active' and role = 'baskan' and id <> me.id loop
    insert into inbox(vakif_id, user_id, kind, title, body, link)
    values (me.vakif_id, m.id, 'oneri',
      case p_tur when 'sorun' then 'Sorun bildirildi' when 'tesekkur' then 'Teşekkür geldi' else 'Yeni öneri' end,
      v_kim || ': ' || left(v_metin, 160) || case when char_length(v_metin) > 160 then '…' else '' end, '/y/oneriler');
  end loop;
  return v_id;
end $$;

create or replace function public.oneri_listem() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'tur', o.tur, 'alan', o.alan, 'metin', o.metin, 'isimsiz', o.isimsiz,
           'durum', o.durum, 'cevap', o.cevap, 'cevap_at', o.cevap_at, 'at', o.created_at) order by o.created_at desc), '[]'::jsonb)
  from oneri o where o.user_id = auth.uid()
$$;

create or replace function public.oneri_yonetim() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v uuid := my_vakif();
begin
  if not is_baskan() then raise exception 'Önerileri grup yöneticisi görür.'; end if;
  return jsonb_build_object(
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'tur', o.tur, 'alan', o.alan, 'metin', o.metin, 'durum', o.durum,
               'cevap', o.cevap, 'cevap_at', o.cevap_at, 'at', o.created_at, 'mine', o.user_id = auth.uid(),
               'kim', case when o.isimsiz then null else p.full_name end, 'silinmis', o.user_id is null) order by o.created_at desc), '[]'::jsonb)
             from oneri o left join profiles p on p.id = o.user_id where o.vakif_id = v),
    'yeni', (select count(*) from oneri where vakif_id = v and durum = 'yeni'));
end $$;

create or replace function public.oneri_sayac() returns int
language sql stable security definer set search_path = public as $$
  select case when is_baskan() then (select count(*)::int from oneri where vakif_id = my_vakif() and durum = 'yeni') else 0 end
$$;

create or replace function public.oneri_cevapla(p_id uuid, p_durum text, p_cevap text) returns void
language plpgsql security definer set search_path = public as $$
declare o oneri%rowtype; v_cevap text := nullif(btrim(coalesce(p_cevap, '')), ''); v_etiket text;
begin
  if not is_baskan() then raise exception 'Önerileri grup yöneticisi cevaplar.'; end if;
  select * into o from oneri where id = p_id and vakif_id = my_vakif();
  if o.id is null then raise exception 'Öneri bulunamadı.'; end if;
  if p_durum not in ('yeni', 'okundu', 'planlandi', 'yapildi', 'olmayacak') then raise exception 'Durum geçersiz.'; end if;
  if char_length(coalesce(v_cevap, '')) > 600 then raise exception 'Cevap en çok 600 harf olabilir.'; end if;
  update oneri set durum = p_durum, cevap = v_cevap, cevap_at = case when v_cevap is distinct from o.cevap or p_durum <> o.durum then now() else cevap_at end where id = o.id;
  if o.user_id is not null and o.user_id <> auth.uid() and (v_cevap is distinct from o.cevap or (p_durum <> o.durum and p_durum <> 'okundu')) then
    v_etiket := case p_durum when 'planlandi' then 'Planlandı' when 'yapildi' then 'Yapıldı' when 'olmayacak' then 'Şimdilik yapılmayacak' when 'okundu' then 'Okundu' else 'Yeni' end;
    insert into inbox(vakif_id, user_id, kind, title, body, link)
    values (o.vakif_id, o.user_id, 'oneri', case o.tur when 'tesekkur' then 'Teşekkürün okundu' else 'Önerine cevap geldi' end,
      v_etiket || coalesce(' · ' || v_cevap, '') || ' · “' || left(o.metin, 80) || case when char_length(o.metin) > 80 then '…' else '' end || '”', '/oneri');
  end if;
end $$;

-- ad_duzelt/tel_duzelt/tel_gecerli kapatılmaz: profil_duzelt tetikleyicisi çağıranın yetkisiyle çalışır.
revoke all on function public.oneri_gonder(text, text, text, boolean), public.oneri_listem(), public.oneri_yonetim(), public.oneri_sayac(), public.oneri_cevapla(uuid, text, text) from public, anon;
grant execute on function public.oneri_gonder(text, text, text, boolean), public.oneri_listem(), public.oneri_yonetim(), public.oneri_sayac(), public.oneri_cevapla(uuid, text, text) to authenticated;
