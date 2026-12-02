-- Aşama 25b: Durum çubuğundaki vakit bildirimi sadeleşti (2 Aralık gece, grup yöneticisi "çok karmaşık; sıradaki vakit ve kaç dk kaldı yeter" dedi)
-- Tek satır: "Yatsı 19:05 · 23 dk kaldı". Sunucu her 15 dakikada, vakte bir saat kala 5 dakikada bir ve vakit girince sessizce yeniler
-- (ttl 15 dk; push yükünde durum {ad, saat, at} gider, telefon kalan süreyi gösterirken yeniden hesaplar). Konum ve sonraki vakitler kalktı.

create or replace function public.vakit_durum_metni(p_lat double precision, p_lng double precision, p_label text, p_at timestamptz) returns jsonb
language plpgsql stable set search_path = public as $$
declare d date := (p_at at time zone 'Europe/Istanbul')::date; dd date; k text; t time; ts timestamptz; dk int;
  names jsonb := '{"imsak":"İmsak","gunes":"Güneş","ogle":"Öğle","ikindi":"İkindi","aksam":"Akşam","yatsi":"Yatsı"}';
begin
  foreach dd in array array[d, d + 1] loop
    foreach k in array array['imsak','gunes','ogle','ikindi','aksam','yatsi'] loop
      t := vakit_at(p_lat, p_lng, dd, k);
      ts := (dd + t) at time zone 'Europe/Istanbul';
      if ts > p_at then
        dk := ceil(extract(epoch from (ts - p_at)) / 60)::int;
        return jsonb_build_object('ad', names->>k, 'saat', to_char(t, 'HH24:MI'), 'at', ts, 'dk', dk,
          'title', (names->>k) || ' ' || to_char(t, 'HH24:MI') || ' · ' || case when dk >= 60 then (dk / 60) || ' sa ' || (dk % 60) || ' dk' else dk || ' dk' end || ' kaldı');
      end if;
    end loop;
  end loop;
  return null;
end $$;
revoke all on function public.vakit_durum_metni(double precision, double precision, text, timestamptz) from public, anon, authenticated;

create or replace function public.vakit_push()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare hi timestamptz := date_trunc('minute', now()); lo timestamptz; d date := (now() at time zone 'Europe/Istanbul')::date;
  r record; k text; p jsonb; t time; ts timestamptz; pre timestamptz; b int; cuma boolean; n int := 0;
  names jsonb := '{"imsak":"İmsak","gunes":"Güneş","ogle":"Öğle","ikindi":"İkindi","aksam":"Akşam","yatsi":"Yatsı"}';
  title text; body text; durum boolean; m jsonb; dk int;
begin
  select last into lo from vakit_push_state where id = 1 for update;
  lo := greatest(coalesce(lo, hi - interval '1 minute'), hi - interval '10 minutes');
  if lo >= hi then return 0; end if;
  update vakit_push_state set last = hi where id = 1;
  for r in select v.* from vakit_bildirim v where v.lat is not null and exists(select 1 from push_subs s where s.user_id = v.user_id)
             and exists(select 1 from jsonb_each(v.prefs) e where (e.value->>'on')::boolean) loop
    durum := coalesce((r.prefs->'durum'->>'on')::boolean, false);
    -- Durum çubuğu: vakit girince, her 15 dakikada ve vakte bir saat kala 5 dakikada bir sessizce yenile
    if durum then
      m := vakit_durum_metni(r.lat, r.lng, r.label, hi);
      dk := extract(minute from (hi at time zone 'Europe/Istanbul'))::int;
      if dk % 15 = 0 or ((m->>'dk')::int <= 60 and dk % 5 = 0)
         or exists (select 1 from unnest(array['imsak','gunes','ogle','ikindi','aksam','yatsi']) x(kk)
                    where ((d + vakit_at(r.lat, r.lng, d, x.kk)) at time zone 'Europe/Istanbul') > lo
                      and ((d + vakit_at(r.lat, r.lng, d, x.kk)) at time zone 'Europe/Istanbul') <= hi) then
        perform push_send_x(array[r.user_id], m->>'title', '', '/vakit', jsonb_build_object('loud', true, 'silent', true, 'tag', 'vakit-durum', 'ttl', 900, 'badge', 'vakit',
          'durum', jsonb_build_object('ad', m->>'ad', 'saat', m->>'saat', 'at', m->>'at')));
        n := n + 1;
      end if;
    end if;
    foreach k in array array['imsak','gunes','ogle','ikindi','aksam','yatsi'] loop
      t := vakit_at(r.lat, r.lng, d, k);
      ts := (d + t) at time zone 'Europe/Istanbul';
      p := r.prefs->k; cuma := false;
      if k = 'ogle' and extract(isodow from d) = 5 and coalesce((r.prefs->'cuma'->>'on')::boolean, false) then p := r.prefs->'cuma'; cuma := true; end if;
      if p is null or not coalesce((p->>'on')::boolean, false) then continue; end if;
      b := coalesce((p->>'before')::int, 0);
      if ts > lo and ts <= hi then
        title := case when cuma then 'Cuma vakti girdi' when k = 'imsak' then 'İmsak vakti' when k = 'gunes' then 'Güneş doğdu' else (names->>k) || ' vakti girdi' end;
        body := case when k = 'gunes' then 'Sabah namazının vakti çıktı. ' || to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '')
                     when k = 'imsak' then 'Sabah namazının vakti girdi; oruç tutacaksan sahur sona erdi. ' || to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '')
                     else to_char(t, 'HH24:MI') || ' · ' || coalesce(r.label, '') || ' — Haydin namaza, haydin kurtuluşa.' end;
        perform push_send_x(array[r.user_id], title, body, '/vakit', jsonb_build_object('loud', true, 'ttl', 1200, 'urgency', 'high', 'tag', 'vakit', 'badge', 'vakit'));
        n := n + 1;
      end if;
      if b > 0 then
        pre := ts - make_interval(mins => b);
        if pre > lo and pre <= hi then
          title := case when cuma then 'Cuma namazına ' || b || ' dk' when k = 'gunes' then 'Güneşin doğmasına ' || b || ' dk' when k = 'imsak' then 'İmsaka ' || b || ' dk' else (names->>k) || ' vaktine ' || b || ' dk' end;
          body := case when cuma then 'Cuma vakti ' || to_char(t, 'HH24:MI') || '. Cumaya erken gitmenin fazileti büyüktür.'
                       when k = 'gunes' then 'Sabah namazını kılmadıysan vakit daralıyor; güneş ' || to_char(t, 'HH24:MI') || '''de doğuyor.'
                       when k = 'imsak' then 'İmsak ' || to_char(t, 'HH24:MI') || '. Sahur için son dakikalar.'
                       else (names->>k) || ' vakti ' || to_char(t, 'HH24:MI') || '''de giriyor · ' || coalesce(r.label, '') end;
          perform push_send_x(array[r.user_id], title, body, '/vakit', jsonb_build_object('loud', true, 'ttl', greatest(300, b * 60), 'urgency', 'high', 'tag', 'vakit', 'badge', 'vakit'));
          n := n + 1;
        end if;
      end if;
    end loop;
  end loop;
  return n;
end $function$;
