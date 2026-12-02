-- Aşama 26: Uygulamasız kardeş (2 Aralık 2026 gece, grup yöneticisi istedi)
-- Uygulamayı kullanmayan kardeşler de vakıfta kayıtlı olsun: okumasını grup yöneticisi/rehberi elle girer,
-- vazife (çay-ikram, Lahika), ev dersi, hatim cüzü, ders yoklaması bu kişilere de verilir.
-- profiles.hesapsiz = true: giriş hesabı yok. Bunun için profiles.id → auth.users bağı kaldırıldı;
--   hesap silinince profilin silinmesini artık auth.users üzerindeki tetikleyici yapıyor (eskiden ON DELETE CASCADE).
-- Uygulamasız kardeş: sohbete giremez, özel mesaj alamaz, mesaj tiklerinde alıcı sayılmaz,
--   gelen kutusuna satır yazılmaz (bildirim de gitmez), görev (yönetici/rehber/sorumlu) verilemez.
-- Sonradan uygulamaya katılırsa Onaylar'da "Eşleştir ve onayla": geçmişi yeni hesabına taşınır (uygulamasiz_esle).

alter table public.profiles add column if not exists hesapsiz boolean not null default false;
alter table public.profiles add column if not exists ekleyen uuid references public.profiles(id) on delete set null;
revoke update (hesapsiz, ekleyen) on public.profiles from anon, authenticated;
alter table public.reading_logs add column if not exists girdi uuid references public.profiles(id) on delete set null;

-- profiles.id artık auth.users'a bağlı değil (uygulamasız kardeşin giriş hesabı yok)
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.profiles'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass;
  if c is not null then execute format('alter table public.profiles drop constraint %I', c); end if;
end $$;

-- Hesap silinince profil de silinsin (eski ON DELETE CASCADE'in yerine)
create or replace function public.auth_kullanici_silindi() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.profiles where id = old.id;
  return old;
end $$;
revoke all on function public.auth_kullanici_silindi() from public, anon, authenticated;
create or replace trigger on_auth_user_deleted after delete on auth.users
  for each row execute function public.auth_kullanici_silindi();

-- Uygulamasız kardeşe gelen kutusu satırı yazılmaz (bildirim de gitmez)
create or replace function public.inbox_hesapsiz() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from profiles where id = new.user_id and hesapsiz) then return null; end if;
  return new;
end $$;
revoke all on function public.inbox_hesapsiz() from public, anon, authenticated;
create or replace trigger inbox_hesapsiz before insert on public.inbox
  for each row execute function public.inbox_hesapsiz();

-- Yetki: grup yöneticisi her kardeş için, grup rehberi kendi grubundakiler için
create or replace function public.hesapsiz_yetki(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_baskan() or (p_group is not null and exists (
    select 1 from groups g where g.id = p_group and g.lead_id = auth.uid() and g.vakif_id = my_vakif()))
$$;

-- Vakfın uygulamasız kardeşleri (istemci listelerde ayırmak için)
create or replace function public.hesapsiz_idler() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(id), '[]'::jsonb) from profiles
   where vakif_id = my_vakif() and hesapsiz and status = 'active'
$$;

