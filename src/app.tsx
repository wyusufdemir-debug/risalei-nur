import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { LuLibraryBig, LuPlus, LuUsers, LuUser, LuChartColumn, LuCalendarDays, LuHandHeart, LuWifiOff } from 'react-icons/lu';
import { auth, db, getSession, onAuth, queue, store, profilEksik } from './lib';
import { AppCtx, AddPreset } from './ctx';
import { durumYenile } from './core';
import { isStandalone } from './pages-kolay';
import { ToastHost, useRoute, go, Sheet, Spinner, useToast, applyLook, MihrabIcon } from './ui';
import { Home, AddReading, FihristListe, Fihrist, Dershane, Inbox, Profile, Target } from './pages-talebe';

// Ağır ekranlar ihtiyaç anında yüklenir; yeni sürüm yayınlanınca eski parça bulunamazsa sayfa bir kez yenilenir.
function later(load: () => Promise<any>, name: string) {
  return lazy(() => load().then((m) => { sessionStorage.removeItem('nt_chunk_reload'); return { default: m[name] }; }).catch((e) => {
    if (!sessionStorage.getItem('nt_chunk_reload')) { sessionStorage.setItem('nt_chunk_reload', '1'); location.reload(); return new Promise<any>(() => {}); }
    throw e;
  }));
}
const auth_ = () => import('./pages-auth'), admin = () => import('./pages-admin'), vazife = () => import('./pages-vazife'), ev = () => import('./pages-ev');
const oku = () => import('./pages-oku'), kuran_ = () => import('./pages-kuran'), program = () => import('./pages-program'), hatim = () => import('./pages-hatim'), etkinlik = () => import('./pages-etkinlik');
const vakit_ = () => import('./pages-vakit');
const bahce_ = () => import('./pages-bahce');
const rapor_ = () => import('./pages-rapor');
const sohbet_ = () => import('./pages-sohbet');
const oneri_ = () => import('./pages-oneri');
const Oneri = later(oneri_, 'Oneri'), OneriYonetim = later(oneri_, 'OneriYonetim');
const Login = later(auth_, 'Login'), Join = later(auth_, 'Join'), Setup = later(auth_, 'Setup'), Pending = later(auth_, 'Pending'), Tamamla = later(auth_, 'Tamamla'), HedefIlk = later(auth_, 'HedefIlk'), BildirimIlk = later(auth_, 'BildirimIlk');
const Panel = later(admin, 'Panel'), Members = later(admin, 'Members'), MemberDetail = later(admin, 'MemberDetail'), Approvals = later(admin, 'Approvals');
const OkumaTakibi = later(admin, 'OkumaTakibi'), OkumaGirisi = later(admin, 'OkumaGirisi'), EtkinlikSorumlulari = later(admin, 'EtkinlikSorumlulari'), Groups = later(admin, 'Groups'), Announce = later(admin, 'Announce'), Settings = later(admin, 'Settings'), CreateMenu = later(admin, 'CreateMenu');
const Vazifeler = later(vazife, 'Vazifeler'), Cizelge = later(vazife, 'Cizelge'), VazifeTanim = later(vazife, 'VazifeTanim'), EvDersi = later(ev, 'EvDersi'), EvSira = later(ev, 'EvSira');
const Program = later(program, 'Program'), DersSayfasi = later(program, 'DersSayfasi'), ProgramYonetim = later(program, 'ProgramYonetim');
const Hatim = later(hatim, 'Hatim'), HatimHome = later(hatim, 'HatimHome'), HatimTakip = later(hatim, 'HatimTakip'), HatimAc = later(hatim, 'HatimAc');
const Etkinlikler = later(etkinlik, 'Etkinlikler'), EtkinlikDetay = later(etkinlik, 'EtkinlikDetay'), Anket = later(etkinlik, 'Anket'), AnketForm = later(etkinlik, 'AnketForm');
const EtkinlikForm = later(etkinlik, 'EtkinlikForm'), EtkinlikYonetim = later(etkinlik, 'EtkinlikYonetim'), AracEslestir = later(etkinlik, 'AracEslestir'), OdemeTakip = later(etkinlik, 'OdemeTakip');
const Vakit = later(vakit_, 'Vakit'), Kible = later(vakit_, 'Kible');
const Bahce = later(bahce_, 'Bahce'), Rapor = later(rapor_, 'Rapor');
const Sohbetler = later(sohbet_, 'Sohbetler'), SohbetOda = later(sohbet_, 'SohbetOda'), SohbetAyar = later(sohbet_, 'SohbetAyar');
const KuranHome = later(kuran_, 'KuranHome'), KuranSayfa = later(kuran_, 'KuranSayfa');
const Isaretler = later(oku, 'Isaretler'), Kutuphane = later(oku, 'Kutuphane'), OkuKitap = later(oku, 'OkuKitap'), Oku = later(oku, 'Oku');
const Wait = () => <div className="center-pad"><Spinner /></div>;

