-- Aşama 4 · Kur'an-ı Kerim hatmi: hatim aç, cüz al/bırak, sayfa gir, cüz takası, başkan takibi.
-- Her cüz 20 sayfa sayılır. Okunan sayfalar cüzle birlikte kalır (takasta yeni sahibi kaldığı yerden devam eder).

create table public.hatims (
  id uuid primary key default gen_random_uuid(),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  group_ids uuid[],
  start_date date not null,
  end_date date not null,
  max_per int not null default 1 check (max_per between 1 and 3),
  swap_ok boolean not null default true,
  show_names boolean not null default true,
  remind boolean not null default true,
  dua text check (dua is null or char_length(dua) <= 200),
  status text not null default 'acik' check (status in ('acik', 'bitti', 'kapandi')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  check (end_date >= start_date)
);
create index hatims_vakif_idx on public.hatims(vakif_id, status);

create table public.hatim_cuz (
  hatim_id uuid not null references public.hatims(id) on delete cascade,
  n int not null check (n between 1 and 30),
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  pages int not null default 0 check (pages between 0 and 20),
  taken_at timestamptz,
  done_at timestamptz,
  primary key (hatim_id, n)
);
create index hatim_cuz_user_idx on public.hatim_cuz(user_id);

create table public.hatim_swaps (
  id uuid primary key default gen_random_uuid(),
  hatim_id uuid not null references public.hatims(id) on delete cascade,
  vakif_id uuid not null references public.vakifs(id) on delete cascade,
  from_n int not null, to_n int not null,
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'bekliyor' check (status in ('bekliyor', 'kabul', 'red', 'geri')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index hatim_swaps_idx on public.hatim_swaps(hatim_id, status);

alter table public.hatims enable row level security;
alter table public.hatim_cuz enable row level security;
alter table public.hatim_swaps enable row level security;
create policy hatims_sel on public.hatims for select to authenticated using (vakif_id = my_vakif());
create policy hatim_cuz_sel on public.hatim_cuz for select to authenticated using (vakif_id = my_vakif() and (is_baskan() or user_id = auth.uid()));
create policy hatim_swaps_sel on public.hatim_swaps for select to authenticated using (vakif_id = my_vakif() and (from_user = auth.uid() or to_user = auth.uid() or is_baskan()));
revoke all on public.hatims, public.hatim_cuz, public.hatim_swaps from anon, authenticated;
grant select on public.hatims, public.hatim_cuz, public.hatim_swaps to authenticated;

-- ---------- Yardımcılar ----------
create or replace function public.hatim_member(h hatims, p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles p where p.id = p_user and p.vakif_id = h.vakif_id and p.status = 'active'
    and (h.group_ids is null or cardinality(h.group_ids) = 0 or p.group_id = any(h.group_ids) or p.role = 'baskan'))
$$;

-- Takas son 3 günde kapanır
create or replace function public.hatim_swap_open(h hatims) returns boolean language sql stable set search_path = public as $$
  select h.status = 'acik' and h.swap_ok and tr_today() <= h.end_date - 3
$$;

create or replace function public.hatim_elapsed(h hatims) returns numeric language sql stable set search_path = public as $$
  select greatest(0, least(1, (tr_today() - h.start_date + 1)::numeric / greatest(1, h.end_date - h.start_date + 1)))
$$;

-- Hatim bitti mi? Bittiyse herkese müjde
create or replace function public.hatim_check_finish(p_hatim uuid) returns void
language plpgsql security definer set search_path = public as $$
declare h hatims%rowtype; m record;
begin
  select * into h from hatims where id = p_hatim;
  if h.status <> 'acik' or exists(select 1 from hatim_cuz where hatim_id = p_hatim and done_at is null) then return; end if;
  update hatims set status = 'bitti', finished_at = now() where id = p_hatim;
  for m in select p.id from profiles p where hatim_member(h, p.id) loop
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (h.vakif_id, m.id, 'hatim', 'Hatim tamamlandı, elhamdülillah',
      format('“%s” niyetiyle açılan hatmin 30 cüzü okundu. Allah kabul etsin.%s', h.title, coalesce(' Hatim duası: ' || h.dua, '')), '/hatim/' || h.id);
  end loop;
end $$;

-- ---------- Başkan: hatim aç / düzenle / kapat ----------
create or replace function public.hatim_save(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_v uuid := my_vakif(); v_title text := btrim(coalesce(p->>'title', '')); v_start date := coalesce(nullif(p->>'start', '')::date, tr_today());
        v_end date := nullif(p->>'end', '')::date; v_groups uuid[]; h hatims%rowtype; m record;
begin
  if not is_baskan() then raise exception 'Hatmi yalnızca başkan açabilir.'; end if;
  if v_title = '' then raise exception 'Hatmin niyetini yaz.'; end if;
  if v_end is null or v_end < v_start then raise exception 'Son günü başlangıçtan sonra seç.'; end if;
  if v_end > v_start + 180 then raise exception 'Hatim en fazla 6 ay sürebilir.'; end if;
  select array_agg(g.id) into v_groups from groups g where g.vakif_id = v_v and g.id::text in (select jsonb_array_elements_text(coalesce(p->'group_ids', '[]'::jsonb)));
  if p_id is null then
    insert into hatims(vakif_id, title, group_ids, start_date, end_date, max_per, swap_ok, show_names, remind, dua, created_by)
    values (v_v, v_title, v_groups, v_start, v_end, greatest(1, least(3, coalesce((p->>'max_per')::int, 1))), coalesce((p->>'swap_ok')::boolean, true),
            coalesce((p->>'show_names')::boolean, true), coalesce((p->>'remind')::boolean, true), nullif(btrim(coalesce(p->>'dua', '')), ''), auth.uid())
    returning id into v_id;
    insert into hatim_cuz(hatim_id, n, vakif_id) select v_id, g, v_v from generate_series(1, 30) g;
    select * into h from hatims where id = v_id;
    for m in select pr.id from profiles pr where hatim_member(h, pr.id) and pr.id <> auth.uid() loop
      insert into inbox(vakif_id, user_id, kind, title, body, link) values (v_v, m.id, 'hatim', 'Yeni hatim: ' || v_title,
        format('Son gün %s. Bir cüz al, birlikte bitirelim inşallah.', tr_date(v_end)), '/hatim/' || v_id);
    end loop;
  else
    update hatims set title = v_title, group_ids = v_groups, start_date = v_start, end_date = v_end, max_per = greatest(1, least(3, coalesce((p->>'max_per')::int, max_per))),
      swap_ok = coalesce((p->>'swap_ok')::boolean, swap_ok), show_names = coalesce((p->>'show_names')::boolean, show_names), remind = coalesce((p->>'remind')::boolean, remind),
      dua = nullif(btrim(coalesce(p->>'dua', '')), '')
    where id = p_id and vakif_id = v_v and status = 'acik' returning id into v_id;
    if v_id is null then raise exception 'Hatim bulunamadı ya da kapanmış.'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.hatim_close(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_baskan() then raise exception 'Yetki yok'; end if;
  update hatims set status = 'kapandi', finished_at = now() where id = p_id and vakif_id = my_vakif() and status = 'acik';
  update hatim_swaps set status = 'geri', decided_at = now() where hatim_id = p_id and status = 'bekliyor';
end $$;

-- ---------- Talebe: cüz al / bırak / sayfa / tamam ----------
create or replace function public.hatim_take(p_hatim uuid, p_n int) returns void
language plpgsql security definer set search_path = public as $$
declare h hatims%rowtype; c hatim_cuz%rowtype;
begin
  select * into h from hatims where id = p_hatim and vakif_id = my_vakif();
  if h.id is null or h.status <> 'acik' then raise exception 'Bu hatim açık değil.'; end if;
  if not hatim_member(h, auth.uid()) then raise exception 'Bu hatim senin grubuna açılmadı.'; end if;
  if (select count(*) from hatim_cuz where hatim_id = p_hatim and user_id = auth.uid() and done_at is null) >= h.max_per then
    raise exception 'Bu hatimde en fazla % cüz alabilirsin; önce elindekini bitir.', h.max_per; end if;
  select * into c from hatim_cuz where hatim_id = p_hatim and n = p_n for update;
  if c.user_id is not null or c.done_at is not null then raise exception 'Bu cüzü başka bir kardeş aldı.'; end if;
  update hatim_cuz set user_id = auth.uid(), taken_at = now() where hatim_id = p_hatim and n = p_n;
end $$;

create or replace function public.hatim_release(p_hatim uuid, p_n int) returns void
language plpgsql security definer set search_path = public as $$
begin
  update hatim_cuz set user_id = null, taken_at = null where hatim_id = p_hatim and n = p_n and user_id = auth.uid() and done_at is null;
  if not found then raise exception 'Bu cüz sende değil.'; end if;
  update hatim_swaps set status = 'geri', decided_at = now() where hatim_id = p_hatim and status = 'bekliyor' and (from_n = p_n or to_n = p_n);
end $$;

-- Sayfa ekle: cüze yazılır, okuma geçmişine "Kur'an" olarak düşer
create or replace function public.hatim_pages(p_hatim uuid, p_n int, p_add int) returns int
language plpgsql security definer set search_path = public as $$
declare c hatim_cuz%rowtype; v_add int;
begin
  select * into c from hatim_cuz where hatim_id = p_hatim and n = p_n and user_id = auth.uid() for update;
  if c.hatim_id is null then raise exception 'Bu cüz sende değil.'; end if;
  if c.done_at is not null then raise exception 'Bu cüz tamamlandı.'; end if;
  if (select status from hatims where id = p_hatim) <> 'acik' then raise exception 'Hatim kapandı.'; end if;
  v_add := greatest(0, least(coalesce(p_add, 0), 20 - c.pages));
  if v_add = 0 then return c.pages; end if;
  update hatim_cuz set pages = pages + v_add, done_at = case when pages + v_add >= 20 then now() end where hatim_id = p_hatim and n = p_n;
  insert into reading_logs(id, vakif_id, user_id, read_on, pages, kind, content) values (gen_random_uuid(), c.vakif_id, auth.uid(), tr_today(), v_add, 'okudum', 'kuran');
  if c.pages + v_add >= 20 then perform hatim_check_finish(p_hatim); end if;
  return c.pages + v_add;
end $$;

create or replace function public.hatim_done(p_hatim uuid, p_n int) returns void
language plpgsql security definer set search_path = public as $$
declare c hatim_cuz%rowtype;
begin
  select * into c from hatim_cuz where hatim_id = p_hatim and n = p_n and user_id = auth.uid();
  if c.hatim_id is null then raise exception 'Bu cüz sende değil.'; end if;
  if c.done_at is not null then return; end if;
  perform hatim_pages(p_hatim, p_n, 20 - c.pages);
end $$;

-- ---------- Takas ----------
create or replace function public.hatim_swap_free(p_hatim uuid, p_mine int, p_free int) returns void
language plpgsql security definer set search_path = public as $$
declare h hatims%rowtype;
begin
  select * into h from hatims where id = p_hatim and vakif_id = my_vakif();
  if h.id is null or not hatim_swap_open(h) then raise exception 'Bu hatimde takas kapalı; başkana haber ver.'; end if;
  if not exists(select 1 from hatim_cuz where hatim_id = p_hatim and n = p_mine and user_id = auth.uid() and done_at is null) then raise exception 'Bu cüz sende değil.'; end if;
  update hatim_cuz set user_id = auth.uid(), taken_at = now() where hatim_id = p_hatim and n = p_free and user_id is null and done_at is null;
  if not found then raise exception 'Seçtiğin cüz artık boş değil.'; end if;
  update hatim_cuz set user_id = null, taken_at = null where hatim_id = p_hatim and n = p_mine;
  update hatim_swaps set status = 'geri', decided_at = now() where hatim_id = p_hatim and status = 'bekliyor' and (from_n = p_mine or to_n = p_mine);
end $$;

create or replace function public.hatim_offer(p_hatim uuid, p_mine int, p_their int) returns void
language plpgsql security definer set search_path = public as $$
declare h hatims%rowtype; t hatim_cuz%rowtype; v_me text;
begin
  select * into h from hatims where id = p_hatim and vakif_id = my_vakif();
  if h.id is null or not hatim_swap_open(h) then raise exception 'Bu hatimde takas kapalı; başkana haber ver.'; end if;
  if not exists(select 1 from hatim_cuz where hatim_id = p_hatim and n = p_mine and user_id = auth.uid() and done_at is null) then raise exception 'Bu cüz sende değil.'; end if;
  select * into t from hatim_cuz where hatim_id = p_hatim and n = p_their;
  if t.user_id is null or t.user_id = auth.uid() or t.done_at is not null then raise exception 'Bu cüzle takas teklif edilemez.'; end if;
  if exists(select 1 from hatim_swaps where hatim_id = p_hatim and from_n = p_mine and status = 'bekliyor' and created_at > now() - interval '48 hours') then
    raise exception 'Bu cüz için bekleyen bir teklifin var; önce onu geri çek.'; end if;
  insert into hatim_swaps(hatim_id, vakif_id, from_n, to_n, from_user, to_user) values (p_hatim, h.vakif_id, p_mine, p_their, auth.uid(), t.user_id);
  select full_name into v_me from profiles where id = auth.uid();
  insert into inbox(vakif_id, user_id, kind, title, body, link) values (h.vakif_id, t.user_id, 'hatim', 'Cüz takası teklifi',
    format('%s, %s. cüzünü seninkiyle (%s. cüz) değiştirmek istiyor. 48 saat içinde yanıtlayabilirsin.', v_me, p_mine, p_their), '/hatim/' || h.id);
end $$;

create or replace function public.hatim_offer_answer(p_swap uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare w hatim_swaps%rowtype; h hatims%rowtype; v_me text;
begin
  select * into w from hatim_swaps where id = p_swap and to_user = auth.uid() and status = 'bekliyor' for update;
  if w.id is null then raise exception 'Bu teklif artık geçerli değil.'; end if;
  if w.created_at < now() - interval '48 hours' then update hatim_swaps set status = 'geri', decided_at = now() where id = p_swap; raise exception 'Teklifin süresi dolmuş.'; end if;
  select * into h from hatims where id = w.hatim_id;
  select full_name into v_me from profiles where id = auth.uid();
  if not p_accept then
    update hatim_swaps set status = 'red', decided_at = now() where id = p_swap;
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (w.vakif_id, w.from_user, 'hatim', 'Takas teklifi', format('%s teklifini kabul edemedi; %s. cüz sende kalıyor.', v_me, w.from_n), '/hatim/' || w.hatim_id);
    return;
  end if;
  if not hatim_swap_open(h) then raise exception 'Takas süresi kapandı.'; end if;
  if not exists(select 1 from hatim_cuz where hatim_id = w.hatim_id and n = w.from_n and user_id = w.from_user and done_at is null)
     or not exists(select 1 from hatim_cuz where hatim_id = w.hatim_id and n = w.to_n and user_id = w.to_user and done_at is null) then
    update hatim_swaps set status = 'geri', decided_at = now() where id = p_swap; raise exception 'Cüzler değişmiş; teklif düştü.'; end if;
  update hatim_cuz set user_id = case when n = w.from_n then w.to_user else w.from_user end, taken_at = now() where hatim_id = w.hatim_id and n in (w.from_n, w.to_n);
  update hatim_swaps set status = 'kabul', decided_at = now() where id = p_swap;
  update hatim_swaps set status = 'geri', decided_at = now() where hatim_id = w.hatim_id and status = 'bekliyor' and id <> p_swap
    and (from_n in (w.from_n, w.to_n) or to_n in (w.from_n, w.to_n));
  insert into inbox(vakif_id, user_id, kind, title, body, link) values (w.vakif_id, w.from_user, 'hatim', 'Takas tamam',
    format('%s teklifini kabul etti. Artık %s. cüz sende; kalan sayfalardan devam edersin.', v_me, w.to_n), '/hatim/' || w.hatim_id);
end $$;

create or replace function public.hatim_offer_cancel(p_swap uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update hatim_swaps set status = 'geri', decided_at = now() where id = p_swap and from_user = auth.uid() and status = 'bekliyor';
end $$;

-- ---------- Başkan: ata, hatırlat ----------
create or replace function public.hatim_assign(p_hatim uuid, p_n int, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare h hatims%rowtype;
begin
  select * into h from hatims where id = p_hatim and vakif_id = my_vakif();
  if not is_baskan() or h.id is null then raise exception 'Yetki yok'; end if;
  if h.status <> 'acik' then raise exception 'Hatim kapandı.'; end if;
  if exists(select 1 from hatim_cuz where hatim_id = p_hatim and n = p_n and done_at is not null) then raise exception 'Bu cüz tamamlandı.'; end if;
  if p_user is not null and not hatim_member(h, p_user) then raise exception 'Bu kardeş hatmin gruplarında değil.'; end if;
  update hatim_cuz set user_id = p_user, taken_at = case when p_user is null then null else now() end where hatim_id = p_hatim and n = p_n;
  update hatim_swaps set status = 'geri', decided_at = now() where hatim_id = p_hatim and status = 'bekliyor' and (from_n = p_n or to_n = p_n);
  if p_user is not null and p_user <> auth.uid() then
    insert into inbox(vakif_id, user_id, kind, title, body, link) values (h.vakif_id, p_user, 'hatim', format('%s. cüz sana verildi', p_n),
      format('“%s” hatmi · son gün %s. Allah kolaylık versin.', h.title, tr_date(h.end_date)), '/hatim/' || h.id);
  end if;
end $$;

create or replace function public.hatim_remind(p_hatim uuid, p_n int) returns void
language plpgsql security definer set search_path = public as $$
declare h hatims%rowtype; c hatim_cuz%rowtype;
begin
  select * into h from hatims where id = p_hatim and vakif_id = my_vakif();
  if not is_baskan() or h.id is null then raise exception 'Yetki yok'; end if;
  select * into c from hatim_cuz where hatim_id = p_hatim and n = p_n;
  if c.user_id is null or c.done_at is not null then raise exception 'Hatırlatılacak kimse yok.'; end if;
  insert into inbox(vakif_id, user_id, kind, title, body, link) values (h.vakif_id, c.user_id, 'hatim', format('%s. cüzün seni bekliyor', p_n),
    format('“%s” hatminde %s/20 sayfadasın; son gün %s. Allah kolaylık versin.', h.title, c.pages, tr_date(h.end_date)), '/hatim/' || h.id);
end $$;

-- ---------- Ekranlar için ----------
create or replace function public.hatim_view(p_hatim uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype; h hatims%rowtype; v_mgr boolean; v_el numeric;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  select * into h from hatims where id = p_hatim and vakif_id = me.vakif_id;
  if h.id is null then return null; end if;
  v_mgr := is_baskan(); v_el := hatim_elapsed(h);
  return jsonb_build_object(
    'id', h.id, 'title', h.title, 'start', h.start_date, 'end', h.end_date, 'today', tr_today(), 'days_left', h.end_date - tr_today(),
    'status', h.status, 'max_per', h.max_per, 'swap_ok', h.swap_ok, 'swap_open', hatim_swap_open(h), 'show_names', h.show_names, 'remind', h.remind, 'dua', h.dua,
    'group_ids', to_jsonb(h.group_ids), 'groups', (select coalesce(jsonb_agg(g.name order by g.name), '[]'::jsonb) from groups g where g.id = any(coalesce(h.group_ids, '{}'))),
    'is_member', hatim_member(h, me.id), 'can_manage', v_mgr, 'elapsed', round(v_el * 100),
    'done', (select count(*) from hatim_cuz where hatim_id = h.id and done_at is not null),
    'free', (select count(*) from hatim_cuz where hatim_id = h.id and user_id is null and done_at is null),
    'reading', (select count(*) from hatim_cuz where hatim_id = h.id and user_id is not null and done_at is null),
    'behind', (select count(*) from hatim_cuz where hatim_id = h.id and user_id is not null and done_at is null and pages / 20.0 < v_el - 0.35),
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('n', c.n, 'pages', c.pages, 'done', c.done_at is not null) order by c.done_at nulls first, c.n), '[]'::jsonb)
             from hatim_cuz c where c.hatim_id = h.id and c.user_id = me.id),
    'cells', (select jsonb_agg(jsonb_build_object('n', c.n, 'pages', c.pages, 'done', c.done_at is not null, 'free', c.user_id is null and c.done_at is null, 'mine', c.user_id = me.id,
                'user_id', case when h.show_names or v_mgr or c.user_id = me.id then c.user_id end,
                'name', case when h.show_names or v_mgr or c.user_id = me.id then p.full_name end,
                'done_at', c.done_at, 'behind', c.user_id is not null and c.done_at is null and c.pages / 20.0 < v_el - 0.35,
                'swap', exists(select 1 from hatim_swaps w where w.hatim_id = h.id and w.status = 'bekliyor' and w.created_at > now() - interval '48 hours' and (w.from_n = c.n or w.to_n = c.n))) order by c.n)
             from hatim_cuz c left join profiles p on p.id = c.user_id where c.hatim_id = h.id),
    'offers_in', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'from_n', w.from_n, 'to_n', w.to_n, 'name', p.full_name, 'at', w.created_at) order by w.created_at), '[]'::jsonb)
             from hatim_swaps w join profiles p on p.id = w.from_user where w.hatim_id = h.id and w.to_user = me.id and w.status = 'bekliyor' and w.created_at > now() - interval '48 hours'),
    'offers_out', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'from_n', w.from_n, 'to_n', w.to_n, 'name', p.full_name, 'at', w.created_at) order by w.created_at), '[]'::jsonb)
             from hatim_swaps w join profiles p on p.id = w.to_user where w.hatim_id = h.id and w.from_user = me.id and w.status = 'bekliyor' and w.created_at > now() - interval '48 hours'),
    'members', case when v_mgr then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'count', (select count(*) from hatim_cuz c where c.hatim_id = h.id and c.user_id = p.id)) order by p.full_name), '[]'::jsonb)
             from profiles p where hatim_member(h, p.id)) end
  );
