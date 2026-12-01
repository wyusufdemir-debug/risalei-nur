-- Aşama 9: Lügat düzeltmeleri. Taslak lügat uygulamayla gelir (public/kulliyat/lugat.json);
-- grup yöneticisi (rol baskan) bir kelimenin anlamını düzeltebilir ya da yeni kelime ekleyebilir.
-- Düzeltme vakfa özeldir; anlam boş gönderilirse düzeltme silinir ve taslak anlam geri gelir.
create table if not exists public.lugat_duzeltme (
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  kelime text not null check (length(kelime) between 2 and 40),
  anlam text not null check (length(anlam) between 1 and 300),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (vakif_id, kelime)
);
alter table public.lugat_duzeltme enable row level security;
drop policy if exists lugat_read on public.lugat_duzeltme;
create policy lugat_read on public.lugat_duzeltme for select to authenticated using (vakif_id = public.my_vakif());

create or replace function public.lugat_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(kelime, anlam), '{}'::jsonb) from lugat_duzeltme where vakif_id = my_vakif()
$$;

create or replace function public.lugat_save(p_kelime text, p_anlam text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v uuid := my_vakif(); k text := lower(trim(p_kelime)); a text := trim(coalesce(p_anlam, ''));
begin
  if v is null or not exists(select 1 from profiles where id = auth.uid() and vakif_id = v and role = 'baskan' and status = 'active') then
    raise exception 'Lügati yalnız grup yöneticisi düzeltebilir';
  end if;
  if length(k) < 2 or length(k) > 40 then raise exception 'Kelime 2-40 harf olmalı'; end if;
  if length(a) > 300 then raise exception 'Anlam en çok 300 harf olabilir'; end if;
  if a = '' then delete from lugat_duzeltme where vakif_id = v and kelime = k;
  else
    insert into lugat_duzeltme(vakif_id, kelime, anlam, updated_by) values (v, k, a, auth.uid())
    on conflict (vakif_id, kelime) do update set anlam = excluded.anlam, updated_by = excluded.updated_by, updated_at = now();
  end if;
  return lugat_list();
end $$;

revoke all on function public.lugat_list() from public, anon;
revoke all on function public.lugat_save(text, text) from public, anon;
grant execute on function public.lugat_list() to authenticated;
grant execute on function public.lugat_save(text, text) to authenticated;
