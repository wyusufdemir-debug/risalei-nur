-- Aşama 17 · Talebeler sade liste + kişi detayından görev ve yetki verme (1 Aralık 2026 gece, grup yöneticisinin isteği)
-- Talebeler listesi okuma sayıları yerine kişileri ve görevlerini gösterir (okuma için Okuma raporu var).
-- Kişi detayında grup yöneticisi tek yerden görev verir/alır: grup yöneticisi, grup rehberi, etkinlik sorumlusu,
-- vazife sorumlusu (her vazife ve grup ev dersi için), ders kaydı sorumlusu (her ders için).

-- Liste: grup yöneticisi bütün vakfı, grup rehberi kendi grubunu görür
create or replace function public.uye_listesi() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; v_b boolean := is_baskan();
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then raise exception 'Yetki yok'; end if;
  if not v_b and not exists(select 1 from groups where lead_id = me.id) then raise exception 'Yetki yok'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.full_name, 'phone', p.phone, 'group_id', p.group_id, 'group', g.name, 'role', p.role, 'is_minor', p.is_minor,
      'rehber', (select string_agg(x.name, ', ') from groups x where x.lead_id = p.id),
      'etkinlik', p.etkinlik_sorumlusu,
      'vazife', (select coalesce(jsonb_agg(d.name order by d.name), '[]'::jsonb) from duty_managers m join duties d on d.id = m.duty_id and d.active where m.user_id = p.id),
      'ders', (select coalesce(jsonb_agg(l.name order by l.name), '[]'::jsonb) from lessons l where l.recorder_id = p.id and l.active)
    ) order by p.full_name), '[]'::jsonb)
    from profiles p left join groups g on g.id = p.group_id
    where p.vakif_id = me.vakif_id and p.status = 'active'
      and (v_b or exists(select 1 from groups x where x.id = p.group_id and x.lead_id = me.id)));
end $$;

-- Bir kişinin görevleri (yalnız grup yöneticisi)
create or replace function public.uye_yetkileri(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u profiles%rowtype; g groups%rowtype;
begin
  if not is_baskan() then raise exception 'Görevleri yalnızca grup yöneticisi düzenler.'; end if;
  select * into u from profiles where id = p_user and vakif_id = my_vakif() and status = 'active';
  if u.id is null then raise exception 'Kişi bulunamadı.'; end if;
  select * into g from groups where id = u.group_id;
  return jsonb_build_object(
    'id', u.id, 'name', u.full_name, 'role', u.role, 'is_minor', u.is_minor, 'ben', u.id = auth.uid(),
    'yonetici_sayisi', (select count(*) from profiles where vakif_id = u.vakif_id and status = 'active' and role = 'baskan'),
    'group', case when g.id is not null then jsonb_build_object('id', g.id, 'name', g.name, 'lead_id', g.lead_id,
                'lead', (select full_name from profiles where id = g.lead_id)) end,
    'rehber_diger', (select coalesce(jsonb_agg(x.name), '[]'::jsonb) from groups x where x.lead_id = u.id and x.id is distinct from u.group_id),
    'etkinlik', u.etkinlik_sorumlusu,
    'vazifeler', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'ev', d.group_id is not null,
                    'on', exists(select 1 from duty_managers m where m.duty_id = d.id and m.user_id = u.id),
                    'diger', (select string_agg(p.full_name, ', ') from duty_managers m join profiles p on p.id = m.user_id where m.duty_id = d.id and m.user_id <> u.id))
                  order by d.group_id is not null, d.name), '[]'::jsonb)
                  from duties d where d.vakif_id = u.vakif_id and d.active),
    'dersler', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'on', l.recorder_id = u.id,
                  'diger', case when l.recorder_id is not null and l.recorder_id <> u.id then (select full_name from profiles where id = l.recorder_id) end) order by l.name), '[]'::jsonb)
                from lessons l where l.vakif_id = u.vakif_id and l.active)
  );
end $$;

