import { useEffect, useMemo, useState } from 'react';
import { LuUserPen, LuPalette, LuChevronRight, LuBookOpen, LuPlus, LuUsers, LuLogOut, LuRefreshCw, LuTarget, LuInbox, LuPencil, LuTrash2, LuHandHeart, LuSmartphone, LuListPlus, LuMoonStar, LuCheck, LuLightbulb, LuTent, LuLibraryBig, LuX } from 'react-icons/lu';
import { whenText, ThisWeek, useHatims, activeCuz, CUZ, useKulliyat, textFor, readPos, VakitStrip, BahceCard, MesajBtn, MesajSekme, HedefKart } from './core';
import { OnboardCard, ModeBtn, ModeHint, InstallGuide, useInstall, presetFor, loadPreset, NotifySettings, AccountData } from './pages-kolay';
import { db, store, uuid, trToday, fmtDate, fmtNum, DAYS, dayIndex, cheer, auth, ReadingRow, adDuzelt, adTamam, telDuzelt, telGecerli, telGoster } from './lib';
import { useApp, AddPreset } from './ctx';
import { Header, Ring, Bars, Progress, Empty, Sheet, Stepper, Seg, useAsync, Loading, useToast, go, back, LookBtn, useLook, setLook, FONTS, Orn, Star } from './ui';

// ---------- Ortak: özet ----------
export function useSummary() {
  const { bump, online } = useApp();
  const [sum, setSum] = useState<any>(() => store.get('nt_cache_sum'));
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setSum(store.get('nt_cache_sum'));
    if (!online) return;
    db.summary().then((s) => { setSum(s); setErr(null); }).catch((e) => setErr(e.message));
  }, [bump, online]);
  return { sum, err };
}

const firstName = (n: string) => (n || '').trim().split(/\s+/)[0] || 'Kardeşim';