-- Ekle
create or replace function public.uygulamasiz_ekle(p_ad text, p_tel text, p_group uuid, p_minor boolean, p_hedef int, p_takip boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid := my_vakif(); v_ad text := ad_duzelt(btrim(coalesce(p_ad, ''))); v_tel text := tel_duzelt(nullif(btrim(coalesce(p_tel, '')), ''));
  v_id uuid; v_var text;
begin
  if v is null then raise exception 'Üyelik gerekli'; end if;
  if p_group is not null and not exists (select 1 from groups where id = p_group and vakif_id = v) then raise exception 'Grup bulunamadı.'; end if;
  if not is_baskan() and (p_group is null or not hesapsiz_yetki(p_group)) then raise exception 'Yalnızca kendi grubuna kardeş ekleyebilirsin.'; end if;
  if coalesce(array_length(regexp_split_to_array(coalesce(v_ad, ''), '\s+'), 1), 0) < 2 then raise exception 'Adını ve soyadını birlikte yaz.'; end if;
  if v_tel is not null and not tel_gecerli(v_tel) then raise exception 'Telefonu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).'; end if;
  if v_tel is not null then
    select full_name into v_var from profiles where vakif_id = v and status in ('active', 'pending') and phone = v_tel limit 1;
    if v_var is not null then raise exception 'Bu telefonla kayıtlı bir kardeş var: %', v_var; end if;
  end if;
  insert into profiles (id, vakif_id, full_name, phone, role, group_id, daily_target, status, is_minor, okuma_takibi, approved_at, hesapsiz, ekleyen)
  values (gen_random_uuid(), v, v_ad, v_tel, 'talebe', p_group, greatest(1, least(coalesce(p_hedef, 10), 500)), 'active',
          coalesce(p_minor, false), coalesce(p_takip, true), now(), true, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Ad, telefon, 18 yaş altı (grup, hedef, okuma takibi mevcut ekranlardan)
create or replace function public.uygulamasiz_duzenle(p_id uuid, p_ad text, p_tel text, p_minor boolean)
returns void language plpgsql security definer set search_path = public as $$
declare u profiles%rowtype; v_tel text := tel_duzelt(nullif(btrim(coalesce(p_tel, '')), '')); v_var text;
begin
  select * into u from profiles where id = p_id and vakif_id = my_vakif() and status = 'active' and hesapsiz;
  if u.id is null then raise exception 'Kardeş bulunamadı.'; end if;
  if not hesapsiz_yetki(u.group_id) then raise exception 'Yetki yok'; end if;
  if v_tel is not null and not tel_gecerli(v_tel) then raise exception 'Telefonu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).'; end if;
  if v_tel is not null then
    select full_name into v_var from profiles where vakif_id = u.vakif_id and status in ('active', 'pending') and phone = v_tel and id <> u.id limit 1;
    if v_var is not null then raise exception 'Bu telefonla kayıtlı bir kardeş var: %', v_var; end if;
  end if;
  update profiles set full_name = coalesce(nullif(btrim(coalesce(p_ad, '')), ''), full_name), phone = v_tel,
         is_minor = coalesce(p_minor, is_minor)
   where id = u.id;
end $$;

-- Sil (yalnız grup yöneticisi; okumaları, vazifeleri de silinir)
create or replace function public.uygulamasiz_sil(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_baskan() then raise exception 'Uygulamasız kardeşi yalnızca grup yöneticisi siler.'; end if;
  delete from profiles where id = p_id and vakif_id = my_vakif() and hesapsiz;
  if not found then raise exception 'Kardeş bulunamadı.'; end if;
end $$;

-- Haftalık okuma girişi: 7 gün, kişi başına günlük Risale sayfası
create or replace function public.okuma_girisi(p_from date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v uuid := my_vakif(); b boolean := is_baskan(); f date := coalesce(p_from, week_start_of(tr_today()));
begin
  if v is null then raise exception 'Üyelik gerekli'; end if;
  if not b and not exists (select 1 from groups where lead_id = auth.uid() and vakif_id = v) then raise exception 'Yetki yok'; end if;
  return jsonb_build_object('from', f, 'today', tr_today(), 'is_baskan', b,
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.name), '[]'::jsonb)
                 from groups g where g.vakif_id = v and (b or g.lead_id = auth.uid())),
    'kisiler', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'ad', p.full_name, 'phone', p.phone, 'group_id', p.group_id, 'grup', g.name,
        'takip', p.okuma_takibi, 'hedef', p.daily_target,
        'gunler', (select coalesce(jsonb_object_agg(r.read_on, r.s), '{}'::jsonb) from (
                     select read_on, sum(pages) s from reading_logs
                      where user_id = p.id and content = 'risale' and read_on between f and f + 6 group by read_on) r)
      ) order by g.name nulls last, p.full_name), '[]'::jsonb)
      from profiles p left join groups g on g.id = p.group_id
      where p.vakif_id = v and p.status = 'active' and p.hesapsiz and (b or g.lead_id = auth.uid())));
end $$;

