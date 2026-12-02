# Aşama 19 SQL'ini üretir: supabase/asama19_vazife_cizelgesi.sql (migration) ve isteğe bağlı geri alınan deneme sarmalı.
# Kullanım: python3 tools/asama19.py [deneme.sql]
import sys

S = []  # üst düzey ifadeler (sırayla)

S.append("""alter table public.duties add column if not exists ev_duty_ids uuid[] not null default '{}'""")
S.append("""alter table public.duty_slots add column if not exists ev_duty_id uuid references public.duties(id) on delete cascade""")
S.append("""create index if not exists duty_slots_user_gun on public.duty_slots(user_id, on_date)""")

# Kişinin o gün (ev dersi sahipliği dahil) başka vazifesi varsa adı
S.append("""create or replace function public.vazife_mesgul(p_user uuid, p_date date, p_except uuid default null) returns text
language sql stable security definer set search_path = public as $$
  select d.name from duty_slots s join duties d on d.id = s.duty_id and d.active
  where s.user_id = p_user and s.on_date = p_date and (p_except is null or s.id <> p_except)
  order by (d.group_id is not null) desc, d.name limit 1
$$""")

# Vazifeyi bir derse ve grup ev derslerine bağla (grup yöneticisi)
S.append("""create or replace function public.vazife_bagla(p_duty uuid, p_lesson uuid, p_ev uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare d duties%rowtype; v_ev uuid[];
begin
  if not is_baskan() then raise exception 'Bağlantıyı grup yöneticisi değiştirir.'; end if;
  select * into d from duties where id = p_duty and vakif_id = my_vakif();
  if d.id is null then raise exception 'Vazife bulunamadı.'; end if;
  if d.group_id is not null then raise exception 'Ev dersi başka bir derse bağlanamaz.'; end if;
  select coalesce(array_agg(x.id order by x.created_at), '{}'::uuid[]) into v_ev from duties x
    where x.id = any(coalesce(p_ev, '{}'::uuid[])) and x.vakif_id = d.vakif_id and x.group_id is not null and x.active;
  update duties set lesson_id = (select id from lessons where id = p_lesson and vakif_id = d.vakif_id and active), ev_duty_ids = v_ev where id = d.id;
end $$""")

# Çizelge: derse/ev dersine bağlı vazifelerin günleri ve görevlileri
SLOTS = """(select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'duty_id', s.duty_id, 'user_id', s.user_id, 'name', p.full_name, 'status', s.status, 'mine', s.user_id = me.id,
              'cakisma', (select od.name from duty_slots o join duties od on od.id = o.duty_id and od.active where o.user_id = s.user_id and o.on_date = s.on_date and o.id <> s.id limit 1))
            order by dd.created_at, p.full_name), '[]'::jsonb)"""