-- Görev ver / al (yalnız grup yöneticisi). p_tur: yonetici | rehber | etkinlik | vazife | ders
create or replace function public.uye_yetki_ver(p_user uuid, p_tur text, p_ref uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare u profiles%rowtype; v_g groups%rowtype; v_d duties%rowtype; v_l lessons%rowtype; v_on boolean := coalesce(p_on, false); v_eski uuid;
begin
  if not is_baskan() then raise exception 'Görevleri yalnızca grup yöneticisi düzenler.'; end if;
  select * into u from profiles where id = p_user and vakif_id = my_vakif() and status = 'active';
  if u.id is null then raise exception 'Kişi bulunamadı.'; end if;

  if p_tur = 'yonetici' then
    if not v_on and u.role = 'baskan' and not exists(select 1 from profiles where vakif_id = u.vakif_id and role = 'baskan' and status = 'active' and id <> u.id) then
      raise exception 'Vakıfta en az bir grup yöneticisi kalmalı.';
    end if;
    if (u.role = 'baskan') = v_on then return; end if;
    if v_on and u.is_minor then raise exception '18 yaş altı bir kardeş grup yöneticisi yapılamaz.'; end if;
    update profiles set role = case when v_on then 'baskan' else 'talebe' end where id = u.id;
    if u.id <> auth.uid() then
      insert into inbox(vakif_id, user_id, kind, title, body, link) values (u.vakif_id, u.id, 'vazife',
        case when v_on then 'Grup yöneticisi oldun' else 'Grup yöneticiliğin sona erdi' end,
        case when v_on then 'Artık vakfı birlikte yönetiyoruz: onaylar, gruplar, dersler, vazifeler ve duyurular sende de açık. Hizmetin bereketli olsun.'
             else 'Grup yöneticiliğin sona erdi. Emeklerin için Allah razı olsun.' end, '/');
    end if;

  elsif p_tur = 'rehber' then
    select * into v_g from groups where id = coalesce(p_ref, u.group_id) and vakif_id = u.vakif_id;
    if v_g.id is null then raise exception 'Önce kardeşi bir gruba yerleştir.'; end if;
    if v_on then
      if v_g.lead_id = u.id then return; end if;
      v_eski := v_g.lead_id;
      update groups set lead_id = u.id where id = v_g.id;
      if v_eski is not null and v_eski <> auth.uid() then
        insert into inbox(vakif_id, user_id, kind, title, body, link) values (u.vakif_id, v_eski, 'vazife', 'Grup rehberliği',
          format('%s grubunun rehberliği %s kardeşimize geçti. Emeklerin için Allah razı olsun.', v_g.name, u.full_name), '/');
      end if;
      if u.id <> auth.uid() then
        insert into inbox(vakif_id, user_id, kind, title, body, link) values (u.vakif_id, u.id, 'vazife', 'Grup rehberi oldun',
          format('%s grubunun rehberisin: grubundaki kardeşlerin okumasını, raporunu ve hâl-hatırını takip edersin. Allah kolaylık versin.', v_g.name), '/y');
      end if;
    else
      if v_g.lead_id is distinct from u.id then return; end if;
      update groups set lead_id = null where id = v_g.id;
      if u.id <> auth.uid() then
        insert into inbox(vakif_id, user_id, kind, title, body, link) values (u.vakif_id, u.id, 'vazife', 'Grup rehberliği',
          format('%s grubunun rehberliğin sona erdi. Emeklerin için Allah razı olsun.', v_g.name), '/');
      end if;
    end if;

  elsif p_tur = 'etkinlik' then
    if u.etkinlik_sorumlusu = v_on then return; end if;
    update profiles set etkinlik_sorumlusu = v_on where id = u.id;
    if u.id <> auth.uid() then
      insert into inbox(vakif_id, user_id, kind, title, body, link) values (u.vakif_id, u.id, 'vazife',
        case when v_on then 'Etkinlik sorumlusu oldun' else 'Etkinlik sorumluluğu' end,
        case when v_on then 'Kamp, gezi, etkinlik ve anketleri artık sen de açıp yönetebilirsin: program, kayıtlar, ödeme, araç, duyuru. Etkinlikler sayfasından başlayabilirsin. Hizmetin bereketli olsun.'
             else 'Etkinlik sorumluluğun sona erdi. Emeklerin için Allah razı olsun.' end, '/etkinlik');
    end if;

  elsif p_tur = 'vazife' then
    select * into v_d from duties where id = p_ref and vakif_id = u.vakif_id and active;
    if v_d.id is null then raise exception 'Vazife bulunamadı.'; end if;
    if v_on then
      insert into duty_managers(duty_id, user_id, vakif_id) values (v_d.id, u.id, u.vakif_id) on conflict do nothing;
      if found and u.id <> auth.uid() then
        insert into inbox(vakif_id, user_id, kind, title, body, link) values (u.vakif_id, u.id, 'vazife',
          case when v_d.group_id is not null then 'Ev dersi sorumluluğu' else 'Vazife sorumluluğu' end,
          case when v_d.group_id is not null then format('%s: dersin günü ve saati, kimlerin evinde yapılacağı ve sırası sende. Hizmetin bereketli olsun.', v_d.name)
               else format('“%s” vazifesinin takvimini sen tanzim edeceksin. Hizmetin bereketli olsun.', v_d.name) end,
          case when v_d.group_id is not null then '/evsira/' || v_d.id else '/vazife' end);
      end if;
    else
      delete from duty_managers where duty_id = v_d.id and user_id = u.id;
      if found and u.id <> auth.uid() then
        insert into inbox(vakif_id, user_id, kind, title, body, link) values (u.vakif_id, u.id, 'vazife', 'Vazife sorumluluğu',
          format('“%s” sorumluluğun sona erdi. Emeklerin için Allah razı olsun.', v_d.name), '/vazife');
      end if;
    end if;

  elsif p_tur = 'ders' then
    select * into v_l from lessons where id = p_ref and vakif_id = u.vakif_id and active;
    if v_l.id is null then raise exception 'Ders bulunamadı.'; end if;
    if v_on then
      if v_l.recorder_id = u.id then return; end if;
      update lessons set recorder_id = u.id where id = v_l.id;
      if u.id <> auth.uid() then
        insert into inbox(vakif_id, user_id, kind, title, body, link) values (u.vakif_id, u.id, 'vazife', 'Ders sorumlusu oldun',
          format('%s için ders sonu kaydını (nerede kalındı, kimler geldi) sen gireceksin. Allah kolaylık versin.', v_l.name), '/program');
      end if;
    else
      if v_l.recorder_id is distinct from u.id then return; end if;
      update lessons set recorder_id = null where id = v_l.id;
    end if;

  else
    raise exception 'Geçersiz görev.';
  end if;
end $$;

revoke all on function public.uye_listesi(), public.uye_yetkileri(uuid), public.uye_yetki_ver(uuid, text, uuid, boolean) from public, anon;
grant execute on function public.uye_listesi(), public.uye_yetkileri(uuid), public.uye_yetki_ver(uuid, text, uuid, boolean) to authenticated;
