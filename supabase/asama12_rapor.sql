-- Aşama 12: Okuma raporu (grup yöneticisi / grup rehberi) ve hedef geçmişi.
-- Hedef geçmişi: her günün "tam okundu" sayılması o günkü hedefe göre olur; hedef sonradan değişince geçmiş günler bozulmaz
-- (Nur Bahçesi'nde ağaç küçülmez).
create table if not exists public.hedef_gecmis (
  user_id uuid not null references public.profiles(id) on delete cascade,
  gun date not null,
  hedef int not null check (hedef > 0),
  primary key (user_id, gun)
);
alter table public.hedef_gecmis enable row level security;
drop policy if exists hedef_gecmis_kendi on public.hedef_gecmis;
create policy hedef_gecmis_kendi on public.hedef_gecmis for select using (user_id = auth.uid());

-- Başlangıç: herkesin bugünkü hedefi geçmişin tamamı için geçerli sayılır
insert into public.hedef_gecmis (user_id, gun, hedef)
select id, date '2000-01-01', greatest(coalesce(daily_target, 1), 1) from public.profiles
on conflict do nothing;

create or replace function public.hedef_kaydet() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into hedef_gecmis (user_id, gun, hedef) values (new.id, date '2000-01-01', greatest(coalesce(new.daily_target, 1), 1))
    on conflict (user_id, gun) do update set hedef = excluded.hedef;
  elsif new.daily_target is distinct from old.daily_target then
    insert into hedef_gecmis (user_id, gun, hedef) values (new.id, tr_today(), greatest(coalesce(new.daily_target, 1), 1))
    on conflict (user_id, gun) do update set hedef = excluded.hedef;
  end if;
  return new;
end $$;
drop trigger if exists hedef_kaydet on public.profiles;
create trigger hedef_kaydet after insert or update of daily_target on public.profiles for each row execute function public.hedef_kaydet();

-- Bir kişinin belli bir gündeki hedefi
create or replace function public.hedef_on(p_user uuid, p_day date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select hedef from hedef_gecmis where user_id = p_user and gun <= p_day order by gun desc limit 1),
                  (select greatest(coalesce(daily_target, 1), 1) from profiles where id = p_user), 1)
$$;
revoke all on function public.hedef_on(uuid, date) from public, anon;

-- Okuma raporu: seçilen aralıkta kişi kişi, gün gün Risale sayfası ve o günkü hedef
create or replace function public.okuma_raporu(p_from date, p_to date, p_group uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v uuid := my_vakif(); b boolean := is_baskan(); today date := tr_today(); f date; t date; rows jsonb;
begin
  if v is null then raise exception 'Üyelik gerekli'; end if;
  if not b and not exists (select 1 from groups where lead_id = auth.uid()) then raise exception 'Yetki yok'; end if;
  t := least(coalesce(p_to, today), today);
  f := greatest(coalesce(p_from, t - 27), t - 370);
  if f > t then f := t; end if;

  with m as (
    select p.id, p.full_name, p.group_id, g.name gname, p.role, p.phone, p.daily_target,
           (coalesce(p.approved_at, p.created_at) at time zone 'Europe/Istanbul')::date joined
    from profiles p left join groups g on g.id = p.group_id
    where p.vakif_id = v and p.status = 'active' and (b or g.lead_id = auth.uid()) and (p_group is null or p.group_id = p_group)
  ), days as (select generate_series(f, t, interval '1 day')::date d),
  l as (
    select user_id, read_on, sum(pages) filter (where content = 'risale') r, sum(pages) filter (where content = 'kuran') k
    from reading_logs where read_on between f and t and user_id in (select id from m) group by 1, 2
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'name', m.full_name, 'group', m.gname, 'role', m.role, 'phone', m.phone, 'joined', m.joined, 'target', m.daily_target,
      'p', (select jsonb_agg(coalesce(l.r, 0) order by days.d) from days left join l on l.user_id = m.id and l.read_on = days.d),
      't', (select jsonb_agg(hedef_on(m.id, days.d) order by days.d) from days),
      'k', (select coalesce(sum(l.k), 0) from l where l.user_id = m.id),
      'last', (select max(read_on) from reading_logs where user_id = m.id and content = 'risale' and pages > 0)
    ) order by m.full_name), '[]'::jsonb) into rows from m;

  return jsonb_build_object('from', f, 'to', t, 'today', today, 'is_baskan', b, 'members', rows,
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from groups where vakif_id = v and (b or lead_id = auth.uid())));
end $$;
revoke all on function public.okuma_raporu(date, date, uuid) from public, anon;
grant execute on function public.okuma_raporu(date, date, uuid) to authenticated;