S.append("""create or replace function public.vazife_cizelgesi(p_from date default null, p_days int default 35) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; v_b boolean; v_from date; v_to date; v_mgr boolean;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  v_b := is_baskan();
  v_from := coalesce(p_from, tr_today());
  v_to := v_from + greatest(7, least(coalesce(p_days, 35), 120)) - 1;
  v_mgr := v_b or exists(select 1 from duties d join duty_managers m on m.duty_id = d.id and m.user_id = me.id
                          where d.active and d.group_id is null and (d.lesson_id is not null or cardinality(d.ev_duty_ids) > 0));
  return jsonb_build_object('today', tr_today(), 'from', v_from, 'to', v_to, 'is_baskan', v_b, 'is_manager', v_mgr,
    'duties', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'per_day', d.per_day, 'lesson_id', d.lesson_id,
        'lesson', (select name from lessons where id = d.lesson_id and active),
        'ev', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'group', g.name, 'group_id', e.group_id) order by e.created_at), '[]'::jsonb)
               from duties e left join groups g on g.id = e.group_id where e.id = any(d.ev_duty_ids) and e.active),
        'i_manage', manages_duty(d.id)) order by d.created_at), '[]'::jsonb)
      from duties d where d.vakif_id = me.vakif_id and d.active and d.group_id is null and (d.lesson_id is not null or cardinality(d.ev_duty_ids) > 0)),
    'members', case when v_mgr then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'group_id', p.group_id, 'minor', p.is_minor) order by p.full_name), '[]'::jsonb)
      from profiles p where p.vakif_id = me.vakif_id and p.status = 'active') end,
    'events', (select coalesce(jsonb_agg(t.ev order by t.ev->>'date', t.ev->>'start', t.ev->>'kind'), '[]'::jsonb) from (
      select jsonb_build_object('date', g::date, 'kind', 'ders', 'ref', l.id, 'title', l.name,
          'start', to_char(coalesce(x.start_time, lesson_start(l, g::date)), 'HH24:MI'),
          'slots', """ + SLOTS + """
            from duty_slots s join duties dd on dd.id = s.duty_id and dd.active and dd.lesson_id = l.id join profiles p on p.id = s.user_id
            where s.on_date = g::date and s.ev_duty_id is null)) ev
        from lessons l cross join generate_series(v_from, v_to, interval '1 day') g
        left join lesson_exceptions x on x.lesson_id = l.id and x.on_date = g::date
        where l.vakif_id = me.vakif_id and l.active and lesson_on(l, g::date) and coalesce(x.kind, '') <> 'iptal'
          and exists(select 1 from duties dd where dd.lesson_id = l.id and dd.active and dd.group_id is null)
      union all
      select jsonb_build_object('date', h.on_date, 'kind', 'ev', 'ref', e.id, 'slot', h.id, 'title', e.name, 'group', gr.name, 'group_id', e.group_id,
          'host_id', h.user_id, 'host', hp.full_name, 'start', slot_start(h, e),
          'slots', """ + SLOTS + """
            from duty_slots s join duties dd on dd.id = s.duty_id and dd.active join profiles p on p.id = s.user_id
            where s.ev_duty_id = e.id and s.on_date = h.on_date)) ev
        from duties e join duty_slots h on h.duty_id = e.id join profiles hp on hp.id = h.user_id left join groups gr on gr.id = e.group_id
        where e.vakif_id = me.vakif_id and e.active and e.group_id is not null and h.on_date between v_from and v_to
          and exists(select 1 from duties dd where dd.active and e.id = any(dd.ev_duty_ids))
          and (v_mgr or me.group_id = e.group_id or h.user_id = me.id)
    ) t)
  );
end $$""")