function Root() {
  const [session, setSession] = useState(getSession());
  const [boot, setBoot] = useState(true);
  const [authErr, setAuthErr] = useState<string | null>(null);
  useEffect(() => onAuth(() => setSession(getSession())), []);
  useEffect(() => {
    const kod = new URLSearchParams(location.search).get('kod');
    if (kod) store.set('nt_kod', kod);
    auth.fromUrl().then((e) => setAuthErr(e)).catch((e) => setAuthErr(e.message)).finally(() => setBoot(false));
  }, []);
  if (boot) return <div className="center-full"><Spinner /></div>;
  if (!session) return <Suspense fallback={<div className="center-full"><Spinner /></div>}>{authErr && <p className="err top" role="alert">{authErr}</p>}<Login /></Suspense>;
  return <Member key={session.user.id} uid={session.user.id} />;
}

function Member({ uid }: { uid: string }) {
  const [mem, setMem] = useState<any>(() => store.get('nt_cache_mem'));
  const [err, setErr] = useState<string | null>(null);
  const route = useRoute();
  const reloadMem = useCallback(async () => { try { setMem(await db.membership()); setErr(null); } catch (e: any) { setErr(e.message); } }, []);
  useEffect(() => { reloadMem(); }, []);
  // Kurulu uygulamanın ilk açılışında bir kez bildirim izni (Play'deki Android uygulaması ya da ana ekrana eklenmiş)
  const [bIlk, setBIlk] = useState<boolean>(() => { try { return isStandalone() && 'Notification' in window && 'PushManager' in window && Notification.permission !== 'denied' && !store.get('nt_bildirim_ilk'); } catch { return false; } });
  // Durum çubuğundaki sıradaki vakit bildirimi (asama25): uygulama açıkken güncel tut
  useEffect(() => { durumYenile(); const iv = setInterval(() => durumYenile(), 60000); const v = () => { if (document.visibilityState === 'visible') durumYenile(); };
    document.addEventListener('visibilitychange', v); return () => { clearInterval(iv); document.removeEventListener('visibilitychange', v); }; }, []);
  if (!mem) return err ? <div className="center-full stack"><p className="err">{err}</p><button className="btn" onClick={reloadMem}>Tekrar dene</button></div> : <div className="center-full"><Spinner /></div>;
  if (mem.status === 'pending') return <Suspense fallback={<div className="center-full"><Spinner /></div>}><Pending mem={mem} reload={reloadMem} /></Suspense>;
  if (mem.status !== 'active') return <Suspense fallback={<div className="center-full"><Spinner /></div>}>{route === '/kurulum' ? <Setup mem={mem} reload={reloadMem} /> : <Join mem={mem} reload={reloadMem} />}</Suspense>;
  if (profilEksik(mem)) return <Suspense fallback={<div className="center-full"><Spinner /></div>}><Tamamla mem={mem} reload={reloadMem} /></Suspense>;
  // Yeni kardeş günlük okuma hedefini ilk açılışta bir kez kendisi seçer (asama28); eskiler için ana sayfada kart
  if (mem.okuma_takibi !== false && mem.hedef_belirlendi === false && mem.hedef_zorunlu === true) return <Suspense fallback={<div className="center-full"><Spinner /></div>}><HedefIlk mem={mem} reload={reloadMem} /></Suspense>;
  if (bIlk) return <Suspense fallback={<div className="center-full"><Spinner /></div>}><BildirimIlk done={() => setBIlk(false)} /></Suspense>;
  return <Shell mem={mem} uid={uid} reloadMem={reloadMem} />;
}

