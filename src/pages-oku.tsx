// Kütüphane ve Risale-i Nur Külliyatı'nı uygulama içinde okuma: raflar, bölümler, okuma ekranı, arama, işaretler.
// Metin: Diyanet İşleri Başkanlığı asıl nüsha metni · Hizmet Vakfı (izinle, değiştirilmeden).
import { useEffect, useMemo, useRef, useState, Fragment, ReactNode } from 'react';
import { LuChevronRight, LuChevronLeft, LuBookOpen, LuCheck, LuMinus, LuPlus, LuListTree, LuSearch, LuBookmarkPlus, LuBookmark, LuALargeSmall,
  LuChevronsDown, LuSendHorizontal, LuShare2, LuCopy, LuChevronUp, LuChevronDown, LuX, LuPause, LuTrash2, LuHourglass, LuLibraryBig } from 'react-icons/lu';
import { db, store, uuid, trToday, cheer, shareText, ReadingRow } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Stepper, Seg, Loading, Empty, Progress, useToast, go, back, Star } from './ui';
import { useKulliyat, textFor, readPos, lastRead } from './core';
import { useBooks, bumpCache } from './pages-talebe';
import { GruptaPaylas } from './pages-sohbet';
import { loadLugat, refreshFixes, saveFix, lookupWord, wordAt, lfold, ayetler, Word, Ayet, MEAL_SOURCE } from './lugat';

const SOURCE = 'Metin: Diyanet İşleri Başkanlığı asıl nüsha · Hizmet Vakfı';
type Sec = { t: string; b: [string, string][]; n: [string, string][]; r?: Record<string, [number, number][]> };
// Altta açılan bilgi kutusu: kelimenin anlamı ya da Arapça ibarenin meali
type Spot = { i: number | null; n: number | null };
type Tip = { k: 'w'; w: Word | null; at?: Spot } | { k: 'm'; text: string; list: Ayet[] | null; none?: boolean; err?: string } | null;

// ---------- Yardımcılar ----------
// Harf harf sadeleştir (büyük/küçük ve şapka farkı gözetmez); uzunluk korunur, böylece eşleşmenin yeri bulunur
const foldCh = (c: string) => { const l = c.toLocaleLowerCase('tr'); const d = l.normalize('NFD')[0] || c; return d === 'ı' ? 'i' : d; };
const fold = (s: string) => { let o = ''; for (let i = 0; i < s.length; i++) o += foldCh(s[i]); return o; };
const withAr = (t: string) => t.replace(/⁅([^⁆]*)⁆/g, '$1').replace(/\[\^\w+\]/g, '').replace(/\*\*|⟪|⟫/g, '').replace(/\s+\n/g, '\n').trim();
// Sohbetten/işaretten gelinen paragraf: kayıtlı sıra metni tutuyorsa o, tutmuyorsa (eski mesaj ya da metin güncellendi)
// alıntının başıyla aranır; hâşiyeden alıntıysa hâşiyenin geçtiği paragraf.
function hedefBlok(sec: Sec, g: { i?: number | null; t?: string }): number | null {
  const bas = (g.t || '').slice(0, 60);
  const tutar = (i: number) => !bas || withAr(sec.b[i]?.[1] || '').startsWith(bas);
  if (g.i != null && sec.b[g.i] && tutar(g.i)) return g.i;
  if (bas) {
    const k = sec.b.findIndex(([, t]) => withAr(t).startsWith(bas));
    if (k >= 0) return k;
    const n = sec.n.findIndex(([, t]) => withAr(t).startsWith(bas));
    if (n >= 0) { const j = sec.b.findIndex(([, t]) => t.includes(`[^${sec.n[n][0]}]`)); if (j >= 0) return j; }
  }
  return g.i != null && sec.b[g.i] ? g.i : null;
}
const plain = (t: string) => t.replace(/⁅[^⁆]*⁆/g, ' ').replace(/\[\^\w+\]/g, '').replace(/\*\*|⟪|⟫/g, '');
const secCache = new Map<string, Sec>();
async function loadSec(b: number, s: number): Promise<Sec> {
  const k = `${b}/${s}`;
  if (secCache.has(k)) return secCache.get(k)!;
  const r = await fetch(`kulliyat/${b}/${s}.json`);
  if (!r.ok) throw new Error('Metin yüklenemedi');
  const j = await r.json(); secCache.set(k, j); return j;
}
type Mark = { id: string; b: number; s: number; i: number; name: string; at: number; ex: string };
const marks = (): Mark[] => store.get('nt_isaretler') || [];
const setMarks = (m: Mark[]) => store.set('nt_isaretler', m);
type Prefs = { size: number; lh: 'dar' | 'normal' | 'genis'; font: 'sade' | 'kitap'; zemin: 'uygulama' | 'sepya' | 'gece'; lugat: boolean; press: 'uygulama' | 'telefon' };
const prefs = (): Prefs => ({ size: 1.06, lh: 'normal', font: 'kitap', zemin: 'uygulama', lugat: true, press: 'uygulama', ...(store.get('nt_oku_ayar') || {}) });
const recent = (): number[] => store.get('nt_oku_recent') || [];
const LH = { dar: 1.6, normal: 1.85, genis: 2.1 };
const SPEEDS = [14, 22, 32, 46, 64];
const lfoldEq = (a: string, b: string) => fold(a) === fold(b);

// Satır içi: **kalın**, ⁅Arapça⁆, [^n] hâşiye; aranan kelime işaretlenir
function Rich({ t, q, onNote, act }: { t: string; q: string; onNote: (n: string) => void; act?: string | null }) {
  const parts = t.split(/(\*\*[^*]+\*\*|⟪[^⟫]*⟫|⁅[^⁆]*⁆|\[\^\w+\])/g);
  return <>{parts.map((p, i) => {
    if (!p) return null;
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <b key={i}><Inner t={p.slice(2, -2)} q={q} /></b>;
    if (p.startsWith('⟪')) return <i key={i}><Inner t={p.slice(1, -1)} q={q} /></i>;
    if (p.startsWith('⁅')) return <span key={i} className="rd-ari" dir="rtl" lang="ar">{p.slice(1, -1)}</span>;
    const fn = p.match(/^\[\^(\w+)\]$/);
    if (fn) return <sup key={i}><button className={'fn-ref' + (act === fn[1] ? ' on' : '')} aria-label={`Hâşiye ${fn[1]}`} aria-expanded={act === fn[1]} onClick={(e) => { e.stopPropagation(); onNote(fn[1]); }}>*{fn[1]}</button></sup>;
    return <Hit key={i} t={p} q={q} />;
  })}</>;
}
// Kalın/italik içinde iç içe biçim (⟪**Elcevap:**⟫ gibi) ve Arapça (meal için dokunulabilir)
function Inner({ t, q }: { t: string; q: string }) {
  return <>{t.split(/(\*\*[^*]+\*\*|⟪[^⟫]*⟫|⁅[^⁆]*⁆)/g).map((p, i) => {
    if (!p) return null;
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <b key={i}><Inner t={p.slice(2, -2)} q={q} /></b>;
    if (p.startsWith('⟪')) return <i key={i}><Inner t={p.slice(1, -1)} q={q} /></i>;
    if (p.startsWith('⁅')) return <span key={i} className="rd-ari" dir="rtl" lang="ar">{p.slice(1, -1)}</span>;
    return <Hit key={i} t={p} q={q} />;
  })}</>;
}
function Hit({ t, q }: { t: string; q: string }) {
  if (!q) return <>{t}</>;
  const f = fold(t), out: ReactNode[] = [];
  let at = 0, k = f.indexOf(q);
  while (k >= 0) { if (k > at) out.push(t.slice(at, k)); out.push(<mark key={'m' + k} className="hit">{t.slice(k, k + q.length)}</mark>); at = k + q.length; k = f.indexOf(q, at); }
  if (at < t.length) out.push(t.slice(at));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}

