// Çekirdek ortak parçalar: ana sayfa ilk açılışta yalnızca bunlara ihtiyaç duyar.
// Ağır ekranlar (program, vazife, hatim, etkinlik, yönetim) ihtiyaç anında ayrı dosyadan yüklenir.
import { useEffect, useMemo, useState } from 'react';
import { LuMessagesSquare, LuChevronRight, LuMoonStar, LuChevronDown, LuMapPin, LuSlidersHorizontal, LuCalendarDays, LuMoon, LuCompass, LuSparkle, LuCloudMoon, LuSunrise, LuSun, LuSunDim, LuSunset } from 'react-icons/lu';
import { getYer, nextPrayer, left, hm, KNAME, KINDS, Kind, Yer, dayOf, hijriText, dText, durumMetni, diniGunler, dayKey } from './vakit';
import { HayatAgaci, stageOf, lowerTr, STAGE_NAMES } from './agac';
import { canli } from './canli';
import { db, store, fmtDate, trToday, getSession } from './lib';
import { useApp } from './ctx';
import { go, useLook, Stepper, Star } from './ui';

// ---------- Tarih ----------
export const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Kandil ve dinî günler: tarih (YYYY-AA-GG) → adlar; Program ajandası ve Vazife çizelgesi kullanır (3 Aralık)
export function useDiniGunler(from: string, to: string) {
  return useMemo(() => {
    const m = new Map<string, string[]>();
    if (!from || !to || to < from) return m;
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) for (const g of diniGunler(y)) {
      const k = dayKey(g.start), e = g.end ? dayKey(g.end) : k;
      for (let d = k; d <= e; d = addDays(d, 1)) if (d >= from && d <= to) m.set(d, [...(m.get(d) || []), g.name]);
    }
    return m;
  }, [from, to]);
}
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
          <LuChevronRight size={16} />
        </button>
      )}
      {items.map((it: any, i: number) => (
        <button key={i} className={'wk-row' + (it.cancelled ? ' off' : '')} onClick={() => go(it.href)}>
          <i className="fi-bar" style={{ background: KC[it.kind] || 'var(--line)' }} aria-hidden="true" />
          <span className="row-t"><b>{shortWhen(it.date, f!.today)}{/^\d/.test(it.time) ? ' ' + it.time : ''} · {it.title}</b>{it.sub && <span className="muted small">{it.sub}</span>}</span>
          {it.tag ? <span className={'tag ' + (it.tone || 'none')}>{it.tag}</span> : <LuChevronRight size={16} />}
        </button>
      ))}
    </section>
  );
}


