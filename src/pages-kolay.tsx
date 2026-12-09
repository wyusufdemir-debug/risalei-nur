// Kolaylaştırıcılar: telefona kurma rehberi, grup yöneticisi için "İlk adımlar", hazır fihrist.
import { useEffect, useState } from 'react';
import { LuSmartphone, LuShare, LuSquarePlus, LuEllipsisVertical, LuCheck, LuChevronRight, LuX, LuDownload, LuBellRing, LuLayoutDashboard, LuUserRound } from 'react-icons/lu';
import { db, store, shareText } from './lib';
import { useApp } from './ctx';
import { Sheet, useAsync, useToast, go, Progress } from './ui';

// ---------- Telefona kurma ----------
let bip: any = null;
const bipListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: any) => { e.preventDefault(); bip = e; bipListeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { bip = null; store.set('nt_install_done', true); bipListeners.forEach((f) => f()); });
}
// Google Play'deki Android uygulaması (TWA) siteyi ?kaynak=android ile açar. İşaret sekmeye özel
// (sessionStorage): aynı telefondaki Chrome sekmesine geçmez. Paylaşılan bağlantılara girmesin diye adresten silinir.
if (typeof window !== 'undefined') {
  try {
    const u = new URL(location.href);
    if (u.searchParams.get('kaynak') === 'android' || document.referrer.startsWith('android-app://tr.nurtakip.app')) sessionStorage.setItem('nt_twa', '1');
    if (u.searchParams.has('kaynak')) { u.searchParams.delete('kaynak'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
  } catch { /* yok say */ }
}
export const isTwa = () => { try { return sessionStorage.getItem('nt_twa') === '1'; } catch { return false; } };
export const isStandalone = () => isTwa() || matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isMobile = () => isIOS() || /Android|Mobi/i.test(navigator.userAgent);

export function useInstall() {
  const [, setN] = useState(0);
  useEffect(() => { const f = () => setN((x) => x + 1); bipListeners.add(f); return () => { bipListeners.delete(f); }; }, []);
  const installed = isStandalone() || !!store.get('nt_install_done');
  return {
    installed, mobile: isMobile(), ios: isIOS(), canPrompt: !!bip,
    prompt: async () => { if (!bip) return false; bip.prompt(); const r = await bip.userChoice.catch(() => null); bip = null; if (r?.outcome === 'accepted') store.set('nt_install_done', true); return r?.outcome === 'accepted'; },
  };
}

export function InstallGuide({ done }: { done?: () => void }) {
  const ins = useInstall();
  const toast = useToast();
  return (
    <div className="stack">
      <p className="muted">Uygulamayı telefonuna kurarsan simgesine dokunup tek seferde açarsın; adres yazmana gerek kalmaz.{ins.ios ? ' iPhone’da telefona bildirim de ancak böyle gelir.' : ''}</p>
      {ins.canPrompt && (
        <button className="btn btn-lg" onClick={async () => { const ok = await ins.prompt(); toast({ text: ok ? 'Kuruldu; ana ekranından açabilirsin.' : 'Kurulum yapılmadı.' }); if (ok) done?.(); }}><LuDownload size={16} /> Şimdi kur</button>
      )}
      {ins.ios ? (
        <ol className="steps-list">
          <li><span className="step-n">1</span><span>Bu sayfayı <b>Safari</b>’de aç (Chrome’daysan sağ alttaki menüden “Safari’de aç”).</span></li>
          <li><span className="step-n">2</span><span>Alttaki <b>Paylaş</b> düğmesine dokun <LuShare size={15} className="inl" /> (kare ve yukarı ok).</span></li>
          <li><span className="step-n">3</span><span>Listeyi aşağı kaydır, <b>Ana Ekrana Ekle</b>’yi seç <LuSquarePlus size={15} className="inl" />.</span></li>
          <li><span className="step-n">4</span><span>Sağ üstteki <b>Ekle</b>’ye dokun. Nur Takip simgesi ana ekranına gelir.</span></li>
        </ol>
      ) : (
        <ol className="steps-list">
          {!ins.canPrompt && <li><span className="step-n">1</span><span>Tarayıcının sağ üstündeki <b>üç nokta</b> menüsünü aç <LuEllipsisVertical size={15} className="inl" />.</span></li>}
          {!ins.canPrompt && <li><span className="step-n">2</span><span><b>Ana ekrana ekle</b> ya da <b>Uygulamayı yükle</b>’yi seç.</span></li>}
          <li><span className="step-n">{ins.canPrompt ? 1 : 3}</span><span>Çıkan pencerede <b>Yükle / Ekle</b>’ye dokun. Nur Takip simgesi ana ekranına gelir.</span></li>
        </ol>
      )}
      <span className="muted small">Kurduktan sonra uygulamayı hep o simgeden aç. İlk açılışta bir kez daha giriş yapman gerekebilir.</span>
      <button className="btn btn-ghost" onClick={() => { store.set('nt_install_done', true); done?.(); }}>Kurdum</button>
    </div>
  );
}

// Ana sayfadaki kapatılabilir kart
export function InstallCard() {
  const ins = useInstall();
  const [hide, setHide] = useState<boolean>(() => !!store.get('nt_install_hide'));
  const [open, setOpen] = useState(false);
  if (ins.installed || !ins.mobile || hide) return null;
  return (
    <>
      <section className="card install-card">
        <span className="row-ic"><LuSmartphone size={18} /></span>
        <span className="row-t"><b>Uygulamayı telefonuna kur</b><span className="muted small">Simgesine dokunup tek seferde aç{ins.ios ? ', bildirimleri al' : ''}.</span></span>
        <button className="btn sm" onClick={async () => { if (ins.canPrompt) { await ins.prompt(); } else setOpen(true); }}>{ins.canPrompt ? 'Kur' : 'Nasıl?'}</button>
        <button className="icon-btn sm" aria-label="Kartı kapat" onClick={() => { store.set('nt_install_hide', true); setHide(true); }}><LuX size={15} /></button>
      </section>
      <Sheet open={open} onClose={() => setOpen(false)} title="Telefona kur"><InstallGuide done={() => setOpen(false)} /></Sheet>
    </>
  );
}

// ---------- Hazır fihrist ----------
const ORD = ['Birinci', 'İkinci', 'Üçüncü', 'Dördüncü', 'Beşinci', 'Altıncı', 'Yedinci', 'Sekizinci', 'Dokuzuncu'];
const TEN = ['', 'On', 'Yirmi', 'Otuz'], TENTH = ['', 'Onuncu', 'Yirminci', 'Otuzuncu'];
export const ordinal = (n: number) => (n % 10 === 0 ? TENTH[n / 10] : (n > 10 ? TEN[Math.floor(n / 10)] + ' ' : '') + ORD[(n % 10) - 1]);
const PRESETS: Record<string, { word: string; count: number }> = { 'Sözler': { word: 'Söz', count: 33 }, 'Mektubat': { word: 'Mektup', count: 33 }, "Lem'alar": { word: "Lem'a", count: 33 }, 'Şuâlar': { word: 'Şuâ', count: 15 } };
const norm = (s: string) => s.normalize('NFC').trim();
export const presetFor = (bookName: string) => PRESETS[norm(bookName)] || null;
export async function loadPreset(book: { id: string; name: string }, vakifId: string) {
  const p = presetFor(book.name); if (!p) return 0;
  const rows = Array.from({ length: p.count }, (_, i) => ({ vakif_id: vakifId, book_id: book.id, title: `${ordinal(i + 1)} ${p.word}`, ord: i + 1, pages: null }));
  await db.addSections(rows);
  return rows.length;
}

// ---------- İlk adımlar (grup yöneticisi paneli) ----------
const inviteText = (mem: any) => `Selamün aleyküm. Nur Takip'te ${mem.vakif_name} vakfımıza katılmak için: ${location.origin}${location.pathname}?kod=${mem.invite_code} · Davet kodu: ${mem.invite_code}`;

export function SetupChecklist() {
  const { mem, bump, refresh } = useApp();
  const toast = useToast();
  const q = useAsync(() => db.setupStatus().catch(() => null), [bump]);
  const ins = useInstall();
  const [hidden, setHidden] = useState<boolean>(() => !!store.get('nt_setup_hide'));
  const [skipGroups, setSkipGroups] = useState<boolean>(() => !!store.get('nt_setup_nogroups'));
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const s = q.data;
  if (!s || hidden) return null;
  const presetBooks = s.empty_books.filter((b: any) => presetFor(b.name));
  const steps = [
    { key: 'davet', done: s.members > 1 || s.pending > 0, title: 'Davet kodunu kardeşlerle paylaş', sub: s.members > 1 ? `${s.members} kişisiniz` : 'WhatsApp grubuna gönder; katılım isteği Onaylar’a düşer.',
      act: async () => { const r = await shareText(inviteText(mem)); if (r === 'copied') toast({ text: 'Davet metni kopyalandı; WhatsApp’a yapıştırabilirsin.' }); }, label: 'Paylaş' },
    { key: 'fihrist', done: s.sections > 0, title: 'Kitapların fihristini hazırla', sub: presetBooks.length ? `${presetBooks.map((b: any) => b.name).join(', ')} için hazır liste var.` : 'Bölümleri Ayarlar › Fihrist’ten ekle.',
      act: async () => {
        if (!presetBooks.length) return go('/fihrist');
        setBusy(true);
        try { let n = 0; for (const b of presetBooks) n += await loadPreset(b, mem.vakif_id); toast({ text: `${n} bölüm yüklendi. Sayfa sayılarını sonra Ayarlar › Fihrist’ten girebilirsin.` }); store.set('nt_cache_books', null); refresh(); q.reload(); }
        catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
      }, label: presetBooks.length ? 'Hazır listeyi yükle' : 'Aç' },
    { key: 'ders', done: s.lessons > 0, title: 'Medrese dersini ekle', sub: 'Gün, saat, yer ve akış; kardeşler Program’da görür, katılımını bildirir.', act: () => go('/y/program/yeni'), label: 'Ekle' },
    { key: 'vazife', done: s.duties > 0, title: 'Vazifeleri tanımla', sub: 'Çay-ikram, temizlik, Lahika nöbeti, ev dersi…', act: () => go('/y/vazifeler'), label: 'Tanımla' },
    { key: 'grup', done: s.groups > 0 || skipGroups, title: 'Grupları aç (isteğe bağlı)', sub: 'Tek dershaneyseniz gerek yok.', act: () => go('/y/gruplar'), label: 'Aç',
      skip: () => { store.set('nt_setup_nogroups', true); setSkipGroups(true); } },
    { key: 'kur', done: ins.installed, title: 'Uygulamayı telefonuna kur', sub: 'Simgeden tek dokunuşla aç.', act: () => setGuide(true), label: 'Nasıl?' },
  ];
  const n = steps.filter((x) => x.done).length;
  if (n === steps.length) return null;
  return (
    <section className="card stack setup">
      <div className="row-between"><div><h2 className="h2">İlk adımlar</h2><span className="muted small">{n}/{steps.length} tamam · vakfın hazır olsun</span></div>
        <button className="link muted" onClick={() => { store.set('nt_setup_hide', true); setHidden(true); }}>Gizle</button></div>
      <Progress pct={(n / steps.length) * 100} />
      {steps.map((x) => (
        <div key={x.key} className={'setup-row' + (x.done ? ' done' : '')}>
          <span className="setup-ic" aria-hidden="true">{x.done ? <LuCheck size={15} /> : null}</span>
          <span className="row-t"><b>{x.title}</b>{!x.done && <span className="muted small">{x.sub}</span>}</span>
          {!x.done && (
            <span className="row-gap">
              {'skip' in x && x.skip && <button className="link muted" onClick={x.skip}>Gerek yok</button>}
              <button className="btn sm" disabled={busy} onClick={x.act}>{x.label}<LuChevronRight size={14} /></button>
            </span>
          )}
        </div>
      ))}
      <Sheet open={guide} onClose={() => setGuide(false)} title="Telefona kur"><InstallGuide done={() => setGuide(false)} /></Sheet>
    </section>
  );
}

// ---------- Telefona bildirim ----------
type PushState = 'loading' | 'unsupported' | 'install' | 'denied' | 'off' | 'on';
const b64ToBytes = (b64: string) => { const p = '='.repeat((4 - (b64.length % 4)) % 4); const raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (ch) => ch.charCodeAt(0)); };
async function swReg(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) || null;
}
let synced = false;
// Aboneliği kur ve sunucuya yaz (aynı anda birden çok çağrı tek işte birleşir)
let aboneIs: Promise<void> | null = null;
function abone(): Promise<void> {
  if (aboneIs) return aboneIs;
  aboneIs = (async () => {
    const reg = (await swReg()) || (await navigator.serviceWorker.register('sw.js'));
    const key = await db.pushPublicKey();
    if (!key) throw new Error('Bildirim sunucusu hazır değil; biraz sonra tekrar dene.');
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
    const j: any = sub.toJSON();
    await db.pushSubscribe(j.endpoint, j.keys.p256dh, j.keys.auth);
    synced = true;
  })().finally(() => { aboneIs = null; });
  return aboneIs;
}
const izinVar = () => { try { return Notification.permission; } catch { return 'default' as NotificationPermission; } };
export function usePush() {
  const [state, setState] = useState<PushState>('loading');
  const check = async () => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    if (!supported) return setState(isIOS() && !isStandalone() ? 'install' : 'unsupported');
    if (izinVar() === 'denied') return setState('denied');
    const reg = await swReg();
    const sub = await reg?.pushManager.getSubscription().catch(() => null);
    if (sub && !synced) { synced = true; const j: any = sub.toJSON(); db.pushSubscribe(j.endpoint, j.keys.p256dh, j.keys.auth).catch(() => {}); }
    if (sub) return setState('on');
    // İzin daha önce verilmiş ama abonelik yoksa (ör. Chrome'un alttaki izin kutusundan sonradan verildi) sessizce kur
    if (izinVar() === 'granted') { try { await abone(); return setState('on'); } catch { /* aşağıda kapalı kalır */ } }
    setState('off');
  };
  useEffect(() => {
    check();
    // Chrome 155+ (Android): izin kutusu ekranı kilitlemez, süresi dolunca requestPermission 'default' döner;
    // kişi sonradan izin verirse burada yakalayıp aboneliği kurarız
    let st: any = null;
    try { (navigator as any).permissions?.query({ name: 'notifications' }).then((s: any) => { st = s; s.onchange = () => { if (s.state === 'granted') abone().then(() => setState('on')).catch(() => {}); else if (s.state === 'denied') setState('denied'); }; }).catch(() => {}); } catch { /* yok */ }
    const gor = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', gor);
    return () => { if (st) st.onchange = null; document.removeEventListener('visibilitychange', gor); };
  }, []);
  const enable = async () => {
    const t0 = Date.now();
    let perm = await Notification.requestPermission();
    store.set('nt_push_son', { ilk: perm, ms: Date.now() - t0, at: new Date().toISOString() });
    // İzin kutusu kapanmadan 'default' dönebilir: bir süre bekle, verilirse devam et
    for (let i = 0; perm === 'default' && i < 60; i++) { await new Promise((r) => setTimeout(r, 500)); perm = izinVar(); }
    store.set('nt_push_son', { ...(store.get('nt_push_son') || {}), son: perm });
    if (perm !== 'granted') { setState(perm === 'denied' ? 'denied' : 'off'); return 'izin'; }
    try { await abone(); } catch (e: any) { store.set('nt_push_son', { ...(store.get('nt_push_son') || {}), hata: String(e?.message || e).slice(0, 120) }); throw e; }
    setState('on'); return 'ok';
  };
  const disable = async () => {
    const reg = await swReg(); const sub = await reg?.pushManager.getSubscription();
    if (sub) { await db.pushUnsubscribe(sub.endpoint).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    setState('off');
  };
  return { state, enable, disable };
}