# Çizelgeyi doldur: boş yerlere, yükü az olandan başlayarak; aynı gün başka vazifesi olana verilmez.
# Ev dersinde o grubun kardeşleri (ev sahibi zaten o gün vazifeli sayılır). p_dry: yalnızca önizleme, hiçbir şey yazılmaz.
S.append("""create or replace function public.vazife_cizelge_olustur(p_duty uuid, p_from date, p_to date, p_users uuid[], p_dry boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare dd duties%rowtype; l lessons%rowtype; ev record; v_need int; v_have int; u uuid; v_plan jsonb := '[]'::jsonb;
        v_created int := 0; v_short int := 0; v_events int := 0; r record;
begin
  if not manages_duty(p_duty) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve grup yöneticisi düzenleyebilir.'; end if;
  select * into dd from duties where id = p_duty and active and vakif_id = my_vakif();
  if dd.id is null or dd.group_id is not null then raise exception 'Vazife bulunamadı.'; end if;
  if dd.lesson_id is null and cardinality(dd.ev_duty_ids) = 0 then raise exception 'Önce vazifeyi bir derse ya da ev dersine bağla (Vazife tanımları).'; end if;
  if p_from is null or p_to is null or p_from < tr_today() then raise exception 'Başlangıç bugün ya da sonrası olmalı.'; end if;
  if p_to < p_from then raise exception 'Bitiş tarihi başlangıçtan önce olamaz.'; end if;
  if p_to - p_from > 92 then raise exception 'Tek seferde en fazla 3 aylık çizelge yapılabilir.'; end if;
  select * into l from lessons where id = dd.lesson_id and active;
  begin
    for ev in
      select x.d, x.e, x.t from (
        select g::date d, null::uuid e, l.name t from generate_series(p_from, p_to, interval '1 day') g
          left join lesson_exceptions x on x.lesson_id = l.id and x.on_date = g::date
          where l.id is not null and lesson_on(l, g::date) and coalesce(x.kind, '') <> 'iptal'
        union all
        select h.on_date, e.id, coalesce('Ev dersi · ' || gr.name, e.name) from duties e join duty_slots h on h.duty_id = e.id left join groups gr on gr.id = e.group_id
          where e.id = any(dd.ev_duty_ids) and e.active and h.on_date between p_from and p_to) x
      order by x.d, x.e nulls first
    loop
      v_events := v_events + 1;
      select count(*) into v_have from duty_slots where duty_id = dd.id and on_date = ev.d and ev_duty_id is not distinct from ev.e;
      v_need := greatest(1, dd.per_day) - v_have;
      while v_need > 0 loop
        select c.id into u from profiles c
          where c.vakif_id = dd.vakif_id and c.status = 'active'
            and (case when ev.e is null then c.id = any(coalesce(p_users, '{}'::uuid[])) else ev_kitlede(ev.e, c.id) end)
            and vazife_mesgul(c.id, ev.d) is null
          order by (select count(*) from duty_slots s where s.duty_id = dd.id and s.user_id = c.id and s.on_date between tr_today() - 90 and p_to),
                   (select max(s.on_date) from duty_slots s where s.duty_id = dd.id and s.user_id = c.id) nulls first, c.full_name, c.id
          limit 1;
        exit when u is null;
        insert into duty_slots(vakif_id, duty_id, on_date, user_id, created_by, ev_duty_id) values (dd.vakif_id, dd.id, ev.d, u, auth.uid(), ev.e);
        v_plan := v_plan || jsonb_build_object('date', ev.d, 'yer', ev.t, 'ev', ev.e, 'user_id', u, 'name', (select full_name from profiles where id = u));
        v_created := v_created + 1; v_need := v_need - 1;
      end loop;
      if v_need > 0 then
        v_short := v_short + v_need;
        v_plan := v_plan || jsonb_build_object('date', ev.d, 'yer', ev.t, 'ev', ev.e, 'eksik', v_need);
      end if;
    end loop;
    if p_dry then raise exception using errcode = 'P0D19', message = 'önizleme'; end if;
  exception when sqlstate 'P0D19' then
    null; -- önizleme: yazılanlar geri alındı, plan elde
  end;
  if not p_dry then
    for r in select s.user_id, count(*) c,
               string_agg(tr_date(s.on_date) || case when s.ev_duty_id is not null then ' (ev dersi)' else '' end, ', ' order by s.on_date) ds
             from duty_slots s where s.duty_id = dd.id and s.created_by = auth.uid() and s.created_at = now() group by s.user_id loop
      if r.user_id <> auth.uid() then
        perform duty_notify(r.user_id, dd.vakif_id, case when r.c > 1 then 'Yeni vazifeler' else 'Yeni vazife' end,
          format('%s: %s. Hizmetin kabul olsun.', dd.name, r.ds));
      end if;
    end loop;
  end if;
  return jsonb_build_object('created', v_created, 'short', v_short, 'events', v_events, 'plan', v_plan, 'dry', coalesce(p_dry, false));
end $$""")