-- Kaydet: [{u, d, s}] — o günün Risale sayfası s olur (0 = sil)
create or replace function public.okuma_girisi_kaydet(p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare x jsonb; u profiles%rowtype; d date; s int; n int := 0; t date := tr_today();
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) > 400 then raise exception 'Geçersiz giriş.'; end if;
  for x in select * from jsonb_array_elements(p) loop
    select * into u from profiles where id = (x->>'u')::uuid and vakif_id = my_vakif() and status = 'active' and hesapsiz;
    if u.id is null then raise exception 'Kardeş bulunamadı.'; end if;
    if not hesapsiz_yetki(u.group_id) then raise exception 'Bu kardeşin okumasını giremezsin.'; end if;
    d := (x->>'d')::date;
    s := coalesce((x->>'s')::int, 0);
    if d is null or d > t then raise exception 'İleri bir güne okuma girilmez.'; end if;
    if d < t - 92 then raise exception 'Üç aydan eski bir güne okuma girilmez.'; end if;
    if s < 0 or s > 1000 then raise exception 'Sayfa sayısı 0 ile 1000 arasında olmalı.'; end if;
    delete from reading_logs where user_id = u.id and read_on = d and content = 'risale';
    if s > 0 then
      insert into reading_logs (id, vakif_id, user_id, read_on, pages, kind, content, girdi)
      values (gen_random_uuid(), u.vakif_id, u.id, d, s, 'okudum', 'risale', auth.uid());
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Vazife: uygulamasız kardeşin yerine sorumlu işaretler (kabul etti / yaptı / geri al)
create or replace function public.vazife_yerine(p_slot uuid, p_durum text) returns void
language plpgsql security definer set search_path = public as $$
declare s duty_slots%rowtype;
begin
  select * into s from duty_slots where id = p_slot and vakif_id = my_vakif();
  if s.id is null then raise exception 'Vazife bulunamadı.'; end if;
  if not (is_baskan() or manages_duty(s.duty_id)) then raise exception 'Yetki yok'; end if;
  if not exists (select 1 from profiles where id = s.user_id and hesapsiz) then raise exception 'Bunu kardeş kendisi işaretler.'; end if;
  if p_durum not in ('atandi', 'kabul', 'tamam') then raise exception 'Geçersiz durum.'; end if;
  if p_durum = 'tamam' and s.on_date > tr_today() then raise exception 'Vazife günü gelmeden tamamlandı denemez.'; end if;
  update duty_slots set status = p_durum, done_at = case when p_durum = 'tamam' then now() end, swap_to = null, swap_note = null
   where id = p_slot;
end $$;

-- Hatim: uygulamasız kardeşin cüzünü grup yöneticisi "okudu" diye işaretler
create or replace function public.hatim_yerine(p_hatim uuid, p_n int) returns void
language plpgsql security definer set search_path = public as $$
declare c hatim_cuz%rowtype; h hatims%rowtype; v_add int;
begin
  select * into h from hatims where id = p_hatim and vakif_id = my_vakif();
  if h.id is null or not is_baskan() then raise exception 'Yetki yok'; end if;
  if h.status <> 'acik' then raise exception 'Hatim kapandı.'; end if;
  select * into c from hatim_cuz where hatim_id = p_hatim and n = p_n for update;
  if c.user_id is null or not exists (select 1 from profiles where id = c.user_id and hesapsiz) then raise exception 'Bunu kardeş kendisi işaretler.'; end if;
  if c.done_at is not null then return; end if;
  v_add := greatest(0, 20 - c.pages);
  update hatim_cuz set pages = 20, done_at = now() where hatim_id = p_hatim and n = p_n;
  if v_add > 0 then
    insert into reading_logs (id, vakif_id, user_id, read_on, pages, kind, content, girdi)
    values (gen_random_uuid(), c.vakif_id, c.user_id, tr_today(), v_add, 'okudum', 'kuran', auth.uid());
  end if;
  perform hatim_check_finish(p_hatim);
end $$;