export function NotifySettings() {
  const toast = useToast();
  const p = usePush();
  const prefs = useAsync(() => db.pushPrefs({}).catch(() => null), []);
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const setPref = async (k: 'daily' | 'quiet', v: boolean) => { try { await db.pushPrefs({ [k]: v }); prefs.reload(); } catch (e: any) { toast({ text: e.message }); } };
  return (
    <section className="card stack">
      <h2 className="h2">Bildirimler</h2>
      {p.state === 'on' ? (
        <div className="row-between"><span className="ok-t">Telefona bildirim açık</span><button className="btn btn-ghost sm" onClick={async () => { await p.disable(); toast({ text: 'Bu cihazda bildirim kapatıldı.' }); }}>Kapat</button></div>
      ) : p.state === 'off' ? (
        <>
          <span className="muted small">Ders, vazife, hatim ve duyurular telefonuna da gelsin; uygulamayı açmasan da haberin olsun.</span>
          <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { const r = await p.enable(); toast({ text: r === 'ok' ? 'Bildirimler açıldı. Allah hayırlı eylesin.' : 'İzin verilmedi.' }); } catch (e: any) { toast({ text: e.message || 'Açılamadı' }); } setBusy(false); }}>Bildirimleri aç</button>
        </>
      ) : p.state === 'install' ? (
        <>
          <span className="muted small">iPhone’da bildirim için önce uygulamayı telefona kurman, sonra simgesinden açman gerekiyor.</span>
          <button className="btn btn-ghost" onClick={() => setGuide(true)}>Nasıl kurulur?</button>
        </>
      ) : p.state === 'denied' ? (
        <span className="warn-t">Bildirim izni kapalı. Telefonun Ayarlar › Bildirimler bölümünden Nur Takip’e (ya da tarayıcına) izin ver, sonra buraya dön.</span>
      ) : p.state === 'unsupported' ? <span className="muted small">Bu tarayıcı telefona bildirimi desteklemiyor; Chrome ya da Safari ile dene.</span> : null}
      {p.state !== 'on' && p.state !== 'loading' && <BildirimTani />}
      {prefs.data && p.state === 'on' && (
        <>
          <label className="check"><input type="checkbox" checked={prefs.data.daily} onChange={(e) => setPref('daily', e.target.checked)} /> <span>Akşam 20:30 okuma hatırlatması<small className="muted block">Yalnızca günlük hedefin dolmadıysa gelir</small></span></label>
          <label className="check"><input type="checkbox" checked={prefs.data.quiet} onChange={(e) => setPref('quiet', e.target.checked)} /> <span>Gece sessiz<small className="muted block">22:30–07:00 arası telefona bildirim gelmez; gelen kutusunda durur</small></span></label>
        </>
      )}
      <Sheet open={guide} onClose={() => setGuide(false)} title="Telefona kur"><InstallGuide done={() => setGuide(false)} /></Sheet>
    </section>
  );
}