// ---------- Külliyat metinleri (uygulama içi okuma) ----------
// Metin: Diyanet asıl nüsha · Hizmet Vakfı; public/kulliyat altında, tools/kulliyat.mjs ile üretilir.
export const norm = (s: string) => (s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
let kIdx: any = null;
let kP: Promise<any> | null = null;
export function loadKulliyat(): Promise<any> {
  if (!kP) kP = fetch('kulliyat/index.json').then((r) => (r.ok ? r.json() : null)).then((j) => (kIdx = j)).catch(() => { kP = null; return null; });
  return kP;
}
export function useKulliyat() {
  const [i, setI] = useState<any>(kIdx);
  useEffect(() => { if (!kIdx) loadKulliyat().then((x) => x && setI(x)); }, []);
  return i;
}
// Vakfın kitap/bölüm adını metin kütüphanesindeki karşılığına eşle
export function textFor(idx: any, bookName?: string | null, secTitle?: string | null): { b: number; s: number | null; book: any; sec?: any } | null {
  if (!idx || !bookName) return null;
  const nb = norm(bookName);
  if (!nb) return null;
  const book = idx.books.find((x: any) => norm(x.name) === nb) || idx.books.find((x: any) => nb.length >= 5 && (norm(x.name).startsWith(nb) || nb.startsWith(norm(x.name))));
  if (!book) return null;
  if (!secTitle) return { b: book.n, s: null, book };
  const ns = norm(secTitle);
  const sec = book.sections.find((x: any) => norm(x.title) === ns) || (ns.length >= 6 ? book.sections.find((x: any) => norm(x.title).includes(ns) || ns.includes(norm(x.title))) : null);
  return { b: book.n, s: sec ? sec.n : null, book, sec };
}
export const readPos = () => (store.get('nt_oku_pos') || {}) as Record<string, number>;
export const lastRead = () => store.get('nt_oku_last') as { b: number; s: number } | null;

// ---------- Namaz vakti (ana sayfa şeridi; hesap telefonda) ----------
export function useNow(ms = 15000) {
  const [n, setN] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setN(new Date()), ms); const v = () => document.visibilityState === 'visible' && setN(new Date()); document.addEventListener('visibilitychange', v); return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); }; }, [ms]);
  return n;
}
export function useYer(): Yer {
  const { mem } = useApp();
  const [y, setY] = useState(() => getYer(mem.city));
  useEffect(() => { const f = () => setY(getYer(mem.city)); window.addEventListener('nt-vakit', f); return () => window.removeEventListener('nt-vakit', f); }, [mem.city]);
  return y;
}
export type VPanel = null | 'ozel' | 'imsakiye' | 'dini' | 'ayar';
const VICON: Record<Kind, any> = { imsak: LuCloudMoon, gunes: LuSunrise, ogle: LuSun, ikindi: LuSunDim, aksam: LuSunset, yatsi: LuMoonStar };
// Vakit kartı: sıradaki vakit başlığı; altında konum, tarih, altı vakit ve kısayollar.
// collapsible: başlığa dokununca açılıp kapanır (ana sayfada; durum telefonda hatırlanır).
export function VakitCard({ y, now, onPanel, collapsible }: { y: Yer; now: Date; onPanel: (p: VPanel) => void; collapsible?: boolean }) {
  const [open, setOpen] = useState(() => !collapsible || store.get('nt_vakit_open') === true);
  const toggle = () => { const v = !open; setOpen(v); store.set('nt_vakit_open', v); };
  const today = dayOf(now), n = nextPrayer(y.lat, y.lng, now), l = left(n.at.getTime() - now.getTime()), t = n.today;
  const head = (<>
    <span className="vk-ic-big" aria-hidden="true"><LuMoonStar size={collapsible && !open ? 22 : 30} /></span>
    <span className="vk-next-t"><span className="vk-cap">Sıradaki vakit</span><b>{KNAME[n.kind]} <span>{hm(n.at)}</span></b></span>
    <span className="vk-left" aria-label={`${l.text} kaldı`}>{l.h > 0 && <><b>{l.h}</b><small>sa</small></>}<b>{l.m}</b><small>dk</small></span>
    {collapsible && <LuChevronDown size={20} className="vk-chev" aria-hidden="true" />}
  </>);
  return (
    <section className={'vk-hero' + (collapsible ? ' fold' : '') + (open ? ' open' : '')}>
      {collapsible ? <button className="vk-next" onClick={toggle} aria-expanded={open} aria-controls="vk-body" aria-label={`Sıradaki vakit ${KNAME[n.kind]} ${hm(n.at)}, ${l.text} kaldı. ${open ? 'Daralt' : 'Vakitleri göster'}`}>{head}</button>
        : <div className="vk-next">{head}</div>}
      <div className="vk-body" id="vk-body" aria-hidden={!open}>
        <div className="vk-body-in">
          <div className="vk-line" />
          <div className="vk-loc">
            <button className="vk-place" tabIndex={open ? 0 : -1} onClick={() => onPanel('ayar')}><LuMapPin size={16} /> <b>{y.label}</b>{y.mode === 'gps' && <small>konumun</small>}</button>
            <button className="vk-gear" tabIndex={open ? 0 : -1} aria-label="Vakit ayarları" onClick={() => onPanel('ayar')}><LuSlidersHorizontal size={18} /></button>
          </div>
          <div className="vk-date"><span><LuCalendarDays size={15} /> {dText(today)}</span><span className="gold"><LuMoon size={14} /> {hijriText(today)}</span></div>
          <div className="vk-times" role="list">
            {KINDS.map((k) => { const I = VICON[k]; const on = k === n.cur; return (
              <div key={k} role="listitem" className={'vk-cell' + (on ? ' on' : '') + (t[k] < now && !on ? ' past' : '')} aria-current={on ? 'true' : undefined}>
                <I size={24} /><span>{KNAME[k]}</span><b>{hm(t[k])}</b>
              </div>); })}
          </div>
          <div className="vk-acts">
            <button tabIndex={open ? 0 : -1} onClick={() => go('/vakit/kible')}><LuCompass size={18} /> Kıble bul</button>
            <button tabIndex={open ? 0 : -1} onClick={() => onPanel('ozel')}><LuSparkle size={18} /> Özel vakitler</button>
            <button tabIndex={open ? 0 : -1} onClick={() => onPanel('imsakiye')}><LuCalendarDays size={18} /> İmsakiye</button>
            <button tabIndex={open ? 0 : -1} onClick={() => onPanel('dini')}><LuMoon size={18} /> Dinî günler</button>
          </div>
        </div>
      </div>
    </section>
  );
}
// Ana sayfa: sade vakit satırı (1 Aralık gece, grup yöneticisi "çok yer kaplıyor" dedi). Kapalıyken tek satır:
// sıradaki vakit ve kalan süre; açınca altı vakit tek sırada, altında konum, hicrî tarih, Kıble ve Tümü bağlantısı.
// Büyük kart (VakitCard) yalnızca Namaz vakitleri sayfasında.
export function VakitStrip() {
  const y = useYer(), now = useNow();
  const [open, setOpen] = useState(() => store.get('nt_vakit_open') === true);
  if (!y.home) return null;
  const toggle = () => { const v = !open; setOpen(v); store.set('nt_vakit_open', v); };
  const today = dayOf(now), n = nextPrayer(y.lat, y.lng, now), l = left(n.at.getTime() - now.getTime()), t = n.today;
  const yarin = dayOf(n.at).d !== today.d;
  const I = VICON[n.kind];
  return (
    <section className={'vk-mini' + (open ? ' open' : '')}>
      <button className="vkm-bas" onClick={toggle} aria-expanded={open} aria-controls="vkm-govde"
        aria-label={`Sıradaki vakit ${yarin ? 'yarın ' : ''}${KNAME[n.kind]} ${hm(n.at)}, ${l.text} kaldı. ${open ? 'Daralt' : 'Bütün vakitleri göster'}`}>
        <span className="vkm-ic" aria-hidden="true"><I size={17} /></span>
        <span className="vkm-ad"><b>{KNAME[n.kind]}</b> {hm(n.at)}{yarin && <small> yarın</small>}</span>
        <span className="vkm-kalan">{l.text}<i> kaldı</i></span>
        <LuChevronDown size={17} className="vkm-chev" aria-hidden="true" />
      </button>
      {open && (
        <div className="vkm-govde" id="vkm-govde">
          <div className="vkm-saatler" role="list">
            {KINDS.map((k) => { const on = k === n.cur; return (
              <div key={k} role="listitem" className={'vkm-s' + (on ? ' on' : '') + (t[k] < now && !on ? ' past' : '')} aria-current={on ? 'true' : undefined}>
                <span>{KNAME[k]}</span><b>{hm(t[k])}</b>
              </div>); })}
          </div>
          <div className="vkm-alt">
            <span className="vkm-yer"><LuMapPin size={13} /> {y.label} · {hijriText(today)}</span>
            <span className="vkm-link">
              <button onClick={() => go('/vakit/kible')}><LuCompass size={14} /> Kıble</button>
              <button onClick={() => go('/vakit')}>Tümü <LuChevronRight size={14} /></button>
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------- Nur Bahçesi: ana sayfa kartı ----------
export function useBahce() {
  const [d, setD] = useState<any>(() => store.get('nt_cache_bahce'));
  const load = () => db.bahce().then((x: any) => { if (x) { store.set('nt_cache_bahce', x); setD(x); } }).catch(() => {});
  useEffect(() => { load(); }, []);
  return { d, load };
}
// Bugünkü okumayla birlikte ağacın hâli (sunucu verisi + ana sayfadaki canlı sayfa sayısı)
export function bahceNow(d: any, todayPages: number, target: number, weekPages: number) {
  const met = todayPages >= Math.max(1, target);
  const before = d?.goal_days_before || 0, g = before + (met ? 1 : 0);
  const a = stageOf(before), b = stageOf(g);
  return { met, g, st: b, grew: met && (b.stage > a.stage || (a.stage === 7 && b.stage !== 7)), fruit: weekPages >= Math.max(1, target) * 7, flowers: Math.min(6, d?.cuz_done || 0) };
}
export function BahceCard({ todayPages, target, weekPages }: { todayPages: number; target: number; weekPages: number }) {
  const { d } = useBahce();
  const { dark } = useLook();
  if (!d) return null;
  const n = bahceNow(d, todayPages, target, weekPages), s = n.st.stage, name = STAGE_NAMES[s - 1];
  const nextName = s < 7 ? lowerTr(STAGE_NAMES[s]) : '';
  const title = n.met ? (s === 7 && n.grew ? 'Hayat ağacın tamamlandı' : n.grew ? 'Ağacın bugün büyüdü' : 'Bugünkü adımın atıldı') : name;
  const text = n.met
    ? (s === 7 ? 'Kırk gün tamam; ağacın bahçene dikildi. Yarın yeni bir filiz başlıyor.' : n.grew ? `Artık ${lowerTr(name)}. Elhamdülillah; yarın da devam.` : `${nextName} olmasına ${n.st.next} gün kaldı.`)
    : (n.st.next === 1 ? `Bugün hedefini tutarsan ${nextName} olacak.` : `Hedefini tuttuğun her gün büyür · ${nextName} olmasına ${n.st.next} gün.`);
  return (
    <button className={'bahce-card' + (n.met ? ' met' : '')} onClick={() => go('/bahce')} aria-label={`Bahçem: ${title}. ${text}`}>
      <HayatAgaci stage={s} fruit={n.fruit} flowers={n.flowers} tone={n.met || dark ? 'dark' : 'light'} size={74} />
      <span className="bahce-card-t"><span className="bahce-k">Bahçem</span><b>{title}</b><span>{text}</span></span>
      <LuChevronRight size={16} />
    </button>
  );
}

// ---------- Mesajlar: başlıktaki simge ve sekmeler ----------
// Sayaç: okunmamış sohbet mesajı + okunmamış bildirim. Canlı bağlantı varsa yeni mesajda, yoksa dakikada bir yenilenir.
export const sohbetDurt = () => window.dispatchEvent(new Event('nt-sohbet'));
export function useMesajSayac() {
  const [n, setN] = useState<{ sohbet: number; gelen: number }>(() => store.get('nt_sohbet_sayac') || { sohbet: 0, gelen: 0 });
  useEffect(() => {
    let alive = true, t: any = null;
    const load = () => db.sohbetSayac().then((x: any) => { if (alive && x) { store.set('nt_sohbet_sayac', x); setN(x); } }).catch(() => {});
    const soon = () => { clearTimeout(t); t = setTimeout(load, 700); };
    load();
    const iv = setInterval(load, 60000);
    const off = canli('sayac', null, (row) => { if (row?.user_id !== getSession()?.user.id) soon(); });
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    window.addEventListener('nt-sohbet', soon); document.addEventListener('visibilitychange', vis);
    return () => { alive = false; clearInterval(iv); clearTimeout(t); off(); window.removeEventListener('nt-sohbet', soon); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return n;
}
export function MesajBtn() {
  const n = useMesajSayac(), top = (n.sohbet || 0) + (n.gelen || 0);
  return (
    <button className="icon-btn bell" aria-label={`Mesajlar${top ? `, ${top} okunmamış` : ''}`} onClick={() => go(n.gelen > 0 && !n.sohbet ? '/gelen' : '/sohbet')}>
      <LuMessagesSquare size={20} />{top > 0 && <span className="badge">{top > 99 ? '99+' : top}</span>}
    </button>
  );
}
export function MesajSekme({ on }: { on: 'sohbet' | 'gelen' }) {
  const n = useMesajSayac();
  return (
    <div className="seg msg-seg" role="tablist" aria-label="Mesajlar">
      <button role="tab" aria-selected={on === 'sohbet'} className={on === 'sohbet' ? 'on' : ''} onClick={() => on !== 'sohbet' && go('/sohbet')}>Sohbetler{n.sohbet > 0 && <i className="seg-n">{n.sohbet}</i>}</button>
      <button role="tab" aria-selected={on === 'gelen'} className={on === 'gelen' ? 'on' : ''} onClick={() => on !== 'gelen' && go('/gelen')}>Bildirimler{n.gelen > 0 && <i className="seg-n">{n.gelen}</i>}</button>
    </div>
  );
}

// ---------- Durum çubuğunda sıradaki vakit (asama25) ----------
// Sunucu her vakit girince sessiz bildirimi yeniler (vakit_push → tag 'vakit-durum'). Uygulama açıkken burada da yenilenir:
// anahtar açılınca hemen görünsün, gece yarısından sonra "(yarın)" düşsün. Yerel işaret 'nt_vakit_durum' (Vakit ayarları yazar).
const IOS_D = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
let durumSon = '';
export async function durumYenile(kapat = false) {
  try {
    if (IOS_D || !('serviceWorker' in navigator) || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    if (kapat) { durumSon = ''; (await reg.getNotifications({ tag: 'vakit-durum' })).forEach((n) => n.close()); return; }
    if (!store.get('nt_vakit_durum')) return;
    const y = getYer(), m = durumMetni(y.lat, y.lng, y.label), k = m.title + '|' + m.body;
    if (k === durumSon) return;
    durumSon = k;
    await reg.showNotification(m.title, { body: '', tag: 'vakit-durum', silent: true, badge: 'badge-vakit-96.png', lang: 'tr', data: { link: '/vakit' } } as any);
  } catch { /* bildirim gösterilemedi; sunucudaki yenileme sürer */ }
}

// ---------- Uygulamasız kardeşler (asama26) ----------
// Uygulamayı kullanmayan kardeşlerin kimlikleri: listelerde "uygulamasız" diye ayırmak, bildirim yerine
// WhatsApp önermek, sohbet/değişim gibi uygulama gerektiren seçimlerden çıkarmak için. Modül önbelleği; bump ile yenilenir.
let hsOnbellek: Set<string> = new Set();
export function useHesapsiz(): Set<string> {
  const { bump } = useApp();
  const [ids, setIds] = useState<Set<string>>(hsOnbellek);
  useEffect(() => {
    let off = false;
    db.hesapsizIdler().then((l) => { hsOnbellek = new Set<string>(Array.isArray(l) ? l : []); if (!off) setIds(hsOnbellek); }).catch(() => {});
    return () => { off = true; };
  }, [bump]);
  return ids;
}

// ---------- Günlük okuma hedefi: ilk belirleme (asama28) ----------
// Kardeş hedefini bir kez kendisi seçer (onaysız). Mevcut kardeşlere ana sayfada kart, yeni kardeşe ilk açılışta zorunlu ekran (pages-auth HedefIlk).
const HEDEF_SEC = [5, 10, 15, 20, 30, 40];
export function HedefSecici({ value, set }: { value: number; set: (n: number) => void }) {
  return (
    <div className="stack-s">
      <div className="hb-sec" role="group" aria-label="Hazır hedefler">
        {HEDEF_SEC.map((n) => (
          <button key={n} className={'hb-n' + (value === n ? ' on' : '')} aria-pressed={value === n} onClick={() => set(n)}><b>{n}</b><small>sayfa</small></button>
        ))}
      </div>
      <Stepper value={value} set={set} unit="sayfa/gün" />
      <span className="muted small hb-alt">Haftada {value * 7} sayfa · ayda yaklaşık {value * 30} sayfa</span>
    </div>
  );
}

export function HedefKart() {
  const { mem, reloadMem, refresh } = useApp();
  const [v, setV] = useState<number>(mem.daily_target || 10);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const kaydet = async (n: number) => {
    setBusy(true); setErr('');
    try { await db.hedefBelirle(n); await reloadMem(); refresh(); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <section className="card hb-kart stack" aria-label="Günlük okuma hedefini belirle">
      <div className="hb-bas">
        <Star size={26} />
        <div><h2 className="hb-h">Günlük okuma hedefini belirle</h2><span className="muted small">Her gün okuyabileceğin bir sayı seç; az ama devamlı olsun.</span></div>
      </div>
      <HedefSecici value={v} set={setV} />
      <button className="btn btn-lg" disabled={busy} onClick={() => kaydet(v)}>Hedefim günde {v} sayfa</button>
      {mem.daily_target && v !== mem.daily_target && <button className="link" disabled={busy} onClick={() => kaydet(mem.daily_target)}>Şu anki hedefim kalsın ({mem.daily_target} sayfa)</button>}
      {err && <p className="err" role="alert">{err}</p>}
      <span className="muted small">Bunu bir kez sen belirlersin. Sonra değiştirmek istersen Profil'den hedef önerisi gönderirsin.</span>
    </section>
  );
}
