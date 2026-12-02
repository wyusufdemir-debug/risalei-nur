-- Aşama 28: Günlük okuma hedefini kardeş bir kez kendisi belirler (3 Aralık 2026 gece, grup yöneticisi istedi)
-- Mevcut kardeşler: ana sayfada tek seferlik "Günlük okuma hedefini belirle" kartı (hedef_zorunlu = false, engellemez).
-- Yeni kardeşler: onaydan sonra ilk açılışta zorunlu ekran (hedef_zorunlu varsayılan true).
-- İlk belirleme onaysız uygulanır; sonraki değişiklikler eskisi gibi hedef önerisiyle (request_target) grup yöneticisine gider.
-- Okuma takibi kapalı kardeşe ve uygulamasız kardeşe gösterilmez (istemci).

alter table public.profiles add column if not exists hedef_belirlendi timestamptz;
alter table public.profiles add column if not exists hedef_zorunlu boolean not null default true;
-- Bugüne kadar kaydolanlar için kart engellemesin
update public.profiles set hedef_zorunlu = false where hedef_belirlendi is null and hedef_zorunlu;

create or replace function public.hedef_belirle(p_hedef int) returns int
language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then raise exception 'Üyelik gerekli'; end if;
  if me.hedef_belirlendi is not null then raise exception 'Günlük hedefini zaten belirledin; değiştirmek için Profil''den hedef önerisi gönder.'; end if;
  if p_hedef is null or p_hedef < 1 or p_hedef > 500 then raise exception 'Günlük hedef 1 ile 500 sayfa arasında olmalı.'; end if;
  update profiles set daily_target = p_hedef, hedef_belirlendi = now() where id = me.id;
  return p_hedef;
end $$;
revoke all on function public.hedef_belirle(int) from public, anon;
grant execute on function public.hedef_belirle(int) to authenticated;

create or replace function pg_temp.yama(d text, a text, b text) returns text language plpgsql as $$
declare n int := (length(d) - length(replace(d, a, ''))) / greatest(length(a), 1);
begin
  if n <> 1 then raise exception 'Yama yeri % kez bulundu: %', n, left(a, 60); end if;
  return replace(d, a, b);
end $$;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.my_membership()'::regprocedure);
  if position('hedef_belirlendi' in d) = 0 then
    d := pg_temp.yama(d, '''daily_target'', p.daily_target,',
      '''daily_target'', p.daily_target, ''hedef_belirlendi'', p.hedef_belirlendi is not null, ''hedef_zorunlu'', p.hedef_zorunlu,');
    execute d;
  end if;
end $$;
