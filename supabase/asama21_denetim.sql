-- Aşama 21 (2 Aralık 2026): denetim düzeltmeleri
-- 1) asama19'da eklenen duty_slots_user_gun, var olan duty_slots_user_date_idx ile aynıydı
drop index if exists public.duty_slots_user_gun;
-- 2) Giriş yapmamış (anon) kullanıcıya açık kalan SECURITY DEFINER işlevler
revoke execute on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
revoke execute on function public.my_data_export() from public, anon;
grant execute on function public.my_data_export() to authenticated;
revoke execute on function public.etkinlik_yetkili() from public, anon;
grant execute on function public.etkinlik_yetkili() to authenticated;
revoke execute on function public.vakitler(date, double precision, double precision) from public, anon;
grant execute on function public.vakitler(date, double precision, double precision) to authenticated;
-- hedef_kaydet yalnız tetikleyici olarak çalışır; kimse doğrudan çağırmasın
revoke execute on function public.hedef_kaydet() from public, anon, authenticated;
