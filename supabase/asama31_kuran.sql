-- Aşama 31 · Kur'ân-ı Kerîm okuyucu (12-13 Aralık 2026)
-- Kaynak: Diyanet İşleri Başkanlığı Açık Kaynak Kur'an API (https://api.diyanet.gov.tr, Bearer anahtar).
-- Anahtar yalnız edge function gizli değeri DIB_KURAN_API_TOKEN'da; istemciye ve depoya girmez.
-- Edge function "kuran" (verify_jwt kapalı; kimlik kuran_izin ile): kuran_izin() ile etkin kardeş mi bakar, sonra önbellekten ya da API'den verir.

-- Sayfa/sure listesi önbelleği: anahtar 'liste' ya da 'sayfa:N' (1-604). Yalnız service role okur/yazar.
create table if not exists public.kuran_onbellek (
  anahtar text primary key,
  veri jsonb not null,
  at timestamptz not null default now()
);
alter table public.kuran_onbellek enable row level security;
revoke all on public.kuran_onbellek from anon, authenticated;

-- Giriş yapmış, onaylı (etkin) kardeş mi?
create or replace function public.kuran_izin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles p where p.id = auth.uid() and p.status = 'active' and p.vakif_id is not null)
$$;
revoke execute on function public.kuran_izin() from public, anon;
grant execute on function public.kuran_izin() to authenticated;
