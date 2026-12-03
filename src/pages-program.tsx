// Program: dersler (medrese, sohbet), ev dersi ve vazifeler tek akışta.
// Dersleri grup yöneticisi tanımlar; ders sorumlusu tarihe özel değişiklik ve ders sonu kaydını girer.
import { useEffect, useMemo, useState } from 'react';
import { LuChevronRight, LuUsers, LuHandHeart, LuNavigation, LuCopy, LuMapPin, LuClock, LuBookOpen, LuCheck, LuX, LuPlus, LuPencil, LuTrash2,
  LuCalendarX, LuSettings2, LuListChecks, LuLocateFixed, LuHouse, LuGraduationCap, LuMessageCircle, LuSparkles, LuBellRing } from 'react-icons/lu';
import { db, fmtDate, fmtNum, navLink, mapShareLink, DAYS, Place } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Stepper, Seg, Progress, useAsync, Loading, Empty, useToast, go, back, Star } from './ui';
import { longDate, whenText, addDays, PersonPicker } from './pages-vazife';
import { Timeline, ProgramEditor, programOk, cleanProgram } from './pages-ev';
import { useSummary, useBooks } from './pages-talebe';
import { HatimRow } from './pages-hatim';
import { Yorumlar } from './pages-sohbet';
import { useHatims, GUN, isoDow, useKulliyat, textFor, useHesapsiz } from './core';
import { diniGunler, dayKey } from './vakit';
import { useEvents, EventsCard } from './pages-etkinlik';

type Item = { t: string; m: number; k?: string };
const KIND_C: Record<string, string> = { medrese: 'var(--green)', sohbet: 'var(--blue)', diger: 'var(--gold-t2)' };
const FREQ: Record<string, string> = { hafta: 'Her hafta', iki: 'İki haftada bir', ay: 'Ayın ilk haftası' };
const dayList = (days: number[]) => {
  const n = [...days].sort().map((d) => GUN[d - 1]);
  return n.length <= 1 ? n.join('') : n.slice(0, -1).join(', ') + ' ve ' + n[n.length - 1];
};
const dayHead = (iso: string, today: string) => {
  const f = fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });
  return iso === today ? 'Bugün · ' + f : iso === addDays(today, 1) ? 'Yarın · ' + f : f;
};

// ---------- Önümüzdeki günler (3 Aralık sabah, grup yöneticisi "daha kompakt ve nizami" istedi) ----------
// Haftalara bölünmüş tek kart; her gün solda tarih rozeti, sağda o günün satırları (saat · ad · alt bilgi · durum).
// Gün içinde gün boyu/gün içi olanlar önce, sonra saat sırası. Kandil ve dinî günler o günün üstünde altın satır.
const AY_K = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA'];
const GUN_K3 = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const isoGun = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
const haftaBasi = (iso: string) => addDays(iso, -((isoGun(iso) + 6) % 7));
const saatMi = (t?: string) => !!t && /^\d{1,2}:\d{2}$/.test(t);
// "Ev dersi · MEZUNLAR GRUBU (Perşembe)" → "Ev dersi · MEZUNLAR GRUBU" (gün zaten rozette)
const kisaBaslik = (t: string) => (/^Ev dersi · /.test(t) ? t.replace(/\s*\([^)]*\)\s*$/, '') : t);

function useDiniGunler(from: string, to: string) {
  return useMemo(() => {
    const m = new Map<string, string[]>();
    if (!from || !to) return m;
    const y0 = Number(from.slice(0, 4)), y1 = Number(to.slice(0, 4));
    for (let y = y0; y <= y1; y++) for (const g of diniGunler(y)) {
      const k = dayKey(g.start), e = g.end ? dayKey(g.end) : k;
      for (let d = k; d <= e; d = addDays(d, 1)) if (d >= from && d <= to) m.set(d, [...(m.get(d) || []), g.name]);
    }
    return m;
  }, [from, to]);
}

function AjandaSatir({ it }: { it: any }) {
  return (
    <button className={'ag-o' + (it.cancelled ? ' off' : '')} onClick={() => go(it.href)}>
      <span className={'ag-saat' + (saatMi(it.time) ? '' : ' yazi')}>{it.time}</span>
      <span className="ag-t"><b>{kisaBaslik(it.title)}</b>{it.sub && <span>{it.sub}</span>}</span>
      {it.tag ? <span className={'tag ' + (it.tone || 'none')}>{it.tag}</span> : <LuChevronRight size={15} aria-hidden="true" />}
    </button>
  );
}

