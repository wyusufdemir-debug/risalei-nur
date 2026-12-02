-- Aşama 20 (2 Aralık 2026): etkinlik akışı
-- Ekranda bir güne 12 bölüm sınırı vardı (ProgramEditor), sunucu etkinlik akışını hiç denetlemiyordu.
-- Şimdi: en çok 31 gün, günde en çok 40 bölüm, bölüm adı 1-60 harf, süre 1-600 dk, gün başlangıcı SS:DD ya da boş.
create or replace function public.event_program_ok(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select p is null or jsonb_typeof(p) = 'null' or (
    jsonb_typeof(p) = 'object'
    and jsonb_typeof(coalesce(p->'days', '[]'::jsonb)) = 'array'
    and jsonb_array_length(coalesce(p->'days', '[]'::jsonb)) <= 31
    and not exists (select 1 from jsonb_array_elements(coalesce(p->'days', '[]'::jsonb)) d
      where jsonb_typeof(d) <> 'object'
         or (coalesce(d->>'start', '') <> '' and hhmm(d->>'start') is null)
         or jsonb_typeof(coalesce(d->'items', '[]'::jsonb)) <> 'array'
         or jsonb_array_length(coalesce(d->'items', '[]'::jsonb)) > 40
         or exists (select 1 from jsonb_array_elements(coalesce(d->'items', '[]'::jsonb)) i
              where char_length(btrim(coalesce(i->>'t', ''))) not between 1 and 60
                 or coalesce(i->>'m', '') !~ '^[0-9]{1,3}$' or (i->>'m')::int not between 1 and 600)))
$$;

do $patch$
declare f text; g text;
begin
  f := pg_get_functiondef('public.event_save(uuid,jsonb)'::regprocedure);
  g := replace(f, $a$  if v_status not in ('taslak', 'acik') then v_status := 'taslak'; end if;$a$,
    $a$  if not event_program_ok(p->'program') then raise exception 'Akış geçersiz: bir güne en çok 40 bölüm, bölüm adı en çok 60 harf, süre 1-600 dakika olmalı.'; end if;
  if v_status not in ('taslak', 'acik') then v_status := 'taslak'; end if;$a$);
  if g = f then raise exception 'event_save yaması tutmadı'; end if;
  execute g;
end $patch$;
