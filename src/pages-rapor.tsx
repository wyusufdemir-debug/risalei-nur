// Okuma raporu (/y/rapor): grup yöneticisi ve grup rehberi için kişi kişi okuma takvimi.
// Her gün o günkü hedefe göre sınıflanır: tam (≥ hedef), kısmi (0 < sayfa < hedef), okunmadı (0). Veri: RPC okuma_raporu (supabase/asama12_rapor.sql).
// Sade tutuldu (1 Aralık 2026, grup yöneticisi): yalnızca takvim; ismin solunda göz (ayrıntı), sağında sohbet (WhatsApp hâl-hatır) ve telefon (ara).
import { useEffect, useMemo, useRef, useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuDownload, LuMessageCircle, LuPhone, LuEye, LuUser, LuBookOpenCheck, LuNotebookPen } from 'react-icons/lu';
import { db, fmtNum, fmtDate, relDay, trToday, waLink } from './lib';
import { useApp } from './ctx';
import { Header, Seg, Loading, Empty, Sheet, useAsync, useToast, go } from './ui';
import { addDays, useHesapsiz } from './core';

type Cls = 'tam' | 'kismi' | 'hic' | 'bugun' | 'once';
type Mem = { id: string; name: string; group: string | null; role: string; phone: string | null; joined: string; target: number; p: number[]; t: number[]; k: number; last: string | null };
type Per = '7' | '28' | '91';
type Sort = 'az' | 'cok' | 'isim';
type Row = { m: Mem; s: ReturnType<typeof stats> };