function Ajanda({ items, today, gunSay }: { items: any[]; today: string; gunSay: number }) {
  const son = items.reduce((a, x) => (x.date > a ? x.date : a), addDays(today, Math.max(6, gunSay - 1)));
  const dini = useDiniGunler(today, son);
  const haftalar = useMemo(() => {
    const gunler = new Map<string, any[]>();
    for (const it of items) { if (!gunler.has(it.date)) gunler.set(it.date, []); gunler.get(it.date)!.push(it); }
    for (const d of dini.keys()) if (!gunler.has(d)) gunler.set(d, []);
    const sira = (x: any) => (saatMi(x.time) ? x.time.padStart(5, '0') : '00:00');
    const liste = [...gunler.entries()].sort((a, b) => a[0].localeCompare(b[0]))
      .map(([d, l]) => [d, [...l].sort((a, b) => sira(a).localeCompare(sira(b)))] as [string, any[]]);
    const bu = haftaBasi(today), gelecek = addDays(bu, 7);
    const h = new Map<string, [string, any[]][]>();
    for (const g of liste) { const k = g[0] < gelecek ? 'Bu hafta' : g[0] < addDays(gelecek, 7) ? 'Gelecek hafta' : 'Daha ileride'; if (!h.has(k)) h.set(k, []); h.get(k)!.push(g); }
    return [...h.entries()];
  }, [items, dini, today]);
  return (
    <div className="stack-s">
      {haftalar.map(([ad, gunler]) => (
        <section key={ad} className="stack-s" aria-label={ad}>
          <h3 className="day-g">{ad}</h3>
          <div className="card ag-kart">
            {gunler.map(([d, l]) => {
              const bugun = d === today, yarin = d === addDays(today, 1);
              const dg = dini.get(d);
              return (
                <div key={d} className={'ag-gun' + (bugun ? ' bugun' : '')}>
                  <div className="ag-tarih" aria-label={fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}>
                    <span className="ag-rozet"><b>{Number(d.slice(8, 10))}</b><small>{AY_K[Number(d.slice(5, 7)) - 1]}</small></span>
                    <span className="ag-gk">{bugun ? 'Bugün' : yarin ? 'Yarın' : GUN_K3[isoGun(d)]}</span>
                  </div>
                  <div className="ag-olaylar">
                    {dg && <span className="ag-dini"><Star size={11} /> {dg.join(' · ')}</span>}
                    {l.map((it, i) => <AjandaSatir key={i} it={it} />)}
                    {!l.length && !dg && <span className="muted small ag-bos">Program yok</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------- Program (talebe) ----------
export function Program() {
  const { mem, bump, isBaskan } = useApp();
  const { sum } = useSummary();
  const q = useAsync(() => db.programFeed(21), [bump]);
  const f = q.data;
  const d = sum?.dershane;
  const pending = f?.counts?.duties_pending || 0;
  const showDuty = mem.has_duties || mem.duty_manager;
  const hatims = useHatims();
  const ev = useEvents();
  return (
    <div className="page">
      <Header title="Program" sub={mem.group_name || mem.vakif_name}
        right={isBaskan ? <button className="icon-btn" aria-label="Programı yönet" onClick={() => go('/y/program')}><LuSettings2 size={18} /></button> : undefined} />
      <div className="card fi-list pg-ust">
        <button className="fi" onClick={() => go('/dershane')}>
          <span className="row-ic"><LuUsers size={16} /></span>
          <span className="row-t"><b>Dershanemiz</b><span className="muted small">{d ? `Bu hafta ${fmtNum(d.pages)} / ${fmtNum(d.target)} sayfa` : 'Bu hafta birlikte'}</span>
            {d && <Progress pct={(d.pages / Math.max(1, d.target)) * 100} />}</span>
          <LuChevronRight size={16} />
        </button>
        {showDuty && (
          <button className="fi" onClick={() => go('/vazife')}>
            <span className="row-ic gold"><LuHandHeart size={16} /></span>
            <span className="row-t"><b>Vazifelerim</b><span className={pending ? 'warn-t small' : 'muted small'}>{pending ? `${pending} bekleyen` : 'Takvim ve sıra'}</span></span>
            <LuChevronRight size={16} />
          </button>
        )}
        <EventsCard o={ev.data} satir />
        {hatims.slice(0, 2).map((h: any) => <HatimRow key={h.id} h={h} ikon />)}
      </div>
      <h2 className="h2">Önümüzdeki günler</h2>
      {!f ? <Loading error={q.error} retry={q.reload} /> : f.items.length === 0 ? (
        <Empty title="Önümüzdeki günlerde program yok" text={isBaskan ? 'Medrese dersini ve sohbetleri Program yönetiminden ekleyebilirsin.' : 'Ders ve vazifeler belirlendiğinde burada görünür.'}
          action={isBaskan ? <button className="btn" onClick={() => go('/y/program/yeni')}><LuPlus size={15} /> Ders ekle</button> : undefined} />
      ) : <Ajanda items={f.items} today={f.today} gunSay={21} />}
      <div className="infobox"><span>“Allah’ın rahmeti cemaat ile beraberdir.” <small>(Hadis-i şerif)</small></span></div>
    </div>
  );
}

// ---------- Ortak parçalar ----------
// Vakfın kitabı/bölümü uygulamadaki metne eşlenirse okuma ekranının adresi (yoksa null)
export function useOkuHref(bookId?: string | null, sectionId?: string | null): string | null {
  const books = useBooks(), idx = useKulliyat();
  const b = bookId ? books.find((x: any) => x.id === bookId) : null;
  if (!b) return null;
  const sec = sectionId ? b.sections.find((x: any) => x.id === sectionId) : null;
  const t = textFor(idx, b.name, sec?.title);
  return t ? (t.s ? `/oku/${t.b}/${t.s}` : `/oku/${t.b}`) : null;
}

export function ReadingCard({ label, text, next, bookId, sectionId }: { label: string; text: string; next?: string | null; bookId?: string | null; sectionId?: string | null }) {
  const href = useOkuHref(bookId, sectionId);
  return (
    <button className="card row-card" onClick={() => go(href || (bookId ? `/kulliyat/${bookId}` : '/kulliyat'))}>
      <span className="row-ic gold"><LuBookOpen size={18} /></span>
      <span className="row-t"><span className="muted small">{label}</span><b>{text}</b>{next && <span className="ok-t">Bölüm bitti · sıradaki: {next}</span>}{href && <span className="rc-oku">Metni aç, derse hazırlan</span>}</span>
      <LuChevronRight size={18} />
    </button>
  );
}

// Akış satırının altında: bu derste okunacak yer; metin varsa okuma ekranına açar
function OkuLink({ text, bookId, sectionId }: { text: string; bookId?: string | null; sectionId?: string | null }) {
  const href = useOkuHref(bookId, sectionId);
  return <button className="tl-oku" onClick={() => go(href || (bookId ? `/kulliyat/${bookId}` : '/kulliyat'))}><LuBookOpen size={14} /><span>{text}</span>{href && <LuChevronRight size={14} />}</button>;
}

export function PlaceCard({ p, title = 'Nerede?' }: { p: Place; title?: string }) {
  const toast = useToast();
  return (
    <section className="card stack">
      <h2 className="h2"><LuMapPin size={15} /> {title}</h2>
      {p.address && <p className="addr">{p.address}</p>}
      {p.detail && <p className="addr-d">{p.detail}</p>}
      <div className="grid2 duo">
        <a className="btn" href={navLink(p)} target="_blank" rel="noreferrer"><LuNavigation size={15} /> Yol tarifi</a>
        <button className="btn btn-ghost" onClick={async () => { const t = [p.address, p.detail].filter(Boolean).join(' · ') || mapShareLink(p); try { await navigator.clipboard.writeText(t); toast({ text: 'Adres kopyalandı' }); } catch { toast({ text: t }); } }}><LuCopy size={15} /> Kopyala</button>
      </div>
    </section>
  );
}

// Ders sonu kaydı (ders ya da ev dersi)
export function LogForm({ target, when, members, preset, log, reading, done }: {
  target: { lesson_id?: string; date?: string; slot_id?: string }; when: string; members: any[]; preset: string[]; log: any; reading: any; done: () => void }) {
  const toast = useToast();
  const books = useBooks();
  const [book, setBook] = useState<string>(log?.book_id || reading?.book_id || '');
  const [sec, setSec] = useState<string>(log?.section_id || (log ? '' : reading?.section_id) || '');
  const [fin, setFin] = useState<'bitti' | 'yarim'>(log?.finished ? 'bitti' : 'yarim');
  const [page, setPage] = useState<string>(log?.page ? String(log.page) : '');
  const [write, setWrite] = useState<boolean>(log ? !!log.pages : true);
  const [pages, setPages] = useState<number>(log?.pages || 10);
  const [att, setAtt] = useState<string[]>(log?.attendees || preset || []);
  const [guests, setGuests] = useState<number>(log?.guests || 0);
  const [note, setNote] = useState<string>(log?.note || '');
  const [busy, setBusy] = useState(false);
  const secs = books.find((b) => b.id === book)?.sections || [];
  const secName = secs.find((s: any) => s.id === sec)?.title;
  const save = async () => {
    setBusy(true);
    try {
      const r = await db.lessonLog({ ...target, book_id: book || null, section_id: sec || null, finished: fin === 'bitti', page: fin === 'yarim' && page ? Number(page) : null,
        pages: write ? pages : null, attendees: att, guests, note: note.trim() || null });
      toast({ text: r?.logged ? `Kaydedildi. ${r.logged} kardeşin defterine “Derste” yazıldı; Allah kabul etsin.` : 'Ders kaydı tamam.' }); done();
    } catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="muted small">{when}</span>
      <span className="lbl">Nerede kaldık?</span>
      <select className="inp" aria-label="Kitap" value={book} onChange={(e) => { setBook(e.target.value); setSec(''); }}>
        <option value="">Kitap seç</option>{books.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      {secs.length > 0 && (
        <select className="inp" aria-label="Bölüm" value={sec} onChange={(e) => setSec(e.target.value)}>
          <option value="">Bölüm seç</option>{secs.map((s: any) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      )}
      <Seg label="Bölüm durumu" items={[['bitti', 'Bölüm bitti'], ['yarim', 'Yarım kaldı']]} value={fin} set={setFin} />
      {fin === 'yarim' && (<>
        <label className="lbl" htmlFor="lpage">Kaldığımız sayfa (isteğe bağlı)</label>
        <input id="lpage" className="inp" inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value.replace(/\D/g, '').slice(0, 4))} />
      </>)}
      <span className="lbl">Kimler geldi?</span>
      {preset.length > 0 && <span className="muted small">Katılacağım diyenler işaretli geldi; gelmeyeni kaldır, habersiz geleni ekle.</span>}
      <PersonPicker members={members} value={att} set={setAtt} multi />
      <span className="lbl">Misafir</span>
      <Stepper value={guests} set={setGuests} min={0} max={200} unit="kişi" />
      <label className="check"><input type="checkbox" checked={write} onChange={(e) => setWrite(e.target.checked)} /> Gelenlerin okuma defterine yaz</label>
      {write && <Stepper value={pages} set={setPages} min={1} max={300} unit="sayfa" />}
      <label className="lbl" htmlFor="lnote">Not (isteğe bağlı)</label>
      <input id="lnote" className="inp" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      {write && att.length > 0 && <div className="okbox small"><span>{att.length} kardeşin kaydına “Derste{secName ? ' · ' + secName : ''}” olarak {pages} sayfa eklenir.</span></div>}
      <button className="btn btn-lg" disabled={busy} onClick={save}><LuCheck size={16} /> Kaydı tamamla</button>
    </div>
  );
}

function LessonRsvp({ e, done }: { e: any; done: () => void }) {
  const toast = useToast();
  const mine = e.rsvp.mine;
  const [edit, setEdit] = useState(!mine);
  const [st, setSt] = useState<'geliyor' | 'gelmiyor' | ''>(mine?.status || '');
  const [g, setG] = useState<number>(mine?.guests || 0);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!st) return;
    setBusy(true);
    try { await db.lessonRsvp(e.id, e.date, st, st === 'geliyor' ? g : 0); toast({ text: st === 'geliyor' ? 'Bekleriz inşallah.' : 'Bildirdin; Allah razı olsun.' }); setEdit(false); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  if (!edit && mine) {
    return (
      <section className="card row-between">
        <span><b>{mine.status === 'geliyor' ? 'Geliyorsun' : 'Gelemeyeceğini bildirdin'}</b>{mine.status === 'geliyor' && <span className="muted small">{mine.guests ? ` · yanında ${mine.guests} misafir` : ' · tek başına'}</span>}</span>
        {!e.rsvp_closed && <button className="btn btn-ghost sm" onClick={() => setEdit(true)}>Değiştir</button>}
      </section>
    );
  }
  if (e.rsvp_closed) return <div className="infobox"><span>Katılım bildirme saati geçti. Gelebileceksen ders sorumlusuna haber ver.</span></div>;
  return (
    <section className="card stack">
      <div><h2 className="h2">Katılımın</h2>{e.rsvp_deadline && <span className="muted small">Ders günü {e.rsvp_deadline} saatine kadar değiştirebilirsin</span>}</div>
      <div className="grid2">
        <button className={'choice' + (st === 'geliyor' ? ' on' : '')} aria-pressed={st === 'geliyor'} onClick={() => setSt('geliyor')}><LuCheck size={16} /> Geliyorum</button>
        <button className={'choice' + (st === 'gelmiyor' ? ' on no' : '')} aria-pressed={st === 'gelmiyor'} onClick={() => setSt('gelmiyor')}><LuX size={16} /> Gelemiyorum</button>
      </div>
      {st === 'geliyor' && (<>
        <span className="lbl">Yanımda misafir</span>
        <Stepper value={g} set={setG} min={0} max={10} unit="kişi" />
        <span className="muted small">Nöbetçiler çayı buna göre hazırlar.</span>
      </>)}
      <button className="btn btn-lg" disabled={!st || busy} onClick={save}>Bildir</button>
    </section>
  );
}

// ---------- Namaz vakti ----------
const VAKITS: [string, string][] = [['imsak', 'İmsak'], ['gunes', 'Güneş'], ['ogle', 'Öğle'], ['ikindi', 'İkindi'], ['aksam', 'Akşam'], ['yatsi', 'Yatsı']];
const VNAME: Record<string, string> = { imsak: 'imsak', gunes: 'güneş', ogle: 'öğle', ikindi: 'ikindi', aksam: 'akşam', yatsi: 'yatsı' };
const VFROM: Record<string, string> = { imsak: 'İmsaktan', gunes: 'Güneş doğuşundan', ogle: 'Öğleden', ikindi: 'İkindiden', aksam: 'Akşamdan', yatsi: 'Yatsıdan' };
const vakitWhen = (k: string, off: number) => (off === 0 ? `${VNAME[k][0].toLocaleUpperCase('tr')}${VNAME[k].slice(1)} vaktinde` : `${VFROM[k]} ${Math.abs(off)} dk ${off > 0 ? 'sonra' : 'önce'}`);
function addCeil5(hhmm: string, d: number) {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  let t = Math.ceil((h * 60 + m + d) / 5) * 5; t = ((t % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
const cap = (s: string) => (s ? s[0].toLocaleUpperCase('tr') + s.slice(1) : s);

// ---------- Ders sayfası ----------
const simdiHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function DersSayfasi({ id, date }: { id: string; date: string }) {
  const { bump, refresh, uid } = useApp();
  const toast = useToast();
  const hs = useHesapsiz();
  const [hbusy, setHbusy] = useState(false);
  const q = useAsync(() => db.lessonEvent(id, date), [id, date, bump]);
  const [sheet, setSheet] = useState<null | 'log' | 'exc'>(null);
  const e = q.data;
  if (q.loading && !e) return <Loading />;
  if (!e) return <div className="page"><Header title="Ders" onBack={() => back('/program')} /><Empty title="Bu ders bulunamadı" text={q.error || 'Kaldırılmış olabilir.'} /></div>;
  const done = () => { setSheet(null); q.reload(); refresh(); };
  const past = e.date < e.today;
  const x = e.exception;
  const off = x?.kind === 'iptal' || !e.valid || !e.active;
  const r = e.rsvp;
  const total = r.coming + r.guests;
  const title = x?.kind === 'ozel' && x.title ? x.title : e.name;
  const sched = `${dayList(e.weekdays)}${e.freq !== 'hafta' ? ' · ' + FREQ[e.freq].toLocaleLowerCase('tr') : ''} · ${e.vakit ? e.when : e.default_start}`;
  // Ders bitti, kayıt yok: kayıt girebilen kişiye üstte hatırlat
  const bitti = !off && e.can_record && !e.log && (past || (e.date === e.today && !!e.end && simdiHM() >= e.end));
  // Katılım bildirmeyenler (yalnız yönetene; kendisi hariç)
  const bekleyen = e.can_manage && e.rsvp_on && !past && !e.rsvp_closed ? (e.members || []).filter((m: any) => m.id !== uid && !hs.has(m.id) && !(r.list || []).some((y: any) => y.id === m.id)) : [];
  const hatirlat = async () => { setHbusy(true); try { const n = await db.lessonRemindRsvp(e.id, e.date); toast({ text: n ? `${n} kardeşe hatırlatma gönderildi.` : 'Hatırlatılacak kimse kalmadı (son 6 saatte gönderildi).' }); } catch (err: any) { toast({ text: err.message }); } finally { setHbusy(false); } };
  // Okunacak yer, akıştaki Risale dersinin altında da görünsün
  const ri = (e.program || []).findIndex((it: any) => /risale/i.test(it.t)) >= 0 ? (e.program || []).findIndex((it: any) => /risale/i.test(it.t)) : (e.program || []).findIndex((it: any) => /ders|okuma|kitap/i.test(it.t));
  return (
    <div className="page">
      <Header title={title} sub={sched} onBack={() => back('/program')} />

      <section className={'hero col' + (off ? ' muted-hero' : '')}>
        <div className="row-between"><span className="small">{dayHead(e.date, e.today)}</span><span className="small">{past ? 'geçti' : e.date > addDays(e.today, 1) ? whenText(e.date, e.today) : ''}</span></div>
        {off ? <b className="hero-num ev-host">Bu tarihte ders yok</b> : <b className="hero-num">{e.start} <small>– {e.end}</small></b>}
        {off && x?.note && <span className="small">{x.note}</span>}
        {!off && e.place?.address && <span className="small">{e.place.address}</span>}
        {!off && e.rsvp_on && <span className="small">{total > 0 ? `${total} kişi geliyor${r.guests ? ` (${r.guests} misafir dahil)` : ''}` : 'Henüz katılım bildiren yok'}</span>}
      </section>

      {bitti && (
        <button className="band gold" onClick={() => setSheet('log')}>
          <LuListChecks size={20} /><span>Ders bitti · nerede kaldınız, kimler geldi?<span className="band-sub">Kaydı girince kaldığınız yer bir sonraki derste herkese görünür.</span></span><LuChevronRight size={18} />
        </button>
      )}

      {x && x.kind !== 'iptal' && (
        <div className="warnbox"><b>{x.kind === 'ozel' ? 'Bu tarihe özel program' : 'Bu tarihte değişiklik var'}</b>
          <span>{x.kind === 'degisiklik' ? [x.start && `Saat ${x.start}`, x.place_address && `Yer: ${x.place_address}`].filter(Boolean).join(' · ') || 'Akış aynı.' : 'Akış bu tarih için değişti.'}{x.note ? ' ' + x.note : ''}</span></div>
      )}

      {!off && e.place && <PlaceCard p={e.place} title={e.kind === 'medrese' ? 'Medresenin konumu' : 'Nerede?'} />}

      {!off && e.rsvp_on && e.is_member && !past && <LessonRsvp e={e} done={done} />}

      {!off && (
        <section className="card stack">
          <h2 className="h2"><LuClock size={15} /> Program akışı</h2>
          <Timeline start={e.start} items={e.program} alt={e.reading?.text && ri >= 0 ? { [ri]: <OkuLink text={e.reading.text} bookId={e.reading.book_id} sectionId={e.reading.section_id} /> } : undefined} />
        </section>
      )}

      {e.reading?.text && !off && <ReadingCard label="Derse hazırlık · kaldığımız yer" text={e.reading.text} bookId={e.reading.book_id} sectionId={e.reading.section_id} />}

      {e.duties?.length > 0 && !off && (
        <section className="card stack-s">
          <h2 className="h2"><LuHandHeart size={15} /> Bu dersin vazifeleri</h2>
          {e.duties.map((d: any, i: number) => <div key={i} className="row-between"><span>{d.duty}</span><span className="muted small">{d.names || 'henüz atanmadı'}</span></div>)}
          {e.cizelge && <button className="link left" onClick={() => go('/vazife/cizelge')}>Vazife çizelgesi <LuChevronRight size={14} /></button>}
        </section>
      )}

      {e.can_manage && !off && e.rsvp_on && (
        <section className="card stack">
          <h2 className="h2"><LuUsers size={15} /> Katılım</h2>
          <div className="stats3"><div><b>{total}</b><span>toplam kişi</span></div><div><b>{r.coming}</b><span>kardeş</span></div><div><b>{r.guests}</b><span>misafir</span></div></div>
          <span className="muted small">{r.not_coming} gelemiyor{bekleyen.length ? ` · ${bekleyen.length} kardeş henüz bildirmedi` : ''}</span>
          {r.list?.length > 0 && <div className="stack-s">{r.list.map((y: any) => (
            <div key={y.id} className="att"><span className={'dot ' + (y.status === 'geliyor' ? 'kabul' : 'no')} aria-hidden="true" /><span className="slot-n">{y.name}</span><span className="muted small">{y.status === 'geliyor' ? (y.guests ? `+${y.guests} misafir` : 'geliyor') : 'gelemiyor'}</span></div>
          ))}</div>}
          {bekleyen.length > 0 && (
            <div className="bekleyen">
              <span className="small"><b>Henüz bildirmeyenler ({bekleyen.length})</b></span>
              <span className="muted small">{bekleyen.map((m: any) => m.name).join(', ')}</span>
              <button className="btn btn-ghost" disabled={hbusy} onClick={hatirlat}><LuBellRing size={15} /> Bildirmeyenlere hatırlat</button>
            </div>
          )}
        </section>
      )}

      {e.can_record && !off && !bitti && (
        <section className="card stack">
          <h2 className="h2"><LuListChecks size={15} /> Ders sonu kaydı</h2>
          {e.log ? (<>
            <span><b>{e.log.text || 'Okunan yer girilmedi'}</b>{e.log.finished ? ' · bölüm bitti' : ''}</span>
            <span className="muted small">{e.log.attendees.length} kardeş{e.log.guests ? ` + ${e.log.guests} misafir` : ''} katıldı{e.log.pages ? ` · ${e.log.pages} sayfa “Derste” yazıldı` : ''}</span>
            <button className="btn btn-ghost" onClick={() => setSheet('log')}><LuPencil size={15} /> Kaydı düzenle</button>
          </>) : <button className="btn btn-gold" onClick={() => setSheet('log')}><LuListChecks size={16} /> Nerede kaldık, kimler geldi?</button>}
        </section>
      )}

      {e.can_manage && (
        <section className="card stack-s">
          <h2 className="h2">Ders sorumlusu</h2>
          {!past && <button className="read-line" onClick={() => setSheet('exc')}><LuCalendarX size={15} /><span><span className="muted small">Asıl program değişmez</span><b>{x ? 'Bu tarihin değişikliğini düzenle' : 'Bu tarihe özel değişiklik'}</b></span><LuChevronRight size={15} /></button>}
          {e.recent?.filter((y: any) => y.date !== e.date).length > 0 && (<>
            <span className="muted small">Önceki dersler</span>
            <div className="chips">{e.recent.filter((y: any) => y.date !== e.date).slice(0, 4).map((y: any) => (
              <button key={y.date} className="chip" onClick={() => go(`/ders/${e.id}/${y.date}`)}>{fmtDate(y.date, { day: 'numeric', month: 'short' })}{y.logged ? ' ✓' : ' · kayıt yok'}</button>
            ))}</div>
          </>)}
          {e.recorder && <span className="muted small">Ders sonu kaydını {e.recorder} girer.</span>}
        </section>
      )}

      <Yorumlar tur="ders" refId={e.id} date={e.date} />

      <Sheet open={sheet === 'log'} onClose={() => setSheet(null)} title="Ders sonu kaydı">
        {sheet === 'log' && <LogForm target={{ lesson_id: e.id, date: e.date }} when={`${longDate(e.date)} · ${e.name}`} members={e.members || []}
          preset={(r.list || []).filter((y: any) => y.status === 'geliyor').map((y: any) => y.id)} log={e.log} reading={e.reading} done={done} />}
      </Sheet>
      <Sheet open={sheet === 'exc'} onClose={() => setSheet(null)} title="Tarihe özel değişiklik">
        {sheet === 'exc' && <IstisnaForm lessons={[{ id: e.id, name: e.name, upcoming: [e.date], start: e.default_start, program: { items: e.program } }]} preset={{ lesson: e.id, date: e.date, x: e.exception ? { ...e.exception, program: e.exception.kind === 'ozel' ? { items: e.program } : null } : null }} done={done} />}
      </Sheet>
    </div>
  );
}

// ---------- Tarihe özel değişiklik ----------
function IstisnaForm({ lessons, preset, done }: { lessons: any[]; preset: { lesson?: string; date?: string; x?: any }; done: () => void }) {
  const toast = useToast();
  const [lid, setLid] = useState<string>(preset.lesson || lessons[0]?.id || '');
  const l = lessons.find((y) => y.id === lid);
  const [date, setDate] = useState<string>(preset.date || l?.upcoming?.[0] || '');
  const x = preset.x;
  const [kind, setKind] = useState<'iptal' | 'degisiklik' | 'ozel'>(x?.kind || 'iptal');
  const [note, setNote] = useState<string>(x?.note || '');
  const [start, setStart] = useState<string>(x?.start || l?.start || '20:00');
  const [addr, setAddr] = useState<string>(x?.place_address || '');
  const [title, setTitle] = useState<string>(x?.title || '');
  const [list, setList] = useState<Item[]>((x?.program?.items || l?.program?.items || [{ t: 'Program', m: 60 }]).map((y: any) => ({ t: y.t, m: Number(y.m) })));
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!preset.date) setDate(l?.upcoming?.[0] || ''); }, [lid]);
  if (!l) return <Empty title="Önce bir ders ekle" />;
  const ok = !!date && (kind !== 'ozel' || (title.trim() && programOk(start, list))) && (kind !== 'degisiklik' || /^\d{1,2}:\d{2}$/.test(start) || addr.trim());
  const save = async () => {
    setBusy(true);
    try {
      await db.lessonException(lid, date, { kind, note: note.trim() || null, start: kind === 'iptal' ? null : start, place_address: kind === 'degisiklik' ? addr.trim() || null : null,
        title: kind === 'ozel' ? title.trim() : null, program: kind === 'ozel' ? { items: cleanProgram(list) } : null });
      toast({ text: 'Kaydedildi; derse gelen kardeşlere bildirildi.' }); done();
    } catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      {lessons.length > 1 && (<>
        <label className="lbl" htmlFor="ild">Ders</label>
        <select id="ild" className="inp" value={lid} onChange={(e) => setLid(e.target.value)}>{lessons.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}</select>
      </>)}
      <label className="lbl" htmlFor="idt">Tarih</label>
      <select id="idt" className="inp" value={date} onChange={(e) => setDate(e.target.value)}>
        {(l.upcoming || []).map((d: string) => <option key={d} value={d}>{longDate(d)}</option>)}
      </select>
      <div className="stack-s" role="radiogroup" aria-label="Değişiklik türü">
        <button className={'opt' + (kind === 'iptal' ? ' on' : '')} aria-pressed={kind === 'iptal'} onClick={() => setKind('iptal')}><b>Bu tarihte ders yok</b><span className="muted small">Bayram, tatil… Bağlı nöbet ve sıra ilerlemez.</span></button>
        <button className={'opt' + (kind === 'degisiklik' ? ' on' : '')} aria-pressed={kind === 'degisiklik'} onClick={() => setKind('degisiklik')}><b>Saat veya yer değişsin</b><span className="muted small">Akış aynı kalır.</span></button>
        <button className={'opt' + (kind === 'ozel' ? ' on' : '')} aria-pressed={kind === 'ozel'} onClick={() => setKind('ozel')}><b>Özel program</b><span className="muted small">Kandil gecesi gibi; sadece bu tarihin akışı değişir.</span></button>
      </div>
      {kind === 'ozel' && (<>
        <label className="lbl" htmlFor="ittl">Özel programın adı</label>
        <input id="ittl" className="inp" maxLength={80} placeholder="Örnek: Regaib Kandili programı" value={title} onChange={(e) => setTitle(e.target.value)} />
      </>)}
      {kind !== 'iptal' && (<>
        <label className="lbl" htmlFor="ist">Başlangıç</label>
        <input id="ist" type="time" className="inp" value={start} onChange={(e) => setStart(e.target.value)} />
      </>)}
      {kind === 'degisiklik' && (<>
        <label className="lbl" htmlFor="iad">Yeni yer (değişmiyorsa boş bırak)</label>
        <input id="iad" className="inp" maxLength={200} value={addr} onChange={(e) => setAddr(e.target.value)} />
      </>)}
      {kind === 'ozel' && <ProgramEditor start={start} list={list} setList={setList} />}
      <label className="lbl" htmlFor="inote">Açıklama (isteğe bağlı)</label>
      <input id="inote" className="inp" maxLength={300} placeholder={kind === 'iptal' ? 'Örnek: Bayram tatili' : ''} value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn btn-lg" disabled={!ok || busy} onClick={save}>Kaydet ve gruplara duyur</button>
      {x && <button className="btn btn-ghost" onClick={async () => { try { await db.lessonExceptionRemove(lid, date); toast({ text: 'Asıl programa dönüldü.' }); done(); } catch (e: any) { toast({ text: e.message }); } }}>Değişikliği kaldır</button>}
    </div>
  );
}

// ---------- Program yönetimi (grup yöneticisi) ----------
const TPL: Record<string, any> = {
  medrese: { name: 'Medrese dersi', kind: 'medrese', start: '20:00', weekdays: [], rsvp: true, items: [{ t: "Kur'an-ı Kerim tilaveti", m: 15 }, { t: 'Risale-i Nur dersi', m: 45 }, { t: 'Çay ve ikram', m: 15 }, { t: 'Müzakere ve soru-cevap', m: 20 }, { t: 'Tesbihat ve dua', m: 10 }] },
  sohbet: { name: 'Sohbet', kind: 'sohbet', start: '14:00', weekdays: [7], rsvp: true, items: [{ t: 'Sohbet', m: 60 }, { t: 'Çay ve ikram', m: 15 }, { t: 'Dua', m: 5 }] },
  bos: { name: '', kind: 'diger', start: '20:00', weekdays: [], rsvp: false, items: [{ t: 'Ders', m: 45 }] },
};

export function ProgramYonetim({ open }: { open?: string }) {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.programAdmin(), [bump]);
  const hatims = useHatims();
  const ev = useEvents();
  const [sheet, setSheet] = useState<any>(open === 'yeni' ? { kind: 'tpl' } : open === 'istisna' ? { kind: 'exc' } : null);
  const o = q.data;
  if (!o) return <Loading error={q.error} retry={q.reload} />;
  const done = () => { setSheet(null); q.reload(); refresh(); };
  const lessonsByDow = (dow: number) => o.lessons.filter((l: any) => l.weekdays.includes(dow));
  const homeDow = new Set(o.home.filter((h: any) => h.next).map((h: any) => isoDow(h.next.date)));
  return (
    <div className="page">
      <Header title="Program" sub="Dersler, özel tarihler ve ev dersi" onBack={() => back('/y')}
        right={<button className="btn sm" onClick={() => setSheet({ kind: 'tpl' })}><LuPlus size={15} /> Ders ekle</button>} />

      <div className="wk-strip" aria-label="Haftalık görünüm">
        {DAYS.map((d, i) => {
          const ls = lessonsByDow(i + 1); const has = ls.length > 0 || homeDow.has(i + 1);
          return (
            <div key={d} className={'wk-d' + (has ? ' on' : '')}>
              <span>{d}</span>
              <span className="wk-dots">{ls.map((l: any) => <i key={l.id} style={{ background: KIND_C[l.kind] }} />)}{homeDow.has(i + 1) && <i style={{ background: 'var(--gold)' }} />}</span>
            </div>
          );
        })}
      </div>

      <section className="stack-s">
        <h2 className="h2">Haftalık dersler</h2>
        {o.lessons.length === 0 && o.home.length === 0 ? (
          <Empty title="Henüz ders yok" text="Medrese dersi ya da sohbet ekle; talebeler Program sekmesinde görür, katılımını bildirir." action={<button className="btn" onClick={() => setSheet({ kind: 'tpl' })}><LuPlus size={15} /> Ders ekle</button>} />
        ) : (
          <div className="card fi-list">
            {o.lessons.map((l: any) => (
              <button key={l.id} className="fi" onClick={() => setSheet({ kind: 'lesson', l })}>
                <i className="fi-bar" style={{ background: KIND_C[l.kind] }} aria-hidden="true" />
                <span className="row-t"><b>{l.name}</b><span className="muted small">{dayList(l.weekdays)}{l.freq !== 'hafta' ? ' · ' + FREQ[l.freq].toLocaleLowerCase('tr') : ''} · {l.vakit ? `${cap(l.when)} (bugün ${l.start})` : `${l.start}–${l.end}`}{l.duties.length ? ' · ' + l.duties.join(', ') + ' bağlı' : ''}</span>
                  <span className="muted small">{(l.group_ids || []).length ? o.groups.filter((g: any) => l.group_ids.includes(g.id)).map((g: any) => g.name).join(', ') : 'Tüm vakıf'}{l.recorder ? ` · kayıt: ${l.recorder}` : ''}</span></span>
                <LuPencil size={15} />
              </button>
            ))}
            {o.home.map((h: any) => (
              <button key={h.id} className="fi" onClick={() => go(h.next ? `/ev/${h.next.id}` : '/vazife')}>
                <i className="fi-bar" style={{ background: 'var(--gold)' }} aria-hidden="true" />
                <span className="row-t"><b>{h.name}</b><span className="muted small">{h.program?.start ? h.program.start + ' · ' : ''}{h.hosts ? `${h.hosts} ev sırayla` : 'ev sırası belirlenmedi'}{h.next ? ` · sıradaki ${h.next.host} (${fmtDate(h.next.date, { day: 'numeric', month: 'short' })})` : ''}</span></span>
                <LuChevronRight size={16} />
              </button>
            ))}
          </div>
        )}
        {o.home.length > 0 && <span className="muted small">Ev dersi sırası ve ev sahipleri Vazifeler bölümünden yönetilir.</span>}
      </section>

      <section className="stack-s">
        <div className="row-between"><h2 className="h2">Özel tarihler</h2>{o.lessons.length > 0 && <button className="link" onClick={() => setSheet({ kind: 'exc' })}>+ Ekle</button>}</div>
        {o.exceptions.length === 0 ? <p className="muted small">Bayram, kandil, misafir hoca gibi tek seferlik değişiklikler burada görünür.</p> : (
          <div className="card fi-list">
            {o.exceptions.map((x: any) => (
              <button key={x.lesson_id + x.date} className="fi" onClick={() => setSheet({ kind: 'exc', preset: { lesson: x.lesson_id, date: x.date, x } })}>
                <i className="fi-bar" style={{ background: x.kind === 'iptal' ? 'var(--line)' : 'var(--gold-t2)' }} aria-hidden="true" />
                <span className="row-t"><b>{longDate(x.date)} · {x.lesson}</b><span className="muted small">{x.kind === 'iptal' ? 'Ders yok' : x.kind === 'ozel' ? 'Özel program · ' + (x.title || '') : [x.start && 'saat ' + x.start, x.place_address].filter(Boolean).join(' · ')}{x.note ? ' · ' + x.note : ''}</span></span>
                <span className={'tag ' + (x.kind === 'iptal' ? 'none' : 'gold')}>{x.kind === 'iptal' ? 'İptal' : x.kind === 'ozel' ? 'Özel' : 'Değişti'}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="stack-s">
        <div className="row-between"><h2 className="h2">Etkinlik ve anketler</h2><span className="row-gap"><button className="link" onClick={() => go('/y/anket/yeni')}>+ Anket</button><button className="link" onClick={() => go('/y/etkinlik/yeni')}>+ Etkinlik</button></span></div>
        {!ev.data || (ev.data.events.length === 0 && ev.data.polls.length === 0) ? <p className="muted small">Kamp, gezi ya da okuma programı aç; tarih belli değilse önce anketle sor.</p> : (
          <div className="card fi-list">
            {ev.data.events.filter((e: any) => e.end >= ev.data.today).map((e: any) => (
              <button key={e.id} className="fi" onClick={() => go(`/y/etkinlik/${e.id}`)}>
                <i className="fi-bar" style={{ background: 'var(--blue)' }} aria-hidden="true" />
                <span className="row-t"><b>{e.title}</b><span className="muted small">{e.when} · {e.heads}{e.capacity ? '/' + e.capacity : ''} kişi{e.yedek ? ` · ${e.yedek} yedek` : ''}{e.paid_wait ? ` · ${e.paid_wait} ödeme bekliyor` : ''}</span></span>
                <span className={'tag ' + (e.status === 'taslak' ? 'none' : e.open ? 'blue' : 'ok')}>{e.status === 'taslak' ? 'Taslak' : e.open ? 'Kayıt açık' : 'Kayıt kapalı'}</span>
              </button>
            ))}
            {ev.data.polls.map((p: any) => (
              <button key={p.id} className="fi" onClick={() => go(`/anket/${p.id}`)}>
                <i className="fi-bar" style={{ background: 'var(--blue)' }} aria-hidden="true" />
                <span className="row-t"><b>{p.title}</b><span className="muted small">{p.votes}/{p.members} yanıt · {fmtDate(p.deadline, { day: 'numeric', month: 'long' })}{p.status === 'acik' ? "'da kapanır" : ' · kapandı'}</span></span>
                <span className="tag blue">Anket</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="stack-s">
        <div className="row-between"><h2 className="h2">Kur'an hatmi</h2><button className="link" onClick={() => go('/y/hatim/yeni')}>+ Yeni</button></div>
        {hatims.length === 0 ? <p className="muted small">Bir niyetle hatim aç; kardeşler cüz alır, sen takip edersin.</p>
          : <div className="card fi-list">{hatims.map((h: any) => <HatimRow key={h.id} h={h} admin />)}</div>}
      </section>

      <p className="muted small">Ders saatini namaz vaktine bağlarsan (örnek: yatsıdan 30 dk sonra) mevsimle kendiliğinden kayar. Sabit saatli dersi değiştirince “Kaydet ve gruplara duyur” de.</p>

      <Sheet open={sheet?.kind === 'tpl'} onClose={() => setSheet(null)} title="Ders ekle">
        <div className="tile-grid">
          <button className="tile-btn" onClick={() => setSheet({ kind: 'lesson', l: { ...TPL.medrese } })}><LuGraduationCap size={20} /><span>Medrese dersi<small className="muted tile-sub">haftalık, akışlı</small></span></button>
          <button className="tile-btn" onClick={() => setSheet({ kind: 'lesson', l: { ...TPL.sohbet } })}><LuMessageCircle size={20} /><span>Sohbet</span></button>
          <button className="tile-btn" onClick={() => go(o.home.length ? '/vazife' : '/y/vazifeler')}><LuHouse size={20} /><span>Ev dersi<small className="muted tile-sub">evler sırayla</small></span></button>
          <button className="tile-btn" onClick={() => setSheet({ kind: 'lesson', l: { ...TPL.bos } })}><LuPlus size={20} /><span>Boş ders</span></button>
        </div>
      </Sheet>
      <Sheet open={sheet?.kind === 'lesson'} onClose={() => setSheet(null)} title={sheet?.l?.id ? 'Ders düzenle' : 'Yeni ders'}>
        {sheet?.kind === 'lesson' && <LessonForm o={o} l={sheet.l} done={done} />}
      </Sheet>
      <Sheet open={sheet?.kind === 'exc'} onClose={() => setSheet(null)} title="Tarihe özel değişiklik">
        {sheet?.kind === 'exc' && <IstisnaForm lessons={o.lessons} preset={sheet.preset || {}} done={done} />}
      </Sheet>
    </div>
  );
}

function LessonForm({ o, l, done }: { o: any; l: any; done: () => void }) {
  const toast = useToast();
  const [name, setName] = useState<string>(l.name || '');
  const [kind] = useState<string>(l.kind || 'medrese');
  const [days, setDays] = useState<number[]>(l.weekdays || []);
  const [freq, setFreq] = useState<'hafta' | 'iki' | 'ay'>(l.freq || 'hafta');
  const [start, setStart] = useState<string>(l.start || '20:00');
  const [tmode, setTMode] = useState<'saat' | 'vakit'>(l.vakit ? 'vakit' : 'saat');
  const [vakit, setVakit] = useState<string>(l.vakit || 'yatsi');
  const [offMin, setOffMin] = useState<number>(Math.abs(l.vakit_offset ?? 15));
  const [dir, setDir] = useState<'sonra' | 'once'>((l.vakit_offset ?? 15) < 0 ? 'once' : 'sonra');
  const [addr, setAddr] = useState<string>(l.place_address || '');
  const [det, setDet] = useState<string>(l.place_detail || '');
  const [lat, setLat] = useState<number | null>(l.place_lat ?? null);
  const [lng, setLng] = useState<number | null>(l.place_lng ?? null);
  const [groups, setGroups] = useState<string[]>(l.group_ids || []);
  const [list, setList] = useState<Item[]>((l.program?.items || l.items || [{ t: 'Ders', m: 45 }]).map((y: any) => ({ t: y.t, m: Number(y.m) })));
  const [rsvp, setRsvp] = useState<boolean>(l.rsvp ?? true);
  const [deadline, setDeadline] = useState<string>(l.rsvp_deadline || '');
  const [rec, setRec] = useState<string>(l.recorder_id || '');
  const hs = useHesapsiz();
  const [note, setNote] = useState<string>(l.note || '');
  const linkedBefore = useMemo(() => o.duties.filter((d: any) => l.id && d.lesson_id === l.id).map((d: any) => d.id), [o, l]);
  const [duties, setDuties] = useState<string[]>(linkedBefore);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const vk = useAsync(() => (tmode === 'vakit' ? db.vakitler(lat, lng).catch(() => null) : Promise.resolve(null)), [tmode, lat, lng]);
  const offset = dir === 'once' ? -offMin : offMin;
  const vStart = tmode === 'vakit' && vk.data?.ok ? addCeil5(vk.data[vakit], offset) : null;
  const effStart = tmode === 'vakit' ? (vStart || start) : start;
  const ok = name.trim() && days.length > 0 && programOk(effStart, list);
  const locate = () => {
    if (!navigator.geolocation) return toast({ text: 'Bu cihaz konum vermiyor.' });
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLat(Math.round(pos.coords.latitude * 1e6) / 1e6); setLng(Math.round(pos.coords.longitude * 1e6) / 1e6); setLocating(false); toast({ text: 'Konum eklendi' }); },
      (err) => { setLocating(false); toast({ text: err.code === 1 ? 'Konum izni verilmedi.' : 'Konum alınamadı; biraz sonra tekrar dene.' }); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };
  const save = async (announce: boolean) => {
    setBusy(true);
    try {
      const id = await db.lessonSave(l.id || null, { name: name.trim(), kind, weekdays: days, freq, start: effStart, vakit: tmode === 'vakit' ? vakit : '', vakit_offset: tmode === 'vakit' ? offset : 0, place_address: addr, place_detail: det, place_lat: lat, place_lng: lng,
        group_ids: groups, program: { items: cleanProgram(list) }, rsvp, rsvp_deadline: rsvp ? deadline : '', recorder_id: rec, note, announce });
      for (const d of o.duties) {
        const want = duties.includes(d.id), had = linkedBefore.includes(d.id);
        if (want !== had) await db.dutyLinkLesson(d.id, want ? id : null);
      }
      toast({ text: announce ? 'Kaydedildi ve derse katılacak kardeşlere duyuruldu.' : 'Kaydedildi.' }); done();
    } catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!confirm(`“${l.name}” programdan kaldırılsın mı? Geçmiş ders kayıtları silinmez.`)) return;
    try { await db.lessonRemove(l.id); toast({ text: 'Ders kaldırıldı' }); done(); } catch (e: any) { toast({ text: e.message }); }
  };
  return (
    <div className="stack">
      <label className="lbl" htmlFor="lnm">Dersin adı</label>
      <input id="lnm" className="inp" maxLength={60} placeholder="Örnek: Medrese dersi" value={name} onChange={(e) => setName(e.target.value)} />
      <span className="lbl">Hangi günler?</span>
      <div className="wk-pick">{DAYS.map((d, i) => (
        <button key={d} className={days.includes(i + 1) ? 'on' : ''} aria-pressed={days.includes(i + 1)} onClick={() => setDays(days.includes(i + 1) ? days.filter((x) => x !== i + 1) : [...days, i + 1])}>{d}</button>
      ))}</div>
      <Seg label="Sıklık" items={[['hafta', 'Her hafta'], ['iki', 'İki haftada'], ['ay', 'Ayda bir']]} value={freq} set={setFreq} />
      {days.length > 0 && <span className="muted small">{FREQ[freq]} {dayList(days)}{freq === 'ay' ? ' (ayın ilk haftası)' : ''}</span>}
      <span className="lbl">Başlangıç</span>
      <Seg label="Başlangıç" items={[['saat', 'Belli bir saatte'], ['vakit', 'Namaz vaktine göre']]} value={tmode} set={setTMode} />
      {tmode === 'saat' ? (
        <input id="lst" type="time" aria-label="Başlangıç saati" className="inp" value={start} onChange={(e) => setStart(e.target.value)} />
      ) : (<>
        <div className="vk-grid" role="group" aria-label="Hangi vakit">
          {VAKITS.map(([k, n]) => (
            <button key={k} className={'vk' + (vakit === k ? ' on' : '')} aria-pressed={vakit === k} onClick={() => setVakit(k)}><b>{n}</b><small>{vk.data?.ok ? vk.data[k] : ' '}</small></button>
          ))}
        </div>
        <div className="row-gap wrap"><Stepper value={offMin} set={setOffMin} step={5} min={0} max={180} unit="dk" />
          <div className="grow"><Seg label="Önce mi sonra mı" items={[['sonra', 'sonra'], ['once', 'önce']]} value={dir} set={setDir} /></div></div>
        {vk.data?.ok ? (
          <div className="okbox small"><LuClock size={15} /><span><b>{vakitWhen(vakit, offset)}</b> · bugün {VNAME[vakit]} {vk.data[vakit]}, ders <b>{vStart}</b>. Saat her gün vakte göre kendiliğinden değişir; 5 dakikaya yuvarlanır. {vk.data.own ? 'Dersin konumuna göre hesaplanır.' : `${vk.data.city} vakitlerine göre; konum eklersen o yere göre hesaplanır.`}</span></div>
        ) : vk.loading ? null : (
          <div className="warnbox small"><span>Vakitleri hesaplamak için vakfın şehrini seç (Vakıf ayarları) ya da aşağıdan dersin konumunu ekle.</span></div>
        )}
      </>)}

      <span className="lbl">Nerede?</span>
      <input className="inp" aria-label="Adres" maxLength={200} placeholder="Örnek: Merkez Medrese, Yunus Emre Mah. Gül Sk. 5" value={addr} onChange={(e) => setAddr(e.target.value)} />
      <input className="inp" aria-label="Kat, salon" maxLength={120} placeholder="Kat, salon (isteğe bağlı)" value={det} onChange={(e) => setDet(e.target.value)} />
      {lat != null ? (
        <div className="row-between"><span className="ok-t small"><LuLocateFixed size={14} /> Konum kayıtlı</span><button className="link muted" onClick={() => { setLat(null); setLng(null); }}>Kaldır</button></div>
      ) : <button className="btn btn-ghost" disabled={locating} onClick={locate}><LuLocateFixed size={15} /> {locating ? 'Konum alınıyor…' : 'Şu an buradayım, konumu ekle'}</button>}

      {o.groups.length > 0 && (<>
        <span className="lbl">Katılan gruplar</span>
        <div className="chips">
          <button className={'chip' + (groups.length === 0 ? ' on' : '')} onClick={() => setGroups([])}>Tüm vakıf</button>
          {o.groups.map((g: any) => <button key={g.id} className={'chip' + (groups.includes(g.id) ? ' on' : '')} aria-pressed={groups.includes(g.id)} onClick={() => setGroups(groups.includes(g.id) ? groups.filter((x) => x !== g.id) : [...groups, g.id])}>{g.name}</button>)}
        </div>
      </>)}

      <span className="lbl">Program akışı</span>
      <ProgramEditor start={effStart} list={list} setList={setList} />

      {o.duties.length > 0 && (<>
        <span className="lbl">Bu derse bağlı vazifeler</span>
        {o.duties.map((d: any) => (
          <label key={d.id} className="check"><input type="checkbox" checked={duties.includes(d.id)} onChange={(e) => setDuties(e.target.checked ? [...duties, d.id] : duties.filter((x) => x !== d.id))} /> {d.name}{d.lesson_id && d.lesson_id !== l.id ? <span className="muted small"> · başka derse bağlı</span> : null}</label>
        ))}
        <span className="muted small">Bağlı vazife talebenin programında dersin saatiyle görünür (örnek: çay nöbeti).</span>
      </>)}

      <span className="lbl">Ders sonu kaydı · ders sorumlusu</span>
      <select className="inp" aria-label="Ders sorumlusu" value={rec} onChange={(e) => setRec(e.target.value)}>
        <option value="">Grup yöneticisi girer</option>{o.members.filter((m: any) => !hs.has(m.id) || m.id === rec).map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <span className="muted small">“Nerede kaldık” ve “kimler geldi”yi girer; gelenlere “Derste” okuması yazılır. Tarihe özel değişiklik de yapabilir.</span>

      <label className="check"><input type="checkbox" checked={rsvp} onChange={(e) => setRsvp(e.target.checked)} /> Katılım bildirimi (misafir sayısıyla)</label>
      {rsvp && (<>
        <label className="lbl" htmlFor="ldl">Ders günü son bildirim saati (isteğe bağlı)</label>
        <input id="ldl" type="time" className="inp" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
      </>)}
      <label className="lbl" htmlFor="lno">Not (isteğe bağlı)</label>
      <input id="lno" className="inp" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />

      <button className="btn btn-lg" disabled={!ok || busy} onClick={() => save(true)}><LuSparkles size={16} /> Kaydet ve gruplara duyur</button>
      <button className="btn btn-ghost" disabled={!ok || busy} onClick={() => save(false)}>Duyurmadan kaydet</button>
      {l.id && <button className="btn btn-danger" onClick={remove}><LuTrash2 size={15} /> Dersi kaldır</button>}
    </div>
  );
}
