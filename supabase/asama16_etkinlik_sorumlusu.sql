-- Aşama 16 · Etkinlik sorumlusu (1 Aralık 2026 gece, grup yöneticisinin isteği: sabit rol)
-- profiles.etkinlik_sorumlusu = true olan kardeş, grup yöneticisi gibi bütün kamp, etkinlik ve anketleri açar, düzenler, iptal eder;
-- kayıt, ödeme, araç, veli izni, duyuru, hatırlatma; etkinlik soru-cevabında düzenleyen sayılır. Okuma kayıtlarına erişimi yoktur.
-- Rolü yalnızca grup yöneticisi verir (Ayarlar › Etkinlik sorumluları). Mevcut etkinlik/anket işlevlerindeki is_baskan()
-- denetimi etkinlik_yetkili() ile değiştirilir (aşağıdaki DO bloğu, her değişiklik doğrulanır; tutmazsa hiçbiri uygulanmaz).

alter table public.profiles add column if not exists etkinlik_sorumlusu boolean not null default false;

create or replace function public.etkinlik_yetkili() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'active' and (role = 'baskan' or etkinlik_sorumlusu))
$$;

do $$
declare r record; f text; g text;
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = any(array['event_announce', 'event_auto_cars', 'event_cancel', 'event_list', 'event_remind_pay',
             'event_save', 'event_set_reg', 'event_view', 'poll_close', 'poll_remind', 'poll_save', 'poll_view']) loop
    f := pg_get_functiondef(r.oid);
    if position('is_baskan()' in f) = 0 then raise exception '% içinde is_baskan() yok', r.proname; end if;
    g := replace(f, 'is_baskan()', 'etkinlik_yetkili()');
    g := replace(g, 'Etkinliği yalnızca grup yöneticisi düzenleyebilir.', 'Etkinliği yalnızca grup yöneticisi ve etkinlik sorumlusu düzenleyebilir.');
    g := replace(g, 'Anketi yalnızca grup yöneticisi açabilir.', 'Anketi yalnızca grup yöneticisi ve etkinlik sorumlusu açabilir.');
    execute g;
  end loop;

  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = any(array['event_member', 'poll_member']) loop
    f := pg_get_functiondef(r.oid);
    g := replace(f, 'or p.role = ''baskan''))', 'or p.role = ''baskan'' or p.etkinlik_sorumlusu))');
    if g = f then raise exception '% yaması tutmadı', r.proname; end if;
    execute g;
  end loop;

  f := pg_get_functiondef('public.sohbet_gorur(uuid)'::regprocedure);
  g := replace(f, '(e.status <> ''taslak'' or me.role = ''baskan'')', '(e.status <> ''taslak'' or me.role = ''baskan'' or me.etkinlik_sorumlusu)');
  if g = f then raise exception 'sohbet_gorur yaması tutmadı'; end if;
  execute g;

  f := pg_get_functiondef('public.sohbet_mod(uuid)'::regprocedure);
  g := replace(f, 'or (s.tur = ''etkinlik'' and exists (select 1 from events e where e.id = s.ref_id and e.created_by = me.id))',
                  'or (s.tur = ''etkinlik'' and (me.etkinlik_sorumlusu or exists (select 1 from events e where e.id = s.ref_id and e.created_by = me.id)))');
  if g = f then raise exception 'sohbet_mod yaması tutmadı'; end if;
  execute g;

  select pg_get_functiondef(p.oid) into f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'sohbet_mesajlar';
  g := replace(f, 'select array_agg(id) into v_bas from profiles where vakif_id = s.vakif_id and role = ''baskan'';',
                  'select array_agg(id) into v_bas from profiles where vakif_id = s.vakif_id and (role = ''baskan'' or (s.tur = ''etkinlik'' and etkinlik_sorumlusu));');
  if g = f then raise exception 'sohbet_mesajlar yaması tutmadı'; end if;
  execute g;

  select pg_get_functiondef(p.oid) into f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'sohbet_bildir';
  g := replace(f, 't.id in (select id from profiles where vakif_id = s.vakif_id and role = ''baskan'')',
                  't.id in (select id from profiles where vakif_id = s.vakif_id and (role = ''baskan'' or etkinlik_sorumlusu))');
  if g = f then raise exception 'sohbet_bildir yaması tutmadı'; end if;
  execute g;