end $$;

-- Benim hatimlerim (Program, ana sayfa) ve başkan özeti
create or replace function public.hatim_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles%rowtype;
begin
  select * into me from profiles where id = auth.uid() and status = 'active';
  if me.id is null then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'title', h.title, 'start', h.start_date, 'end', h.end_date, 'days_left', h.end_date - tr_today(), 'status', h.status,
      'done', (select count(*) from hatim_cuz c where c.hatim_id = h.id and c.done_at is not null),
      'free', (select count(*) from hatim_cuz c where c.hatim_id = h.id and c.user_id is null and c.done_at is null),
      'behind', (select count(*) from hatim_cuz c where c.hatim_id = h.id and c.user_id is not null and c.done_at is null and c.pages / 20.0 < hatim_elapsed(h) - 0.35),
      'mine', (select coalesce(jsonb_agg(jsonb_build_object('n', c.n, 'pages', c.pages, 'done', c.done_at is not null) order by c.n), '[]'::jsonb) from hatim_cuz c where c.hatim_id = h.id and c.user_id = me.id),
      'can_take', h.status = 'acik' and (select count(*) from hatim_cuz c where c.hatim_id = h.id and c.user_id = me.id and c.done_at is null) < h.max_per)
      order by (h.status = 'acik') desc, h.end_date desc), '[]'::jsonb)
    from hatims h where h.vakif_id = me.vakif_id and hatim_member(h, me.id) and (h.status = 'acik' or h.finished_at > now() - interval '30 days'));