// ---------- Kapaklar ----------
const GROUPS: [string, number[]][] = [['Külliyat', [1, 2, 3, 4, 6, 7, 8, 13, 15]], ['Lâhikalar', [9, 10, 11, 12]], ['Tarihçe ve küçük kitaplar', [5, 14]]];
const tonOf = (n: number) => (n >= 9 && n <= 12 ? 'lahika' : n === 5 || n === 14 ? 'kucuk' : '');
// Kemerli küçük kapak; sm: listede, yalnız yıldız
function Kapak({ ad, ton = '', sm, yazisiz }: { ad: string; ton?: string; sm?: boolean; yazisiz?: boolean }) {
  return (
    <span className={'kapak' + (ton ? ' ' + ton : '') + (sm ? ' sm' : '')} aria-hidden="true">
      <span className="kapak-in"><Star size={sm ? 12 : 13} fill="none" stroke="var(--gold)" sw={10} />{!sm && !yazisiz && <b>{ad}</b>}</span>
    </span>
  );
}
const bookProgress = (book: any) => { const p = readPos(); const done = book.sections.reduce((a: number, s: any) => a + (p[`${book.n}/${s.n}`] || 0) * s.est, 0); const all = book.sections.reduce((a: number, s: any) => a + s.est, 0); return all ? done / all : 0; };

// ---------- Kütüphane ----------
// Risâle-i Nûr ve Kur’ân-ı Kerîm açık; diğer raflar "çok yakında" (metinleri ve izinleri hazır olunca açılır).
type RafKitap = { ad: string; yazar?: string };
type Raf = { id: string; ad: string; ayet: string; kaynak: string; kitaplar: RafKitap[] };
const RISALE = { ad: 'Risâle-i Nûr', ayet: 'Göklerin ve yerin yaratılışını düşünürler.', kaynak: 'Âl-i İmrân, 191' };
const KURAN_RAF = { ad: 'Kur’ân-ı Kerîm', ayet: 'Doğrusu bu Kur’an en doğru yola götürür.', kaynak: 'İsrâ, 9' };
const YAKINDA: Raf[] = [
  { id: 'hadis', ad: 'Hadis Kitapları', ayet: 'Resulullah sizin için en güzel örnektir.', kaynak: 'Ahzâb, 21', kitaplar: [
    { ad: 'Hadislerle İslâm', yazar: 'Diyanet Yayınları' }, { ad: 'Riyâzü’s-Sâlihîn', yazar: 'İmam Nevevî' }] },
  { id: 'siyer', ad: 'Siyer Kitapları', ayet: 'Biz seni ancak âlemlere rahmet olarak gönderdik.', kaynak: 'Enbiyâ, 107', kitaplar: [
    { ad: 'Peygamberi\u00ADmizin Hayatı', yazar: 'Salih Suruç' }] },
];
// Kapak yığını: öndeki ilk kitap
const Yigin = ({ list }: { list: { ad: string; ton?: string }[] }) => (
  <span className={'kt-yigin n' + Math.min(3, list.length)} aria-hidden="true">{list.slice(0, 3).reverse().map((k, i, a) => <Kapak key={k.ad} ad={k.ad} ton={k.ton} yazisiz={i < a.length - 1} />)}</span>
);
function RafKart({ ad, ayet, kaynak, ton, alt, yakinda, yigin, onClick }: { ad: string; ayet: string; kaynak: string; ton: string; alt: string; yakinda?: boolean; yigin: { ad: string; ton?: string }[]; onClick: () => void }) {
  return (
    <button className={'kt-raf ' + ton + (yakinda ? ' yakinda' : '')} onClick={onClick} aria-label={`${ad}, ${alt}`}>
      <span className="kt-metin">
        <b className="kt-ad">{ad}</b>
        <span className="kt-ayet">“{ayet}” <small>({kaynak})</small></span>
        <span className="kt-pill">{yakinda ? <LuHourglass size={14} /> : <LuLibraryBig size={14} />}{alt}</span>
      </span>
      <Yigin list={yigin} />
    </button>
  );
}

