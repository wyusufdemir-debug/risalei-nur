// Risale-i Nur Külliyatı'nı uygulama içinde okuma: kitaplar, bölümler, okuma ekranı.
// Metin: Diyanet İşleri Başkanlığı asıl nüsha metni · Hizmet Vakfı (izinle, değiştirilmeden).
import { useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { LuChevronRight, LuChevronLeft, LuBookOpen, LuCheck, LuMinus, LuPlus } from 'react-icons/lu';
import { db, store, uuid, trToday, cheer, ReadingRow } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Stepper, Loading, Empty, Progress, useToast, go, back } from './ui';
import { useKulliyat, textFor, readPos, lastRead, norm } from './core';
import { useBooks, bumpCache } from './pages-talebe';

const SOURCE = 'Metin: Diyanet İşleri Başkanlığı asıl nüsha · Hizmet Vakfı';

function ContinueCard() {
  const idx = useKulliyat();
  const l = lastRead();
  if (!idx || !l) return null;
  const book = idx.books[l.b - 1], sec = book?.sections[l.s - 1];
  if (!sec) return null;
  const f = readPos()[`${l.b}/${l.s}`] || 0;
  return (
    <button className="card row-card" onClick={() => go(`/oku/${l.b}/${l.s}`)}>
      <span className="row-ic gold"><LuBookOpen size={20} /></span>
      <span className="row-t"><span className="muted small">Kaldığın yerden devam et</span><b>{book.name} · {sec.title}</b>{f > 0.02 && <Progress pct={f * 100} />}</span>
      <LuChevronRight size={20} />
    </button>
  );
}

// ---------- Kitaplar ----------
export function OkuKitaplar() {
  const idx = useKulliyat();
  const pos = readPos();
  if (!idx) return <div className="page"><Header title="Külliyatı oku" onBack={() => back('/kulliyat')} /><Loading /></div>;
  return (
    <div className="page">
      <Header title="Külliyatı oku" sub="Risale-i Nur Külliyatı" onBack={() => back('/kulliyat')} />
      <ContinueCard />
      <div className="list">
        {idx.books.map((b: any) => {
          const opened = b.sections.filter((s: any) => (pos[`${b.n}/${s.n}`] || 0) > 0.02).length;
          return (
            <button key={b.n} className="card book" onClick={() => go(`/oku/${b.n}`)}>
              <span className="book-ic"><LuBookOpen size={20} /></span>
              <span className="row-t"><b>{b.name}</b><span className="muted small">{b.sections.length} bölüm{opened ? ` · ${opened} bölümü açtın` : ''}</span></span>
              <LuChevronRight size={20} />
            </button>
          );
        })}
      </div>
      <p className="note center">{SOURCE}</p>
    </div>
  );
}

// ---------- Bir kitabın bölümleri ----------
export function OkuKitap({ b }: { b: number }) {
  const idx = useKulliyat();
  const pos = readPos();
  const book = idx?.books[b - 1];
  if (!idx) return <Loading />;
  if (!book) return <div className="page"><Header title="Külliyat" onBack={() => go('/oku')} /><Empty title="Kitap bulunamadı" /></div>;
  return (
    <div className="page">
      <Header title={book.name} sub={`${book.sections.length} bölüm`} onBack={() => back('/oku')} />
      <section className="card fi-list">
        {book.sections.map((s: any) => {
          const f = pos[`${b}/${s.n}`] || 0;
          return (
            <button key={s.n} className="fi" onClick={() => go(`/oku/${b}/${s.n}`)}>
              <span className={'cuz-n sm' + (f > 0.95 ? ' done' : '')}>{f > 0.95 ? <LuCheck size={14} /> : s.n}</span>
              <span className="row-t"><b>{s.title}</b><span className="muted small">yaklaşık {s.est} sayfa{f > 0.02 && f <= 0.95 ? ` · %${Math.round(f * 100)} okundu` : ''}</span>{f > 0.02 && f <= 0.95 && <Progress pct={f * 100} />}</span>
              <LuChevronRight size={18} />
            </button>
          );
        })}
      </section>
      <p className="note center">{SOURCE}</p>
    </div>
  );
}