end $$;

-- Son 3 günde, bitmemiş cüzü olanlara günlük hatırlatma
create or replace function public.hatim_remind_daily() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into inbox(vakif_id, user_id, kind, title, body, link)
  select h.vakif_id, c.user_id, 'hatim', format('Hatim: %s. cüz', c.n),
    format('“%s” hatminin son günü %s. %s/20 sayfadasın; Allah kolaylık versin.', h.title, tr_date(h.end_date), c.pages), '/hatim/' || h.id
  from hatims h join hatim_cuz c on c.hatim_id = h.id
  where h.status = 'acik' and h.remind and tr_today() between h.end_date - 3 and h.end_date and c.user_id is not null and c.done_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
select cron.schedule('nur-takip-hatim-hatirlat', '10 15 * * *', $$select public.hatim_remind_daily()$$);

-- Ayrılan kişinin bitmemiş cüzleri boşa çıkar
do $$
declare f text;
begin
  f := pg_get_functiondef('public.duty_cleanup()'::regprocedure);
  if position('update lessons set recorder_id = null where recorder_id = old.id;' in f) = 0 then raise exception 'cleanup metni yok'; end if;
  execute replace(f, 'update lessons set recorder_id = null where recorder_id = old.id;', 'update lessons set recorder_id = null where recorder_id = old.id;
    update hatim_cuz set user_id = null, taken_at = null where user_id = old.id and done_at is null;
    update hatim_swaps set status = ''geri'', decided_at = now() where status = ''bekliyor'' and (from_user = old.id or to_user = old.id);');
end $$;

revoke execute on function public.hatim_member(hatims, uuid), public.hatim_swap_open(hatims), public.hatim_elapsed(hatims), public.hatim_check_finish(uuid), public.hatim_remind_daily() from public, anon, authenticated;
revoke execute on function public.hatim_save(uuid, jsonb), public.hatim_close(uuid), public.hatim_take(uuid, int), public.hatim_release(uuid, int), public.hatim_pages(uuid, int, int),
  public.hatim_done(uuid, int), public.hatim_swap_free(uuid, int, int), public.hatim_offer(uuid, int, int), public.hatim_offer_answer(uuid, boolean), public.hatim_offer_cancel(uuid),
  public.hatim_assign(uuid, int, uuid), public.hatim_remind(uuid, int), public.hatim_view(uuid), public.hatim_list() from public, anon;
grant execute on function public.hatim_save(uuid, jsonb), public.hatim_close(uuid), public.hatim_take(uuid, int), public.hatim_release(uuid, int), public.hatim_pages(uuid, int, int),
  public.hatim_done(uuid, int), public.hatim_swap_free(uuid, int, int), public.hatim_offer(uuid, int, int), public.hatim_offer_answer(uuid, boolean), public.hatim_offer_cancel(uuid),
  public.hatim_assign(uuid, int, uuid), public.hatim_remind(uuid, int), public.hatim_view(uuid), public.hatim_list() to authenticated;