# Çizelgeden elle ata ya da değiştir
S.append("""create or replace function public.vazife_ata(p_duty uuid, p_date date, p_ev uuid, p_user uuid, p_slot uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare dd duties%rowtype; s duty_slots%rowtype; v_m text; v_id uuid; v_new text;
begin
  if not manages_duty(p_duty) then raise exception 'Bu vazifeyi yalnızca sorumlusu ve grup yöneticisi düzenleyebilir.'; end if;
  select * into dd from duties where id = p_duty and active and group_id is null and vakif_id = my_vakif();
  if dd.id is null then raise exception 'Vazife bulunamadı.'; end if;
  if p_date < tr_today() then raise exception 'Geçmiş bir tarihe vazife verilemez.'; end if;
  if not is_active_member(p_user) then raise exception 'Bu kişi vakfın aktif üyesi değil.'; end if;
  if p_ev is not null then
    if not (p_ev = any(dd.ev_duty_ids)) then raise exception 'Bu vazife o ev dersine bağlı değil.'; end if;
    if not ev_kitlede(p_ev, p_user) then raise exception 'Ev dersindeki vazife o grubun bir kardeşine verilir.'; end if;
  end if;
  if p_slot is not null then
    select * into s from duty_slots where id = p_slot and duty_id = p_duty;
    if s.id is null then raise exception 'Vazife bulunamadı.'; end if;
    if s.user_id = p_user then return s.id; end if;
  end if;
  v_m := vazife_mesgul(p_user, p_date, p_slot);
  if v_m is not null then raise exception 'Bu kardeşin o gün başka vazifesi var (%). Aynı gün bir kardeşe tek vazife verilir.', v_m; end if;
  select full_name into v_new from profiles where id = p_user;
  if p_slot is not null then
    update duty_slots set user_id = p_user, status = 'atandi', swap_to = null, swap_note = null,
      read_book_id = null, read_section_id = null, read_note = null, read_at = null where id = p_slot;
    if s.user_id <> auth.uid() then
      perform duty_notify(s.user_id, dd.vakif_id, 'Vazife değişikliği', format('%s · %s vazifen %s kardeşimize verildi.', dd.name, tr_date(s.on_date), v_new));
    end if;
    v_id := p_slot;
  else
    insert into duty_slots(vakif_id, duty_id, on_date, user_id, created_by, ev_duty_id)
    values (dd.vakif_id, dd.id, p_date, p_user, auth.uid(), p_ev) on conflict do nothing returning id into v_id;
    if v_id is null then raise exception 'Bu kardeş o gün zaten bu vazifede.'; end if;
  end if;
  if p_user <> auth.uid() then
    perform duty_notify(p_user, dd.vakif_id, 'Yeni vazife', format('%s · %s%s. Hizmetin kabul olsun.', dd.name, tr_date(p_date), case when p_ev is not null then ' (ev dersi)' else '' end));
  end if;
  return v_id;
end $$""")