// Bildirim açılmıyorsa sorunu görmek için küçük teşhis satırı (ekran görüntüsüyle bize iletilir)
function BildirimTani() {
  const [t, setT] = useState('');
  useEffect(() => { (async () => {
    const parca: string[] = [];
    try { parca.push('izin ' + Notification.permission); } catch { parca.push('izin yok'); }
    try { const q = await (navigator as any).permissions?.query({ name: 'notifications' }); parca.push('sorgu ' + (q?.state ?? '-')); } catch { parca.push('sorgu hata'); }
    parca.push(isTwa() ? 'play' : isStandalone() ? 'ana ekran' : 'tarayıcı');
    try { const r = await navigator.serviceWorker?.getRegistration(); parca.push('sw ' + (r ? (r.active ? 'aktif' : 'bekliyor') : 'yok')); const sub = await r?.pushManager?.getSubscription(); parca.push('abone ' + (sub ? 'var' : 'yok')); } catch { parca.push('sw hata'); }
    const m = navigator.userAgent.match(/(Chrome|SamsungBrowser|Firefox)\/(\d+)/); if (m) parca.push(m[1] + ' ' + m[2]);
    const son = store.get('nt_push_son'); if (son) parca.push(`son deneme: ${son.ilk}${son.son && son.son !== son.ilk ? '→' + son.son : ''} ${son.ms} ms${son.hata ? ' · ' + son.hata : ''}`);
    setT(parca.join(' · '));
  })(); }, []);
  return t ? <span className="muted small" style={{ fontSize: 12, wordBreak: 'break-word' }}>Teşhis: {t}</span> : null;
}