export function Home() {
  const { mem, uid, queued, online, refresh } = useApp();
  const { sum, err } = useSummary();
  const toast = useToast();
  const kidx = useKulliyat();
  const [adet, setAdet] = useState('');
  const [busy, setBusy] = useState(false);
  // Ana sayfadan hızlı kayıt: yalnız sayfa sayısı (kitap/bölüm okuma ekranından ya da külliyat sayfasından gelir)
  const quick = async (pages: number) => {
    if (busy || !(pages >= 1 && pages <= 1000)) return;
    setBusy(true);
    const s0 = store.get('nt_cache_sum'); const before = s0?.today_pages ?? 0;
    const row: ReadingRow = { id: uuid(), vakif_id: mem.vakif_id, user_id: uid, read_on: trToday(0), pages, kind: 'okudum', content: 'risale', book_id: null, section_id: null };
    try {
      const how = await db.addReading(row); bumpCache(row); refresh(); setAdet('');
      const reached = before < mem.daily_target && before + pages >= mem.daily_target;
      toast({ text: `${pages} sayfa eklendi${how === 'queued' ? ' (cihazda bekliyor)' : ''} · ${reached ? cheer('hedef') : cheer('okuma')}`, ms: 5000,
        action: { label: 'Geri al', run: async () => { await db.undoReading(row.id); unbumpCache(row); refresh(); } } });
    } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  if (!sum) return <Loading error={err} />;
  const t = sum.daily_target, today = sum.today_pages, left = Math.max(0, t - today);
  const wk = (sum.week as number[]).reduce((a, b) => a + b, 0), wkTarget = t * 7, soFar = t * sum.days_elapsed;
  const onPace = wk >= soFar;
  const ti = dayIndex(sum.today);
  const d = sum.dershane;
  const cur = sum.current?.book ? `${sum.current.book}${sum.current.section ? ' · ' + sum.current.section : ''}` : '';
  const tf = textFor(kidx, sum.current?.book, sum.current?.section);
  const readHref = tf ? (tf.s ? `/oku/${tf.b}/${tf.s}` : `/oku/${tf.b}`) : null;
  // Okuma takibinde olmayan kardeş (asama23): hedef kartı, Nur Bahçesi ve haftalık sayılar yerine kütüphane kartı
  const takip = mem.okuma_takibi !== false;
  return (
    <div className="page">
      <header className="hello">
        <div>
          <span className="muted">{fmtDate(sum.today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <h1>Selamün aleyküm, {firstName(mem.full_name)}</h1>
        </div>
        <div className="row-gap hello-r">
          <ModeBtn />
          <MesajBtn />
          <LookBtn />
        </div>
      </header>

      <ModeHint />
      <OnboardCard />
      <VakitStrip />
      {(!online || queued > 0) && <div className="chip-note">{!online ? 'Çevrimdışısın · ' : ''}{queued > 0 ? `${queued} kayıt bağlantı gelince gönderilecek` : 'kayıtların bağlantı gelince gönderilecek'}</div>}

      {!takip ? <KutuphaneKart kidx={kidx} /> : <>
      {mem.hedef_belirlendi !== true && <HedefKart />}
      <section className="hero mihrab hedef" aria-label={`Bugünkü hedefin: ${t} sayfanın ${today} sayfası okundu`}>
        <span className="hero-k">Bugünkü hedefin</span>
        <div className="hd-ust">
          <Ring value={today} max={t} light size={84} stroke={5} label={fmtNum(today)} sub={`/ ${t}`} />
          <p className="hero-msg">{left === 0 ? cheerOnce('hedef', sum.today) : <><b>Bugün {left} sayfa kaldı.</b> Beraber yürüyoruz.</>}</p>
        </div>
        {left > 0 && (
          <button className="btn btn-gold hd-tam" disabled={busy} onClick={() => quick(left)}>
            <LuCheck size={18} /> Bugünkü hedefimi okudum <small>+{left}</small>
          </button>
        )}
        <form className="hd-giris" onSubmit={(e) => { e.preventDefault(); const n = parseInt(adet, 10); if (n >= 1 && n <= 1000) { (document.activeElement as HTMLElement)?.blur(); quick(n); } else toast({ text: '1 ile 1000 arasında bir sayfa sayısı yaz.' }); }}>
          <label className="sr" htmlFor="hd-adet">Kaç sayfa okudun?</label>
          <input id="hd-adet" className="hd-inp" inputMode="numeric" pattern="[0-9]*" maxLength={4} enterKeyHint="done" autoComplete="off"
            placeholder={left === 0 ? 'Fazladan okuduğun sayfa' : 'Kaç sayfa okudun?'} value={adet} onChange={(e) => setAdet(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          <button className="hd-ekle" type="submit" disabled={busy || !adet}><LuPlus size={16} /> Ekle</button>
        </form>
        <SonGunler gunler={sum.son_gunler} koyu />
        <button className="hero-link" onClick={() => go(readHref || (sum.current?.book_id ? `/kulliyat/${sum.current.book_id}` : '/oku'))}>
          <LuBookOpen size={14} /><span>{cur ? `${readHref ? 'Kaldığın yerden oku' : 'Kaldığın yer'}: ${cur}` : 'Kütüphaneyi aç, okumaya başla'}</span><LuChevronRight size={14} />
        </button>
      </section>

      <BahceCard todayPages={today} target={t} weekPages={wk} />
      </>}

      {sum.quote && (
        <section className="quote">
          <Orn label="Günün Nuru" />
          <p>“{sum.quote.text}”</p>
          <small>{sum.quote.source}</small>
        </section>
      )}

      {takip && <div className="grid2">
        <section className="card tile">
          <span className="muted">Bu hafta</span>
          <b className="tile-num">{fmtNum(wk)} <small>/ {fmtNum(wkTarget)}</small></b>
          <span className={onPace ? 'ok-t' : 'warn-t'}>{onPace ? 'Tempondasın' : `Pazar'a ${fmtNum(Math.max(0, wkTarget - wk))} sayfa`}</span>
          <Bars values={sum.week} target={t} todayIdx={ti} height={34} />
        </section>
        <section className="card tile">
          <span className="muted">Devamlılık</span>
          <b className="tile-num"><Star size={18} /> {sum.streak} <small>gün</small></b>
          <span className="muted small">En uzun {sum.longest} gün</span>
        </section>
      </div>}

      {mem.duty_manager && sum.duty_pending > 0 && (
        <button className="band gold" onClick={() => go('/vazife')}><span>Vazife değişim isteği</span><b className="count">{sum.duty_pending}</b><LuChevronRight size={16} /></button>
      )}
      {sum.next_duty?.ask_reading && !sum.next_duty.reported && (
        <button className="card row-card" onClick={() => go('/vazife')}>
          <span className="row-ic gold"><LuBookOpen size={18} /></span>
          <span className="row-t"><span className="muted small">{sum.next_duty.duty} · {whenText(sum.next_duty.date, sum.today)}</span><b>Okuyacağın bölümü bildir</b></span>
          <LuChevronRight size={18} />
        </button>
      )}
      <ThisWeek />

      {takip && <button className="band" onClick={() => go('/dershane')}>
        <LuUsers size={16} />
        <span>{d.scope === 'group' ? d.name : 'Dershanemiz'} bu hafta birlikte <b>{fmtNum(d.pages)}</b> sayfa okudu</span>
        <LuChevronRight size={16} />
      </button>}
    </div>
  );
}
// Okuma takibinde olmayan kardeşin ana sayfası: hedef yok, kütüphaneye ve kaldığı yere davet
function KutuphaneKart({ kidx }: { kidx: any }) {
  const l = store.get('nt_oku_last') as { b: number; s: number } | null;
  const lb = l && kidx ? kidx.books[l.b - 1] : null, ls = lb?.sections?.[l!.s - 1];
  return (
    <section className="hero mihrab hedef kk">
      <span className="hero-k">Risâle-i Nûr Kütüphanesi</span>
      <p className="hero-msg kk-msg"><b>Bir sayfa da olsa, nûrla buluş.</b>{ls ? 'Kaldığın yer seni bekliyor;' : 'Külliyat bir dokunuş uzağında;'} her açtığın sayfa kalbine açılan bir penceredir.</p>
      <button className="btn btn-gold hd-tam" onClick={() => go(ls ? `/oku/${l!.b}/${l!.s}` : '/kulliyat')}>
        {ls ? <><LuBookOpen size={18} /> Kaldığın yerden oku</> : <><LuLibraryBig size={18} /> Kütüphaneyi aç</>}
      </button>
      <button className="hero-link" onClick={() => go('/kulliyat')}>
        <LuLibraryBig size={14} /><span>{ls ? `${lb.name} · ${ls.title}` : 'Sözler, Mektubat, Lem’alar, Şuâlar ve diğerleri'}</span><LuChevronRight size={14} />
      </button>
    </section>
  );
}
const cheerOnce = (k: string, day: string) => { const key = `nt_cheer_${k}_${day}`; let v = store.get(key); if (!v) { v = cheer(k); store.set(key, v); } return v; };

// ---------- Son günlerin hedefi (9 Aralık gece, grup yöneticisi istedi; asama30) ----------
// Her gün bir satır: gün · okunan/o günkü hedef · eksikse tek dokunuşla "Okudum +kalan" · "+" ile satırın içinde
// "kaç sayfa?" kutusu açılır (fazladan ya da farklı sayı). Ana sayfada dünden geriye en çok 3 gün; Okuma ekle penceresinde
// en üstte Bugün de var (pencerenin eski Sayfa / Ne zaman alanları kalktı). Hepsi tamamsa tek satır, dokununca açılır.
const GUN_KISA = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
type SonGun = { d: string; sayfa: number; hedef: number };
export function SonGunler({ gunler, koyu, bugunDahil, ek, onDone }: { gunler?: SonGun[]; koyu?: boolean; bugunDahil?: boolean; ek?: { book_id?: string | null; section_id?: string | null }; onDone?: () => void }) {
  const { mem, uid, refresh } = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [yaz, setYaz] = useState('');
  const [adet, setAdet] = useState('');
  const [acik, setAcik] = useState(false);
  const liste = (gunler || []).filter((g) => g.hedef > 0);
  if (!liste.length) return null;
  const bugun = trToday(0);
  const geri = (d: string) => Math.round((Date.parse(bugun + 'T12:00:00Z') - Date.parse(d + 'T12:00:00Z')) / 864e5);
  const ad = (d: string) => { const g = geri(d); return g === 0 ? 'Bugün' : g === 1 ? 'Dün' : GUN_KISA[new Date(d + 'T12:00:00Z').getUTCDay()]; };
  const tarih = (d: string) => `${Number(d.slice(8, 10))} ${AY_KISA[Number(d.slice(5, 7)) - 1]}`;
  const kaydet = async (g: SonGun, n: number) => {
    if (busy || !(n >= 1 && n <= 1000)) { if (!busy) toast({ text: '1 ile 1000 arasında bir sayfa sayısı yaz.' }); return; }
    setBusy(g.d);
    const row: ReadingRow = { id: uuid(), vakif_id: mem.vakif_id, user_id: uid, read_on: g.d, pages: n, kind: 'okudum', content: 'risale', book_id: ek?.book_id || null, section_id: ek?.section_id || null };
    try {
      const how = await db.addReading(row);
      if (row.book_id) db.setCurrent(uid, row.book_id, row.section_id).catch(() => {});
      bumpCache(row); refresh(); setYaz(''); setAdet(''); onDone?.();
      const tamam = g.sayfa < g.hedef && g.sayfa + n >= g.hedef;
      const gun = geri(g.d) === 0 ? 'Bugün' : fmtDate(g.d, { weekday: 'long', day: 'numeric', month: 'long' });
      toast({ text: `${gun}: ${n} sayfa eklendi${how === 'queued' ? ' (cihazda bekliyor)' : ''} · ${tamam ? 'o günkü hedefin tamam. ' + cheer('hedef') : cheer('okuma')}`, ms: 5000,
        action: { label: 'Geri al', run: async () => { await db.undoReading(row.id); unbumpCache(row); refresh(); } } });
    } catch (e: any) { toast({ text: e.message }); }
    setBusy('');
  };
  if (!acik && !bugunDahil && liste.every((g) => g.sayfa >= g.hedef)) return (
    <button className={'sg-tum' + (koyu ? ' koyu' : '')} onClick={() => setAcik(true)}>
      <LuCheck size={15} aria-hidden="true" /><span>Son {liste.length} günün hedefi tamam, maşallah</span><small>Fazladan ekle</small><LuPlus size={15} aria-hidden="true" />
    </button>
  );
  return (
    <div className={'sg' + (koyu ? ' koyu' : '')} role="group" aria-label="Günlerin hedefi">
      {!bugunDahil && <span className="sg-bas">Son günler</span>}
      {liste.map((g) => {
        const kalan = Math.max(0, g.hedef - g.sayfa);
        const etiket = `${ad(g.d)} ${tarih(g.d)}`;
        if (yaz === g.d) return (
          <form key={g.d} className="sg-r sg-yaz" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement)?.blur(); kaydet(g, parseInt(adet, 10)); }}>
            <span className="sg-gun"><b>{ad(g.d)}</b><small>{tarih(g.d)}</small></span>
            <input className="sg-inp" autoFocus inputMode="numeric" pattern="[0-9]*" maxLength={4} enterKeyHint="done" autoComplete="off"
              aria-label={`${etiket}: kaç sayfa okudun?`} placeholder="Kaç sayfa?" value={adet} onChange={(e) => setAdet(e.target.value.replace(/\D/g, '').slice(0, 4))} />
            <button className="sg-ok" type="submit" disabled={!!busy || !adet}><LuPlus size={15} /> Ekle</button>
            <button className="sg-ekle" type="button" aria-label="Vazgeç" onClick={() => { setYaz(''); setAdet(''); }}><LuX size={16} /></button>
          </form>
        );
        return (
          <div key={g.d} className={'sg-r' + (kalan === 0 ? ' tamam' : '')}>
            <span className="sg-gun"><b>{ad(g.d)}</b><small>{tarih(g.d)}</small></span>
            <span className="sg-dur">{kalan === 0 && <LuCheck size={13} aria-hidden="true" />}{g.sayfa}/{g.hedef}</span>
            {kalan > 0
              ? <button className="sg-ok" disabled={!!busy} onClick={() => kaydet(g, kalan)} aria-label={`${etiket}: o günkü hedefimi okudum, ${kalan} sayfa ekle`}><LuCheck size={15} /> Okudum <small>+{kalan}</small></button>
              : <span className="sg-ok-t">tamam</span>}
            <button className="sg-ekle" onClick={() => { setYaz(g.d); setAdet(''); }} aria-label={`${etiket}: kaç sayfa okuduğunu yaz`} title="Kaç sayfa okudun?"><LuPlus size={16} /></button>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Okuma ekle ----------
export function useBooks() {
  const [books, setBooks] = useState<any[]>(() => store.get('nt_cache_books') || []);
  const { bump, online } = useApp();
  useEffect(() => { if (online) db.books().then((b) => { setBooks(b); store.set('nt_cache_books', b); }).catch(() => {}); }, [bump, online]);
  return books;
}

// Risale: Bugün + son günler satırları (SonGunler); Kur'an: sayfa + Kaydet (hatimdeki cüze ya da Kur'an okumasına, yalnız bugün)
export function AddReading({ preset, onClose }: { preset: AddPreset; onClose: () => void }) {
  const { mem, uid, refresh, online } = useApp();
  const toast = useToast();
  const books = useBooks();
  const cached = store.get('nt_cache_sum');
  const [content, setContent] = useState<'risale' | 'kuran'>('risale');
  // Kitap/bölüm seçimi yok: yalnız külliyat sayfasından "Bu bölüme okuma ekle" ile gelirse yazılır
  const book = preset?.book_id || '', section = preset?.section_id || '';
  const [pages, setPages] = useState(10);
  const [busy, setBusy] = useState(false);
  const bk = book ? books.find((b) => b.id === book) : null;
  const yer = bk ? bk.name + (section ? ' · ' + ((bk.sections || []).find((x: any) => x.id === section)?.title || '') : '') : '';
  const cz = activeCuz(useHatims());
  const toCuz = cz && online;
  const gunler: SonGun[] = [
    { d: cached?.today || trToday(0), sayfa: cached?.today_pages ?? 0, hedef: mem.daily_target || cached?.daily_target || 0 },
    ...((cached?.son_gunler || []) as SonGun[]),
  ];

  async function kuranKaydet() {
    setBusy(true);
    try {
      if (toCuz) {
        const left = CUZ - cz!.cuz.pages, add = Math.min(pages, left);
        const r = await db.hatimPages(cz!.hatim.id, cz!.cuz.n, add);
        if (pages > add) await db.addReading({ id: uuid(), vakif_id: mem.vakif_id, user_id: uid, read_on: trToday(0), pages: pages - add, kind: 'okudum', content: 'kuran', book_id: null, section_id: null });
        refresh(); onClose();
        toast({ text: r >= CUZ ? `${cz!.cuz.n}. cüzün tamamlandı; Allah kabul etsin.` : `${cz!.cuz.n}. cüz: ${r}/${CUZ} sayfa. Allah kabul etsin.`, ms: 5000 });
      } else {
        const row: ReadingRow = { id: uuid(), vakif_id: mem.vakif_id, user_id: uid, read_on: trToday(0), pages, kind: 'okudum', content: 'kuran', book_id: null, section_id: null };
        const how = await db.addReading(row); refresh(); onClose();
        toast({ text: (how === 'queued' ? 'Cihaza kaydedildi · ' : '') + cheer('okuma'), ms: 5000,
          action: { label: 'Geri al', run: async () => { await db.undoReading(row.id); refresh(); } } });
      }
    } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  }

  return (
    <div className="stack">
      <Seg label="Okuma türü" items={[['risale', 'Risale-i Nur'], ['kuran', "Kur'an-ı Kerim"]]} value={content} set={setContent} />
      {content === 'risale' ? (
        <>
          {yer && <div className="okbox small"><LuBookOpen size={16} /><span><b>{yer.replace(/ · $/, '')}</b> için kaydedilir.</span></div>}
          <SonGunler gunler={gunler} bugunDahil ek={{ book_id: book || null, section_id: section || null }} onDone={onClose} />
        </>
      ) : (
        <>
          {cz ? <div className="okbox small"><span>Hatimdeki <b>{cz.cuz.n}. cüzüne</b> yazılır ({cz.cuz.pages}/{CUZ} sayfa). Günlük Risale hedefine sayılmaz.</span></div>
            : <p className="note">Kur'an okuması günlük Risale hedefine sayılmaz.</p>}
          <span className="lbl">Sayfa</span>
          <div className="pages-row">
            <Stepper value={pages} set={setPages} unit="sayfa" max={1000} />
            <div className="quick">{[5, 10, 20].map((n) => <button key={n} className="chip" onClick={() => setPages(Math.min(1000, pages + n))}>+{n}</button>)}</div>
          </div>
          <button className="btn btn-lg" disabled={busy} onClick={kuranKaydet}>Kaydet</button>
        </>
      )}
    </div>
  );
}
export function bumpCache(r: ReadingRow, sign = 1) {
  const s = store.get('nt_cache_sum'); if (!s || r.content !== 'risale') return;
  if (r.read_on >= s.week_start) { const i = dayIndex(r.read_on); s.week[i] += sign * r.pages; s.dershane.days[i] += sign * r.pages; s.dershane.pages += sign * r.pages; }
  if (r.read_on === s.today) s.today_pages += sign * r.pages;
  for (const g of s.son_gunler || []) if (g.d === r.read_on) g.sayfa += sign * r.pages;
  s.total_pages += sign * r.pages;
  store.set('nt_cache_sum', s);
}
const unbumpCache = (r: ReadingRow) => bumpCache(r, -1);

// ---------- Külliyat ----------
// Vakfın kitap ve bölüm listesi (fihrist): okuma kayıtlarına göre ilerleme; grup yöneticisi yönetim kipinde kitap ekler
export function FihristListe() {
  const { uid, isBaskan, mem, refresh, mode } = useApp();
  const books = useBooks();
  const mine = useAsync(() => db.mySectionPages(uid), [uid]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const toast = useToast();
  const touched = useMemo(() => new Set((mine.data || []).map((r: any) => r.section_id)), [mine.data]);
  const cur = store.get('nt_cache_sum')?.current?.book_id;
  return (
    <div className="page">
      <Header title="Fihrist" sub="Okuma kayıtlarına göre kitap kitap" onBack={() => back('/kulliyat')} />
      <div className="list">
        {books.map((b) => {
          const n = b.sections.length, t = b.sections.filter((s: any) => touched.has(s.id)).length;
          return (
            <button key={b.id} className="card book" onClick={() => go(`/kulliyat/${b.id}`)}>
              <span className={'book-ic' + (b.id === cur ? ' cur' : '')}><LuBookOpen size={18} /></span>
              <span className="row-t">
                <b>{b.name}</b>
                <span className="muted small">{n === 0 ? 'Bölümler henüz girilmedi' : `${n} bölüm${t ? ` · ${t} bölümde okuman var` : ''}`}{b.id === cur ? ' · okuyorsun' : ''}</span>
                {n > 0 && <Progress pct={(t / n) * 100} />}
              </span>
              <LuChevronRight size={18} />
            </button>
          );
        })}
      </div>
      {isBaskan && mode === 'yonetim' && (adding ? (
        <div className="card stack">
          <label className="lbl" htmlFor="kad">Kitap adı</label>
          <input id="kad" className="inp" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="row-gap">
            <button className="btn" onClick={async () => { if (!name.trim()) return; try { await db.addBook(mem.vakif_id, name.trim(), books.length + 1); setName(''); setAdding(false); refresh(); } catch (e: any) { toast({ text: e.message }); } }}>Ekle</button>
            <button className="btn btn-ghost" onClick={() => setAdding(false)}>Vazgeç</button>
          </div>
        </div>
      ) : <button className="btn btn-ghost wide" onClick={() => setAdding(true)}><LuPlus size={16} /> Kitap ekle</button>)}
    </div>
  );
}

export function Fihrist({ id }: { id: string }) {
  const { uid, isBaskan, mem, openAdd, refresh, mode } = useApp();
  const books = useBooks();
  const mine = useAsync(() => db.mySectionPages(uid), [uid]);
  const toast = useToast();
  const [pick, setPick] = useState<any>(null);
  const [bulk, setBulk] = useState(false);
  const [text, setText] = useState('');
  const [editPages, setEditPages] = useState<string>('');
  const [editTitle, setEditTitle] = useState('');
  const b = books.find((x) => x.id === id);
  const kidx = useKulliyat();
  const kb = b ? textFor(kidx, b.name) : null;
  const kp = pick && b ? textFor(kidx, b.name, pick.title) : null;
  const readBy = useMemo(() => { const m: Record<string, number> = {}; (mine.data || []).forEach((r: any) => { m[r.section_id] = (m[r.section_id] || 0) + r.pages; }); return m; }, [mine.data]);
  if (!b) return <Loading />;
  const admin = isBaskan && mode === 'yonetim';
  const status = (s: any) => { const p = readBy[s.id] || 0; if (!p) return 'kalan'; if (s.pages && p >= s.pages) return 'okundu'; return 'okunuyor'; };
  const done = b.sections.filter((s: any) => status(s) === 'okundu').length;

  async function addBulk() {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    const start = b.sections.length;
    const rows = lines.map((l, i) => { const [t, p] = l.split('|').map((x) => x.trim()); const n = parseInt(p || ''); return { vakif_id: mem.vakif_id, book_id: b.id, title: t, ord: start + i + 1, pages: n > 0 ? n : null }; });
    try { await db.addSections(rows); setText(''); setBulk(false); refresh(); toast({ text: `${rows.length} bölüm eklendi` }); } catch (e: any) { toast({ text: e.message }); }
  }

  return (
    <div className="page">
      <Header title={b.name} sub={b.sections.length ? `${b.sections.length} bölüm · ${done} bölümü bitirdin` : 'Fihrist henüz girilmedi'} onBack={() => back('/fihrist')}
        right={kb ? <button className="btn sm" onClick={() => go(`/oku/${kb.b}`)}><LuBookOpen size={15} /> Oku</button> : undefined} />
      {b.sections.length === 0 ? (
        <Empty title="Bölümler henüz girilmedi" text={admin ? 'Kitabın fihristini aşağıdan ekleyebilirsin. Sayfa sayılarını sonra da girebilirsin.' : 'Grup yöneticisi fihristi girince bölümler burada görünecek. Okumanı yine de bu kitaba kaydedebilirsin.'}
          action={!admin ? <button className="btn" onClick={() => openAdd({ book_id: b.id })}><LuPlus size={16} /> Bu kitaba okuma ekle</button>
            : presetFor(b.name) ? <button className="btn" onClick={async () => { try { const n = await loadPreset(b, mem.vakif_id); toast({ text: `${n} bölüm yüklendi; sayfa sayılarını bölüme dokunup girebilirsin.` }); refresh(); } catch (e: any) { toast({ text: e.message }); } }}><LuListPlus size={16} /> Hazır bölüm listesini yükle ({presetFor(b.name)!.count})</button> : undefined} />
      ) : (
        <>
          <div className="legend"><span><i className="lg okundu" /> okundu</span><span><i className="lg okunuyor" /> okunuyor</span><span><i className="lg kalan" /> kalan</span></div>
          <div className="secgrid">
            {b.sections.map((s: any, i: number) => (
              <button key={s.id} className={'sec ' + status(s)} onClick={() => { setPick(s); setEditPages(s.pages ? String(s.pages) : ''); setEditTitle(s.title); }} title={s.title}>
                <b>{i + 1}</b><span>{s.title}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {admin && (bulk ? (
        <div className="card stack">
          <label className="lbl" htmlFor="toplu">Her satıra bir bölüm. Sayfa sayısı varsa “ | ” ile ekle</label>
          <textarea id="toplu" className="inp" rows={7} placeholder={'Birinci Söz | 4\nİkinci Söz | 6'} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row-gap"><button className="btn" onClick={addBulk}>Bölümleri ekle</button><button className="btn btn-ghost" onClick={() => setBulk(false)}>Vazgeç</button></div>
        </div>
      ) : <button className="btn btn-ghost wide" onClick={() => setBulk(true)}><LuPlus size={16} /> Bölüm ekle</button>)}

      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.title || ''}>
        {pick && (
          <div className="stack">
            <p className="muted">{readBy[pick.id] ? `Bu bölümde ${readBy[pick.id]} sayfa okudun${pick.pages ? ` (bölüm ${pick.pages} sayfa)` : ''}.` : `Bu bölüme henüz okuma girmedin${pick.pages ? ` · ${pick.pages} sayfa` : ''}.`}</p>
            {kp?.s && <button className="btn btn-lg btn-gold" onClick={() => { setPick(null); go(`/oku/${kp.b}/${kp.s}`); }}><LuBookOpen size={16} /> Bu bölümü oku{(readPos()[`${kp.b}/${kp.s}`] || 0) > 0.02 ? ' (kaldığın yerden)' : ''}</button>}
            <button className={'btn' + (kp?.s ? ' btn-ghost' : ' btn-lg')} onClick={() => { setPick(null); openAdd({ book_id: b.id, section_id: pick.id }); }}><LuPlus size={16} /> Bu bölüme okuma ekle</button>
            <button className="btn btn-ghost" onClick={async () => { await db.setCurrent(uid, b.id, pick.id).catch(() => {}); setPick(null); refresh(); toast({ text: 'Kaldığın yer güncellendi' }); }}>Kaldığım yer yap</button>
            {admin && (
              <div className="card-sub stack">
                <label className="lbl" htmlFor="sbt">Bölüm adı</label>
                <input id="sbt" className="inp" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                <label className="lbl" htmlFor="sbp">Sayfa sayısı</label>
                <input id="sbp" className="inp" inputMode="numeric" value={editPages} onChange={(e) => setEditPages(e.target.value.replace(/\D/g, ''))} />
                <div className="row-gap">
                  <button className="btn" onClick={async () => { try { await db.updateSection(pick.id, { title: editTitle.trim() || pick.title, pages: editPages ? parseInt(editPages) : null }); setPick(null); refresh(); } catch (e: any) { toast({ text: e.message }); } }}><LuPencil size={15} /> Kaydet</button>
                  <button className="btn btn-danger" onClick={async () => { if (!confirm('Bölüm silinsin mi?')) return; try { await db.deleteSection(pick.id); setPick(null); refresh(); } catch (e: any) { toast({ text: e.message }); } }}><LuTrash2 size={15} /> Sil</button>
                </div>
              </div>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

// ---------- Dershanemiz ----------
export function Dershane() {
  const { sum, err } = useSummary();
  if (!sum) return <Loading error={err} />;
  const d = sum.dershane, ti = dayIndex(sum.today);
  return (
    <div className="page">
      <Header title={d.scope === 'group' ? d.name : 'Dershanemiz'} sub="Bu hafta, birlikte" onBack={() => go('/program')} />
      <section className="card center stack">
        <Ring value={d.pages} max={d.target} size={168} stroke={14} label={fmtNum(d.pages)} sub={`/ ${fmtNum(d.target)} sayfa`} />
        <p><b>{d.contributors}</b> kardeşimiz bu hafta katkı verdi{d.members ? ` (${d.members} kişiyiz)` : ''}.</p>
      </section>
      <section className="card stack">
        <span className="muted">Günlük toplam ve günlük ortak hedef</span>
        <Bars values={d.days} target={d.daily_target} labels={DAYS} todayIdx={ti} height={90} />
      </section>
      <div className="infobox">Şirket-i maneviye sırrıyla her kardeşin okuduğu hepimizin defterine yazılır. Burada kimsenin adı ya da sırası görünmez.</div>
    </div>
  );
}

// ---------- Gelen kutusu ----------
const sohbetDurtLazy = () => window.dispatchEvent(new Event('nt-sohbet'));
export function Inbox() {
  const { uid, refresh } = useApp();
  const q = useAsync(() => db.inbox(), []);
  const items: any[] = q.data || [];
  const unread = items.filter((i) => !i.read).length;
  return (
    <div className="page">
      <Header title="Mesajlar" onBack={() => go('/')} right={unread > 0 ? <button className="link" onClick={async () => { await db.markRead(uid); q.reload(); refresh(); sohbetDurtLazy(); }}>Tümü okundu</button> : undefined} />
      <MesajSekme on="gelen" />
      {q.loading && !q.data ? <Loading error={q.error} retry={q.reload} /> : items.length === 0 ? <Empty title="Gelen kutun boş" text="Duyurular, onaylar ve tebrikler burada görünür." /> : (
        <div className="list">
          {items.map((i) => (
            <div key={i.id} className={'card msg' + (i.read ? '' : ' unread') + (i.kind === 'duyuru_onemli' ? ' imp' : '')}
              onClick={async () => { if (!i.read) { await db.markRead(uid, i.id).catch(() => {}); q.reload(); refresh(); sohbetDurtLazy(); } if (i.link) go(i.link); else if (i.kind === 'vazife') go('/vazife'); }}>
              <div className="row-between"><b>{i.title}</b><span className="muted small">{fmtDate(i.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>
              {i.body && <p>{i.body}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Profil ----------
const TEMA: Record<string, string> = { light: 'Açık', dark: 'Koyu', system: 'Telefona göre' };
export function Profile() {
  const { mem, uid, reloadMem, isBaskan, isLead, queued, syncNow, online } = useApp();
  const sum = store.get('nt_cache_sum');
  const toast = useToast();
  const [name, setName] = useState(mem.full_name);
  const [tel, setTel] = useState(telGoster(mem.phone || ''));
  const kisiDegisti = adDuzelt(name) !== mem.full_name || telDuzelt(tel) !== (mem.phone || '');
  const kisiKaydet = async (): Promise<boolean> => {
    if (!adTamam(name)) { toast({ text: 'Adını ve soyadını birlikte yaz.' }); return false; }
    if (!telGecerli(tel)) { toast({ text: 'Telefonunu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).' }); return false; }
    try { await db.updateProfile(uid, { full_name: adDuzelt(name), phone: telDuzelt(tel) }); setName(adDuzelt(name)); setTel(telGoster(tel)); await reloadMem(); toast({ text: 'Kaydedildi' }); return true; }
    catch (e: any) { toast({ text: e.message }); return false; }
  };
  const [sh, setSh] = useState<null | 'kisi' | 'gorunum'>(null);
  const look = useLook();
  const ins = useInstall();
  const [guide, setGuide] = useState(false);
  return (
    <div className="page">
      <Header title="Profil" />
      <section className="card stack">
        <div className="row-between">
          <div><b className="big">{mem.full_name}</b><div className="muted small">{mem.vakif_name}{mem.group_name ? ' · ' + mem.group_name : ''}</div></div>
          <div className="row-gap wrap end">
            <span className="pill">{isBaskan ? 'Grup yöneticisi' : isLead ? 'Grup rehberi' : 'Talebe'}</span>
            {mem.duty_manager && !isBaskan && <span className="pill gold">Vazife sorumlusu</span>}
            {mem.etkinlik_sorumlusu && !isBaskan && <span className="pill gold">Etkinlik sorumlusu</span>}
          </div>
        </div>
        {sum && mem.okuma_takibi !== false && <div className="stats3"><div><b>{fmtNum(sum.total_pages)}</b><span>toplam sayfa</span></div><div><b>{sum.longest}</b><span>en uzun seri</span></div><div><b>{sum.streak}</b><span>şu anki seri</span></div></div>}
      </section>
      {mem.okuma_takibi === false && <p className="note">Okuma takibin kapalı: okumaların raporda görünmez, okuma hatırlatması gelmez. Açılmasını istersen grup yöneticine söyleyebilirsin.</p>}
      <div className="list">
        {mem.okuma_takibi !== false ? <>
        <button className="card row-card" onClick={() => go('/hedef')}><span className="row-ic"><LuTarget size={18} /></span><span className="row-t"><b>Okuma hedefim</b><span className="muted small">Günde {mem.daily_target} sayfa · haftada {mem.daily_target * 7}</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/bahce')}><span className="row-ic"><Star size={18} /></span><span className="row-t"><b>Nur Bahçesi</b><span className="muted small">Hayat ağacın ve vakfın bahçesi</span></span><LuChevronRight size={18} /></button>
        </> : <button className="card row-card" onClick={() => go('/kulliyat')}><span className="row-ic"><LuLibraryBig size={18} /></span><span className="row-t"><b>Kütüphane</b><span className="muted small">Risâle-i Nûr Külliyatı, işaretlerin, kaldığın yer</span></span><LuChevronRight size={18} /></button>}
        <button className="card row-card" onClick={() => go('/sohbet')}><span className="row-ic"><LuInbox size={18} /></span><span className="row-t"><b>Mesajlar ve bildirimler</b><span className="muted small">Grup sohbeti, özel mesaj, duyurular</span></span><LuChevronRight size={18} /></button>
        {(mem.has_duties || mem.duty_manager) && <button className="card row-card" onClick={() => go('/vazife')}><span className="row-ic"><LuHandHeart size={18} /></span><span className="row-t"><b>Vazifelerim</b><span className="muted small">Vazife takvimi{mem.duty_manager ? ' · sorumlu olduğun vazifeler' : ''}</span></span><LuChevronRight size={18} /></button>}
        {mem.etkinlik_sorumlusu && !isBaskan && <button className="card row-card" onClick={() => go('/etkinlik')}><span className="row-ic gold"><LuTent size={18} /></span><span className="row-t"><b>Etkinlik ve kamplar</b><span className="muted small">Etkinlik sorumlususun · aç, düzenle, kayıtları yönet</span></span><LuChevronRight size={18} /></button>}
        <button className="card row-card" onClick={() => go('/vakit')}><span className="row-ic"><LuMoonStar size={18} /></span><span className="row-t"><b>Namaz vakitleri</b><span className="muted small">Kıble, imsakiye, dinî günler, vakit bildirimi</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/oneri')}><span className="row-ic gold"><LuLightbulb size={18} /></span><span className="row-t"><b>Öneri ve görüş</b><span className="muted small">Uygulamayı birlikte güzelleştirelim</span></span><LuChevronRight size={18} /></button>
        {!ins.installed && <button className="card row-card" onClick={() => setGuide(true)}><span className="row-ic"><LuSmartphone size={18} /></span><span className="row-t"><b>Uygulamayı telefona kur</b><span className="muted small">Simgeden tek dokunuşla aç</span></span><LuChevronRight size={18} /></button>}
      </div>
      <h2 className="h2">Ayarlar</h2>
      <div className="list">
        <button className="card row-card" onClick={() => setSh('kisi')}><span className="row-ic"><LuUserPen size={18} /></span><span className="row-t"><b>Ad ve telefon</b><span className="muted small">{mem.full_name}{mem.phone ? ' · ' + telGoster(mem.phone) : ''}</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => setSh('gorunum')}><span className="row-ic"><LuPalette size={18} /></span><span className="row-t"><b>Görünüm</b><span className="muted small">{TEMA[look.theme] || 'Telefona göre'} · {(FONTS.find((f) => f[0] === look.font) || FONTS[1])[1]} yazı</span></span><LuChevronRight size={18} /></button>
      </div>
      <NotifySettings />
      {queued > 0 && (
        <section className="card stack">
          <div className="row-between"><span>{queued} kayıt eşitlenmeyi bekliyor</span>
            <button className="btn btn-ghost" disabled={!online} onClick={syncNow}><LuRefreshCw size={15} /> Eşitle</button></div>
          <span className="muted small">{online ? 'İnternet varken kendiliğinden gönderilir.' : 'İnternet gelince kendiliğinden gönderilir.'}</span>
        </section>
      )}
      <AccountData />
      <button className="btn btn-ghost wide" onClick={() => auth.signOut()}><LuLogOut size={16} /> Çıkış yap</button>
      <p className="note center"><a href="gizlilik.html" target="_blank" rel="noreferrer">Gizlilik ve verilerin</a></p>
      <Sheet open={guide} onClose={() => setGuide(false)} title="Telefona kur"><InstallGuide done={() => setGuide(false)} /></Sheet>
      <Sheet open={sh === 'kisi'} onClose={() => setSh(null)} title="Ad ve telefon">
        <div className="stack">
          <label className="lbl" htmlFor="pad">Adın ve soyadın</label>
          <input id="pad" className="inp" autoComplete="name" autoCapitalize="words" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && setName(adDuzelt(name))} />
          <label className="lbl" htmlFor="ptel">Telefonun</label>
          <input id="ptel" className="inp" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="0555 123 45 67" value={tel} onChange={(e) => setTel(e.target.value)} onBlur={() => telGecerli(tel) && setTel(telGoster(tel))} />
          {tel.trim() && !telGecerli(tel) && <span className="warn-t small">0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).</span>}
          <button className="btn btn-lg" disabled={!kisiDegisti} onClick={async () => { if (await kisiKaydet()) setSh(null); }}>Kaydet</button>
        </div>
      </Sheet>
      <Sheet open={sh === 'gorunum'} onClose={() => setSh(null)} title="Görünüm">
        <div className="stack">
          <span className="lbl">Tema</span>
          <Seg label="Tema" items={[['light', 'Açık'], ['dark', 'Koyu'], ['system', 'Telefona göre']]} value={look.theme} set={(v) => setLook({ theme: v })} />
          <span className="lbl">Yazı boyutu</span>
          <Seg label="Yazı boyutu" items={FONTS} value={look.font} set={(v) => setLook({ font: v })} />
          <span className="muted small">Koyu/açık modu her ekranın sağ üstündeki ay/güneş düğmesiyle de değiştirebilirsin. Okuma ekranının yazı boyutu ayrıdır (okurken Görünüm).</span>
        </div>
      </Sheet>
    </div>
  );
}
// ---------- Hedef ----------
export function Target() {
  const { mem, uid } = useApp();
  const toast = useToast();
  const p = useAsync(() => db.myPendingTarget(uid), [uid]);
  const [t, setT] = useState(mem.daily_target);
  const [reason, setReason] = useState('');
  const [weeks, setWeeks] = useState<'1' | '2' | '4' | '0'>('0');
  const pending = p.data?.[0];
  return (
    <div className="page">
      <Header title="Okuma hedefim" onBack={() => go('/profil')} />
      <section className="card center stack">
        <span className="muted">Günlük hedefin</span>
        <b className="hero-num dark">{mem.daily_target} <small>sayfa</small></b>
        <span className="muted">Haftada {mem.daily_target * 7} sayfa · grup yöneticisi belirledi</span>
      </section>
      {pending ? (
        <div className="okbox"><LuTarget size={16} /><span>Önerin grup yöneticisinde: günde {pending.payload.from} → <b>{pending.payload.to}</b> sayfa{pending.payload.weeks ? ` · ${pending.payload.weeks} hafta` : ''}.</span></div>
      ) : (
        <section className="card stack">
          <h2 className="h2">Grup yöneticisine değişiklik öner</h2>
          <Stepper value={t} set={setT} unit="sayfa/gün" />
          <span className="lbl">Ne kadar süre</span>
          <Seg label="Süre" items={[['1', '1 hafta'], ['2', '2 hafta'], ['4', '4 hafta'], ['0', 'Süresiz']]} value={weeks} set={setWeeks} />
          <label className="lbl" htmlFor="ger">Gerekçe (isteğe bağlı)</label>
          <input id="ger" className="inp" placeholder="Örnek: sınav dönemi" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className="btn btn-lg" disabled={t === mem.daily_target} onClick={async () => { try { await db.requestTarget(t, reason, weeks === '0' ? null : Number(weeks)); p.reload(); toast({ text: 'Önerin grup yöneticisine iletildi' }); } catch (e: any) { toast({ text: e.message }); } }}>Öneriyi gönder</button>
        </section>
      )}
    </div>
  );
}