const GUN = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const wd = (iso: string) => (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7; // 0 = Pazartesi
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const kisa = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short' });
const halText = (name: string) => `Selamün aleyküm ${name.split(' ')[0]} kardeşim, nasılsın? Seni özledik; dua ediyoruz. Okumalarında kolaylık dileriz.`;
const telHref = (phone: string) => 'tel:' + phone.replace(/[^\d+]/g, '');
const CLS_AD: Record<Cls, string> = { tam: 'tam', kismi: 'kısmi', hic: 'okunmadı', bugun: 'bugün sürüyor', once: 'katılmadan önce' };

function cls(m: Mem, i: number, day: string, today: string): Cls {
  const p = m.p[i] || 0, t = Math.max(1, m.t[i] || m.target || 1);
  if (p >= t) return 'tam';
  if (day === today) return 'bugun';
  if (p > 0) return 'kismi';
  return day < m.joined ? 'once' : 'hic';
}

// Kişinin dönem özeti (bugün tamamlanmadıysa ve katılmadan önceki günler sayılmaz)
function stats(m: Mem, days: string[], today: string) {
  let tam = 0, kismi = 0, hic = 0, pages = 0, hedef = 0, run = 0, best = 0;
  const c = days.map((d, i) => cls(m, i, d, today));
  c.forEach((k, i) => {
    pages += m.p[i] || 0;
    if (k === 'once' || k === 'bugun') return;
    hedef += m.t[i] || m.target;
    if (k === 'tam') tam++; else if (k === 'kismi') kismi++; else hic++;
  });
  c.forEach((k, i) => { if ((m.p[i] || 0) > 0) { run++; best = Math.max(best, run); } else if (k !== 'bugun') run = 0; });
  const n = tam + kismi + hic;
  return { c, tam, kismi, hic, n, pages, best, okunan: tam + kismi, hedefOran: pct(pages, hedef), haftada: n ? ((tam + kismi) / n) * 7 : 0 };
}

export function Rapor() {
  const { bump } = useApp();
  const [per, setPer] = useState<Per>('28');
  const [off, setOff] = useState(0);
  const [group, setGroup] = useState('');
  const [sort, setSort] = useState<Sort>('az');
  const [open, setOpen] = useState<string | null>(null);
  const len = Number(per), today0 = trToday(0);
  const to = addDays(today0, -off * len), from = addDays(to, -(len - 1));
  const q = useAsync(() => db.rapor(from, to, group || null), [from, to, group, bump]);
  const r = q.data;
  const hs = useHesapsiz();
  const hsSay = ((r?.members || []) as any[]).filter((m) => hs.has(m.id)).length;

  const v = useMemo(() => {
    if (!r) return null;
    const days: string[] = []; for (let d = r.from; d <= r.to; d = addDays(d, 1)) days.push(d);
    return { days, rows: (r.members as Mem[]).map((m) => ({ m, s: stats(m, days, r.today) })) };
  }, [r]);

  const sorted = useMemo(() => {
    if (!v) return [];
    const a = [...v.rows];
    if (sort === 'isim') a.sort((x, y) => x.m.name.localeCompare(y.m.name, 'tr'));
    else if (sort === 'cok') a.sort((x, y) => y.s.pages - x.s.pages || x.m.name.localeCompare(y.m.name, 'tr'));
    else a.sort((x, y) => x.s.hedefOran - y.s.hedefOran || x.s.okunan - y.s.okunan || x.m.name.localeCompare(y.m.name, 'tr'));
    return a;
  }, [v, sort]);

  const sel = open && v ? v.rows.find((x) => x.m.id === open) : null;
  return (
    <div className="page">
      <Header title="Okuma raporu" sub={r ? `${!r.is_baskan && r.groups?.length ? r.groups.map((g: any) => g.name).join(', ') + ' · ' : ''}${r.members.length} kardeş · Risale okuması` : 'Risale okuması'} onBack={() => go('/y')} />
      <Seg label="Dönem" items={[['7', '7 gün'], ['28', '4 hafta'], ['91', '3 ay']]} value={per} set={(p) => { setPer(p); setOff(0); }} />
      <div className="rp-nav">
        <button className="icon-btn" aria-label="Önceki dönem" onClick={() => setOff(off + 1)}><LuChevronLeft size={18} /></button>
        <b>{kisa(from)} – {kisa(to)}{off === 0 ? ' · bugüne kadar' : ''}</b>
        <button className="icon-btn" aria-label="Sonraki dönem" disabled={off === 0} onClick={() => setOff(Math.max(0, off - 1))}><LuChevronRight size={18} /></button>
      </div>
      {(r?.groups || []).length > 1 && (
        <div className="chips scroll">
          <button className={'chip' + (!group ? ' on' : '')} onClick={() => setGroup('')}>Tümü</button>
          {r.groups.map((g: any) => <button key={g.id} className={'chip' + (group === g.id ? ' on' : '')} onClick={() => setGroup(g.id)}>{g.name}</button>)}
        </div>
      )}

      {hsSay > 0 && <button className="band" onClick={() => go('/y/okuma-girisi')}><LuNotebookPen size={16} /><span>Uygulamasız {hsSay} kardeşin okumasını gir</span><LuChevronRight size={16} /></button>}
      {r?.takipsiz > 0 && (r.is_baskan
        ? <button className="band" onClick={() => go('/y/okuma-takibi')}><LuBookOpenCheck size={16} /><span>Yalnız okuma takibindekiler · <b>{r.takipsiz}</b> kardeş takip dışında</span><LuChevronRight size={16} /></button>
        : <p className="note">Yalnız okuma takibindeki kardeşler görünür; {r.takipsiz} kardeş takip dışında.</p>)}
      {!r || !v ? <Loading error={q.error} retry={q.reload} /> : v.rows.length === 0 ? <Empty title="Bu seçimde kardeş yok" text="Başka bir grup seç." /> : (
        <>
          <section className="card stack rp-card">
            <Seg label="Sırala" items={[['az', 'Hedefe uzak'], ['cok', 'Çok okuyan'], ['isim', 'İsim']]} value={sort} set={setSort} />
            <Legend />
            <Matrix rows={sorted} days={v.days} today={r.today} onOpen={setOpen} />
            <p className="muted small">Göz simgesi ayrıntıyı açar. Bir güne dokununca o günün sayfası yazar. Kare boyandığı kadar o günkü hedef okunmuştur.</p>
          </section>
          <button className="btn btn-ghost rp-dl" onClick={() => indir(v.rows, v.days, r)}><LuDownload size={15} /> Tabloyu indir (Excel)</button>
          <p className="note center">{r.is_baskan ? 'Bu sayfayı grup yöneticisi ve grup rehberleri görür; rehber yalnızca kendi grubunu.' : 'Bu sayfada yalnızca rehberi olduğun grubun kardeşleri görünür.'} Kur'an okumaları bu hesaba girmez.</p>
        </>
      )}

      <Sheet open={!!sel} onClose={() => setOpen(null)} title={sel ? sel.m.name : ''}>
        {sel && v && r && <Kisi m={sel.m} s={sel.s} days={v.days} />}
      </Sheet>
    </div>
  );
}

function Legend() {
  return (
    <div className="rp-legend" aria-label="Renkler">
      <span><i className="rp-sw tam" />Tam</span>
      <span><i className="rp-sw kismi" />Kısmi</span>
      <span><i className="rp-sw hic" />Okunmadı</span>
      <span><i className="rp-sw bugun" />Bugün</span>
    </div>
  );
}

// Sohbet ve arama; telefonu kayıtlı değilse soluk, dokununca söyler. Kişinin kendi satırında gösterilmez.
function Iletisim({ m }: { m: Mem }) {
  const { uid } = useApp();
  const toast = useToast();
  if (m.id === uid) return <span className="rp-ic-bos" />;
  if (!m.phone) {
    const yok = () => toast({ text: `${m.name.split(' ')[0]} kardeşin telefonu kayıtlı değil` });
    return (
      <>
        <button className="rp-ic off" aria-label={`${m.name}: hâl-hatır sor (telefon yok)`} onClick={yok}><LuMessageCircle size={16} /></button>
        <button className="rp-ic off" aria-label={`${m.name}: ara (telefon yok)`} onClick={yok}><LuPhone size={16} /></button>
      </>
    );
  }
  return (
    <>
      <a className="rp-ic" href={waLink(m.phone, halText(m.name))} target="_blank" rel="noreferrer" aria-label={`${m.name}: hâl-hatır sor`} title="Hâl-hatır sor"><LuMessageCircle size={16} /></a>
      <a className="rp-ic" href={telHref(m.phone)} aria-label={`${m.name}: ara`} title="Ara"><LuPhone size={16} /></a>
    </>
  );
}

// Tek kare: tam dolu, kısmi alttan hedefe oranla dolar, okunmadı boş çerçeve, bugün kesik çerçeve
function Cell({ x, y, w, h, k, frac }: { x: number; y: number; w: number; h: number; k: Cls; frac: number }) {
  const rx = Math.min(3, w / 3);
  if (k === 'once') return <rect x={x + w / 2 - Math.min(1.5, w / 2)} y={y + h / 2 - 1.5} width={Math.min(3, w)} height={3} rx={1} className="rp-c-once" />;
  if (k === 'tam') return <rect x={x} y={y} width={w} height={h} rx={rx} className="rp-c-tam" />;
  const fh = Math.max(0, Math.min(1, frac)) * (h - 2), thin = w < 5;
  return (
    <g>
      {thin ? <rect x={x} y={y} width={w} height={h} className={k === 'bugun' ? 'rp-c-bugun-ince' : 'rp-c-bos-ince'} />
        : <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} rx={rx} className={k === 'bugun' ? 'rp-c-bugun' : 'rp-c-bos'} />}
      {fh > 0 && <rect x={thin ? x : x + 1} y={y + h - 1 - fh} width={thin ? w : w - 2} height={fh} rx={thin ? 0 : 2} className="rp-c-kismi" />}
    </g>
  );
}