export function Kutuphane() {
  const idx = useKulliyat();
  const toast = useToast();
  const [acik, setAcik] = useState<string | null>(null);
  const l = lastRead();
  const nMarks = marks().length;
  if (!idx) return <div className="page"><Header title="Kütüphane" /><Loading /></div>;
  const lb = l ? idx.books[l.b - 1] : null, ls = lb?.sections[l!.s - 1];
  const lf = l ? readPos()[`${l.b}/${l.s}`] || 0 : 0;
  const raf = YAKINDA.find((r) => r.id === acik);
  const ac = (b: number) => { setAcik(null); go(`/oku/${b}`); };
  return (
    <div className="page">
      <Header title="Kütüphane" sub="“Yaratan Rabbinin adıyla oku.” (Alak, 1)" />
      {ls && (
        <button className="card row-card" onClick={() => go(`/oku/${l!.b}/${l!.s}`)}>
          <span className="row-ic gold"><LuBookOpen size={18} /></span>
          <span className="row-t"><span className="muted small">Kaldığın yerden devam et</span><b>{lb.name} · {ls.title}</b>{lf > 0.02 && <Progress pct={lf * 100} />}</span>
          <LuChevronRight size={18} />
        </button>
      )}
      <RafKart ad={RISALE.ad} ayet={RISALE.ayet} kaynak={RISALE.kaynak} ton="risale" alt={`${idx.books.length} kitap`}
        yigin={[1, 2, 3].map((n) => ({ ad: idx.books[n - 1]?.name || '', ton: tonOf(n) }))} onClick={() => setAcik('risale')} />
      <RafKart ad={KURAN_RAF.ad} ayet={KURAN_RAF.ayet} kaynak={KURAN_RAF.kaynak} ton="kuran" alt="114 sûre · 604 sayfa"
        yigin={[{ ad: 'Kur’ân-ı Kerîm', ton: 'kuran' }, { ad: 'Meâl', ton: 'kuran' }]} onClick={() => go('/kuran')} />
      {nMarks > 0 && (
        <button className="card row-card" onClick={() => go('/oku/isaretler')}>
          <span className="row-ic"><LuBookmark size={18} /></span>
          <span className="row-t"><b>İşaretlerim</b><span className="muted small">{nMarks} işaret</span></span>
          <LuChevronRight size={18} />
        </button>
      )}
      <h2 className="h2">Yakında kütüphanede</h2>
      {YAKINDA.map((r) => (
        <RafKart key={r.id} ad={r.ad} ayet={r.ayet} kaynak={r.kaynak} ton={r.id} yakinda alt="Çok yakında"
          yigin={r.kitaplar.map((k) => ({ ad: k.ad, ton: r.id }))} onClick={() => setAcik(r.id)} />
      ))}
      <button className="card row-card" onClick={() => go('/fihrist')}>
        <span className="row-ic"><LuListTree size={18} /></span>
        <span className="row-t"><b>Fihrist ve okuma kayıtların</b><span className="muted small">Hangi bölümde ne kadar okuduğun, vakfın kitap listesi</span></span>
        <LuChevronRight size={18} />
      </button>
      <p className="note center">{SOURCE}</p>

      <Sheet open={acik === 'risale'} onClose={() => setAcik(null)} title={RISALE.ad}>
        <p className="kt-sh-ayet">“{RISALE.ayet}” <small>({RISALE.kaynak})</small></p>
        {GROUPS.map(([g, ns]) => (
          <Fragment key={g}>
            <h3 className="kt-grup">{g}</h3>
            <div className="kt-grid">
              {ns.map((n) => idx.books[n - 1]).filter(Boolean).map((b: any) => {
                const f = bookProgress(b);
                return (
                  <button key={b.n} className="kt-kitap" onClick={() => ac(b.n)}>
                    <Kapak ad={b.name} ton={tonOf(b.n)} sm />
                    <span className="row-t"><b>{b.name}</b><span className="muted small">{f > 0.005 ? `%${Math.max(1, Math.round(f * 100))} okundu` : `${b.sections.length} bölüm`}</span></span>
                  </button>
                );
              })}
            </div>
          </Fragment>
        ))}
        <p className="note center kt-kaynak">{SOURCE}</p>
      </Sheet>

      <Sheet open={!!raf} onClose={() => setAcik(null)} title={raf?.ad || ''}>
        {raf && (<>
          <p className="kt-sh-ayet">“{raf.ayet}” <small>({raf.kaynak})</small></p>
          <div className="kt-hazir"><Star size={14} /><span><b>Bu raf hazırlanıyor.</b> Kitaplar eklenince burada okuyabileceksin. Şimdilik Risâle-i Nûr rafı açık.</span></div>
          <div className="kt-grid">
            {raf.kitaplar.map((k) => (
              <button key={k.ad} className="kt-kitap yakinda" onClick={() => toast({ text: `${k.ad.replace(/\u00AD/g, '')} çok yakında kütüphanede.` })}>
                <Kapak ad={k.ad} ton={raf.id} sm />
                <span className="row-t"><b>{k.ad}</b>{k.yazar && <span className="muted small">{k.yazar}</span>}<span className="kt-yk"><LuHourglass size={12} /> Yakında</span></span>
              </button>
            ))}
          </div>
        </>)}
      </Sheet>
    </div>
  );
}

