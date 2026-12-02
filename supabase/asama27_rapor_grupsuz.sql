-- Aşama 27: Okuma raporu süzgeci (3 Aralık 2026 gece, grup yöneticisi istedi)
-- Grup açılır menüsünde "Grubu olmayanlar": p_group = '00000000-0000-0000-0000-000000000000' grubu olmayan kardeşleri getirir.
-- Kişi satırına group_id, cevaba grupsuz (grubu olmayan takipteki kardeş sayısı; yalnız grup yöneticisine) eklendi.

create or replace function pg_temp.yama_n(d text, a text, b text, beklenen int) returns text language plpgsql as $$
declare n int := (length(d) - length(replace(d, a, ''))) / greatest(length(a), 1);
begin
  if n <> beklenen then raise exception 'Yama yeri % kez bulundu (beklenen %): %', n, beklenen, left(a, 60); end if;
  return replace(d, a, b);
end $$;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.okuma_raporu(date,date,uuid)'::regprocedure);
  if position('grupsuz' in d) = 0 then
    d := pg_temp.yama_n(d, 'and (p_group is null or p.group_id = p_group)',
      'and (p_group is null or p.group_id = p_group or (p_group = ''00000000-0000-0000-0000-000000000000''::uuid and p.group_id is null))', 2);
    d := pg_temp.yama_n(d, '''group'', m.gname,', '''group'', m.gname, ''group_id'', m.group_id,', 1);
    d := pg_temp.yama_n(d, '''is_baskan'', b, ''members'', rows,',
      '''is_baskan'', b, ''members'', rows,
    ''grupsuz'', case when b then (select count(*) from profiles p where p.vakif_id = v and p.status = ''active'' and p.okuma_takibi and p.group_id is null) else 0 end,', 1);
    execute d;
  end if;
end $$;
