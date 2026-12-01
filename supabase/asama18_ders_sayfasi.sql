-- Aşama 18 (1 Aralık 2026 gece): ders sayfası iyileştirmeleri
-- 1) Bildirmeyenlere hatırlat: grup yöneticisi ya da dersin kayıt sorumlusu, katılım bildirmeyen kardeşlere gelen kutusu (+ telefona bildirim) gönderir.
--    Aynı kişiye aynı ders/tarih için 6 saatte bir kez.
-- 2) Ders bitince kayıt hatırlatması: ders bittiği an (5 dakikalık cron), o gün kaydı girilmemişse kayıt sorumlusuna, yoksa grup yöneticilerine
--    "Ders bitti: nerede kaldınız, kimler geldi?" bildirimi. Bitişten sonraki 30 dakika içinde bir kez. Gece yarısını aşan dersler kapsam dışı.

create or replace function public.lesson_remind_rsvp(p_lesson uuid, p_date date) returns int
language plpgsql security definer set search_path = public as $$
declare l lessons%rowtype; e lesson_exceptions%rowtype; v_start time; v_link text; v_title text; n int;
begin
  select * into l from lessons where id = p_lesson and vakif_id = my_vakif() and active;
  if l.id is null or not lesson_can_manage(l) then raise exception 'Yetkin yok.'; end if;
  if not l.rsvp then raise exception 'Bu derste katılım sorulmuyor.'; end if;
  if p_date < tr_today() or not lesson_on(l, p_date) then raise exception 'Bu tarih için hatırlatma gönderilemez.'; end if;
  select * into e from lesson_exceptions where lesson_id = l.id and on_date = p_date;
  if e.kind = 'iptal' then raise exception 'Bu tarihte ders yok.'; end if;
  v_start := coalesce(e.start_time, lesson_start(l, p_date));
  v_link := '/ders/' || l.id || '/' || p_date;
  v_title := l.name || ': katılımını bildir';
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select l.vakif_id, p.id, 'program', v_title,
    format('%s %s. Gelip gelmeyeceğini ve yanında misafir olup olmadığını bildirir misin?', tr_date(p_date), to_char(v_start, 'HH24:MI')), v_link
  from profiles p
  where lesson_member(l, p.id) and p.id <> auth.uid()
    and not exists(select 1 from lesson_rsvps r where r.lesson_id = l.id and r.on_date = p_date and r.user_id = p.id)
    and not exists(select 1 from inbox i where i.user_id = p.id and i.link = v_link and i.title = v_title and i.created_at > now() - interval '6 hours');
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.lesson_remind_rsvp(uuid, date) from public, anon;
grant execute on function public.lesson_remind_rsvp(uuid, date) to authenticated;

create or replace function public.lesson_log_remind() returns int
language plpgsql security definer set search_path = public as $$
declare v_today date := tr_today(); v_now timestamp := now() at time zone 'Europe/Istanbul'; n int;
begin
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select x.vakif_id, u.id, 'program', 'Ders bitti: ' || x.name,
    'Nerede kaldınız, kimler geldi? Kaydı girince kaldığınız yer bir sonraki derste herkese görünür.', '/ders/' || x.id || '/' || v_today
  from (
    select l.id, l.vakif_id, l.name, l.recorder_id,
      v_today + prog_end(coalesce(e.start_time, lesson_start(l, v_today)), case when e.kind = 'ozel' and e.program is not null then e.program else l.program end) as bitis
    from lessons l left join lesson_exceptions e on e.lesson_id = l.id and e.on_date = v_today
    where l.active and lesson_on(l, v_today) and coalesce(e.kind, '') <> 'iptal'
      and not exists(select 1 from lesson_logs g where g.lesson_id = l.id and g.on_date = v_today)
  ) x
  join profiles u on u.vakif_id = x.vakif_id and u.status = 'active'
    and (u.id = x.recorder_id or (x.recorder_id is null and u.role = 'baskan'))
  where v_now >= x.bitis and v_now < x.bitis + interval '30 minutes'
    and not exists(select 1 from inbox i where i.user_id = u.id and i.link = '/ders/' || x.id || '/' || v_today and i.title = 'Ders bitti: ' || x.name);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.lesson_log_remind() from public, anon, authenticated;
select cron.schedule('nur-takip-ders-kayit', '*/5 * * * *', $$select public.lesson_log_remind()$$);
