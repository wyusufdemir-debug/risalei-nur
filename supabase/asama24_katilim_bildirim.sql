-- Aşama 24: Katılım ve hedef isteği bildirimi (2 Aralık 2026 akşam, grup yöneticisi "katılım ve onay için bildirim gelmiyor" dedi)
-- Sorun: request_join / request_target istek satırını yazıyordu ama grup yöneticilerine hiçbir şey göndermiyordu
-- (2 Aralık 21:00–21:09 arası üç katılım isteği bildirimsiz kaldı). Onay tarafında "Hoş geldin" gelen kutusuna yazılıyordu
-- ama yeni kardeşlerin hiçbirinde telefon bildirimi açık değildi (onay bekleme ekranında açma imkânı yoktu; istemcide düzeltildi).
-- Çözüm: requests'e bekleyen istek eklenince vakfın etkin grup yöneticilerine gelen kutusu satırı (inbox_push telefona da gönderir);
-- istek karara bağlanınca (onay/ret/geri çekme) o bildirim bütün grup yöneticilerinde okunmuş olur.

create or replace function public.istek_bildir() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ad text; v_baslik text; v_metin text; v_kind text;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.type not in ('join', 'target') then return null; end if;
    v_ad := coalesce(nullif(new.payload->>'full_name', ''), (select full_name from profiles where id = new.user_id), 'Bir kardeş');
    if new.type = 'join' then
      v_kind := 'katilim';
      v_baslik := 'Yeni katılım isteği';
      v_metin := v_ad || ' vakfa katılmak istiyor.'
        || case when coalesce((new.payload->>'is_minor')::boolean, false) then ' 18 yaş altı; onaydan önce velisiyle konuşun.' else ' Onaylar’dan onaylayabilirsin.' end;
    else
      v_kind := 'hedef_istek';
      v_baslik := 'Hedef değişikliği isteği';
      v_metin := v_ad || ' günlük hedefini ' || coalesce(new.payload->>'from', '?') || ' sayfadan ' || coalesce(new.payload->>'to', '?') || ' sayfaya değiştirmek istiyor.'
        || case when coalesce(new.payload->>'reason', '') <> '' then ' Sebep: ' || left(new.payload->>'reason', 120) else '' end;
    end if;
    insert into inbox (vakif_id, user_id, kind, title, body, link, created_at)
    select new.vakif_id, p.id, v_kind, v_baslik, v_metin, '/y/onaylar', new.created_at
    from profiles p
    where p.vakif_id = new.vakif_id and p.status = 'active' and p.role = 'baskan' and p.id <> new.user_id;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending' then
    update inbox set read = true
    where vakif_id = new.vakif_id and not read and kind in ('katilim', 'hedef_istek') and created_at = old.created_at;
  end if;
  return null;
exception when others then
  raise warning 'istek_bildir: %', sqlerrm;
  return null;
end $$;

revoke all on function public.istek_bildir() from public, anon, authenticated;

create or replace trigger requests_bildir
  after insert or update of status on public.requests
  for each row execute function public.istek_bildir();
