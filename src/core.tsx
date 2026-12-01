// Çekirdek ortak parçalar: ana sayfa ilk açılışta yalnızca bunlara ihtiyaç duyar.
// Ağır ekranlar (program, vazife, hatim, etkinlik, yönetim) ihtiyaç anında ayrı dosyadan yüklenir.
import { useEffect, useState } from 'react';
import { LuChevronRight } from 'react-icons/lu';
import { db, store, fmtDate, trToday } from './lib';
import { useApp } from './ctx';
import { go } from './ui';

// ---------- Tarih ----------
export const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const diffDays = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 86400000);
export const isoDow = (iso: string) => { const d = new Date(iso + 'T12:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };
export const longDate = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'long', weekday: 'long' });
export const whenText = (iso: string, today = trToday()) => {
  const n = diffDays(today, iso);
  return n <= 0 ? 'bugün' : n === 1 ? 'yarın' : n < 7 ? `${n} gün sonra` : n < 14 ? 'gelecek hafta' : `${Math.floor(n / 7)} hafta sonra`;
};
export const GUN = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const shortWhen = (iso: string, today: string) => (iso === today ? 'Bugün' : iso === addDays(today, 1) ? 'Yarın' : GUN[isoDow(iso) - 1]);
export const KC: Record<string, string> = { ders: 'var(--green)', vazife: 'var(--blue)', nobet: 'var(--gold)', etkinlik: 'var(--gold-t2)', hatim: '#5FAE87' };

// ---------- Hatim özeti ----------
export const CUZ = 20;
// Program, ana sayfa ve okuma ekle için hatim özeti (önbellekli)
export function useHatims() {
  const { bump, online } = useApp();
  const [list, setList] = useState<any[]>(() => store.get('nt_cache_hatim') || []);
  useEffect(() => { if (!online) return; db.hatimList().then((x) => { setList(x || []); store.set('nt_cache_hatim', x || []); }).catch(() => {}); }, [bump, online]);
  return list;
}
// Hatimde sende olan, bitmemiş ilk cüz
export function activeCuz(list: any[]) {
  for (const h of list) if (h.status === 'acik') { const c = (h.mine || []).find((x: any) => !x.done); if (c) return { hatim: h, cuz: c }; }
  return null;
}

// ---------- Ana sayfa: senin için bu hafta ----------
export function ThisWeek() {
  const { bump, online } = useApp();
  const [f, setF] = useState<any>(() => store.get('nt_cache_feed'));
  useEffect(() => { if (!online) return; db.programFeed(7).then((x) => { setF(x); store.set('nt_cache_feed', x); }).catch(() => {}); }, [bump, online]);
  const hatims = useHatims();
  const h = hatims.find((x: any) => x.status === 'acik' && ((x.mine || []).some((c: any) => !c.done) || (x.can_take && x.free > 0)));
  const hc = h && (h.mine || []).find((c: any) => !c.done);
  const items = (f?.items || []).filter((i: any) => i.date >= (f?.today || '') && i.kind !== 'hatim').slice(0, h ? 2 : 3);
  if ((!f || items.length === 0) && !h) return null;
  return (
    <section className="card stack-s">
      <div className="row-between"><h2 className="h2">Senin için bu hafta</h2><button className="link" onClick={() => go('/program')}>Tümü</button></div>
      {h && (
        <button className="wk-row" onClick={() => go(`/hatim/${h.id}`)}>
          <i className="fi-bar" style={{ background: KC.hatim }} aria-hidden="true" />
          <span className="row-t"><b>{hc ? `Kur'an hatmi · ${hc.n}. cüz` : "Kur'an hatmi açıldı"}</b><span className="muted small">{hc ? `${hc.pages} / ${CUZ} sayfa · ${h.days_left} gün var` : `${h.free} cüz boşta; bir cüz al, birlikte bitirelim`}</span></span>
          <LuChevronRight size={18} />
        </button>
      )}
      {items.map((it: any, i: number) => (
        <button key={i} className={'wk-row' + (it.cancelled ? ' off' : '')} onClick={() => go(it.href)}>
          <i className="fi-bar" style={{ background: KC[it.kind] || 'var(--line)' }} aria-hidden="true" />
          <span className="row-t"><b>{shortWhen(it.date, f!.today)}{/^\d/.test(it.time) ? ' ' + it.time : ''} · {it.title}</b>{it.sub && <span className="muted small">{it.sub}</span>}</span>
          {it.tag ? <span className={'tag ' + (it.tone || 'none')}>{it.tag}</span> : <LuChevronRight size={18} />}
        </button>
      ))}
    </section>
  );
}

