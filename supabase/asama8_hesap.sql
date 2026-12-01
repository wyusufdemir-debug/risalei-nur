-- Aşama 8: verilerimi indir + hesabımı sil (gizlilik sayfasında söz verildi).
-- Silme: auth.users satırı silinir; profiles ve kişisel kayıtlar yabancı anahtarlarla zincirleme silinir,
-- başkalarına ait kayıtlardaki izler (oluşturan, kaydeden) boşa çekilir; hatimdeki cüzü boşa çıkar.

create or replace function my_data_export()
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
    'bildirim_cihazlari', (select coalesce(jsonb_agg(jsonb_build_object('cihaz', x.ua, 'eklendi', x.created_at)), '[]'::jsonb) from push_subs x where x.user_id = me)
  );
end $$;
grant execute on function my_data_export() to authenticated;

create or replace function delete_my_account(p_confirm text)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); p profiles%rowtype; v_others int; v_baskans int;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if upper(btrim(coalesce(p_confirm, ''))) not in ('SİL', 'SIL') then raise exception 'Onay için SİL yaz.'; end if;
  select * into p from profiles where id = me;
  if p.role = 'baskan' and p.vakif_id is not null then
    select count(*) into v_others from profiles where vakif_id = p.vakif_id and id <> me and status in ('active', 'pending');
    select count(*) into v_baskans from profiles where vakif_id = p.vakif_id and id <> me and role = 'baskan' and status = 'active';
    if v_others > 0 and v_baskans = 0 then
      raise exception 'Vakfın tek grup yöneticisi sensin. Önce Talebeler ekranından bir kardeşi grup yöneticisi yap, sonra hesabını sil.';
    end if;
  end if;
  delete from push_subs where user_id = me;
  delete from auth.users where id = me;
  return true;
end $$;
grant execute on function delete_my_account(text) to authenticated;