# Var olan işlevlere küçük eklemeler (yayındaki tanım okunur, metin değiştirilir; tutmazsa migration durur)
S.append(r"""do $patch$
declare f text; g text;
  procedure_ok boolean;
begin
  -- 1) Elle atamada aynı gün kuralı
  f := pg_get_functiondef('public.duty_assign(uuid,date,uuid)'::regprocedure);
  g := replace(f, $a$if not is_active_member(p_user) then raise exception 'Bu kişi vakfın aktif üyesi değil.'; end if;$a$,
    $a$if not is_active_member(p_user) then raise exception 'Bu kişi vakfın aktif üyesi değil.'; end if;
  if vazife_mesgul(p_user, p_date) is not null then raise exception 'Bu kardeşin o gün başka vazifesi var (%). Aynı gün bir kardeşe tek vazife verilir.', vazife_mesgul(p_user, p_date); end if;$a$);
  if g = f then raise exception 'duty_assign yaması tutmadı'; end if; execute g;

  -- 2) Sırayla dağıt: o gün vazifesi olanı atla; derse bağlı vazife çizelgeden dağıtılır
  f := pg_get_functiondef('public.duty_rotate(uuid,date,date,integer[],uuid[],integer)'::regprocedure);
  g := replace(f, $a$      v_id := null;
      insert into duty_slots(vakif_id, duty_id, on_date, user_id, created_by)
      values (dd.vakif_id, p_duty, d, u, auth.uid()) on conflict do nothing returning id into v_id;$a$,
    $a$      v_id := null;
      if vazife_mesgul(u, d) is null then
        insert into duty_slots(vakif_id, duty_id, on_date, user_id, created_by)
        values (dd.vakif_id, p_duty, d, u, auth.uid()) on conflict do nothing returning id into v_id;
      end if;$a$);
  g := replace(g, $a$then raise exception 'Grubun ev dersi sırası ev dersi ekranından oluşturulur.'; end if;$a$,
    $a$then raise exception 'Grubun ev dersi sırası ev dersi ekranından oluşturulur.'; end if;
  if exists(select 1 from duties where id = p_duty and (lesson_id is not null or cardinality(ev_duty_ids) > 0)) then raise exception 'Bu vazife derse bağlı; Vazife çizelgesi ekranından dağıt.'; end if;$a$);
  if g = f or position('vazife_mesgul(u, d)' in g) = 0 or position('Vazife çizelgesi ekranından' in g) = 0 then raise exception 'duty_rotate yaması tutmadı'; end if; execute g;

  -- 3) Değişim isteği: yerine önerilen kardeşin o gün başka vazifesi olmasın
  f := pg_get_functiondef('public.duty_respond(uuid,text,uuid,text)'::regprocedure);
  g := replace(f, $a$raise exception 'Seçtiğin kardeş o gün zaten bu vazifede.'; end if;$a$,
    $a$raise exception 'Seçtiğin kardeş o gün zaten bu vazifede.'; end if;
      if vazife_mesgul(p_swap_to, s.on_date) is not null then raise exception 'Seçtiğin kardeşin o gün başka vazifesi var (%).', vazife_mesgul(p_swap_to, s.on_date); end if;$a$);
  if g = f then raise exception 'duty_respond yaması tutmadı'; end if; execute g;

  f := pg_get_functiondef('public.duty_decide_swap(uuid,boolean,uuid)'::regprocedure);
  g := replace(f, $a$raise exception 'Seçilen kardeş o gün zaten bu vazifede.'; end if;$a$,
    $a$raise exception 'Seçilen kardeş o gün zaten bu vazifede.'; end if;
  if vazife_mesgul(v_new, s.on_date) is not null then raise exception 'Seçilen kardeşin o gün başka vazifesi var (%). Aynı gün bir kardeşe tek vazife verilir.', vazife_mesgul(v_new, s.on_date); end if;$a$);
  if g = f then raise exception 'duty_decide_swap yaması tutmadı'; end if; execute g;

  -- 4) Ev sahibini değiştirirken: o gün başka vazifesi olan ev sahibi yapılmaz
  f := pg_get_functiondef('public.ev_sira_degistir(uuid,uuid)'::regprocedure);
  g := replace(f, $a$raise exception 'Bu kardeş o gün zaten ev sahibi.'; end if;$a$,
    $a$raise exception 'Bu kardeş o gün zaten ev sahibi.'; end if;
  if vazife_mesgul(p_user, s.on_date) is not null then raise exception 'Bu kardeşin o gün başka vazifesi var (%). Önce o vazifeyi başkasına ver.', vazife_mesgul(p_user, s.on_date); end if;$a$);
  if g = f then raise exception 'ev_sira_degistir yaması tutmadı'; end if; execute g;

  -- 5) Vazifeler ekranı: bağlantılar ve ev dersindeki vazife
  f := pg_get_functiondef('public.duty_overview(date,integer)'::regprocedure);
  g := replace(f, $a$'group_id', d.group_id, 'group', (select name from groups where id = d.group_id),$a$,
    $a$'group_id', d.group_id, 'group', (select name from groups where id = d.group_id), 'lesson_id', d.lesson_id, 'ev_duty_ids', to_jsonb(d.ev_duty_ids),$a$);
  g := replace(g, $a$'id', s.id, 'duty_id', s.duty_id, 'date', s.on_date, 'user_id', s.user_id, 'name', p.full_name,$a$,
    $a$'id', s.id, 'duty_id', s.duty_id, 'date', s.on_date, 'user_id', s.user_id, 'name', p.full_name, 'ev_duty_id', s.ev_duty_id,$a$);
  g := replace(g, $a$select jsonb_build_object('id', s.id, 'duty_id', s.duty_id, 'duty', d.name,$a$,
    $a$select jsonb_build_object('id', s.id, 'duty_id', s.duty_id, 'duty', d.name || coalesce(' · ' || (select 'ev dersi (' || g.name || ')' from duties e join groups g on g.id = e.group_id where e.id = s.ev_duty_id), ''),$a$);
  g := replace(g, $a$'members', (select coalesce(jsonb_agg(case when v_mgr$a$,
    $a$'lessons', case when v_b then (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name) order by l.name), '[]'::jsonb) from lessons l where l.vakif_id = me.vakif_id and l.active) end,
    'members', (select coalesce(jsonb_agg(case when v_mgr$a$);
  if position($a$'ev_duty_ids'$a$ in g) = 0 or position($a$'ev_duty_id', s.ev_duty_id$a$ in g) = 0 or position('ev dersi (' in g) = 0 or position($a$'lessons', case$a$ in g) = 0 then
    raise exception 'duty_overview yaması tutmadı'; end if;
  execute g;

  -- 6) Ders sayfası: ev dersindeki vazife derste görünmesin
  f := pg_get_functiondef('public.lesson_event(uuid,date)'::regprocedure);
  g := replace(f, $a$where s.duty_id = d.id and s.on_date = p_date)))$a$, $a$where s.duty_id = d.id and s.on_date = p_date and s.ev_duty_id is null)))$a$);
  g := replace(g, $a$'duties', (select coalesce(jsonb_agg(jsonb_build_object('duty', d.name,$a$, $a$'cizelge', true, 'duties', (select coalesce(jsonb_agg(jsonb_build_object('duty', d.name,$a$);
  if position('s.ev_duty_id is null)))' in g) = 0 or position($a$'cizelge', true$a$ in g) = 0 then raise exception 'lesson_event yaması tutmadı'; end if; execute g;

  -- 7) Ev dersi sayfası: bu ev dersinin vazifeleri (Lahika okuma …)
  f := pg_get_functiondef('public.duty_event(uuid)'::regprocedure);
  g := replace(f, $a$'reading', duty_reading(d.id),$a$,
    $a$'reading', duty_reading(d.id),
    'vazifeler', case when d.group_id is not null then (select coalesce(jsonb_agg(jsonb_build_object('duty', x.name, 'names',
        (select string_agg(p.full_name, ', ' order by p.full_name) from duty_slots y join profiles p on p.id = y.user_id where y.duty_id = x.id and y.on_date = s.on_date and y.ev_duty_id = d.id)) order by x.created_at), '[]'::jsonb)
      from duties x where x.active and d.id = any(x.ev_duty_ids)) end,$a$);
  if g = f then raise exception 'duty_event yaması tutmadı'; end if; execute g;
end $patch$""")