end $$;

-- Rolü verme / alma (yalnızca grup yöneticisi)
create or replace function public.etkinlik_sorumlulari() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', full_name) order by full_name), '[]'::jsonb)
  from profiles where vakif_id = my_vakif() and status = 'active' and etkinlik_sorumlusu
$$;

create or replace function public.etkinlik_sorumlularini_kaydet(p_users uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare v uuid := my_vakif(); r record; n int := 0;
begin
  if not is_baskan() then raise exception 'Etkinlik sorumlusunu yalnızca grup yöneticisi seçer.'; end if;
  if coalesce(array_length(p_users, 1), 0) > 20 then raise exception 'En çok 20 kişi seçilebilir.'; end if;
  for r in select id from profiles where vakif_id = v and etkinlik_sorumlusu and not (id = any(coalesce(p_users, '{}'::uuid[]))) loop
    update profiles set etkinlik_sorumlusu = false where id = r.id;
    if r.id <> auth.uid() then
      insert into inbox(vakif_id, user_id, kind, title, body, link)
      values (v, r.id, 'vazife', 'Etkinlik sorumluluğu', 'Etkinlik sorumluluğun sona erdi. Emeklerin için Allah razı olsun.', '/etkinlik');
    end if;
  end loop;
  for r in select id from profiles where vakif_id = v and status = 'active' and not etkinlik_sorumlusu and id = any(coalesce(p_users, '{}'::uuid[])) loop
    update profiles set etkinlik_sorumlusu = true where id = r.id;
    n := n + 1;
    if r.id <> auth.uid() then
      insert into inbox(vakif_id, user_id, kind, title, body, link)
      values (v, r.id, 'vazife', 'Etkinlik sorumlusu oldun',
        'Kamp, gezi, etkinlik ve anketleri artık sen de açıp yönetebilirsin: program, kayıtlar, ödeme, araç, duyuru. Etkinlikler sayfasından başlayabilirsin. Hizmetin bereketli olsun.', '/etkinlik');
    end if;
  end loop;
  return (select count(*)::int from profiles where vakif_id = v and status = 'active' and etkinlik_sorumlusu);
end $$;

-- Üyelik bilgisine rol
create or replace function public.my_membership() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', p.status, 'role', p.role, 'full_name', p.full_name, 'phone', p.phone, 'vakif_id', p.vakif_id,
    'vakif_name', v.name, 'city', v.city, 'group_id', p.group_id, 'group_name', g.name,
    'is_lead', exists(select 1 from groups x where x.lead_id = p.id),
    'etkinlik_sorumlusu', p.status = 'active' and p.etkinlik_sorumlusu,
    'daily_target', p.daily_target, 'is_minor', p.is_minor,
    'invite_code', case when p.role = 'baskan' and p.status = 'active' then v.invite_code end,
    'backfill_days', v.backfill_days, 'prefs', p.prefs,
    'has_groups', exists(select 1 from groups x where x.vakif_id = p.vakif_id),
    'duty_manager', p.status = 'active' and exists(select 1 from duty_managers m join duties d on d.id = m.duty_id and d.active where m.user_id = p.id),
    'has_duties', p.status = 'active' and exists(select 1 from duties d where d.vakif_id = p.vakif_id and d.active))
  from profiles p left join vakifs v on v.id = p.vakif_id left join groups g on g.id = p.group_id
  where p.id = auth.uid()
$$;

revoke all on function public.etkinlik_sorumlulari(), public.etkinlik_sorumlularini_kaydet(uuid[]) from public, anon;
grant execute on function public.etkinlik_sorumlulari(), public.etkinlik_sorumlularini_kaydet(uuid[]) to authenticated;
