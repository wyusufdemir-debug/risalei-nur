-- asama30: son günlerin hedefi (9 Aralık gece, grup yöneticisi istedi)
-- my_summary'ye 'son_gunler': dünden geriye en çok 3 gün (vakfın backfill_days ayarını aşmaz, katılmadan önceki günler yok)
--   [{d, sayfa (o günün Risale sayfası), hedef (hedef_on: o günkü hedef)}], yeniden eskiye.
-- Ana sayfa hedef kartı ve Okuma ekle penceresi tek dokunuşla "o günkü hedefimi okudum" ya da fazladan sayfa yazar.
do $$
declare d text := pg_get_functiondef('public.my_summary(date)'::regprocedure);
  a text := $a$'duty_pending', v_dpending, 'next_event', next_event_for(me.id)$a$;
  b text := $b$'duty_pending', v_dpending, 'next_event', next_event_for(me.id),
    'son_gunler', (select coalesce(jsonb_agg(jsonb_build_object('d', g.d, 'hedef', hedef_on(me.id, g.d),
        'sayfa', coalesce((select sum(l.pages) from reading_logs l where l.user_id = me.id and l.content = 'risale' and l.read_on = g.d), 0)
      ) order by g.d desc), '[]'::jsonb)
      from (select (v_today - i) d from generate_series(1, least(3, coalesce((select v.backfill_days from vakifs v where v.id = me.vakif_id), 3))) i) g
      where g.d >= (coalesce(me.approved_at, me.created_at) at time zone 'Europe/Istanbul')::date)$b$;
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'my_summary yaması: beklenen yer bulunamadı'; end if;
  execute replace(d, a, b);
end $$;