// Kişi kişi takvim: her kişi iki satır; üstte göz · isim · sohbet · telefon, altta dönemin bütün günleri ekran genişliğinde (yana kaydırma yok).
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const f = () => setW(Math.max(200, Math.floor(el.clientWidth)));
    f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect();
  }, []);
  return { ref, w };
}

function Matrix({ rows, days, today, onOpen }: { rows: Row[]; days: string[]; today: string; onOpen: (id: string) => void }) {
  const { ref, w: W } = useWidth();
  const [sel, setSel] = useState<{ id: string; i: number } | null>(null);
  const n = days.length, gap = n <= 7 ? 6 : n <= 31 ? 2 : 1, wk = n <= 31 ? 4 : 2, ch = n <= 7 ? 28 : 20;
  const weeks = days.filter((d, i) => i > 0 && wd(d) === 0).length;
  const cw = Math.max(1.5, (W - weeks * wk - (n - 1) * gap) / n);
  const xs: number[] = []; let x = 0;
  days.forEach((d, i) => { if (i > 0 && wd(d) === 0) x += wk; xs.push(x); x += cw + gap; });
  const ti = days.indexOf(today);
  const pick = (id: string, e: React.MouseEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0; xs.forEach((v, i) => { if (Math.abs(v + cw / 2 - px) < Math.abs(xs[best] + cw / 2 - px)) best = i; });
    setSel(sel && sel.id === id && sel.i === best ? null : { id, i: best });
  };
  return (
    <div className="rp-list" ref={ref}>
      <svg className="rp-axis" width={W} height={24} aria-hidden="true">
        {(() => {
          // Etiketler üst üste binmesin: sayı için en az 16px, ay adı için en az 26px aralık
          let lastN = -99, lastM = -99; const out: any[] = [];
          days.forEach((d, i) => {
            const first = i === 0 || d.slice(8) === '01';
            if (!(wd(d) === 0 || first || n <= 7)) return;
            const cx = n <= 7 ? xs[i] + cw / 2 : xs[i];
            if (first && n > 7 && xs[i] - lastM >= 26) { out.push(<text key={'m' + d} x={xs[i]} y={9} className="rp-ax rp-ax-m">{fmtDate(d, { month: 'short' })}</text>); lastM = xs[i]; }
            if (n > 7 && cx - lastN < 16) return;
            out.push(<text key={d} x={cx} y={21} textAnchor={n <= 7 ? 'middle' : 'start'} className={'rp-ax' + (i === ti ? ' rp-ax-m' : '')}>{n <= 7 ? GUN[wd(d)] : Number(d.slice(8))}</text>);
            lastN = cx;
          });
          return out;
        })()}
      </svg>
      {rows.map(({ m, s }) => {
        const si = sel && sel.id === m.id ? sel.i : -1;
        return (
          <div key={m.id} className="rp-person">
            <div className="rp-row">
              <button className="rp-ic eye" aria-label={`${m.name}: ayrıntı`} title="Ayrıntı" onClick={() => onOpen(m.id)}><LuEye size={18} /></button>
              <button className="rp-nm" onClick={() => onOpen(m.id)}><b>{m.name}</b><small>{s.n ? `${s.okunan}/${s.n} gün okudu` : 'yeni katıldı'}</small></button>
              <Iletisim m={m} />
            </div>
            <svg width={W} height={ch} className="rp-strip" onClick={(e) => pick(m.id, e)} role="img"
              aria-label={`${m.name}: ${s.tam} gün tam, ${s.kismi} gün kısmi, ${s.hic} gün okunmadı`}>
              {days.map((d, i) => <Cell key={d} x={xs[i]} y={0} w={cw} h={ch} k={s.c[i]} frac={(m.p[i] || 0) / Math.max(1, m.t[i] || m.target)} />)}
              {si >= 0 && <rect x={xs[si] - 1.5} y={0.75} width={cw + 3} height={ch - 1.5} rx={4} className="rp-selc" />}
            </svg>
            {si >= 0 && (
              <div className="rp-say" aria-live="polite">
                {fmtDate(days[si], { weekday: 'long', day: 'numeric', month: 'long' })} · <b>{m.p[si] || 0} / {m.t[si] || m.target} sayfa</b> · {CLS_AD[s.c[si]]}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Kisi({ m, s, days }: { m: Mem; s: ReturnType<typeof stats>; days: string[] }) {
  const { uid } = useApp();
  const lead = wd(days[0]);
  const cells: (number | null)[] = [...Array(lead).fill(null), ...days.map((_, i) => i)];
  return (
    <div className="stack">
      <span className="muted small">{m.group ? m.group + ' · ' : ''}günlük hedef {m.target} sayfa · son okuma {m.last ? relDay(m.last) : '—'}</span>
      <div className="grid3">
        <div className="card mini"><b>{fmtNum(s.pages)}</b><span>sayfa</span></div>
        <div className="card mini"><b>%{s.hedefOran}</b><span>hedefin</span></div>
        <div className="card mini"><b>{s.haftada.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</b><span>gün / hafta</span></div>
      </div>
      <div className="rp-kv">
        <span><i className="rp-sw tam" />Tam okuduğu gün</span><b>{s.tam}</b>
        <span><i className="rp-sw kismi" />Kısmi okuduğu gün</span><b>{s.kismi}</b>
        <span><i className="rp-sw hic" />Okumadığı gün</span><b>{s.hic}</b>
        <span>Dönemdeki en uzun seri</span><b>{s.best} gün</b>
        <span>Günlük ortalama (okuduğu günler)</span><b>{s.okunan ? Math.round(s.pages / s.okunan) : 0} sayfa</b>
        {m.k > 0 && <><span>Kur'an-ı Kerim</span><b>{fmtNum(m.k)} sayfa</b></>}
      </div>
      <div className="rp-cal" role="grid" aria-label="Takvim">
        {GUN.map((g) => <span key={g} className="rp-cal-h">{g[0]}</span>)}
        {cells.map((i, j) => {
          if (i === null) return <span key={'x' + j} />;
          const k = s.c[i], p = m.p[i] || 0, t = m.t[i] || m.target, f = Math.min(1, p / Math.max(1, t));
          return (
            <span key={days[i]} className={'rp-cal-c ' + k} title={`${kisa(days[i])}: ${p}/${t} sayfa`}>
              {k === 'kismi' || k === 'bugun' ? <i style={{ height: f * 100 + '%' }} /> : null}
              <b>{Number(days[i].slice(8))}</b>
              {p > 0 && <small>{p}</small>}
            </span>
          );
        })}
      </div>
      <Legend />
      <div className="row-gap wrap">
        <button className="btn btn-ghost" onClick={() => go(`/y/talebe/${m.id}`)}><LuUser size={15} /> Talebe sayfası</button>
        {m.phone && m.id !== uid && <a className="btn btn-ghost" href={waLink(m.phone, halText(m.name))} target="_blank" rel="noreferrer"><LuMessageCircle size={15} /> Hâl-hatır sor</a>}
        {m.phone && m.id !== uid && <a className="btn btn-ghost" href={telHref(m.phone)}><LuPhone size={15} /> Ara</a>}
      </div>
    </div>
  );
}

// Excel'in Türkçe ayarında açılsın diye ; ayraçlı, BOM'lu CSV
function indir(rows: Row[], days: string[], r: any) {
  const esc = (x: any) => { const t = String(x ?? ''); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const head = ['Kardeş', 'Grup', 'Günlük hedef', ...days, 'Toplam sayfa', 'Tam gün', 'Kısmi gün', 'Okunmayan gün', 'Hedefin %', 'Haftada gün'];
  const lines = [head.map(esc).join(';')];
  rows.forEach(({ m, s }) => lines.push([m.name, m.group || '', m.target, ...days.map((_, i) => (s.c[i] === 'once' ? '' : m.p[i] || 0)), s.pages, s.tam, s.kismi, s.hic, s.hedefOran, s.haftada.toFixed(1).replace('.', ',')].map(esc).join(';')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `okuma-raporu-${r.from}-${r.to}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