// Ana sayfada bir kez: bildirimleri aç
export function NotifyCard() {
  const toast = useToast();
  const p = usePush();
  const ins = useInstall();
  const [hide, setHide] = useState<boolean>(() => !!store.get('nt_push_hide'));
  const [busy, setBusy] = useState(false);
  if (hide || p.state !== 'off' || (ins.ios && !ins.installed)) return null;
  return (
    <section className="card install-card">
      <span className="row-ic gold"><LuBellRing size={18} /></span>
      <span className="row-t"><b>Bildirimleri aç</b><span className="muted small">Ders, vazife ve hatim hatırlatmaları telefonuna gelsin.</span></span>
      <button className="btn sm" disabled={busy} onClick={async () => { setBusy(true); toast({ text: 'Açılan izin kutusunda “İzin ver”e dokun.' }); try { const r = await p.enable(); toast({ text: r === 'ok' ? 'Bildirimler açıldı.' : 'İzin verilmedi. Telefonun Ayarlar › Uygulamalar › Nur Takip › Bildirimler bölümünden açıp tekrar dene.' }); } catch (e: any) { toast({ text: e.message }); } setBusy(false); }}>{busy ? '…' : 'Aç'}</button>
      <button className="icon-btn sm" aria-label="Kartı kapat" onClick={() => { store.set('nt_push_hide', true); setHide(true); }}><LuX size={15} /></button>
    </section>
  );
}