S.append("""revoke all on function public.vazife_mesgul(uuid, date, uuid) from public, anon""")
S.append("""grant execute on function public.vazife_mesgul(uuid, date, uuid) to authenticated""")
for fn in ['vazife_bagla(uuid, uuid, uuid[])', 'vazife_cizelgesi(date, int)', 'vazife_cizelge_olustur(uuid, date, date, uuid[], boolean)', 'vazife_ata(uuid, date, uuid, uuid, uuid)']:
    S.append(f"revoke all on function public.{fn} from public, anon")
    S.append(f"grant execute on function public.{fn} to authenticated")

HEAD = """-- Aşama 19 (1 Aralık 2026 gece): vazife çizelgesi
-- Çay ve ikram, Lahika okuma gibi vazifeler bir derse (duties.lesson_id) ve grup ev derslerine (duties.ev_duty_ids) bağlanır.
-- Ev dersindeki vazife duty_slots.ev_duty_id ile hangi ev dersi olduğunu bilir; o grubun kardeşleri arasında dağıtılır.
-- Kural: aynı gün bir kardeşe tek vazife (ev dersi sahipliği de vazife sayılır): vazife_mesgul(); elle atama, sırayla dağıtma,
-- değişim isteği, değişim onayı ve ev sahibi değiştirmede denetlenir. Ev dersi sırası topluca yeniden kurulunca denetlenmez;
-- çakışma çizelgede uyarı olarak görünür.
-- Yeni RPC: vazife_bagla, vazife_cizelgesi, vazife_cizelge_olustur (p_dry: önizleme), vazife_ata. tools/asama19.py üretir.
"""

with open('supabase/asama19_vazife_cizelgesi.sql', 'w') as f:
    f.write(HEAD + '\n' + ';\n\n'.join(S) + ';\n')

if len(sys.argv) > 1:
    # Deneme: hepsini tek DO bloğunda çalıştır, sonra sonuçla hata fırlat (her şey geri alınır)
    parts = []
    for i, st in enumerate(S):
        tag = f'q{i}x'
        assert f'${tag}$' not in st
        parts.append(f'  execute ${tag}${st}${tag}$;')
    test = open(sys.argv[2]).read() if len(sys.argv) > 2 else "  raise exception 'SONUC: kuruldu';"
    with open(sys.argv[1], 'w') as f:
        f.write('do $deneme$\ndeclare r jsonb; r2 jsonb; v_b uuid; v_l uuid; v_ev uuid; v_cay uuid; v_lah uuid; n int; t text; v_u uuid;\nbegin\n' + '\n'.join(parts) + '\n' + test + '\nend $deneme$;\n')