function Shell({ mem, uid, reloadMem }: { mem: any; uid: string; reloadMem: () => Promise<void> }) {
  const isBaskan = mem.role === 'baskan';
  const isLead = !!mem.is_lead;
  const isEtkinlik = isBaskan || !!mem.etkinlik_sorumlusu;
  const route = useRoute();
  const toast = useToast();
  const [mode, setModeState] = useState<'talebe' | 'yonetim'>(() => (isBaskan || isLead) ? (store.get('nt_mode') || 'yonetim') : 'talebe');
  const setMode = (m: 'talebe' | 'yonetim') => { store.set('nt_mode', m); setModeState(m); };
  const [bump, setBump] = useState(0);
  const refresh = useCallback(() => setBump((b) => b + 1), []);
  const [add, setAdd] = useState<{ open: boolean; preset: AddPreset }>({ open: false, preset: null });
  const [create, setCreate] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [queued, setQueued] = useState(queue.all().length);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine || queue.all().length === 0) { setQueued(queue.all().length); return; }
    const r = await queue.flush(); setQueued(queue.all().length);
    if (r.sent) toast({ text: `${r.sent} bekleyen kayıt gönderildi` });
    if (r.dropped) toast({ text: `${r.dropped} kayıt tarih sınırını geçtiği için gönderilemedi` });
    refresh();
  }, []);
  useEffect(() => {
    const on = () => { setOnline(true); syncNow(); }, off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    syncNow();
    const t = setInterval(() => setQueued(queue.all().length), 3000);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
  }, []);
  useEffect(() => { if ((route === '/' || route === '') && mode === 'yonetim' && (isBaskan || isLead)) go('/y'); }, []);
  // Tek anahtar: yönetim sayfasına girince yönetim menüsü, kendi sayfana dönünce talebe menüsü
  const firstRoute = useRef(true);
  useEffect(() => {
    if (firstRoute.current) { firstRoute.current = false; return; }
    if (!(isBaskan || isLead)) return;
    if (route.startsWith('/y') && mode !== 'yonetim') setMode('yonetim');
    else if ((route === '/' || route.startsWith('/kulliyat') || route.startsWith('/oku') || route.startsWith('/kuran')) && mode !== 'talebe') setMode('talebe');
  }, [route]);

  const adminRoute = route.startsWith('/y');
  // Etkinlik sorumlusu talebe menüsünde kalır ama etkinlik/anket yönetim sayfalarına girebilir
  const etkRoute = route.startsWith('/y/etkinlik/') || route.startsWith('/y/anket/');
  useEffect(() => { if (adminRoute && !(isBaskan || isLead) && !(isEtkinlik && etkRoute)) go('/'); }, [route]);
  const showAdminNav = mode === 'yonetim' && (isBaskan || isLead);

  let page: any;
  const m = route.match(/^\/kulliyat\/(.+)$/), md = route.match(/^\/y\/talebe\/(.+)$/), mev = route.match(/^\/ev\/(.+)$/), mevs = route.match(/^\/evsira\/(.+)$/);
  const mh = route.match(/^\/hatim\/([0-9a-f-]{36})$/), myh = route.match(/^\/y\/hatim\/([0-9a-f-]{36})(\/duzenle)?$/);
  const me_ = route.match(/^\/etkinlik\/([0-9a-f-]{36})$/), ma = route.match(/^\/anket\/([0-9a-f-]{36})$/), mey = route.match(/^\/y\/etkinlik\/([0-9a-f-]{36})(\/duzenle|\/arac|\/odeme)?$/), mnew = route.match(/^\/y\/etkinlik\/yeni(?:\/(anket|kopya)\/([0-9a-f-]{36}))?$/);
  const mkr = route.match(/^\/kuran\/(\d+)$/);
  const mok = route.match(/^\/oku\/(\d+)(?:\/(\d+))?$/);
  const msoh = route.match(/^\/sohbet\/([0-9a-f-]{36})$/);
  const mders = route.match(/^\/ders\/([^/]+)\/(\d{4}-\d{2}-\d{2})$/), mprog = route.match(/^\/y\/program(?:\/(yeni|istisna))?$/);
  if (route === '/' || route === '') page = <Home />;
  else if (route === '/kulliyat' || route === '/oku') page = <Kutuphane />;
  else if (route === '/fihrist') page = <FihristListe />;
  else if (route === '/kuran') page = <KuranHome />;
  else if (mkr) page = <KuranSayfa key={route} p={Number(mkr[1])} />;
  else if (route === '/vakit') page = <Vakit />;
  else if (route === '/bahce') page = <Bahce />;
  else if (route === '/vakit/kible') page = <Kible />;
  else if (route === '/oku/isaretler') page = <Isaretler />;
  else if (mok) page = mok[2] ? <Oku key={route} b={Number(mok[1])} s={Number(mok[2])} /> : <OkuKitap b={Number(mok[1])} />;
  else if (m) page = <Fihrist id={m[1]} />;
  else if (route === '/dershane') page = <Dershane />;
  else if (route === '/gelen') page = <Inbox />;
  else if (route === '/sohbet') page = <Sohbetler />;
  else if (msoh) page = <SohbetOda key={msoh[1]} id={msoh[1]} />;
  else if (route === '/y/sohbet' && isBaskan) page = <SohbetAyar />;
  else if (route === '/profil') page = <Profile />;
  else if (route === '/hedef') page = <Target />;
  else if (route === '/oneri') page = <Oneri />;
  else if (route === '/y/oneriler' && isBaskan) page = <OneriYonetim />;
  else if (route === '/y/etkinlik-sorumlulari' && isBaskan) page = <EtkinlikSorumlulari />;
  else if (route === '/y/okuma-takibi' && isBaskan) page = <OkumaTakibi />;
  else if (route === '/y/okuma-girisi') page = <OkumaGirisi />;
  else if (route === '/vazife') page = <Vazifeler />;
  else if (route === '/vazife/cizelge') page = <Cizelge />;
  else if (route === '/program') page = <Program />;
  else if (route === '/etkinlik') page = <Etkinlikler />;
  else if (me_) page = <EtkinlikDetay id={me_[1]} />;
  else if (ma) page = <Anket id={ma[1]} />;
  else if (route === '/y/anket/yeni' && isEtkinlik) page = <AnketForm />;
  else if (mnew && isEtkinlik) page = <EtkinlikForm key={route} pollId={mnew[1] === 'anket' ? mnew[2] : undefined} copyId={mnew[1] === 'kopya' ? mnew[2] : undefined} />;
  else if (mey && isEtkinlik) page = mey[2] === '/duzenle' ? <EtkinlikForm key={route} id={mey[1]} /> : mey[2] === '/arac' ? <AracEslestir id={mey[1]} /> : mey[2] === '/odeme' ? <OdemeTakip id={mey[1]} /> : <EtkinlikYonetim id={mey[1]} />;
  else if (route === '/hatim') page = <HatimHome />;
  else if (mh) page = <Hatim id={mh[1]} />;
  else if (route === '/y/hatim/yeni' && isBaskan) page = <HatimAc />;
  else if (myh && isBaskan) page = myh[2] ? <HatimAc key={route} id={myh[1]} /> : <HatimTakip id={myh[1]} />;
  else if (mders) page = <DersSayfasi id={mders[1]} date={mders[2]} />;
  else if (mprog && isBaskan) page = <ProgramYonetim key={route} open={mprog[1]} />;
  else if (mev) page = <EvDersi id={mev[1]} />;
  else if (mevs) page = <EvSira id={mevs[1]} />;
  else if (route === '/y/vazifeler' && isBaskan) page = <VazifeTanim />;
  else if (route === '/y') page = <Panel />;
  else if (route === '/y/talebeler') page = <Members />;
  else if (route === '/y/rapor') page = <Rapor />;
  else if (md) page = <MemberDetail id={md[1]} />;
  else if (route === '/y/onaylar' && isBaskan) page = <Approvals />;
  else if (route === '/y/gruplar' && isBaskan) page = <Groups />;
  else if (route === '/y/duyuru' && isBaskan) page = <Announce />;
  else if (route === '/y/ayarlar' && isBaskan) page = <Settings />;
  else page = <Home />;

  const ctx = { mem, uid, reloadMem, openAdd: (p?: AddPreset) => setAdd({ open: true, preset: p || null }), bump, refresh, mode, setMode, online, queued, syncNow, isBaskan, isLead, isEtkinlik };
  const pending = store.get('nt_cache_sum')?.pending || 0;

  const Tab = ({ to, icon, label, badge, match }: { to: string; icon: any; label: string; badge?: number; match?: string[] }) => {
    const active = to === '/' ? route === '/' : to === '/y' ? route === '/y' : (match || [to]).some((x) => route.startsWith(x));
    return <a href={'#' + to} className={'tab' + (active ? ' on' : '')} aria-current={active ? 'page' : undefined}>{icon}<span>{label}</span>{badge ? <i className="tab-badge">{badge}</i> : null}</a>;
  };

  return (
    <AppCtx.Provider value={ctx}>
      {!online && <div className="offline"><LuWifiOff size={14} /> Çevrimdışısın · kayıtların bağlantı gelince gönderilecek</div>}
      <main className={'main' + (msoh ? ' chat-main' : '')}><Suspense fallback={<Wait />}>{page}</Suspense></main>
      {!msoh && <nav className="nav" aria-label={showAdminNav ? 'Yönetici menüsü' : 'Ana menü'}>
        {showAdminNav ? (
          <>
            <Tab to="/y" icon={<LuChartColumn size={20} />} label="Panel" badge={isBaskan ? pending : 0} />
            <Tab to="/y/talebeler" match={['/y/talebe', '/y/rapor']} icon={<LuUsers size={20} />} label="Talebeler" />
            <div className="fab-slot"><button className="fab" aria-label={isBaskan ? 'Oluştur' : 'Okuma ekle'} onClick={() => isBaskan ? setCreate(true) : setAdd({ open: true, preset: null })}><LuPlus size={24} /></button></div>
            {isBaskan ? <Tab to="/y/program" match={['/y/program', '/ders/', '/program', '/y/hatim', '/hatim', '/y/etkinlik', '/etkinlik', '/anket', '/y/anket']} icon={<LuCalendarDays size={20} />} label="Program" /> : <Tab to="/program" match={['/program', '/ders/', '/ev/', '/evsira/', '/vazife', '/dershane', '/hatim', '/etkinlik', '/anket']} icon={<LuCalendarDays size={20} />} label="Program" />}
            {isBaskan ? <Tab to="/vazife" match={['/vazife', '/y/vazifeler', '/ev/', '/evsira/']} icon={<LuHandHeart size={20} />} label="Vazifeler" /> : <Tab to="/profil" icon={<LuUser size={20} />} label="Profil" />}
          </>
        ) : (
          <>
            <Tab to="/" icon={<MihrabIcon />} label="Ana sayfa" />
            <Tab to="/kulliyat" match={['/kulliyat', '/oku', '/fihrist', '/kuran']} icon={<LuLibraryBig size={20} />} label="Kütüphane" />
            <div className="fab-slot"><button className="fab" aria-label="Okuma ekle" onClick={() => setAdd({ open: true, preset: null })}><LuPlus size={24} /></button></div>
            <Tab to="/program" match={['/program', '/ders/', '/ev/', '/evsira/', '/vazife', '/dershane', '/hatim', '/etkinlik', '/anket']} icon={<LuCalendarDays size={20} />} label="Program" />
            <Tab to="/profil" icon={<LuUser size={20} />} label="Profil" />
          </>
        )}
      </nav>}
      <Sheet open={add.open} onClose={() => setAdd({ open: false, preset: null })} title="Okuma ekle">
        <AddReading preset={add.preset} onClose={() => setAdd({ open: false, preset: null })} />
      </Sheet>
      <Sheet open={create} onClose={() => setCreate(false)} title="Oluştur"><Suspense fallback={<Wait />}><CreateMenu close={() => setCreate(false)} /></Suspense></Sheet>
    </AppCtx.Provider>
  );
}

applyLook();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyLook);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
createRoot(document.getElementById('root')!).render(<ToastHost><Root /></ToastHost>);
