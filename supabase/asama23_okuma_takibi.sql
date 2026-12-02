-- Aşama 23: Okuma takibi listesi (2 Aralık 2026, grup yöneticisi istedi)
-- Bazı kardeşlerin okuması takip edilmez; onlar namaz vakti, ev dersi, vazife, kütüphane gibi bölümleri kullanır.
-- profiles.okuma_takibi (varsayılan açık). Kapalıysa:
--   okuma_raporu'nda yok (sayısı 'takipsiz' olarak döner) · admin_overview istatistiklerine girmez, "hâl-hatır" listesine düşmez
--   (members listesinde 'okuma' bayrağıyla durur; başka ekranlar bu listeyi kişi listesi olarak kullanıyor)
--   akşam okuma hatırlatması gitmez · vakfın bahçesinde ağacı yok
--   kendi ana sayfasında hedef kartı, Nur Bahçesi ve haftalık sayılar görünmez (istemci, my_membership.okuma_takibi)
-- Yalnız grup yöneticisi değiştirir: okuma_takibi_kaydet (liste) ve okuma_takibi_ayarla (tek kişi). Kardeş kendisi değiştiremez
-- (profiles'ta sütun güncelleme izni yok).

alter table public.profiles add column if not exists okuma_takibi boolean not null default true;
revoke update (okuma_takibi) on public.profiles from anon, authenticated;

-- Liste: dizideki kardeşler takipte, vakfın diğer etkin kardeşleri değil. Dönen: değişen kişi sayısı.
create or replace function public.okuma_takibi_kaydet(p_takipte uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare v uuid := my_vakif(); n int;
begin
  if v is null or not is_baskan() then raise exception 'Okuma takibini yalnızca grup yöneticisi değiştirebilir.'; end if;
  update profiles p set okuma_takibi = (p.id = any(coalesce(p_takipte, '{}'::uuid[])))
   where p.vakif_id = v and p.status = 'active'
     and p.okuma_takibi is distinct from (p.id = any(coalesce(p_takipte, '{}'::uuid[])));
  get diagnostics n = row_count;
  return n;
end $$;

-- Tek kişi (kişi detayındaki anahtar)
create or replace function public.okuma_takibi_ayarla(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid := my_vakif();
begin
  if v is null or not is_baskan() then raise exception 'Okuma takibini yalnızca grup yöneticisi değiştirebilir.'; end if;
  update profiles set okuma_takibi = coalesce(p_on, true) where id = p_user and vakif_id = v and status = 'active';
  if not found then raise exception 'Kardeş bulunamadı.'; end if;
end $$;

revoke all on function public.okuma_takibi_kaydet(uuid[]) from public, anon;
revoke all on function public.okuma_takibi_ayarla(uuid, boolean) from public, anon;
grant execute on function public.okuma_takibi_kaydet(uuid[]) to authenticated;
grant execute on function public.okuma_takibi_ayarla(uuid, boolean) to authenticated;

-- ---------- Canlı tanımlara yama (metin üzerinden, tam bir kez) ----------
create or replace function pg_temp.yama(d text, a text, b text) returns text language plpgsql as $$
declare n int := (length(d) - length(replace(d, a, ''))) / greatest(length(a), 1);
begin
  if n <> 1 then raise exception 'Yama yeri % kez bulundu: %', n, left(a, 60); end if;
  return replace(d, a, b);
end $$;

do $$
declare d text; k int; a text; a2 text;
begin
  -- Rapor: yalnız takiptekiler; takipte olmayanların sayısı ayrıca
  d := pg_get_functiondef('public.okuma_raporu(date,date,uuid)'::regprocedure);
  if position('okuma_takibi' in d) = 0 then
    d := pg_temp.yama(d, 'where p.vakif_id = v and p.status = ''active'' and (b or g.lead_id = auth.uid())',
                         'where p.vakif_id = v and p.status = ''active'' and p.okuma_takibi and (b or g.lead_id = auth.uid())');
    d := pg_temp.yama(d, 'return jsonb_build_object(''from'', f,',
      'return jsonb_build_object(''takipsiz'', (select count(*) from profiles p left join groups g on g.id = p.group_id '
      || 'where p.vakif_id = v and p.status = ''active'' and not p.okuma_takibi and (b or g.lead_id = auth.uid()) '
      || 'and (p_group is null or p.group_id = p_group)), ''from'', f,');
    execute d;
  end if;

  -- Panel: kişi listesi tam kalır ('okuma' bayrağıyla), istatistikler yalnız takiptekilerden
  d := pg_get_functiondef('public.admin_overview(date,uuid)'::regprocedure);
  if position('okuma_takibi' in d) = 0 then
    d := pg_temp.yama(d, 'declare v_v uuid := my_vakif();', 'declare v_tr jsonb; v_v uuid := my_vakif();');
    d := pg_temp.yama(d, ', p.role, coalesce(p.approved_at, p.created_at) joined', ', p.role, p.okuma_takibi okuma, coalesce(p.approved_at, p.created_at) joined');
    d := pg_temp.yama(d, '''idle'', (coalesce(w.last_read,', '''okuma'', m.okuma, ''idle'', m.okuma and (coalesce(w.last_read,');
    a := 'into v_rows from m left join w on w.user_id = m.id;';
    a2 := a || ' v_tr := (select coalesce(jsonb_agg(r), ''[]''::jsonb) from jsonb_array_elements(v_rows) r where (r->>''okuma'')::boolean);';
    d := pg_temp.yama(d, a, a2);
    k := position(a2 in d) + length(a2) - 1;  -- buradan sonraki istatistikler v_tr'den
    d := left(d, k) || replace(replace(substr(d, k + 1), 'jsonb_array_elements(v_rows)', 'jsonb_array_elements(v_tr)'), 'jsonb_array_length(v_rows)', 'jsonb_array_length(v_tr)');
    d := pg_temp.yama(d, '''members'', v_rows,', '''members'', v_rows, ''takipsiz'', jsonb_array_length(v_rows) - jsonb_array_length(v_tr),');
    execute d;
  end if;

  -- Akşam okuma hatırlatması
  d := pg_get_functiondef('public.push_daily_reminder()'::regprocedure);
  if position('okuma_takibi' in d) = 0 then
    d := pg_temp.yama(d, 'where p.status = ''active'' and coalesce((p.prefs->>''push_daily'')::boolean, true)',
                         'where p.status = ''active'' and p.okuma_takibi and coalesce((p.prefs->>''push_daily'')::boolean, true)');
    execute d;
  end if;

  -- Vakfın bahçesi
  d := pg_get_functiondef('public.bahce()'::regprocedure);
  if position('okuma_takibi' in d) = 0 then
    d := pg_temp.yama(d, 'from profiles where vakif_id = v and status = ''active'')', 'from profiles where vakif_id = v and status = ''active'' and okuma_takibi)');
    execute d;
  end if;

  -- Kişi bilgileri
  d := pg_get_functiondef('public.my_membership()'::regprocedure);
  if position('okuma_takibi' in d) = 0 then
    d := pg_temp.yama(d, '''daily_target'', p.daily_target, ''is_minor'', p.is_minor,', '''daily_target'', p.daily_target, ''okuma_takibi'', p.okuma_takibi, ''is_minor'', p.is_minor,');
    execute d;
  end if;
  d := pg_get_functiondef('public.uye_listesi()'::regprocedure);
  if position('okuma_takibi' in d) = 0 then
    d := pg_temp.yama(d, '''etkinlik'', p.etkinlik_sorumlusu,', '''etkinlik'', p.etkinlik_sorumlusu, ''okuma'', p.okuma_takibi,');
    execute d;
  end if;
  d := pg_get_functiondef('public.member_detail(uuid)'::regprocedure);
  if position('okuma_takibi' in d) = 0 then
    d := pg_temp.yama(d, '''is_minor'', u.is_minor, ''parent_approved'', u.parent_approved,', '''is_minor'', u.is_minor, ''parent_approved'', u.parent_approved, ''okuma_takibi'', u.okuma_takibi,');
    execute d;
  end if;
end $$;
