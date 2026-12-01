-- Aşama 14b (1 Aralık akşam): grubun ev dersi Vazife tanımlarından kaldırılamaz; Gruplar sayfasındaki soruyla (ev_dersi_ayarla) kapanır.
-- Neden: 20:17'de Vazife tanımları sayfasından iki grubun ev dersi de silinmiş, gruplar "ev dersi var" görünürken ev dersi kapalı kalmıştı.
create or replace function public.duty_remove(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_baskan() then raise exception 'Vazifeleri yalnızca grup yöneticisi kaldırabilir.'; end if;
  if exists(select 1 from duties where id = p_id and group_id is not null and active) then
    raise exception 'Grubun ev dersi Gruplar sayfasından kapatılır (“Bu grupta ev dersi var mı?” › Hayır).';
  end if;
  update duties set active = false where id = p_id and vakif_id = my_vakif();
  delete from duty_slots where duty_id = p_id and on_date >= tr_today();
  delete from duty_managers where duty_id = p_id;
end $$;