// ---------- Metni bloklara ayır ----------
type Block = { k: 'p' | 'ar' | 'h' | 'sep'; t: string };
const AR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g;
const LETTER = /[A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g;
function parse(text: string, title: string) {
  const lines = text.split('\n');
  const fnStart = lines.findIndex((l) => /^\[\d+\]\s*Hâşiye/.test(l));
  const body = fnStart >= 0 ? lines.slice(0, fnStart) : lines;
  const fnLines = fnStart >= 0 ? lines.slice(fnStart) : [];
  const blocks: Block[] = [];
  body.forEach((l, i) => {
    const t = l.trim(); if (!t) return;
    if (i === 0 && norm(t) === norm(title)) return; // başlık zaten üstte
    if (/^\*{3,}$/.test(t)) return blocks.push({ k: 'sep', t });
    const ar = (t.match(AR) || []).length, letters = (t.match(LETTER) || []).length;
    if (letters && ar / letters > 0.6) return blocks.push({ k: 'ar', t });
    if (t.length <= 60 && !/[.:;,!?…”"’)]$/.test(t) && !/^[-–—]/.test(t)) return blocks.push({ k: 'h', t });
    blocks.push({ k: 'p', t });
  });
  const notes: { n: string; lines: string[] }[] = [];
  fnLines.forEach((l) => {
    const m = l.match(/^\[(\d+)\]\s*(.*)$/);
    if (m) notes.push({ n: m[1], lines: [m[2]] }); else if (l.trim() && notes.length) notes[notes.length - 1].lines.push(l.trim());
  });
  return { blocks, notes };
}
// "(Hâşiye[3])" işaretlerini dokunulabilir dipnot bağlantısına çevir
function Inline({ t, onNote }: { t: string; onNote: (n: string) => void }) {
  const parts = t.split(/\(Hâşiye\[(\d+)\]\)/);
  return <>{parts.map((p, i) => (i % 2 ? <sup key={i}><button className="fn-ref" aria-label={`Hâşiye ${p}`} onClick={() => onNote(p)}>*{p}</button></sup> : <Fragment key={i}>{p}</Fragment>))}</>;
}

// ---------- Okuma ekranı ----------
export function Oku({ b, s }: { b: number; s: number }) {
  const { mem, uid, refresh } = useApp();
  const toast = useToast();
  const idx = useKulliyat();
  const books = useBooks();
  const book = idx?.books[b - 1], sec = book?.sections[s - 1];
  const key = `${b}/${s}`;
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [frac, setFrac] = useState(0);
  const [size, setSize] = useState<number>(() => Number(store.get('nt_oku_size')) || 1.06);
  const [save, setSave] = useState(false);
  const [pages, setPages] = useState(1);
  const startRef = useRef(0), maxRef = useRef(0);
  const art = useRef<HTMLElement>(null);

  // Vakfın fihristindeki karşılığı (kayıt bu kitaba/bölüme yazılır)
  const target = useMemo(() => {
    if (!idx || !books.length) return null;
    const vb = books.find((x: any) => textFor(idx, x.name)?.b === b);
    if (!vb) return null;
    const vs = (vb.sections || []).find((x: any) => textFor(idx, vb.name, x.title)?.s === s);
    return { book: vb, sec: vs || null };
  }, [idx, books, b, s]);
  const secPages = target?.sec?.pages || sec?.est || 1;

  useEffect(() => {
    setText(null); setErr(null);
    fetch(`kulliyat/${b}/${s}.txt`).then((r) => (r.ok ? r.text() : Promise.reject(new Error('Metin yüklenemedi')))).then(setText)
      .catch(() => setErr(navigator.onLine ? 'Metin yüklenemedi.' : 'İnternet yok. Daha önce açtığın bölümler internetsiz de açılır.'));
  }, [b, s]);
  const parsed = useMemo(() => (text && sec ? parse(text, sec.title) : null), [text, sec]);

  // Kaldığı yere götür, okuma ilerlemesini izle
  useEffect(() => {
    if (!parsed || !art.current) return;
    const saved = readPos()[key] || 0;
    startRef.current = saved >= 0.98 ? 0 : saved; maxRef.current = startRef.current;
    store.set('nt_oku_last', { b, s });
    const el = art.current;
    const place = () => { const top = el.getBoundingClientRect().top + window.scrollY; window.scrollTo(0, Math.max(0, top + el.offsetHeight * startRef.current - window.innerHeight * 0.4)); };
    if (startRef.current > 0.02) { requestAnimationFrame(place); toast({ text: `Kaldığın yerden devam (%${Math.round(startRef.current * 100)})`, action: { label: 'Başa dön', run: () => { startRef.current = 0; maxRef.current = 0; window.scrollTo(0, 0); } }, ms: 5000 }); }
    else window.scrollTo(0, 0);
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const f = Math.min(1, Math.max(0, (window.innerHeight * 0.6 - r.top) / Math.max(1, r.height)));
        setFrac(f);
        if (f > maxRef.current) maxRef.current = f;
        const pos = readPos(); pos[key] = f >= 0.97 ? 1 : f; store.set('nt_oku_pos', pos);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, [parsed]);

  const setFont = (d: number) => { const v = Math.min(1.6, Math.max(0.85, Math.round((size + d) * 100) / 100)); setSize(v); store.set('nt_oku_size', v); };
  const openSave = () => { setPages(Math.max(1, Math.round((maxRef.current - startRef.current) * secPages)) || 1); setSave(true); };
  const doSave = async () => {
    const row: ReadingRow = { id: uuid(), vakif_id: mem.vakif_id, user_id: uid, read_on: trToday(0), pages, kind: 'okudum', content: 'risale',
      book_id: target?.book?.id || null, section_id: target?.sec?.id || null };
    try {
      const before = store.get('nt_cache_sum')?.today_pages ?? 0;
      const how = await db.addReading(row);
      if (row.book_id) db.setCurrent(uid, row.book_id, row.section_id).catch(() => {});
      bumpCache(row); refresh(); setSave(false);
      startRef.current = maxRef.current;
      const reached = before < mem.daily_target && before + pages >= mem.daily_target;
      toast({ text: `${pages} sayfa kaydedildi${how === 'queued' ? ' (cihazda bekliyor)' : ''} · ${reached ? cheer('hedef') : cheer('okuma')}`, ms: 5000 });
    } catch (e: any) { toast({ text: e.message }); }
  };
  const note = (n: string) => document.getElementById('fn-' + n)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  if (!idx) return <Loading />;
  if (!book || !sec) return <div className="page"><Header title="Külliyat" onBack={() => go('/oku')} /><Empty title="Bölüm bulunamadı" /></div>;
  const prev = s > 1 ? book.sections[s - 2] : null, next = s < book.sections.length ? book.sections[s] : null;
  return (
    <div className="page reader">
      <Header title={sec.title} sub={book.name} onBack={() => back(`/oku/${b}`)}
        right={<div className="rd-size" role="group" aria-label="Yazı boyutu"><button className="icon-btn sm" aria-label="Yazıyı küçült" onClick={() => setFont(-0.08)}><LuMinus size={16} /></button><button className="icon-btn sm" aria-label="Yazıyı büyüt" onClick={() => setFont(0.08)}><LuPlus size={16} /></button></div>} />
      {err ? <Empty title="Açılamadı" text={err} /> : !parsed ? <Loading /> : (
        <>
          <article ref={art} className="rd" style={{ fontSize: `${size}rem` }} lang="tr">
            {parsed.blocks.map((x, i) => x.k === 'sep' ? <hr key={i} className="rd-sep" />
              : x.k === 'ar' ? <p key={i} className="rd-ar" dir="rtl" lang="ar">{x.t}</p>
              : x.k === 'h' ? <h3 key={i} className="rd-h"><Inline t={x.t} onNote={note} /></h3>
              : <p key={i}><Inline t={x.t} onNote={note} /></p>)}
            {parsed.notes.length > 0 && (
              <section className="rd-fn" aria-label="Hâşiyeler">
                <h3 className="rd-h">Hâşiyeler</h3>
                {parsed.notes.map((n) => <div key={n.n} id={'fn-' + n.n} className="rd-fn-i"><b>*{n.n}</b>{n.lines.map((l, j) => <p key={j}>{l.replace(/^Hâşiye:\s*/, '')}</p>)}</div>)}
              </section>
            )}
          </article>
          <div className="rd-nav">
            {prev ? <button className="btn btn-ghost" onClick={() => go(`/oku/${b}/${s - 1}`)}><LuChevronLeft size={16} /> {prev.title}</button> : <span />}
            {next ? <button className="btn btn-ghost" onClick={() => go(`/oku/${b}/${s + 1}`)}>{next.title} <LuChevronRight size={16} /></button> : <span />}
          </div>
          <p className="note center">{SOURCE}</p>
          <div className="rd-bar">
            <div className="prog"><div style={{ width: `${Math.round(frac * 100)}%` }} /></div>
            <div className="row-between"><span className="muted small">%{Math.round(frac * 100)} · ~{secPages} sayfa</span>
              <button className="btn sm" onClick={openSave}><LuCheck size={16} /> Okudum, kaydet</button></div>
          </div>
        </>
      )}
      <Sheet open={save} onClose={() => setSave(false)} title="Okumanı kaydet">
        <div className="stack">
          <p className="muted">{book.name} · {sec.title}{target?.sec ? '' : target ? ' (bölüm fihristte yok; kitaba yazılır)' : ' (fihristte bu kitap yok; kitapsız yazılır)'}</p>
          <span className="lbl">Bugün okuduğun sayfa</span>
          <Stepper value={pages} set={setPages} unit="sayfa" max={300} />
          <span className="muted small">Kaydırdığın kısma göre tahmin edildi; istersen değiştir.</span>
          <button className="btn btn-lg" onClick={doSave}><LuCheck size={18} /> Kaydet</button>
        </div>
      </Sheet>
    </div>
  );
}