// ---------- İşaretlerim ----------
export function Isaretler() {
  const idx = useKulliyat();
  const [list, setList] = useState<Mark[]>(marks);
  if (!idx) return <Loading />;
  const del = (id: string) => { const m = list.filter((x) => x.id !== id); setMarks(m); setList(m); };
  return (
    <div className="page">
      <Header title="İşaretlerim" sub={`${list.length} işaret`} onBack={() => back('/oku')} />
      {list.length === 0 ? <Empty title="Henüz işaret yok" text="Okurken alttaki “İşaret” düğmesiyle istediğin yeri işaretleyebilirsin." /> : (
        <section className="card fi-list">
          {[...list].sort((a, b) => b.at - a.at).map((m) => {
            const book = idx.books[m.b - 1], sec = book?.sections[m.s - 1];
            return (
              <div key={m.id} className="fi">
                <span className="row-ic"><LuBookmark size={16} /></span>
                <button className="link-row grow" onClick={() => { sessionStorage.setItem('nt_oku_goto', JSON.stringify({ b: m.b, s: m.s, i: m.i })); go(`/oku/${m.b}/${m.s}`); }}>
                  <b>{m.name}</b><span className="muted small">{book?.name} · {sec?.title}</span>{m.ex && <span className="small ex">“{m.ex}…”</span>}
                </button>
                <button className="icon-btn sm" aria-label="İşareti sil" onClick={() => del(m.id)}><LuTrash2 size={15} /></button>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

// ---------- Bir kitabın bölümleri ----------
export function OkuKitap({ b }: { b: number }) {
  const idx = useKulliyat();
  const pos = readPos();
  const book = idx?.books[b - 1];
  const [q, setQ] = useState('');
  const [find, setFind] = useState(false);
  if (!idx) return <Loading />;
  if (!book) return <div className="page"><Header title="Kütüphane" onBack={() => go('/oku')} /><Empty title="Kitap bulunamadı" /></div>;
  const fq = fold(q.trim());
  const list = book.sections.filter((s: any) => !fq || fold(s.title).includes(fq));
  return (
    <div className="page">
      <Header title={book.name} sub={`${book.sections.length} bölüm · %${Math.round(bookProgress(book) * 100)} okundu`} onBack={() => back('/oku')} />
      <div className="row-gap">
        <div className="search grow"><LuSearch size={16} /><input aria-label="Bölüm adı" placeholder="Bölüm adı" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button className="btn btn-ghost nowrap" onClick={() => setFind(true)}><LuSearch size={15} /> Metinde ara</button>
      </div>
      <section className="card fi-list">
        {list.map((s: any) => {
          const f = pos[`${b}/${s.n}`] || 0;
          return (
            <button key={s.n} className="fi" onClick={() => go(`/oku/${b}/${s.n}`)}>
              <span className={'cuz-n sm' + (f > 0.95 ? ' done' : '')}>{f > 0.95 ? <LuCheck size={14} /> : s.n}</span>
              <span className="row-t"><b>{s.title}</b><span className="muted small">yaklaşık {s.est} sayfa{f > 0.02 && f <= 0.95 ? ` · %${Math.round(f * 100)} okundu` : ''}</span>{f > 0.02 && f <= 0.95 && <Progress pct={f * 100} />}</span>
              <LuChevronRight size={16} />
            </button>
          );
        })}
      </section>
      <p className="note center">{SOURCE}</p>
      <Sheet open={find} onClose={() => setFind(false)} title={`${book.name} içinde ara`}><BookSearch b={b} done={() => setFind(false)} /></Sheet>
    </div>
  );
}

// ---------- Kitapta ara ----------
function BookSearch({ b, done, initial = '' }: { b: number; done: () => void; initial?: string }) {
  const idx = useKulliyat();
  const book = idx?.books[b - 1];
  const [q, setQ] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ s: number; title: string; count: number; hits: { k: number; ex: string }[] }[] | null>(null);
  const [total, setTotal] = useState(0);
  const run = async () => {
    const fq = fold(q.trim()); if (fq.length < 2 || !book) return;
    setBusy(true); setRes([]); setTotal(0); let tot = 0; const acc: any[] = [];
    for (const s of book.sections) {
      let sec: Sec; try { sec = await loadSec(b, s.n); } catch { continue; }
      const hits: { k: number; ex: string }[] = []; let k = 0;
      const texts: [string, string][] = [...sec.b, ...sec.n.map(([, t]) => ['n', t] as [string, string])];
      for (const [kind, t] of texts) {
        if (kind === 'ar' || kind === 'sep') continue;
        const p = plain(t), f = fold(p); let at = f.indexOf(fq);
        while (at >= 0) { if (hits.length < 20) hits.push({ k, ex: (at > 40 ? '…' : '') + p.slice(Math.max(0, at - 40), at + fq.length + 50).trim() + '…' }); k++; at = f.indexOf(fq, at + fq.length); }
      }
      if (k) { tot += k; acc.push({ s: s.n, title: s.title, count: k, hits }); setRes([...acc]); setTotal(tot); }
    }
    setBusy(false);
  };
  const open = (s: number, k: number) => { sessionStorage.setItem('nt_oku_q', JSON.stringify({ b, s, q: q.trim(), k })); done(); go(`/oku/${b}/${s}`); };
  return (
    <div className="stack">
      <div className="row-gap"><input className="inp" aria-label="Aranacak kelime" placeholder="Kelime ya da ifade" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} />
        <button className="btn" disabled={busy || q.trim().length < 2} onClick={run}><LuSearch size={15} /> Ara</button></div>
      <span className="muted small">{book?.name} içinde arar; büyük/küçük harf ve şapka farkı gözetmez. İlk aramada bölümler indirilir, sonra internetsiz de aranır.</span>
      {res && <span className="small"><b>{total}</b> sonuç{busy ? ' · aranıyor…' : ''}</span>}
      {res && !busy && total === 0 && <p className="muted">Bulunamadı.</p>}
      <div className="res-list">
        {res?.map((r) => (
          <div key={r.s} className="stack-s">
            <b className="small">{r.title} <span className="muted">· {r.count} sonuç</span></b>
            {r.hits.map((h) => <button key={h.k} className="res-hit" onClick={() => open(r.s, h.k)}><Hit t={h.ex} q={fold(q.trim())} /></button>)}
            {r.count > r.hits.length && <button className="link left" onClick={() => open(r.s, 0)}>Bu bölümdeki {r.count} sonucun hepsine git</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Okuma ekranı ----------
type Panel = null | 'fihrist' | 'isaret' | 'gorunum' | 'kaydet' | 'kitapta';
export function Oku({ b, s }: { b: number; s: number }) {
  const { mem, uid, refresh } = useApp();
  const toast = useToast();
  const idx = useKulliyat();
  const books = useBooks();
  const book = idx?.books[b - 1], secMeta = book?.sections[s - 1];
  const key = `${b}/${s}`;
  const [sec, setSec] = useState<Sec | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [frac, setFrac] = useState(0);
  const [pf, setPf] = useState<Prefs>(prefs);
  const [panel, setPanel] = useState<Panel>(null);
  const [pages, setPages] = useState(1);
  const [bar, setBar] = useState(true);
  const [head, setHead] = useState('');
  const [topBar, setTopBar] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(0);
  const [cur, setCur] = useState(0);
  const [searching, setSearching] = useState(false);
  const [speed, setSpeed] = useState(0); // 0: otomatik kaydırma kapalı
  const [fTab, setFTab] = useState<'bolum' | 'kitap'>('bolum');
  const [mName, setMName] = useState('');
  const [fn, setFn] = useState<string | null>(null);   // açık hâşiye
  const [fnFull, setFnFull] = useState(false);
  const [tip, setTip] = useState<Tip>(null);
  const [gonder, setGonder] = useState<any>(null);
  const [fixOpen, setFixOpen] = useState(false);
  const [fixText, setFixText] = useState('');
  const [fixBusy, setFixBusy] = useState(false);
  const startRef = useRef(0), maxRef = useRef(0), lastY = useRef(0), jumpK = useRef<number | null>(null);
  const art = useRef<HTMLElement>(null);
  const fq = fold(q.trim()).length >= 2 ? fold(q.trim()) : '';

  // Vakfın fihristindeki karşılığı (kayıt bu kitaba/bölüme yazılır)
  const target = useMemo(() => {
    if (!idx || !books.length) return null;
    const vb = books.find((x: any) => textFor(idx, x.name)?.b === b);
    if (!vb) return null;
    const vs = (vb.sections || []).find((x: any) => textFor(idx, vb.name, x.title)?.s === s);
    return { book: vb, sec: vs || null };
  }, [idx, books, b, s]);
  const secPages = target?.sec?.pages || secMeta?.est || 1;

  // Görünüm: zemin (sepya/gece) yalnız okurken geçerli
  useEffect(() => { store.set('nt_oku_ayar', pf); document.documentElement.dataset.reader = pf.zemin === 'uygulama' ? '' : pf.zemin; }, [pf]);
  useEffect(() => () => { document.documentElement.dataset.reader = ''; }, []);

  useEffect(() => {
    setSec(null); setErr(null); setQ(''); setSearching(false); setSpeed(0); setFn(null); setTip(null);
    loadSec(b, s).then(setSec).catch(() => setErr(navigator.onLine ? 'Metin yüklenemedi.' : 'İnternet yok. Daha önce açtığın bölümler internetsiz de açılır.'));
    const r = recent().filter((x) => x !== b); r.unshift(b); store.set('nt_oku_recent', r.slice(0, 8));
  }, [b, s]);

  // Kaldığı yere götür (ya da aramadan/işaretten gelinen yere); ilerlemeyi ve o anki başlığı izle
  useEffect(() => {
    if (!sec || !art.current) return;
    const el = art.current;
    const saved = readPos()[key] || 0;
    startRef.current = saved >= 0.98 ? 0 : saved; maxRef.current = startRef.current;
    store.set('nt_oku_last', { b, s });
    const pq = JSON.parse(sessionStorage.getItem('nt_oku_q') || 'null'), pg = JSON.parse(sessionStorage.getItem('nt_oku_goto') || 'null');
    sessionStorage.removeItem('nt_oku_q'); sessionStorage.removeItem('nt_oku_goto');
    if (pq && pq.b === b && pq.s === s) { jumpK.current = pq.k || 0; setQ(pq.q); setSearching(true); }
    else if (pg && pg.b === b && pg.s === s) requestAnimationFrame(() => {
      const i = hedefBlok(sec, pg), t = i != null ? el.querySelector<HTMLElement>(`[data-i="${i}"]`) : null;
      if (!t) { window.scrollTo(0, 0); return; }
      t.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80);
      t.classList.add('rd-hedef'); window.setTimeout(() => t.classList.remove('rd-hedef'), 2800);
    });
    else if (startRef.current > 0.02) {
      requestAnimationFrame(() => { const top = el.getBoundingClientRect().top + window.scrollY; window.scrollTo(0, Math.max(0, top + el.offsetHeight * startRef.current - window.innerHeight * 0.4)); });
      toast({ text: `Kaldığın yerden devam (%${Math.round(startRef.current * 100)})`, action: { label: 'Başa dön', run: () => { startRef.current = 0; maxRef.current = 0; window.scrollTo(0, 0); } }, ms: 5000 });
    } else window.scrollTo(0, 0);
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const f = Math.min(1, Math.max(0, (window.innerHeight * 0.6 - r.top) / Math.max(1, r.height)));
        setFrac(f);
        if (f > maxRef.current) maxRef.current = f;
        const pos = readPos(); pos[key] = f >= 0.97 ? 1 : f; store.set('nt_oku_pos', pos);
        const y = window.scrollY; setTopBar(y > 120); if (Math.abs(y - lastY.current) > 24) { setBar(y < lastY.current || y < 80); lastY.current = y; }
        let h = ''; for (const n of el.querySelectorAll<HTMLElement>('[data-h]')) { if (n.getBoundingClientRect().top < 110) h = n.textContent || ''; else break; }
        setHead(h);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, [sec]);

  // Arama: sonuçları say, sıradakini işaretle ve göster
  useEffect(() => { if (jumpK.current != null) { setCur(jumpK.current); jumpK.current = null; } else setCur(0); }, [fq]);
  useEffect(() => {
    const el = art.current; if (!el) return;
    const all = el.querySelectorAll<HTMLElement>('mark.hit');
    setHits(all.length);
    all.forEach((m, i) => m.classList.toggle('cur', i === cur));
    if (all.length && fq) { const m = all[Math.min(cur, all.length - 1)]; m.scrollIntoView({ block: 'center' }); }
  }, [fq, cur, sec]);

  // Otomatik kaydırma (ekrana dokununca durur)
  useEffect(() => {
    if (!speed) return;
    let raf = 0, last = performance.now(), acc = 0;
    const step = (t: number) => {
      acc += ((t - last) / 1000) * SPEEDS[speed - 1]; last = t;
      if (acc >= 1) { const d = Math.floor(acc); acc -= d; window.scrollBy(0, d); }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) { setSpeed(0); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const stop = (e: Event) => { if (!(e.target as HTMLElement).closest?.('.rd-auto')) setSpeed(0); };
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('wheel', stop, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('touchstart', stop); window.removeEventListener('wheel', stop); };
  }, [speed]);

  // Hâşiye: sayfa yerinde kalır, altta kutu açılır
  const note = (n: string) => { setFnFull(false); setTip(null); setFn(n); };
  useEffect(() => { if (!fn && !tip) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setFn(null); setTip(null); } }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [fn, tip]);
  useEffect(() => { loadLugat(); refreshFixes(); }, []);

  // Metne dokunma: Arapça ibare → meal; eski kelime → lügat; başka yer → araç çubuğu / kutuyu kapat
  const openMeal = async (el: HTMLElement) => {
    let key: string | null = null;
    if (el.classList.contains('rd-ar')) key = el.dataset.i || null;
    else {
      const box = el.closest<HTMLElement>('[data-i],[data-n]');
      if (box) { const k = [...box.querySelectorAll('.rd-ari')].indexOf(el); key = box.dataset.n != null ? `n${box.dataset.n}.${k}` : `${box.dataset.i}.${k}`; }
    }
    const refs = key && sec?.r?.[key];
    const text = (el.textContent || '').trim();
    setFn(null);
    if (!refs) { setTip({ k: 'm', text, list: null, none: true }); return; }
    setTip({ k: 'm', text, list: null });
    try { const list = await ayetler(refs); setTip((t) => (t && t.k === 'm' && t.text === text ? { ...t, list } : t)); }
    catch { setTip((t) => (t && t.k === 'm' && t.text === text ? { ...t, err: navigator.onLine ? 'Meal yüklenemedi.' : 'İnternet yok; meal açılamadı.' } : t)); }
  };
  // Basılı tutma: telefonun seçme menüsü yerine uygulamanın kutusu (kelimenin anlamı + kopyala/paylaş/işaretle/ara)
  const own = pf.press === 'uygulama';
  const press = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null);
  const markAt = useRef<number | null>(null);
  const longPress = (tgt: HTMLElement, x: number, y: number) => {
    if (tgt.closest('button')) return;
    const ar = tgt.closest<HTMLElement>('.rd-ari, .rd-ar');
    if (ar) { openMeal(ar); return; }
    const box = tgt.closest<HTMLElement>('[data-i],[data-n]');
    const raw = wordAt(x, y, art.current);
    if (!raw && !box) return;
    const at: Spot = { i: box?.dataset.i != null ? Number(box.dataset.i) : null, n: box?.dataset.n != null ? Number(box.dataset.n) : null };
    const hit = raw ? lookupWord(raw) : null;
    const w: Word | null = hit || (raw ? { key: lfold(raw), word: raw, mean: '', draft: false, fixed: false, tapped: raw } : null);
    try { navigator.vibrate?.(12); } catch { /* yok */ }
    setFn(null); setTip({ k: 'w', w, at });
  };
  const pDown = (e: { button: number; target: EventTarget; clientX: number; clientY: number }) => {
    if (!own || e.button > 0) return;
    const tgt = e.target as HTMLElement, x = e.clientX, y = e.clientY;
    if (press.current) clearTimeout(press.current.timer);
    press.current = { x, y, fired: false, timer: window.setTimeout(() => { if (press.current) { press.current.fired = true; longPress(tgt, x, y); } }, 480) };
  };
  const pMove = (e: { clientX: number; clientY: number }) => { const p = press.current; if (p && !p.fired && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) { clearTimeout(p.timer); press.current = null; } };
  const pEnd = () => { const p = press.current; if (p && !p.fired) { clearTimeout(p.timer); press.current = null; } };
  const blockText = (at: Spot) => withAr(at.n != null ? sec?.n[at.n]?.[1] || '' : at.i != null ? sec?.b[at.i]?.[1] || '' : '');
  const quote = (at: Spot) => `“${blockText(at)}”\n— ${book.name}, ${secMeta!.title}`;
  const copyAt = async (at: Spot) => { try { await navigator.clipboard.writeText(quote(at)); toast({ text: 'Paragraf kopyalandı (kaynağıyla)' }); } catch { const r = await shareText(quote(at)); if (r === 'copied') toast({ text: 'Paragraf kopyalandı' }); } };
  const shareAt = async (at: Spot) => { const r = await shareText(quote(at)); if (r === 'copied') toast({ text: 'Paragraf kopyalandı' }); };
  // Alıntı kartı paragrafın sırasını da taşır (i); alan kişi dokununca o paragrafa gider (hâşiyede: hâşiyenin geçtiği paragraf)
  const gonderAt = (at: Spot) => {
    setTip(null);
    const i = at.i != null ? at.i : at.n != null && sec ? sec.b.findIndex(([, t]) => t.includes(`[^${sec.n[at.n!]?.[0]}]`)) : -1;
    setGonder({ t: 'alinti', kitap: book.name, bolum: secMeta!.title, metin: blockText(at).slice(0, 680), href: `/oku/${b}/${s}`, ...(i >= 0 ? { i } : {}) });
  };
  const markHere = (at: Spot) => { markAt.current = at.i; setTip(null); openMark(); };
  const findWord = (w: string) => { setTip(null); setQ(w); setSearching(true); };
  const onTap = (e: { target: EventTarget; clientX: number; clientY: number }) => {
    const t = e.target as HTMLElement;
    if (press.current?.fired) { press.current = null; return; }
    if (t.closest('button')) return;
    const ar = t.closest<HTMLElement>('.rd-ari, .rd-ar');
    if (ar) { openMeal(ar); return; }
    if (pf.lugat && !(window.getSelection()?.toString() || '').trim()) {
      const w = wordAt(e.clientX, e.clientY, own ? art.current : null); const hit = w && lookupWord(w);
      if (hit) { setFn(null); setTip({ k: 'w', w: hit }); return; }
    }
    if (tip) setTip(null); else if (fn) setFn(null); else setBar(true);
  };
  const isBaskan = mem.role === 'baskan';
  const openFix = () => { if (tip?.k !== 'w' || !tip.w) return; setFixText(tip.w.mean); setFixOpen(true); };
  const doFix = async (text: string) => {
    if (tip?.k !== 'w' || !tip.w) return;
    setFixBusy(true);
    try {
      await saveFix(tip.w.key, text.trim());
      const again = lookupWord(tip.w.tapped);
      setTip(again ? { k: 'w', w: again, at: tip.at } : null); setFixOpen(false);
      toast({ text: text.trim() ? 'Anlam kaydedildi · vakıftaki herkes bunu görür' : 'Taslak anlama dönüldü' });
    } catch (e: any) { toast({ text: e.message }); }
    setFixBusy(false);
  };
  const heads = useMemo(() => (sec ? sec.b.map(([k, t], i) => ({ k, t, i })).filter((x) => x.k === 'h1' || x.k === 'h2' || x.k === 'h3') : []), [sec]);
  const jump = (i: number) => { setPanel(null); requestAnimationFrame(() => { art.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); }); };
  const visibleBlock = () => { const el = art.current; if (!el) return 0; for (const n of el.querySelectorAll<HTMLElement>('[data-i]')) if (n.getBoundingClientRect().bottom > 130) return Number(n.dataset.i); return 0; };
  const openMark = () => { setMName(`${secMeta?.title}${head ? ' · ' + head : ''}`); setPanel('isaret'); };
  const saveMark = () => {
    const i = markAt.current ?? visibleBlock(); markAt.current = null; const blk = sec?.b[i];
    const m: Mark = { id: uuid(), b, s, i, name: mName.trim() || secMeta!.title, at: Date.now(), ex: blk && blk[0] !== 'ar' ? plain(blk[1]).slice(0, 90) : '' };
    setMarks([m, ...marks()]); setPanel(null); toast({ text: 'İşaretlendi · Kütüphane › İşaretlerim' });
  };
  const share = async () => {
    const sel = (window.getSelection()?.toString() || '').trim();
    const text = sel ? `“${sel.slice(0, 600)}”\n— ${book.name}, ${secMeta!.title}` : `${book.name} · ${secMeta!.title}\n${location.href}`;
    const r = await shareText(text); if (r === 'copied') toast({ text: sel ? 'Seçtiğin kısım kopyalandı' : 'Bağlantı kopyalandı' });
  };
  const openSave = () => { setPages(Math.max(1, Math.round((maxRef.current - startRef.current) * secPages)) || 1); setPanel('kaydet'); };
  const doSave = async () => {
    const row: ReadingRow = { id: uuid(), vakif_id: mem.vakif_id, user_id: uid, read_on: trToday(0), pages, kind: 'okudum', content: 'risale', book_id: target?.book?.id || null, section_id: target?.sec?.id || null };
    try {
      const before = store.get('nt_cache_sum')?.today_pages ?? 0;
      const how = await db.addReading(row);
      if (row.book_id) db.setCurrent(uid, row.book_id, row.section_id).catch(() => {});
      bumpCache(row); refresh(); setPanel(null);
      startRef.current = maxRef.current;
      const reached = before < mem.daily_target && before + pages >= mem.daily_target;
      toast({ text: `${pages} sayfa kaydedildi${how === 'queued' ? ' (cihazda bekliyor)' : ''} · ${reached ? cheer('hedef') : cheer('okuma')}`, ms: 5000 });
    } catch (e: any) { toast({ text: e.message }); }
  };
  const setP = (p: Partial<Prefs>) => setPf((x) => ({ ...x, ...p }));

  if (!idx) return <Loading />;
  if (!book || !secMeta) return <div className="page"><Header title="Kütüphane" onBack={() => go('/oku')} /><Empty title="Bölüm bulunamadı" /></div>;
  const prev = s > 1 ? book.sections[s - 2] : null, next = s < book.sections.length ? book.sections[s] : null;
  const pct = Math.round(frac * 100);
  const here = marks().filter((m) => m.b === b && m.s === s);
  return (
    <div className="page reader">
      <Header title={secMeta.title} sub={book.name} onBack={() => back(`/oku/${b}`)} />
      {topBar && <div className={'rd-top' + (bar ? '' : ' up')} aria-hidden="true"><span className="rd-top-t"><b>{book.name} · {secMeta.title}</b>{head && <span>{head}</span>}</span><i>%{pct}</i></div>}
      {err ? <Empty title="Açılamadı" text={err} /> : !sec ? <Loading /> : (
        <>
          <article ref={art} className={'rd' + (pf.font === 'sade' ? ' sade' : '') + (own ? ' nosel' : '')} style={{ fontSize: `${(pf.size * 16) / 15}rem`, lineHeight: LH[pf.lh] }} lang="tr"
            onClick={onTap} onPointerDown={pDown} onPointerMove={pMove} onPointerUp={pEnd} onPointerCancel={pEnd} onContextMenu={(e) => { if (own) e.preventDefault(); }}>
            {sec.b.map(([k, t], i) => k === 'sep' ? <hr key={i} className="rd-sep" data-i={i} />
              : k === 'ar' ? <p key={i} className="rd-ar" dir="rtl" lang="ar" data-i={i}>{t.split('\n').map((l, j) => <Fragment key={j}>{j > 0 && <br />}{l}</Fragment>)}</p>
              : k === 'h1' || k === 'h2' || k === 'h3' ? <h3 key={i} className={'rd-h ' + k} data-i={i} data-h=""><Rich t={t} q={fq} onNote={note} act={fn} /></h3>
              : k === 'q' ? <p key={i} className="rd-q" data-i={i}><Rich t={t} q={fq} onNote={note} act={fn} /></p>
              : <p key={i} data-i={i}><Rich t={t} q={fq} onNote={note} act={fn} /></p>)}
            {sec.n.length > 0 && (
              <section className="rd-fn" aria-label="Hâşiyeler">
                <h3 className="rd-h h2">Hâşiyeler</h3>
                {sec.n.map(([n, t], ni) => <div key={n} id={'fn-' + n} className="rd-fn-i" data-n={ni}><b>*{n}</b>{t.split('\n').map((l, j) => <p key={j}><Rich t={l} q={fq} onNote={note} act={fn} /></p>)}</div>)}
              </section>
            )}
          </article>
          <div className="rd-nav">
            {prev ? <button className="btn btn-ghost" onClick={() => go(`/oku/${b}/${s - 1}`)}><LuChevronLeft size={15} /> {prev.title}</button> : <span />}
            {next ? <button className="btn btn-ghost" onClick={() => go(`/oku/${b}/${s + 1}`)}>{next.title} <LuChevronRight size={15} /></button> : <span />}
          </div>
          <p className="note center">{SOURCE}</p>

          {tip ? (
            <div className={'fn-box tip-box' + (tip.k === 'm' ? ' meal' : '')} role="dialog" aria-label={tip.k === 'w' ? (tip.w ? `Lügat: ${tip.w.word}` : 'Paragraf') : 'Meal'}>
              {tip.k === 'w' ? (<>
                <div className="fn-box-h">{tip.w ? <b className="tip-word">{tip.w.word}{lfoldEq(tip.w.tapped, tip.w.word) ? '' : <span className="muted"> ← {tip.w.tapped}</span>}</b> : <b>Paragraf</b>}
                  {tip.w?.draft && tip.w.mean && <span className="badge taslak" title="Bu anlamı uygulama hazırladı; grup yöneticisi düzeltebilir">taslak</span>}
                  {isBaskan && tip.w && <button className="link" onClick={openFix}>{tip.w.mean ? 'Düzelt' : 'Anlam ekle'}</button>}
                  <button className="icon-btn sm" aria-label="Kapat" onClick={() => setTip(null)}><LuX size={15} /></button></div>
                {tip.w && (tip.w.mean ? <div className="fn-box-t tip-mean">{tip.w.mean}</div> : tip.at && <div className="muted small tip-none">Bu kelime lügatte yok.</div>)}
                {tip.at && (tip.at.i != null || tip.at.n != null) && (
                  <div className="tip-acts" role="toolbar" aria-label="Paragraf">
                    <button onClick={() => copyAt(tip.at!)}><LuCopy size={16} /><span>Kopyala</span></button>
                    <button onClick={() => shareAt(tip.at!)}><LuShare2 size={16} /><span>Paylaş</span></button>
                    <button onClick={() => gonderAt(tip.at!)}><LuSendHorizontal size={15} /><span>Gönder</span></button>
                    {tip.at.i != null && <button onClick={() => markHere(tip.at!)}><LuBookmarkPlus size={16} /><span>İşaretle</span></button>}
                    {tip.w && <button onClick={() => findWord(tip.w!.tapped)}><LuSearch size={16} /><span>Ara</span></button>}
                  </div>
                )}
              </>) : (<>
                <div className="fn-box-h"><b>{tip.none ? 'Arapça ibare' : tip.list ? tip.list.map((a, i) => (i === 0 || a.s !== tip.list![i - 1].s ? `${a.name} ${a.a}` : String(a.a))).join(', ') : 'Meal'}</b>
                  <button className="icon-btn sm" aria-label="Kapat" onClick={() => setTip(null)}><LuX size={15} /></button></div>
                <div className="fn-box-t">
                  {tip.none ? <p className="muted">Bu ibare Kur'an'da birebir bulunamadı; hadis, dua ya da Üstad'ın Arapça ifadesi olabilir. Türkçe izahı çoğu zaman hemen ardından gelir.</p>
                    : tip.err ? <p className="muted">{tip.err}</p>
                    : !tip.list ? <p className="muted">Yükleniyor…</p>
                    : tip.list.map((a) => <div key={a.s + ':' + a.a} className="meal-i"><p className="meal-ar" dir="rtl" lang="ar">{a.ar}</p><p>{tip.list!.length > 1 && <b className="meal-n">{a.a}. </b>}{a.tr}</p></div>)}
                </div>
                {!tip.none && <span className="meal-src">{MEAL_SOURCE}</span>}
              </>)}
            </div>
          ) : fn && sec.n.length ? (() => {
            const ids = sec.n.map(([n]) => n), at = ids.indexOf(fn), item = sec.n[at];
            if (!item) return null;
            const long = item[1].length > 380;
            return (
              <div className="fn-box" role="dialog" aria-label={`Hâşiye ${fn}`}>
                <div className="fn-box-h"><b>Hâşiye *{fn}</b>
                  {long && <button className="link" onClick={() => setFnFull(true)}>Tam ekran</button>}
                  <button className="icon-btn sm" aria-label="Hâşiyeyi kapat" onClick={() => setFn(null)}><LuX size={15} /></button></div>
                <div className="fn-box-t" data-n={at} onClick={(e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('.rd-ari'); if (a) openMeal(a); }}>{item[1].split('\n').map((l, j) => <p key={j}><Rich t={l} q={fq} onNote={note} act={fn} /></p>)}</div>
                {ids.length > 1 && <div className="fn-box-n">
                  <button className="link" disabled={at <= 0} onClick={() => setFn(ids[at - 1])}><LuChevronLeft size={14} /> {at > 0 ? '*' + ids[at - 1] : ''}</button>
                  <span className="muted small">{at + 1} / {ids.length}</span>
                  <button className="link" disabled={at >= ids.length - 1} onClick={() => setFn(ids[at + 1])}>{at < ids.length - 1 ? '*' + ids[at + 1] : ''} <LuChevronRight size={14} /></button>
                </div>}
              </div>
            );
          })() : searching ? (
            <div className="rd-bar rd-find">
              <LuSearch size={16} className="muted" />
              <input autoFocus={!q} aria-label="Bu bölümde ara" placeholder="Bu bölümde ara" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && hits) setCur((cur + 1) % hits); }} />
              <span className="muted small nowrap">{fq ? `${hits ? cur + 1 : 0}/${hits}` : ''}</span>
              <button className="icon-btn sm" aria-label="Önceki sonuç" disabled={!hits} onClick={() => setCur((cur - 1 + hits) % hits)}><LuChevronUp size={15} /></button>
              <button className="icon-btn sm" aria-label="Sonraki sonuç" disabled={!hits} onClick={() => setCur((cur + 1) % hits)}><LuChevronDown size={15} /></button>
              <button className="icon-btn sm" aria-label="Aramayı kapat" onClick={() => { setSearching(false); setQ(''); }}><LuX size={15} /></button>
            </div>
          ) : speed ? (
            <div className="rd-bar rd-auto">
              <span className="small"><b>Otomatik kaydırma</b> · hız {speed}/5</span>
              <div className="row-gap">
                <button className="icon-btn sm" aria-label="Yavaşlat" disabled={speed <= 1} onClick={() => setSpeed(speed - 1)}><LuMinus size={15} /></button>
                <button className="icon-btn sm" aria-label="Hızlandır" disabled={speed >= SPEEDS.length} onClick={() => setSpeed(speed + 1)}><LuPlus size={15} /></button>
                <button className="btn sm" onClick={() => setSpeed(0)}><LuPause size={15} /> Durdur</button>
              </div>
            </div>
          ) : (
            <div className={'rd-bar' + (bar ? '' : ' hide')}>
              <div className="prog"><div style={{ width: `${pct}%` }} /></div>
              <div className="rd-tools" role="toolbar" aria-label="Okuma araçları">
                <button onClick={() => setPanel('fihrist')}><LuListTree size={18} /><span>Fihrist</span></button>
                <button onClick={() => setSearching(true)}><LuSearch size={18} /><span>Ara</span></button>
                <button onClick={openMark}><LuBookmarkPlus size={18} /><span>İşaret</span></button>
                <button onClick={() => setPanel('gorunum')}><LuALargeSmall size={18} /><span>Görünüm</span></button>
                <button onClick={() => setSpeed(2)}><LuChevronsDown size={18} /><span>Kaydır</span></button>
                <button onClick={share}><LuShare2 size={18} /><span>Paylaş</span></button>
                <button className="save" onClick={openSave}><LuCheck size={18} /><span>Okudum</span></button>
              </div>
            </div>
          )}
        </>
      )}

      <Sheet open={panel === 'fihrist'} onClose={() => setPanel(null)} title="Fihrist">
        <div className="stack">
          <Seg label="Fihrist" items={[['bolum', 'Bu bölüm'], ['kitap', book.name]]} value={fTab} set={setFTab} />
          {fTab === 'bolum' ? (heads.length ? (
            <div className="toc">{heads.map((h) => <button key={h.i} className={'toc-i ' + h.k + (plain(h.t) === head ? ' on' : '')} onClick={() => jump(h.i)}>{plain(h.t)}</button>)}</div>
          ) : <p className="muted">Bu bölümde ara başlık yok.</p>) : (
            <div className="toc">{book.sections.map((x: any) => <button key={x.n} className={'toc-i h2' + (x.n === s ? ' on' : '')} onClick={() => { setPanel(null); go(`/oku/${b}/${x.n}`); }}><span>{x.title}</span><small>~{x.est} s.</small></button>)}</div>
          )}
          {here.length > 0 && (<>
            <span className="lbl">Bu bölümdeki işaretlerin</span>
            <div className="toc">{here.map((m) => <button key={m.id} className="toc-i h2" onClick={() => jump(m.i)}><span><LuBookmark size={14} className="inl" /> {m.name}</span></button>)}</div>
          </>)}
          <button className="btn btn-ghost" onClick={() => setPanel('kitapta')}><LuSearch size={15} /> {book.name} içinde ara</button>
        </div>
      </Sheet>
      <Sheet open={!!fn && fnFull} onClose={() => setFnFull(false)} title={`Hâşiye *${fn || ''}`}>
        <div className="rd fn-full" style={{ fontSize: `${(pf.size * 16) / 15}rem`, lineHeight: LH[pf.lh] }}>{(sec?.n.find(([n]) => n === fn)?.[1] || '').split('\n').map((l, j) => <p key={j}><Rich t={l} q={fq} onNote={note} act={fn} /></p>)}</div>
      </Sheet>
      <Sheet open={panel === 'kitapta'} onClose={() => setPanel(null)} title={`${book.name} içinde ara`}><BookSearch b={b} done={() => setPanel(null)} initial={q} /></Sheet>
      <Sheet open={panel === 'isaret'} onClose={() => setPanel(null)} title="İşaret ekle">
        <div className="stack">
          <label className="lbl" htmlFor="isn">İşaretin adı</label>
          <input id="isn" className="inp" maxLength={80} value={mName} onChange={(e) => setMName(e.target.value)} />
          <span className="muted small">Ekranda gördüğün yer işaretlenir. İşaretlerin Kütüphane › İşaretlerim'de durur (bu telefonda).</span>
          <button className="btn btn-lg" onClick={saveMark}><LuBookmarkPlus size={16} /> İşaretle</button>
        </div>
      </Sheet>
      <Sheet open={panel === 'gorunum'} onClose={() => setPanel(null)} title="Görünüm">
        <div className="stack">
          <span className="lbl">Zemin</span>
          <div className="zemin" role="group" aria-label="Zemin">
            {([['uygulama', 'Uygulama'], ['sepya', 'Sepya'], ['gece', 'Gece']] as const).map(([k, l]) => <button key={k} className={'z-' + k + (pf.zemin === k ? ' on' : '')} aria-pressed={pf.zemin === k} onClick={() => setP({ zemin: k })}><span>Aa</span>{l}</button>)}
          </div>
          <span className="lbl">Yazı boyutu</span>
          <div className="row-gap"><button className="icon-btn" aria-label="Yazıyı küçült" onClick={() => setP({ size: Math.max(0.85, Math.round((pf.size - 0.08) * 100) / 100) })}><LuMinus size={16} /></button>
            <span className="grow center"><b>%{Math.round(pf.size * 100)}</b></span>
            <button className="icon-btn" aria-label="Yazıyı büyüt" onClick={() => setP({ size: Math.min(1.7, Math.round((pf.size + 0.08) * 100) / 100) })}><LuPlus size={16} /></button></div>
          <span className="lbl">Satır aralığı</span>
          <Seg label="Satır aralığı" items={[['dar', 'Dar'], ['normal', 'Normal'], ['genis', 'Geniş']]} value={pf.lh} set={(v) => setP({ lh: v })} />
          <span className="lbl">Yazı tipi</span>
          <Seg label="Yazı tipi" items={[['kitap', 'Kitap'], ['sade', 'Sade']]} value={pf.font} set={(v) => setP({ font: v })} />
          <span className="lbl">Kelimeye dokununca anlamı</span>
          <Seg label="Lügat" items={[['acik', 'Göster'], ['kapali', 'Gösterme']]} value={pf.lugat ? 'acik' : 'kapali'} set={(v) => setP({ lugat: v === 'acik' })} />
          <span className="muted small">Arapça ibareye dokununca meali her zaman açılır.</span>
          <span className="lbl">Basılı tutunca</span>
          <Seg label="Basılı tutunca" items={[['uygulama', 'Uygulama kutusu'], ['telefon', 'Telefon menüsü']]} value={pf.press} set={(v) => setP({ press: v })} />
          <span className="muted small">{pf.press === 'uygulama' ? 'Kelimenin anlamı ile paragrafı kopyala, paylaş, işaretle, bölümde ara çıkar. Telefonun "Web arama" penceresi açılmaz.' : 'Telefonun kendi seçme menüsü açılır; istediğin kadar metni seçebilirsin.'}</span>
        </div>
      </Sheet>
      <Sheet open={fixOpen && tip?.k === 'w' && !!tip.w} onClose={() => setFixOpen(false)} title={`Lügat: ${tip?.k === 'w' && tip.w ? tip.w.word : ''}`}>
        <div className="stack">
          <label className="lbl" htmlFor="lgt">Anlamı</label>
          <textarea id="lgt" className="inp" rows={3} maxLength={300} value={fixText} onChange={(e) => setFixText(e.target.value)} />
          <span className="muted small">Kaydettiğin anlam vakfındaki herkesin okuma ekranında görünür ve "taslak" etiketi kalkar.</span>
          <button className="btn btn-lg" disabled={fixBusy || !fixText.trim()} onClick={() => doFix(fixText)}><LuCheck size={16} /> Kaydet</button>
          {tip?.k === 'w' && tip.w?.fixed && <button className="btn btn-ghost" disabled={fixBusy} onClick={() => doFix('')}>Taslak anlama dön</button>}
        </div>
      </Sheet>
      <Sheet open={panel === 'kaydet'} onClose={() => setPanel(null)} title="Okumanı kaydet">
        <div className="stack">
          <p className="muted">{book.name} · {secMeta.title}{target?.sec ? '' : target ? ' (bölüm fihristte yok; kitaba yazılır)' : ' (fihristte bu kitap yok; kitapsız yazılır)'}</p>
          <span className="lbl">Bugün okuduğun sayfa</span>
          <Stepper value={pages} set={setPages} unit="sayfa" max={300} />
          <span className="muted small">Kaydırdığın kısma göre tahmin edildi; istersen değiştir.</span>
          <button className="btn btn-lg" onClick={doSave}><LuCheck size={16} /> Kaydet</button>
        </div>
      </Sheet>
      <Sheet open={!!gonder} onClose={() => setGonder(null)} title="Sohbete gönder">{gonder && <GruptaPaylas ek={gonder} onClose={() => setGonder(null)} />}</Sheet>
    </div>
  );
}