// Ana sayfada tek kart: önce telefona kur, kurulunca bildirimleri aç
export function OnboardCard() {
  const ins = useInstall();
  const showInstall = !ins.installed && ins.mobile && !store.get('nt_install_hide');
  return showInstall ? <InstallCard /> : <NotifyCard />;
}

// ---------- Yönetim / kendi sayfam: sağ üstte tek simge ----------
export function ModeBtn() {
  const { mode, setMode, isBaskan, isLead } = useApp();
  if (!isBaskan && !isLead) return null;
  const toAdmin = mode !== 'yonetim';
  const label = toAdmin ? (isBaskan ? 'Vakıf paneline geç' : 'Grup paneline geç') : 'Kendi sayfama geç';
  return (
    <button className="icon-btn mode-btn" aria-label={label} title={label}
      onClick={() => { store.set('nt_mode_hint', true); const m = toAdmin ? 'yonetim' : 'talebe'; setMode(m); go(m === 'yonetim' ? '/y' : '/'); }}>
      {toAdmin ? <LuLayoutDashboard size={18} /> : <LuUserRound size={18} />}
    </button>
  );
}
// Simgenin ne işe yaradığını ilk kullanıma kadar bir satırla anlat
export function ModeHint() {
  const { mode, isBaskan, isLead } = useApp();
  const [hide, setHide] = useState<boolean>(() => !!store.get('nt_mode_hint'));
  if ((!isBaskan && !isLead) || hide) return null;
  const panel = isBaskan ? 'vakıf paneline' : 'grup paneline';
  return (
    <div className="hint-row" role="note">
      <span>{mode === 'yonetim' ? <>Sağ üstteki <LuUserRound size={14} className="inl" /> simgesiyle kendi okuma sayfana geçersin.</> : <>Sağ üstteki <LuLayoutDashboard size={14} className="inl" /> simgesiyle {panel} geçersin.</>}</span>
      <button className="icon-btn sm" aria-label="İpucunu kapat" onClick={() => { store.set('nt_mode_hint', true); setHide(true); }}><LuX size={14} /></button>
    </div>
  );
}