-- Eşleştir: katılım isteği gönderen yeni hesap = listedeki uygulamasız kardeş. İsteği onaylar, geçmişi taşır.
create or replace function public.uygulamasiz_esle(p_request uuid, p_shadow uuid, p_parent_ok boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r requests%rowtype; s profiles%rowtype; n profiles%rowtype; fk record; rw record; v_say int := 0; k int;
begin
  if not is_baskan() then raise exception 'Eşleştirmeyi yalnızca grup yöneticisi yapar.'; end if;
  select * into r from requests where id = p_request and vakif_id = my_vakif() and type = 'join' and status = 'pending';
  if r.id is null then raise exception 'İstek bulunamadı'; end if;
  select * into s from profiles where id = p_shadow and vakif_id = r.vakif_id and hesapsiz and status = 'active';
  if s.id is null then raise exception 'Uygulamasız kardeş bulunamadı.'; end if;
  perform decide_join(p_request, true, s.group_id, s.daily_target, p_parent_ok);
  select * into n from profiles where id = r.user_id;
  update profiles set okuma_takibi = s.okuma_takibi, is_minor = n.is_minor or s.is_minor, phone = coalesce(n.phone, s.phone),
         current_book_id = coalesce(n.current_book_id, s.current_book_id),
         current_section_id = coalesce(n.current_section_id, s.current_section_id)
   where id = n.id;
  delete from inbox where user_id = s.id;
  for fk in
    select c.conrelid::regclass as t, a.attname as col
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
     where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and c.conrelid <> 'public.profiles'::regclass
  loop
    begin
      execute format('update %s set %I = $1 where %I = $2', fk.t, fk.col, fk.col) using n.id, s.id;
      get diagnostics k = row_count;
      v_say := v_say + k;
    exception when unique_violation then
      for rw in execute format('select ctid as c from %s where %I = $1', fk.t, fk.col) using s.id loop
        begin
          execute format('update %s set %I = $1 where ctid = $2', fk.t, fk.col) using n.id, rw.c;
          v_say := v_say + 1;
        exception when unique_violation then
          execute format('delete from %s where ctid = $1', fk.t) using rw.c;
        end;
      end loop;
    end;
  end loop;
  update profiles set ekleyen = n.id where ekleyen = s.id;
  delete from profiles where id = s.id;
  insert into inbox (vakif_id, user_id, kind, title, body)
  values (r.vakif_id, n.id, 'hosgeldin', 'Geçmiş kayıtların hesabında',
          'Uygulamayı kullanmadan önce senin için girilen okumalar, vazifeler ve cüzler artık kendi hesabında. Hayırlı olsun.');
  return jsonb_build_object('tasinan', v_say);
end $$;

revoke all on function public.hesapsiz_yetki(uuid) from public, anon;
revoke all on function public.hesapsiz_idler() from public, anon;
revoke all on function public.uygulamasiz_ekle(text, text, uuid, boolean, int, boolean) from public, anon;
revoke all on function public.uygulamasiz_duzenle(uuid, text, text, boolean) from public, anon;
revoke all on function public.uygulamasiz_sil(uuid) from public, anon;
revoke all on function public.okuma_girisi(date) from public, anon;
revoke all on function public.okuma_girisi_kaydet(jsonb) from public, anon;
revoke all on function public.vazife_yerine(uuid, text) from public, anon;
revoke all on function public.hatim_yerine(uuid, int) from public, anon;
revoke all on function public.uygulamasiz_esle(uuid, uuid, boolean) from public, anon;
grant execute on function public.hesapsiz_yetki(uuid) to authenticated;
grant execute on function public.hesapsiz_idler() to authenticated;
grant execute on function public.uygulamasiz_ekle(text, text, uuid, boolean, int, boolean) to authenticated;
grant execute on function public.uygulamasiz_duzenle(uuid, text, text, boolean) to authenticated;
grant execute on function public.uygulamasiz_sil(uuid) to authenticated;
grant execute on function public.okuma_girisi(date) to authenticated;
grant execute on function public.okuma_girisi_kaydet(jsonb) to authenticated;
grant execute on function public.vazife_yerine(uuid, text) to authenticated;
grant execute on function public.hatim_yerine(uuid, int) to authenticated;
grant execute on function public.uygulamasiz_esle(uuid, uuid, boolean) to authenticated;

-- ---------- Canlı tanımlara yama (metin üzerinden, tam bir kez) ----------
create or replace function pg_temp.yama(d text, a text, b text) returns text language plpgsql as $$
declare n int := (length(d) - length(replace(d, a, ''))) / greatest(length(a), 1);
begin
  if n <> 1 then raise exception 'Yama yeri % kez bulundu: %', n, left(a, 60); end if;
  return replace(d, a, b);
end $$;

do $$
declare d text;
begin
  -- Uygulamasız kardeşin telefonu silinebilir
  d := pg_get_functiondef('public.profil_duzelt()'::regprocedure);
  if position('hesapsiz' in d) = 0 then
    d := pg_temp.yama(d, 'if old.phone is not null and new.phone is null then',
                         'if old.phone is not null and new.phone is null and not coalesce(new.hesapsiz, false) then');
    execute d;
  end if;

  -- Kişi detayı: hesapsiz, ekleyen
  d := pg_get_functiondef('public.member_detail(uuid)'::regprocedure);
  if position('hesapsiz' in d) = 0 then
    d := pg_temp.yama(d, '''okuma_takibi'', u.okuma_takibi,',
      '''okuma_takibi'', u.okuma_takibi, ''hesapsiz'', u.hesapsiz, ''ekleyen'', (select full_name from profiles where id = u.ekleyen),');
    execute d;
  end if;

  -- Talebe listesi: hesapsiz
  d := pg_get_functiondef('public.uye_listesi()'::regprocedure);
  if position('hesapsiz' in d) = 0 then
    d := pg_temp.yama(d, '''okuma'', p.okuma_takibi,', '''okuma'', p.okuma_takibi, ''hesapsiz'', p.hesapsiz,');
    execute d;
  end if;

  -- Görev verilemez
  d := pg_get_functiondef('public.uye_yetki_ver(uuid,text,uuid,boolean)'::regprocedure);
  if position('hesapsiz' in d) = 0 then
    d := pg_temp.yama(d, 'if u.id is null then raise exception ''Kişi bulunamadı.''; end if;',
      'if u.id is null then raise exception ''Kişi bulunamadı.''; end if;
  if u.hesapsiz and v_on then raise exception ''Uygulamayı kullanmayan kardeşe görev verilemez; önce uygulamaya katılması gerekir.''; end if;');
    execute d;
  end if;

  -- Özel mesaj yok
  d := pg_get_functiondef('public.ozel_izin(uuid,uuid)'::regprocedure);
  if position('hesapsiz' in d) = 0 then
    d := pg_temp.yama(d, 'if coalesce(a.is_minor, false) or coalesce(b.is_minor, false) then',
      'if coalesce(a.hesapsiz, false) or coalesce(b.hesapsiz, false) then return ''Bu kardeş uygulamayı kullanmıyor.''; end if;
  if coalesce(a.is_minor, false) or coalesce(b.is_minor, false) then');
    execute d;
  end if;

  -- Mesaj tiklerinde alıcı sayılmaz
  d := pg_get_functiondef('public.sohbet_alicilar(uuid)'::regprocedure);
  if position('hesapsiz' in d) = 0 then
    d := pg_temp.yama(d, 'join profiles p on p.vakif_id = s.vakif_id and p.status = ''active''',
                         'join profiles p on p.vakif_id = s.vakif_id and p.status = ''active'' and not p.hesapsiz');
    execute d;
  end if;

  -- Onaylar: aynı telefon ya da aynı adla kayıtlı uygulamasız kardeş
  d := pg_get_functiondef('public.pending_requests()'::regprocedure);
  if position('esles' in d) = 0 then
    d := pg_temp.yama(d, '''group_name'', g.name) x',
      '''group_name'', g.name,
      ''esles'', (select jsonb_build_object(''id'', h.id, ''ad'', h.full_name, ''phone'', h.phone, ''grup'', hg.name,
                   ''gun'', (select count(distinct read_on) from reading_logs where user_id = h.id),
                   ''vazife'', (select count(*) from duty_slots where user_id = h.id),
                   ''cuz'', (select count(*) from hatim_cuz where user_id = h.id))
                 from profiles h left join groups hg on hg.id = h.group_id
                where r.type = ''join'' and h.vakif_id = r.vakif_id and h.hesapsiz and h.status = ''active''
                  and ((p.phone is not null and h.phone = p.phone) or h.full_name = p.full_name)
                order by (h.phone is not distinct from p.phone) desc limit 1)) x');
    execute d;
  end if;
end $$;
