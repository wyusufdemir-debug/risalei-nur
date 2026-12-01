-- Aşama 11: Nur Bahçesi. Kişinin hayat ağacı ve vakfın isimsiz bahçesi okumalardan hesaplanır; yeni tablo yok.
-- Hedef günü: o gün Risale okuması kişinin O GÜNKÜ hedefine ulaştı (hedef_gecmis, asama12_rapor.sql). Basamaklar istemcide (src/agac.tsx stageOf).
create or replace function public.bahce() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); v uuid := my_vakif(); tgt int; today date := tr_today(); wk0 date := date_trunc('week', tr_today())::date;
  r jsonb; members jsonb; stats jsonb;
begin
  if me is null or v is null then raise exception 'Giriş gerekli'; end if;
  select greatest(coalesce(daily_target, 1), 1) into tgt from profiles where id = me;
  with d as (select read_on, sum(pages) p from reading_logs where user_id = me and content = 'risale' group by read_on),
  g as (select read_on, row_number() over (order by read_on) rn from d where p >= hedef_on(me, read_on)),
  w as (select date_trunc('week', read_on)::date wkd, sum(p) p from d group by 1),
  sp as (select s.id, s.book_id, s.pages, coalesce((select sum(l.pages) from reading_logs l where l.user_id = me and l.section_id = s.id), 0) got
         from sections s where s.vakif_id = v),
  bk as (select b.id, b.name, b.ord, count(*) n, count(*) filter (where sp.pages > 0 and sp.got >= sp.pages) done, sum(least(sp.got, coalesce(sp.pages, 0))) gotp, sum(coalesce(sp.pages, 0)) allp
         from books b join sp on sp.book_id = b.id where b.vakif_id = v group by b.id)
  select jsonb_build_object(
    'target', tgt,
    'goal_days_before', (select count(*) from g where read_on < today),
    'today_pages', coalesce((select p from d where read_on = today), 0),
    'cycles', coalesce((select jsonb_agg(read_on order by read_on) from g where rn % 40 = 0 and read_on < today), '[]'::jsonb),
    'week_pages', coalesce((select p from w where w.wkd = wk0), 0),
    'weeks_met', (select count(*) from w where p >= tgt * 7),
    'cuz_done', (select count(*) from hatim_cuz where user_id = me and done_at is not null),
    'books', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'done_on', (select max(read_on) from reading_logs where user_id = me and book_id = bk.id)) order by ord) from bk where n > 0 and done = n), '[]'::jsonb),
    'growing', (select jsonb_build_object('name', name, 'frac', round(gotp::numeric / nullif(allp, 0), 3)) from bk
                where id = (select current_book_id from profiles where id = me) and not (n > 0 and done = n) and allp > 0)
  ) into r;

  -- Vakfın bahçesi: her etkin kardeş bir ağaç; isim yok, sıra günlük olarak karıştırılır
  with m as (select id, greatest(coalesce(daily_target, 1), 1) t from profiles where vakif_id = v and status = 'active'),
  d as (select l.user_id, l.read_on, sum(l.pages) p from reading_logs l join m on m.id = l.user_id where l.content = 'risale' group by 1, 2),
  x as (select m.id,
          (select count(*) from d where d.user_id = m.id and d.p >= hedef_on(m.id, d.read_on)) gd,
          coalesce((select sum(p) from d where d.user_id = m.id and d.read_on >= wk0), 0) >= m.t * 7 fr,
          (select count(*) from hatim_cuz c where c.user_id = m.id and c.done_at is not null) cz
        from m)
  select coalesce(jsonb_agg(jsonb_build_array(gd, fr, least(cz, 2)) order by md5(id::text || today::text)), '[]'::jsonb) into members from x;

  select jsonb_build_object(
    'month_pages', coalesce((select sum(pages) from reading_logs where vakif_id = v and content = 'risale' and read_on >= date_trunc('month', today)::date), 0),
    'cuz_done', (select count(*) from hatim_cuz where vakif_id = v and done_at is not null)
  ) into stats;
  return r || jsonb_build_object('vakif', jsonb_build_object('trees', members) || stats);
end $$;
revoke all on function public.bahce() from public, anon;
grant execute on function public.bahce() to authenticated;
