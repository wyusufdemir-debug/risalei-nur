-- asama29: Vakıf paneli yeni düzen (3 Aralık gece, grup yöneticisi "hepsini yap" dedi)
-- admin_overview ek alanlar:
--   members[]: hesapsiz, joined (katılım günü), gun (son okumadan/katılımdan beri gün), idle artık gun >= 3 (eskiden 7)
--   gunler: haftanın 7 günü {d, sayfa, kisi} (okuma takibindekiler)
--   kayit_eksik: son 7 günde (ders açıldıktan sonra) bitmiş ama kaydı girilmemiş dersler {id, name, d};
--                grup yöneticisi hepsini, diğerleri kayıt sorumlusu olduklarını görür
create or replace function public.admin_overview(p_week_start date, p_group uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_tr jsonb; v_v uuid := my_vakif(); v_b boolean := is_baskan(); v_today date := tr_today(); v_ws date; v_days int; v_rows jsonb; v_groups jsonb;
  v_now timestamp := now() at time zone 'Europe/Istanbul'; v_gunler jsonb; v_eksik jsonb;
begin
  if v_v is null then raise exception 'Üyelik gerekli'; end if;
  if not v_b and not exists (select 1 from groups where lead_id = auth.uid()) then raise exception 'Yetki yok'; end if;
  v_ws := coalesce(p_week_start, week_start_of(v_today));
  v_days := days_elapsed(v_ws);

  with m as (
    select p.id, p.full_name, p.group_id, g.name gname, p.daily_target, p.role, p.okuma_takibi okuma, p.hesapsiz,
      (coalesce(p.approved_at, p.created_at) at time zone 'Europe/Istanbul')::date joined
    from profiles p left join groups g on g.id = p.group_id
    where p.vakif_id = v_v and p.status = 'active'
      and (v_b or g.lead_id = auth.uid())
      and (p_group is null or p.group_id = p_group)
  ), w as (
    select l.user_id,
      coalesce(sum(l.pages) filter (where l.read_on between v_ws and v_ws + 6), 0) wk,
      coalesce(sum(l.pages) filter (where l.read_on = v_today), 0) td,
      coalesce(sum(l.pages) filter (where l.read_on between v_ws - 7 and v_ws - 1), 0) lw,
      max(l.read_on) last_read
    from reading_logs l join m on m.id = l.user_id where l.content = 'risale' group by l.user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'name', m.full_name, 'group_id', m.group_id, 'group', m.gname, 'role', m.role, 'phone', (select phone from profiles where id = m.id),
      'daily_target', m.daily_target, 'today', coalesce(w.td,0), 'week', coalesce(w.wk,0),
      'pct', pct_of(coalesce(w.wk,0), m.daily_target, v_days),
      'last_pct', pct_of(coalesce(w.lw,0), m.daily_target, 7),
      'last_read', w.last_read, 'streak', streak_cur(m.id),
      'okuma', m.okuma, 'hesapsiz', m.hesapsiz, 'joined', m.joined,
      'gun', greatest(0, v_today - coalesce(w.last_read, m.joined)),
      'idle', m.okuma and greatest(0, v_today - coalesce(w.last_read, m.joined)) >= 3
    ) order by pct_of(coalesce(w.wk,0), m.daily_target, v_days), m.full_name), '[]'::jsonb)
  into v_rows from m left join w on w.user_id = m.id; v_tr := (select coalesce(jsonb_agg(r), '[]'::jsonb) from jsonb_array_elements(v_rows) r where (r->>'okuma')::boolean);

  select coalesce(jsonb_agg(jsonb_build_object('id', gid, 'name', gname, 'members', cnt, 'pct', apct, 'pages', pages) order by gname nulls last), '[]'::jsonb)
  into v_groups from (
    select (r->>'group_id')::uuid gid, r->>'group' gname, count(*) cnt, round(avg((r->>'pct')::int))::int apct, sum((r->>'week')::int) pages
    from jsonb_array_elements(v_tr) r group by 1, 2
  ) s where exists (select 1 from groups where vakif_id = v_v);

  -- Haftanın günleri: okuma takibindekilerin o günkü Risale sayfası ve okuyan kişi sayısı
  select coalesce(jsonb_agg(jsonb_build_object('d', d::date, 'sayfa', coalesce(s.sayfa, 0), 'kisi', coalesce(s.kisi, 0)) order by d), '[]'::jsonb)
  into v_gunler
  from generate_series(v_ws, v_ws + 6, interval '1 day') d
  left join (
    select l.read_on, sum(l.pages)::int sayfa, count(distinct l.user_id)::int kisi
    from reading_logs l
    where l.content = 'risale' and l.read_on between v_ws and v_ws + 6
      and l.user_id in (select (r->>'id')::uuid from jsonb_array_elements(v_tr) r)
    group by l.read_on
  ) s on s.read_on = d::date;

  -- Kaydı girilmemiş dersler (son 7 gün, ders açıldıktan sonra, bugünküler yalnız bittiyse)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'd', x.d) order by x.d desc, x.name), '[]'::jsonb)
  into v_eksik
  from (
    select l.id, l.name, g.d::date d
    from lessons l
    cross join generate_series(greatest(v_today - 7, (l.created_at at time zone 'Europe/Istanbul')::date), v_today, interval '1 day') g(d)
    left join lesson_exceptions e on e.lesson_id = l.id and e.on_date = g.d::date
    where l.vakif_id = v_v and l.active and (v_b or l.recorder_id = auth.uid())
      and lesson_on(l, g.d::date) and coalesce(e.kind, '') <> 'iptal'
      and not exists (select 1 from lesson_logs k where k.lesson_id = l.id and k.on_date = g.d::date)
      and (g.d::date < v_today or v_now >= v_today + prog_end(coalesce(e.start_time, lesson_start(l, v_today)),
            case when e.kind = 'ozel' and e.program is not null then e.program else l.program end))
    order by g.d desc
    limit 5
  ) x;

  return jsonb_build_object(
    'week_start', v_ws, 'days_elapsed', v_days, 'today', v_today, 'is_baskan', v_b,
    'members', v_rows, 'takipsiz', jsonb_array_length(v_rows) - jsonb_array_length(v_tr), 'groups', v_groups,
    'count', jsonb_array_length(v_tr),
    'pct', coalesce((select round(avg((r->>'pct')::int))::int from jsonb_array_elements(v_tr) r), 0),
    'last_pct', coalesce((select round(avg((r->>'last_pct')::int))::int from jsonb_array_elements(v_tr) r), 0),
    'on_track', (select count(*) from jsonb_array_elements(v_tr) r where (r->>'pct')::int >= 100),
    'entered', (select count(*) from jsonb_array_elements(v_tr) r where (r->>'week')::int > 0),
    'pages', coalesce((select sum((r->>'week')::int) from jsonb_array_elements(v_tr) r), 0),
    'pending', case when v_b then (select count(*) from requests where vakif_id = v_v and status = 'pending') else 0 end,
    'gunler', v_gunler, 'kayit_eksik', v_eksik
  );
end $function$;
