// Okuma raporu (/y/rapor): grup yöneticisi ve grup rehberi için kişi kişi, gün gün Risale okuması.
// Her gün o günkü hedefe göre sınıflanır: tam (≥ hedef), kısmi (0 < sayfa < hedef), okunmadı (0). Veri: RPC okuma_raporu (supabase/asama12_rapor.sql).
import { useEffect, useMemo, useRef, useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuDownload, LuMessageCircle, LuUser } from 'react-icons/lu';
import { db, fmtNum, fmtDate, relDay, trToday, waLink } from './lib';
import { useApp } from './ctx';
import { Header, Seg, Loading, Empty, Sheet, useAsync, go } from './ui';
import { addDays } from './core';

type Cls = 'tam' | 'kismi' | 'hic' | 'bugun' | 'once';
type Mem = { id: string; name: string; group: string | null; role: string; phone: string | null; joined: string; target: number; p: number[]; t: number[]; k: number; last: string | null };
type Per = '7' | '28' | '91';
type Sort = 'az' | 'cok' | 'isim';

const GUN = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const GUN_UZUN = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const wd = (iso: string) => (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7; // 0 = Pazartesi
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const kisa = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short' });
const halText = (name: string) => `Selamün aleyküm ${name.split(' ')[0]} kardeşim, nasılsın? Seni özledik; dua ediyoruz. Okumalarında kolaylık dileriz.`;
const CLS_AD: Record<Cls, string> = { tam: 'tam', kismi: 'kısmi', hic: 'okunmadı', bugun: 'bugün sürüyor', once: 'katılmadan önce' };

function cls(m: Mem, i: number, day: string, today: string): Cls {
  const p = m.p[i] || 0, t = Math.max(1, m.t[i] || m.target || 1);
  if (p >= t) return 'tam';
  if (day === today) return 'bugun';
  if (p > 0) return 'kismi';
  return day < m.joined ? 'once' : 'hic';
}

// Kişinin aralıktaki özeti (bugün tamamlanmadıysa ve katılmadan önceki günler sayılmaz)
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
  return { c, tam, kismi, hic, n, pages, hedef, best, okunan: tam + kismi, siklik: pct(tam + kismi, n), tamOran: pct(tam, n), hedefOran: pct(pages, hedef), haftada: n ? ((tam + kismi) / n) * 7 : 0 };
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

  const v = useMemo(() => {
    if (!r) return null;
    const days: string[] = []; for (let d = r.from; d <= r.to; d = addDays(d, 1)) days.push(d);
    const ms: Mem[] = r.members;
    const rows = ms.map((m) => ({ m, s: stats(m, days, r.today) }));
    const perDay = days.map((d, i) => {
      let tam = 0, kismi = 0, hic = 0, bugun = 0, pages = 0;
      rows.forEach(({ s, m }) => { const k = s.c[i]; pages += m.p[i] || 0; if (k === 'tam') tam++; else if (k === 'kismi') kismi++; else if (k === 'hic') hic++; else if (k === 'bugun') bugun++; });
      return { d, tam, kismi, hic, bugun, pages };
    });
    const week = GUN.map((_, w) => {
      const ds = perDay.filter((x) => wd(x.d) === w);
      const tam = ds.reduce((a, x) => a + x.tam, 0), n = ds.reduce((a, x) => a + x.tam + x.kismi + x.hic, 0), pages = ds.reduce((a, x) => a + x.pages, 0);
      return { w, tam: pct(tam, n), n, pages: ds.length ? Math.round(pages / ds.length) : 0 };
    });
    const tot = rows.reduce((a, { s }) => ({ tam: a.tam + s.tam, n: a.n + s.n, pages: a.pages + s.pages }), { tam: 0, n: 0, pages: 0 });
    return {
      days, rows, perDay, week, tot,
      duzenli: rows.filter(({ s }) => s.n > 0 && s.siklik >= 70).length,
      hicOkumayan: rows.filter(({ s }) => s.n > 0 && s.okunan === 0).length,
      gunluk: tot.n ? tot.pages / tot.n : 0,
    };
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
        <button className="icon-btn" aria-label="Önceki dönem" onClick={() => setOff(off + 1)}><LuChevronLeft size={20} /></button>
        <b>{kisa(from)} – {kisa(to)}{off === 0 ? ' · bugüne kadar' : ''}</b>
        <button className="icon-btn" aria-label="Sonraki dönem" disabled={off === 0} onClick={() => setOff(Math.max(0, off - 1))}><LuChevronRight size={20} /></button>
      </div>
      {(r?.groups || []).length > 1 && (
        <div className="chips scroll">
          <button className={'chip' + (!group ? ' on' : '')} onClick={() => setGroup('')}>Tümü</button>
          {r.groups.map((g: any) => <button key={g.id} className={'chip' + (group === g.id ? ' on' : '')} onClick={() => setGroup(g.id)}>{g.name}</button>)}
        </div>
      )}

      {!r || !v ? <Loading error={q.error} retry={q.reload} /> : v.rows.length === 0 ? <Empty title="Bu seçimde kardeş yok" text="Başka bir grup seç." /> : (
        <>
          <section className="hero col rp-hero" aria-label="Özet">
            <span className="rp-k">Tam okunan günler</span>
            <b className="hero-num">%{pct(v.tot.tam, v.tot.n)}</b>
            <span className="small">Bütün kardeşlerin günleri birlikte: {fmtNum(v.tot.n)} günden {fmtNum(v.tot.tam)} gün hedef tutuldu.</span>
            <div className="grid2 tight">
              <div><b>{fmtNum(v.tot.pages)}</b><span>toplam sayfa</span></div>
              <div><b>{v.gunluk.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</b><span>kişi başı günde sayfa</span></div>
              <div><b>{v.duzenli} / {v.rows.length}</b><span>düzenli okuyan (günlerin %70'i)</span></div>
              <div><b>{v.hicOkumayan}</b><span>bu dönemde hiç okumayan</span></div>
            </div>
          </section>

          <DayChart perDay={v.perDay} today={r.today} total={v.rows.length} title={r.is_baskan && !group ? 'Gün gün vakıf' : 'Gün gün grup'} />
          <WeekChart week={v.week} />

          <section className="card stack">
            <div className="row-between"><h2 className="h2">Kişi kişi takvim</h2></div>
            <Seg label="Sırala" items={[['az', 'Hedefe uzak'], ['cok', 'Çok okuyan'], ['isim', 'İsim']]} value={sort} set={setSort} />
            <Legend />
            <Matrix rows={sorted} days={v.days} today={r.today} onOpen={setOpen} />
            <p className="muted small">Bir kişiye dokununca ayrıntısı açılır. Kare boyandığı kadar o günkü hedefin okunmuştur.</p>
          </section>

          <section className="card stack">
            <h2 className="h2">Özet tablo</h2>
            <div className="rp-table" role="table" aria-label="Kişi kişi özet">
              <div className="rp-tr rp-th" role="row"><span role="columnheader">Kardeş</span><span role="columnheader">Gün dağılımı</span><span role="columnheader">Sayfa</span></div>
              {sorted.map(({ m, s }) => (
                <button key={m.id} className="rp-tr" role="row" onClick={() => setOpen(m.id)}>
                  <span role="cell" className="rp-nm"><b>{m.name}</b><small>{s.n ? `haftada ${s.haftada.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} gün · son okuma ${m.last ? relDay(m.last) : 'yok'}` : 'yeni katıldı'}</small></span>
                  <span role="cell" className="rp-dist">
                    <Dist s={s} />
                    <small>tam {s.tam} · kısmi {s.kismi} · okunmadı {s.hic}</small>
                  </span>
                  <span role="cell" className="rp-num"><b>{fmtNum(s.pages)}</b><small>%{s.hedefOran}</small></span>
                </button>
              ))}
            </div>
            <p className="muted small">%: dönemdeki hedefin ne kadarı okundu. Bugün hedef dolmadıysa bugün hesaba girmez.</p>
            <button className="btn btn-ghost" onClick={() => indir(v.rows, v.days, r)}><LuDownload size={16} /> Tabloyu indir (Excel)</button>
          </section>
          <p className="note center">{r.is_baskan ? 'Bu sayfayı grup yöneticisi ve grup rehberleri görür; rehber yalnızca kendi grubunu.' : 'Bu sayfada yalnızca rehberi olduğun grubun kardeşleri görünür.'} Kur'an okumaları bu hesaba girmez.</p>
        </>
      )}

      <Sheet open={!!sel} onClose={() => setOpen(null)} title={sel ? sel.m.name : ''}>
        {sel && v && r && <Kisi m={sel.m} s={sel.s} days={v.days} today={r.today} />}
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

function Dist({ s }: { s: { tam: number; kismi: number; hic: number; n: number } }) {
  if (!s.n) return <span className="rp-bar empty" />;
  return (
    <span className="rp-bar" aria-hidden="true">
      {s.tam > 0 && <i className="tam" style={{ flexGrow: s.tam }} />}
      {s.kismi > 0 && <i className="kismi" style={{ flexGrow: s.kismi }} />}
      {s.hic > 0 && <i className="hic" style={{ flexGrow: s.hic }} />}
    </span>
  );
}

// Tek kare: tam dolu, kısmi alttan hedefe oranla dolar, okunmadı boş çerçeve, bugün kesik çerçeve
function Cell({ x, y, w, h, k, frac }: { x: number; y: number; w: number; h: number; k: Cls; frac: number }) {
  if (k === 'once') return <rect x={x + w / 2 - 1.5} y={y + h / 2 - 1.5} width={3} height={3} rx={1.5} className="rp-c-once" />;
  if (k === 'tam') return <rect x={x} y={y} width={w} height={h} rx={3} className="rp-c-tam" />;
  const fh = Math.max(0, Math.min(1, frac)) * (h - 2);
  return (
    <g>
      <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} rx={3} className={k === 'bugun' ? 'rp-c-bugun' : 'rp-c-bos'} />
      {fh > 0 && <rect x={x + 1} y={y + h - 1 - fh} width={w - 2} height={fh} rx={2} className="rp-c-kismi" />}
    </g>
  );
}

function Matrix({ rows, days, today, onOpen }: { rows: { m: Mem; s: ReturnType<typeof stats> }[]; days: string[]; today: string; onOpen: (id: string) => void }) {
  const sc = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<string>('');
  const cw = days.length <= 7 ? 28 : 14, gap = 3, rh = 26, head = 30, ch = Math.min(cw, rh - 8);
  const xs: number[] = []; let x = 0;
  days.forEach((d, i) => { if (i > 0 && wd(d) === 0) x += 4; xs.push(x); x += cw + gap; });
  const W = x, H = head + rows.length * rh;
  useEffect(() => { if (sc.current) sc.current.scrollLeft = sc.current.scrollWidth; }, [days.length, rows.length]);
  return (
    <>
      <div className="rp-tip" aria-live="polite">{tip || 'Bir kareye dokun: tarih ve okunan sayfa burada görünür.'}</div>
      <div className="rp-matrix">
        <div className="rp-names" style={{ paddingTop: head }}>
          {rows.map(({ m, s }) => (
            <button key={m.id} style={{ height: rh }} onClick={() => onOpen(m.id)} title={m.name}>
              <span>{m.name}</span><small>{s.okunan}/{s.n}</small>
            </button>
          ))}
        </div>
        <div className="rp-scroll" ref={sc}>
          <svg width={W} height={H} role="img" aria-label="Kişi kişi, gün gün okuma takvimi">
            {days.map((d, i) => {
              const first = i === 0 || d.slice(8) === '01';
              return (wd(d) === 0 || first || days.length <= 7) ? (
                <g key={d}>
                  {first && <text x={xs[i]} y={10} className="rp-ax rp-ax-m">{fmtDate(d, { month: 'short' })}</text>}
                  <text x={xs[i] + cw / 2} y={24} textAnchor="middle" className="rp-ax">{days.length <= 7 ? GUN[wd(d)] : Number(d.slice(8))}</text>
                </g>
              ) : null;
            })}
            {rows.map(({ m, s }, r) => (
              <g key={m.id}>
                {days.map((d, i) => {
                  const k = s.c[i], p = m.p[i] || 0, t = m.t[i] || m.target;
                  return (
                    <g key={d} onClick={() => setTip(`${m.name} · ${fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })} · ${p} / ${t} sayfa · ${CLS_AD[k]}`)}
                      onPointerEnter={(e) => e.pointerType === 'mouse' && setTip(`${m.name} · ${fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })} · ${p} / ${t} sayfa · ${CLS_AD[k]}`)}>
                      <rect x={xs[i] - 1} y={head + r * rh} width={cw + gap} height={rh} fill="transparent" />
                      <Cell x={xs[i]} y={head + r * rh + (rh - ch) / 2} w={cw} h={ch} k={k} frac={p / Math.max(1, t)} />
                    </g>
                  );
                })}
              </g>
            ))}
            {days.includes(today) && <rect x={xs[days.indexOf(today)] - 1.5} y={head - 3} width={cw + 3} height={H - head + 3} rx={4} className="rp-today" />}
          </svg>
        </div>
      </div>
    </>
  );
}

// Gün gün vakıf: her gün kaç kardeş tam / kısmi / okumadı (yığılmış sütun)
function DayChart({ perDay, today, total, title }: { perDay: { d: string; tam: number; kismi: number; hic: number; bugun: number; pages: number }[]; today: string; total: number; title: string }) {
  const [sel, setSel] = useState(perDay.length - 1);
  const H = 120, W = 340, n = perDay.length, slot = W / n, bw = Math.min(24, Math.max(2, slot - 2));
  const s = perDay[Math.min(sel, n - 1)];
  const y = (v: number) => (v / Math.max(1, total)) * H;
  return (
    <section className="card stack">
      <h2 className="h2">{title}</h2>
      <div className="rp-legend"><span><i className="rp-sw tam" />Tam</span><span><i className="rp-sw kismi" />Kısmi</span><span><i className="rp-sw hic" />Okunmadı</span>{perDay.some((x) => x.bugun) && <span><i className="rp-sw bugun" />Bugün sürüyor</span>}</div>
      <p className="rp-read" aria-live="polite">
        <b>{fmtDate(s.d, { weekday: 'long', day: 'numeric', month: 'long' })}</b>
        <span>tam {s.tam} · kısmi {s.kismi} · okunmadı {s.hic}{s.bugun ? ` · sürüyor ${s.bugun}` : ''} · {fmtNum(s.pages)} sayfa</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="rp-chart" role="img" aria-label="Her gün kaç kardeşin tam, kısmi okuduğu ya da okumadığı">
        <line x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} className="rp-grid" />
        <line x1={0} x2={W} y1={0.5} y2={0.5} className="rp-grid" />
        {perDay.map((p, i) => {
          const cx = i * slot + (slot - bw) / 2;
          const segs: [string, number][] = [['tam', p.tam], ['kismi', p.kismi], ['hic', p.hic], ['bugun', p.bugun]];
          let acc = 0;
          return (
            <g key={p.d} onClick={() => setSel(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setSel(i)} className={i === sel ? 'on' : ''}>
              <rect x={i * slot} y={0} width={slot} height={H + 18} fill="transparent" />
              {segs.map(([k, v]) => {
                if (!v) return null;
                const hh = y(v), yy = H - acc - hh; acc += hh;
                return <rect key={k} x={cx} y={yy} width={bw} height={Math.max(1, hh - 2)} rx={Math.min(3, bw / 2)} className={'rp-s-' + k} />;
              })}
              {p.d === today && <circle cx={cx + bw / 2} cy={H + 5} r={2} className="rp-dot" />}
              {i === sel && <rect x={cx - 1.5} y={-1} width={bw + 3} height={H + 2} rx={3} className="rp-sel" />}
            </g>
          );
        })}
        <text x={0} y={H + 17} className="rp-ax">{kisa(perDay[0].d)}</text>
        <text x={W - 10} y={H + 17} textAnchor="end" className="rp-ax">{kisa(perDay[n - 1].d)}</text>
      </svg>
      <span className="muted small">Sütunun tamamı {total} kardeş. Bir güne dokun.</span>
    </section>
  );
}

// Haftanın günleri: hangi gün tam okunma oranı yüksek
function WeekChart({ week }: { week: { w: number; tam: number; n: number; pages: number }[] }) {
  const best = week.reduce((a, b) => (b.n && b.tam > a.tam ? b : a), week[0]);
  const worst = week.reduce((a, b) => (b.n && b.tam < a.tam ? b : a), best);
  const [sel, setSel] = useState(best.w);
  const s = week[sel], H = 90, W = 340, slot = W / 7, bw = 24;
  return (
    <section className="card stack">
      <h2 className="h2">Haftanın günleri</h2>
      <p className="rp-read" aria-live="polite"><b>{GUN_UZUN[s.w]}</b><span>{s.n ? `tam okunma %${s.tam} · günde ortalama ${fmtNum(s.pages)} sayfa` : 'bu dönemde yok'}</span></p>
      <svg viewBox={`0 0 ${W} ${H + 34}`} className="rp-chart" role="img" aria-label="Haftanın günlerine göre tam okunma oranı">
        <line x1={0} x2={W} y1={H + 14.5} y2={H + 14.5} className="rp-grid" />
        {week.map((d, i) => {
          const h = (d.tam / 100) * H, cx = i * slot + (slot - bw) / 2;
          const lab = d.n && (d.w === best.w || d.w === worst.w);
          return (
            <g key={i} onClick={() => setSel(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setSel(i)}>
              <rect x={i * slot} y={0} width={slot} height={H + 34} fill="transparent" />
              {d.n > 0 && <path d={`M${cx},${H + 14} V${H + 14 - h + 4} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${H + 14} Z`} className={'rp-s-tam' + (i === sel ? '' : ' dim')} />}
              {lab && <text x={cx + bw / 2} y={H + 14 - h - 4} textAnchor="middle" className="rp-val">%{d.tam}</text>}
              <text x={cx + bw / 2} y={H + 30} textAnchor="middle" className={'rp-ax' + (i === sel ? ' on' : '')}>{GUN[i]}</text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}

function Kisi({ m, s, days, today }: { m: Mem; s: ReturnType<typeof stats>; days: string[]; today: string }) {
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
        <button className="btn btn-ghost" onClick={() => go(`/y/talebe/${m.id}`)}><LuUser size={16} /> Talebe sayfası</button>
        {m.phone && <a className="btn btn-ghost" href={waLink(m.phone, halText(m.name))} target="_blank" rel="noreferrer"><LuMessageCircle size={16} /> Hâl-hatır sor</a>}
      </div>
    </div>
  );
}

// Excel'in Türkçe ayarında açılsın diye ; ayraçlı, BOM'lu CSV
function indir(rows: { m: Mem; s: ReturnType<typeof stats> }[], days: string[], r: any) {
  const esc = (x: any) => { const t = String(x ?? ''); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const head = ['Kardeş', 'Grup', 'Günlük hedef', ...days, 'Toplam sayfa', 'Tam gün', 'Kısmi gün', 'Okunmayan gün', 'Hedefin %', 'Haftada gün'];
  const lines = [head.map(esc).join(';')];
  rows.forEach(({ m, s }) => lines.push([m.name, m.group || '', m.target, ...days.map((_, i) => (s.c[i] === 'once' ? '' : m.p[i] || 0)), s.pages, s.tam, s.kismi, s.hic, s.hedefOran, s.haftada.toFixed(1).replace('.', ',')].map(esc).join(';')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `okuma-raporu-${r.from}-${r.to}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