// ---------- Hesabım: verilerimi indir, hesabımı sil ----------
export function AccountData() {
  const toast = useToast();
  const { isBaskan } = useApp();
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const data = await db.myExport();
      const name = `nur-takip-verilerim-${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date())}.json`;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'application/json' }) : null;
      if (isMobile() && file && (navigator as any).canShare?.({ files: [file] })) {
        await (navigator as any).share({ files: [file], title: 'Nur Takip verilerim' }).catch(() => {});
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
      toast({ text: 'Verilerin hazırlandı.' });
    } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  return (
    <section className="card stack">
      <h2 className="h2">Hesabım ve verilerim</h2>
      <span className="muted small">Okumaların, gelen kutun, vazife, ders, hatim ve etkinlik kayıtların tek dosyada.</span>
      <button className="btn btn-ghost" disabled={busy} onClick={download}><LuDownload size={15} /> Verilerimi indir</button>
      <button className="link muted left" onClick={() => setDel(true)}>Hesabımı sil</button>
      <Sheet open={del} onClose={() => setDel(false)} title="Hesabımı sil"><DeleteAccount close={() => setDel(false)} isBaskan={isBaskan} download={download} /></Sheet>
    </section>
  );
}

function DeleteAccount({ close, isBaskan, download }: { close: () => void; isBaskan: boolean; download: () => void }) {
  const toast = useToast();
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = ['SİL', 'SIL'].includes(txt.trim().toLocaleUpperCase('tr'));
  const run = async () => {
    setBusy(true);
    try {
      await db.deleteAccount(txt.trim());
      try { const reg = await swReg(); const sub = await reg?.pushManager.getSubscription(); await sub?.unsubscribe(); } catch { /* yok */ }
      Object.keys(localStorage).filter((k) => k.startsWith('nt_')).forEach((k) => localStorage.removeItem(k));
      location.hash = ''; location.reload();
    } catch (e: any) { toast({ text: e.message, ms: 7000 }); setBusy(false); }
  };
  return (
    <div className="stack">
      <div className="warnbox"><b>Bu işlem geri alınamaz.</b>
        <span>Hesabın ve sana ait kayıtlar silinir: okumaların, gelen kutun, vazife, ders ve etkinlik kayıtların, anket oyların. Hatimdeki cüzün boşa çıkar, kardeşlerin alabilir. Vakfın ortak kayıtları (dersler, kitaplar, duyurular) kalır.</span></div>
      <button className="btn btn-ghost" onClick={download}><LuDownload size={15} /> Önce verilerimi indir</button>
      {isBaskan && <span className="muted small">Vakfın tek grup yöneticisiysen önce Talebeler ekranından bir kardeşi grup yöneticisi yapman gerekir.</span>}
      <label className="lbl" htmlFor="silo">Onaylamak için <b>SİL</b> yaz</label>
      <input id="silo" className="inp" autoComplete="off" autoCapitalize="characters" value={txt} onChange={(e) => setTxt(e.target.value)} />
      <button className="btn btn-danger btn-lg" disabled={!ready || busy} onClick={run}>{busy ? 'Siliniyor…' : 'Hesabımı kalıcı olarak sil'}</button>
      <button className="btn btn-ghost" onClick={close}>Vazgeç</button>
    </div>
  );
}
