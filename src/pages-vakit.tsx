// Namaz vakitleri: sıradaki vakit, kıble, özel vakitler, imsakiye, dinî günler, konum ve vakit bildirimi.
// Hesap telefonda (src/vakit.ts, Diyanet yöntemi); bildirim sunucudan (vakit_bildirim + vakit_push).
import { useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { LuMapPin, LuSlidersHorizontal, LuCalendarDays, LuMoon, LuCompass, LuSparkle, LuCloudMoon, LuSunrise, LuSun, LuSunset, LuMoonStar,
  LuChevronLeft, LuChevronRight, LuLocateFixed, LuBellRing, LuInfo, LuSunDim } from 'react-icons/lu';
import { db } from './lib';
import { Header, Sheet, Seg, useToast, go, back } from './ui';
import { useNow, useYer } from './core';
import { usePush } from './pages-kolay';
import { KINDS, KNAME, Kind, times, hm, nextPrayer, left, dayOf, addDay, dayKey, Day, special, hijriText, HAY, hijri, diniGunler, qibla, yon, sunInQibla,
  CITY, setYer, getYer, nearestCity, Yer, AYET_NAMAZ } from './vakit';

const ICON: Record<Kind, any> = { imsak: LuCloudMoon, gunes: LuSunrise, ogle: LuSun, ikindi: LuSunDim, aksam: LuSunset, yatsi: LuMoonStar };
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUNLER = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const GUN_UZUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const dow = (d: Day) => new Date(Date.UTC(d.y, d.m, d.d)).getUTCDay();
const dText = (d: Day, wd = false) => `${d.d} ${AYLAR[d.m]} ${d.y}${wd ? ' ' + GUN_UZUN[dow(d)] : ''}`;
const diffDays = (a: Day, b: Day) => Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(a.y, a.m, a.d)) / 864e5);
type Panel = null | 'ozel' | 'imsakiye' | 'dini' | 'ayar';

export function Vakit() {
  const y = useYer(), now = useNow(10000);
  const [panel, setPanel] = useState<Panel>(null);
  const today = dayOf(now);
  const n = nextPrayer(y.lat, y.lng, now), l = left(n.at.getTime() - now.getTime());
  const t = n.today;
  const ayet = AYET_NAMAZ[(today.d + today.m) % AYET_NAMAZ.length];
  const upcoming = useMemo(() => {
    const all = [...diniGunler(today.y), ...diniGunler(today.y + 1)], g = all.find((x) => diffDays(today, x.end || x.start) >= 0);
    return g ? { ...g, name: all.filter((x) => dayKey(x.start) === dayKey(g.start)).map((x) => x.name).join(' · ') } : null;
  }, [dayKey(today)]);
  const upDays = upcoming ? diffDays(today, upcoming.start) : 0;
  return (
    <div className="page">
      <Header title="Namaz vakitleri" onBack={() => back('/')} />
      <section className="vk-hero">
        <div className="vk-next">
          <span className="vk-ic-big" aria-hidden="true"><LuMoonStar size={30} /></span>
          <div className="vk-next-t"><span className="vk-cap">Sıradaki vakit</span><b>{KNAME[n.kind]} <span>{hm(n.at)}</span></b></div>
          <div className="vk-left" aria-label={`${l.text} kaldı`}>{l.h > 0 && <><b>{l.h}</b><small>sa</small></>}<b>{l.m}</b><small>dk</small></div>
        </div>
        <div className="vk-line" />
        <div className="vk-loc">
          <button className="vk-place" onClick={() => setPanel('ayar')}><LuMapPin size={18} /> <b>{y.label}</b>{y.mode === 'gps' && <small>konumun</small>}</button>
          <button className="vk-gear" aria-label="Vakit ayarları" onClick={() => setPanel('ayar')}><LuSlidersHorizontal size={20} /></button>
        </div>
        <div className="vk-date"><span><LuCalendarDays size={15} /> {dText(today)}</span><span className="gold"><LuMoon size={14} /> {hijriText(today)}</span></div>
        <div className="vk-times" role="list">
          {KINDS.map((k) => { const I = ICON[k]; const on = k === n.cur; return (
            <div key={k} role="listitem" className={'vk-cell' + (on ? ' on' : '') + (t[k] < now && !on ? ' past' : '')} aria-current={on ? 'true' : undefined}>
              <I size={24} /><span>{KNAME[k]}</span><b>{hm(t[k])}</b>
            </div>); })}
        </div>
        <div className="vk-acts">
          <button onClick={() => go('/vakit/kible')}><LuCompass size={20} /> Kıble bul</button>
          <button onClick={() => setPanel('ozel')}><LuSparkle size={20} /> Özel vakitler</button>
          <button onClick={() => setPanel('imsakiye')}><LuCalendarDays size={20} /> İmsakiye</button>
          <button onClick={() => setPanel('dini')}><LuMoon size={20} /> Dinî günler</button>
        </div>
      </section>

      <section className="vk-ayet"><p>“{ayet[0]}”</p><small>{ayet[1]} · Diyanet meali</small></section>

      {upcoming && (
        <button className="card row-card" onClick={() => setPanel('dini')}>
          <span className="row-ic gold"><LuMoon size={20} /></span>
          <span className="row-t"><span className="muted small">{upDays <= 0 ? 'Bugün' : upDays === 1 ? 'Yarın' : `${upDays} gün sonra`} · {dText(upcoming.start)}</span><b>{upcoming.name}</b></span>
          <LuChevronRight size={20} />
        </button>
      )}
      <BildirimOzet open={() => setPanel('ayar')} />
      <p className="note center">Diyanet İşleri Başkanlığı hesap yöntemiyle telefonda hesaplanır; Diyanet takviminden 1-2 dakika farklı olabilir.</p>

      <Sheet open={panel === 'ozel'} onClose={() => setPanel(null)} title="Özel vakitler"><Ozel y={y} now={now} /></Sheet>
      <Sheet open={panel === 'imsakiye'} onClose={() => setPanel(null)} title="İmsakiye"><Imsakiye y={y} today={today} /></Sheet>
      <Sheet open={panel === 'dini'} onClose={() => setPanel(null)} title="Dinî günler"><Dini today={today} /></Sheet>
      <Sheet open={panel === 'ayar'} onClose={() => setPanel(null)} title="Vakit ayarları"><Ayar y={y} /></Sheet>
    </div>
  );
}

// ---------- Özel vakitler ----------
function Ozel({ y, now }: { y: Yer; now: Date }) {
  const today = dayOf(now);
  // Gece yarısından sonra "bu gece" dünkü akşamla başlar
  const nightDay = now < times(y.lat, y.lng, today).imsak ? addDay(today, -1) : today;
  const sd = special(y.lat, y.lng, today), sn = special(y.lat, y.lng, nightDay);
  const row = ([name, a, b]: [string, Date, Date | null], i: number) => {
    const on = b ? now >= a && now < b : false;
    return <div key={i} className={'oz-i' + (on ? ' on' : '')}><span>{name}</span><b>{hm(a)}{b ? ` – ${hm(b)}` : ''}</b></div>;
  };
  return (
    <div className="stack">
      <p className="muted center small">{dText(today, true)} · {hijriText(today)} · {y.label}</p>
      <div className="oz">
        <div><h3>Gündüz</h3>{sd.gunduz.map(row)}</div>
        <div><h3>Gece</h3>{sn.gece.map(row)}</div>
      </div>
      <p className="muted small">Kerahat vakitlerinde namaz kılmak mekruhtur. Gece bölümleri akşamdan ertesi imsaka kadar olan süreye göre hesaplanır; teheccüd için gecenin son üçte biri tavsiye edilir.</p>
    </div>
  );
}

// ---------- İmsakiye ----------
function Imsakiye({ y, today }: { y: Yer; today: Day }) {
  const [ym, setYm] = useState({ y: today.y, m: today.m });
  const days: Day[] = [];
  for (let d = { y: ym.y, m: ym.m, d: 1 }; d.m === ym.m; d = addDay(d, 1)) days.push(d);
  const move = (k: number) => setYm((p) => { const x = new Date(Date.UTC(p.y, p.m + k, 1)); return { y: x.getUTCFullYear(), m: x.getUTCMonth() }; });
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector('.today')?.scrollIntoView({ block: 'center' }); }, [ym.m]);
  return (
    <div className="stack">
      <div className="ims-h">
        <button className="icon-btn" aria-label="Önceki ay" onClick={() => move(-1)}><LuChevronLeft size={20} /></button>
        <div className="center"><b>{AYLAR[ym.m]} {ym.y}</b><span className="muted small block"><LuMapPin size={12} className="inl" /> {y.label}</span></div>
        <button className="icon-btn" aria-label="Sonraki ay" onClick={() => move(1)}><LuChevronRight size={20} /></button>
      </div>
      <div className="ims" ref={ref} role="table" aria-label={`${AYLAR[ym.m]} ${ym.y} imsakiyesi`}>
        <div className="ims-r head" role="row"><span role="columnheader" />{KINDS.map((k) => <span key={k} role="columnheader">{KNAME[k]}</span>)}</div>
        {days.map((d) => { const t = times(y.lat, y.lng, d); const isT = dayKey(d) === dayKey(today); const h = hijri(d); return (
          <Fragment key={d.d}>
            {h && h.d === 1 && <div role="row" className="ims-hm"><span role="cell"><LuMoon size={12} className="inl" /> 1 {HAY[h.m - 1]} {h.y}</span></div>}
            <div role="row" className={'ims-r' + (isT ? ' today' : '') + (dow(d) === 5 ? ' cuma' : '')}>
              <span role="cell" className="ims-d"><b>{String(d.d).padStart(2, '0')}</b><small>{GUNLER[dow(d)]}</small></span>
              {KINDS.map((k) => <span key={k} role="cell">{hm(t[k])}</span>)}
            </div>
          </Fragment>); })}
      </div>
    </div>
  );
}

// ---------- Dinî günler ----------
function Dini({ today }: { today: Day }) {
  const [yr, setYr] = useState(today.y);
  const list = useMemo(() => diniGunler(yr), [yr]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector('.next')?.scrollIntoView({ block: 'center' }); }, [yr]);
  let marked = false;
  const h1 = hijri({ y: yr, m: 0, d: 1 }), h2 = hijri({ y: yr, m: 11, d: 31 });
  return (
    <div className="stack">
      <div className="ims-h">
        <button className="icon-btn" aria-label="Önceki yıl" onClick={() => setYr(yr - 1)}><LuChevronLeft size={20} /></button>
        <div className="center"><b>{yr}</b>{h1 && h2 && <span className="muted small block">Hicrî {h1.y}{h2.y !== h1.y ? ` – ${h2.y}` : ''}</span>}</div>
        <button className="icon-btn" aria-label="Sonraki yıl" onClick={() => setYr(yr + 1)}><LuChevronRight size={20} /></button>
      </div>
      <div className="dg" ref={ref}>
        {list.map((g, i) => {
          const dd = diffDays(today, g.start), past = diffDays(today, g.end || g.start) < 0;
          const isNext = !past && !marked; if (isNext) marked = true;
          return (
            <div key={i} className={'dg-i' + (past ? ' past' : '') + (isNext ? ' next' : '')}>
              <span className="dg-dot" aria-hidden="true" />
              <div className="dg-t"><b>{g.name}</b>
                <span>{g.end ? `${g.start.d}–${g.end.d} ${AYLAR[g.end.m]} ${GUN_UZUN[dow(g.start)]}–${GUN_UZUN[dow(g.end)]}` : `${dText(g.start)} ${GUN_UZUN[dow(g.start)]}`}{g.gece ? ' (gecesi)' : ''}</span>
                <span className="muted">{g.hijri}</span></div>
              {!past && <span className="dg-n">{dd <= 0 ? 'Bugün' : dd === 1 ? 'Yarın' : `${dd} gün`}</span>}
            </div>
          );
        })}
      </div>
      <p className="muted small">2026-2027 tarihleri Diyanet İşleri Başkanlığı'nın yayımladığı dinî günler takvimiyle karşılaştırıldı. Sonraki yıllar hesaplamadır; Diyanet ilan ettiğinde bir gün oynayabilir. Kandiller, yazılı günün akşamı (gecesi) idrak edilir.</p>
    </div>
  );
}

// ---------- Ayarlar: konum, ana sayfa, bildirim ----------
type Pref = { on: boolean; before: number };
type Prefs = Partial<Record<Kind | 'cuma', Pref>>;
const BEFORE = [0, 5, 10, 15, 20, 30, 45, 60];
function Ayar({ y }: { y: Yer }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const locate = () => {
    if (!navigator.geolocation) { toast({ text: 'Bu telefonda konum bulunamıyor.' }); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition((p) => {
      const lat = Math.round(p.coords.latitude * 1000) / 1000, lng = Math.round(p.coords.longitude * 1000) / 1000;
      const near = nearestCity(lat, lng);
      setYer({ ...y, mode: 'gps', lat, lng, city: near, label: `${near} yakını`, acc: Math.round(p.coords.accuracy) });
      setBusy(false); toast({ text: 'Konumuna göre hesaplanıyor' }); syncLoc();
    }, () => { setBusy(false); toast({ text: 'Konum izni verilmedi. Şehir seçebilirsin.' }); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  };
  const pickCity = (c: string) => { setYer({ ...y, mode: 'sehir', city: c, lat: CITY[c][0], lng: CITY[c][1], label: c, acc: undefined }); syncLoc(); };
  return (
    <div className="stack">
      <span className="lbl">Konum</span>
      <Seg label="Konum" items={[['sehir', 'Şehir'], ['gps', 'Konumum']]} value={y.mode} set={(v) => v === 'gps' ? locate() : pickCity(y.city)} />
      {y.mode === 'sehir' ? (
        <select className="inp" aria-label="Şehir" value={y.city} onChange={(e) => pickCity(e.target.value)}>{Object.keys(CITY).sort((a, b) => a.localeCompare(b, 'tr')).map((c) => <option key={c}>{c}</option>)}</select>
      ) : (
        <div className="row-between"><span className="muted small">{y.label}{y.acc ? ` · ±${y.acc} m` : ''}</span><button className="btn btn-ghost sm" disabled={busy} onClick={locate}><LuLocateFixed size={16} /> {busy ? 'Bulunuyor…' : 'Yenile'}</button></div>
      )}
      <span className="muted small">Şehir seçiliyse il merkezine göre hesaplanır. İlçede oturuyorsan "Konumum" daha doğru sonuç verir.</span>
      <label className="check"><input type="checkbox" checked={y.home} onChange={(e) => setYer({ ...y, home: e.target.checked })} /> <span>Ana sayfada göster<small className="muted block">Sıradaki vakit ve kalan süre ana sayfada bir satır olarak görünür</small></span></label>
      <BildirimAyar y={y} />
    </div>
  );
}
// Konum değişince bildirim ayarındaki konumu da güncelle (bildirim açıksa)
async function syncLoc() {
  try { const r = await db.vakitBildirim(); if (r && r.prefs && Object.values(r.prefs as Prefs).some((p) => p?.on)) { const y = getYer(); await db.vakitBildirimSave(r.prefs, y.lat, y.lng, y.label); } } catch { /* sessiz */ }
}

function useBildirim() {
  const [st, setSt] = useState<{ prefs: Prefs } | null>(null);
  const load = () => db.vakitBildirim().then((r: any) => setSt({ prefs: (r && r.prefs) || {} })).catch(() => setSt({ prefs: {} }));
  useEffect(() => { load(); }, []);
  return { st, setSt, load };
}
function BildirimOzet({ open }: { open: () => void }) {
  const { st } = useBildirim();
  const on = st ? (Object.entries(st.prefs) as [string, Pref][]).filter(([, p]) => p?.on).map(([k]) => k === 'cuma' ? 'Cuma' : KNAME[k as Kind]) : [];
  return (
    <button className="card row-card" onClick={open}>
      <span className="row-ic"><LuBellRing size={20} /></span>
      <span className="row-t"><b>Vakit bildirimi</b><span className="muted small">{!st ? '…' : on.length ? on.join(', ') : 'Kapalı · vakit girince ya da girmeden önce telefona bildirim'}</span></span>
      <LuChevronRight size={20} />
    </button>
  );
}
function BildirimAyar({ y }: { y: Yer }) {
  const toast = useToast();
  const push = usePush();
  const { st, setSt } = useBildirim();
  const [open, setOpen] = useState<string | null>(null);
  const save = async (prefs: Prefs) => {
    setSt({ prefs });
    try { await db.vakitBildirimSave(prefs, y.lat, y.lng, y.label); } catch (e: any) { toast({ text: e.message }); }
  };
  const set = (k: Kind | 'cuma', p: Partial<Pref>) => { const cur = st?.prefs[k] || { on: false, before: k === 'cuma' ? 45 : 15 }; save({ ...(st?.prefs || {}), [k]: { ...cur, ...p } }); };
  const today = times(y.lat, y.lng, dayOf());
  return (
    <section className="stack vb">
      <h3 className="h2"><LuBellRing size={18} className="inl" /> Vakit bildirimi</h3>
      {push.state !== 'on' ? (
        <div className="stack">
          <span className="muted small">Vakit bildirimi için önce bu telefonda bildirimleri açman gerekiyor.</span>
          {push.state === 'off' && <button className="btn" onClick={async () => { const r = await push.enable().catch(() => 'no'); toast({ text: r === 'ok' ? 'Bildirimler açıldı' : 'İzin verilmedi' }); }}>Bildirimleri aç</button>}
          {push.state === 'install' && <span className="muted small">iPhone'da önce uygulamayı ana ekrana ekle (Profil › Uygulamayı telefona kur).</span>}
          {push.state === 'denied' && <span className="warn-t small">Bildirim izni kapalı; telefonun ayarlarından izin ver.</span>}
        </div>
      ) : !st ? <span className="muted small">Yükleniyor…</span> : (
        <div className="vb-list">
          {([...KINDS, 'cuma'] as (Kind | 'cuma')[]).map((k) => {
            const p = st.prefs[k] || { on: false, before: k === 'cuma' ? 45 : 15 };
            const name = k === 'cuma' ? 'Cuma namazı' : KNAME[k];
            const sub = !p.on ? 'Kapalı' : p.before ? `Vaktinde ve ${p.before} dk önce` : 'Vaktinde';
            return (
              <div key={k} className={'vb-i' + (p.on ? ' on' : '')}>
                <div className="vb-row">
                  <button className="vb-name" onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k}><b>{name}</b><span>{sub}</span></button>
                  <label className="sw" aria-label={`${name} bildirimi`}><input type="checkbox" checked={p.on} onChange={(e) => { set(k, { on: e.target.checked }); if (e.target.checked) setOpen(k); }} /><i /></label>
                </div>
                {open === k && p.on && (
                  <div className="vb-more">
                    {k !== 'cuma' && <span className="muted small">Bugün {hm(today[k])}{p.before ? ` · ön uyarı ${hm(new Date(today[k].getTime() - p.before * 60e3))}` : ''}</span>}
                    {k === 'cuma' && <span className="muted small">Cuma günleri öğle bildiriminin yerine geçer.</span>}
                    <span className="lbl">Ne kadar önce</span>
                    <div className="chips">{BEFORE.map((b) => <button key={b} className={'chip' + (p.before === b ? ' on' : '')} onClick={() => set(k, { before: b })}>{b ? `${b} dk` : 'Yalnız vaktinde'}</button>)}</div>
                  </div>
                )}
              </div>
            );
          })}
          <p className="muted small"><LuInfo size={13} className="inl" /> Bildirim telefonun bildirim sesiyle gelir; ezan sesi çalınamaz (uygulama tarayıcıdan kurulduğu için). Vakit bildirimleri gece sessiz saatinden etkilenmez. Bildirim için seçtiğin konum ({y.label}) sunucuda saklanır.</p>
        </div>
      )}
    </section>
  );
}

// ---------- Kıble ----------
export function Kible() {
  const y = useYer(), now = useNow(30000);
  const q = qibla(y.lat, y.lng);
  const [hd, setHd] = useState<number | null>(null);
  const [state, setState] = useState<'wait' | 'ok' | 'need' | 'none'>('wait');
  const sm = useRef<number | null>(null);
  const aligned = useRef(false);
  const start = () => {
    const on = (e: any) => {
      let h: number | null = null;
      if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
      else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;
      if (h == null) return;
      h = (h + ((screen.orientation && screen.orientation.angle) || 0) + 360) % 360;
      // Yumuşatma (açı üzerinde)
      if (sm.current == null) sm.current = h; else { const d = ((h - sm.current + 540) % 360) - 180; sm.current = (sm.current + d * 0.25 + 360) % 360; }
      setHd(sm.current); setState('ok');
    };
    window.addEventListener('deviceorientationabsolute', on as any);
    window.addEventListener('deviceorientation', on as any);
    const tm = setTimeout(() => setState((s) => (s === 'wait' ? 'none' : s)), 2500);
    return () => { clearTimeout(tm); window.removeEventListener('deviceorientationabsolute', on as any); window.removeEventListener('deviceorientation', on as any); };
  };
  // Önce doğrudan dene (Android); olay gelmezse ve izin isteniyorsa (iPhone) düğme göster
  useEffect(() => {
    const stop = start();
    const DO: any = (window as any).DeviceOrientationEvent;
    const t = DO && typeof DO.requestPermission === 'function' ? setTimeout(() => setState((s) => (s === 'ok' ? s : 'need')), 1200) : null;
    return () => { if (t) clearTimeout(t); stop(); };
  }, []);
  const ask = async () => { try { const r = await (window as any).DeviceOrientationEvent.requestPermission(); if (r === 'granted') { setState('wait'); setTimeout(() => setState((s) => (s === 'wait' ? 'none' : s)), 2500); } else setState('none'); } catch { setState('none'); } };
  const heading = hd ?? 0;
  const rel = ((q.bearing - heading + 540) % 360) - 180;
  const ok = state === 'ok' && Math.abs(rel) <= 4;
  useEffect(() => { if (ok && !aligned.current) { try { navigator.vibrate?.(30); } catch { /* yok */ } } aligned.current = ok; }, [ok]);
  const sunT = sunInQibla(y.lat, y.lng, dayOf(now));
  const R = 132, C = 160;
  const pt = (ang: number, r: number) => [C + r * Math.sin(ang * Math.PI / 180), C - r * Math.cos(ang * Math.PI / 180)];
  const arc = (() => { if (state !== 'ok' || Math.abs(rel) < 1) return ''; const [x1, y1] = pt(0, R), [x2, y2] = pt(rel, R); return `M${x1} ${y1} A${R} ${R} 0 ${Math.abs(rel) > 180 ? 1 : 0} ${rel > 0 ? 1 : 0} ${x2} ${y2}`; })();
  return (
    <div className="page kible">
      <Header title="Kıble yönü" onBack={() => back('/vakit')} />
      <p className="muted center small"><LuMapPin size={13} className="inl" /> {y.label}{y.acc ? ` · ±${y.acc} m` : ''}</p>
      <div className={'kb-dial' + (ok ? ' ok' : '')}>
        <svg viewBox="0 0 320 320" role="img" aria-label={state === 'ok' ? (ok ? 'Kıbleye dönüksün' : `${Math.round(Math.abs(rel))} derece ${rel > 0 ? 'sağa' : 'sola'} dön`) : `Kıble ${Math.round(q.bearing)} derece, ${yon(q.bearing)}`}>
          <circle cx={C} cy={C} r={150} className="kb-rim" />
          <circle cx={C} cy={C} r={122} className="kb-face" />
          {arc && <path d={arc} className="kb-arc" />}
          <g transform={`rotate(${-heading} ${C} ${C})`} style={{ transition: state === 'ok' ? 'transform .12s linear' : undefined }}>
            {Array.from({ length: 72 }, (_, i) => { const a = i * 5, big = a % 30 === 0, [x1, y1] = pt(a, 120), [x2, y2] = pt(a, big ? 104 : 112); return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={big ? 'kb-t big' : 'kb-t'} />; })}
            {(['K', 'D', 'G', 'B'] as const).map((s, i) => { const [x, yy] = pt(i * 90, 90); return <text key={s} x={x} y={yy} className={'kb-l' + (s === 'K' ? ' n' : '')} textAnchor="middle" dominantBaseline="central" transform={`rotate(${heading} ${x} ${yy})`}>{s}</text>; })}
            {(() => { const [x, yy] = pt(q.bearing, 132); return (
              <g transform={`translate(${x} ${yy}) rotate(${heading})`} className="kb-kaaba">
                <circle r="17" /><rect x="-8" y="-8" width="16" height="16" rx="1.5" /><rect x="-8" y="-4.5" width="16" height="3" className="kb-band" />
              </g>); })()}
          </g>
          <path d={`M${C - 11} 4 L${C + 11} 4 L${C} 24 Z`} className="kb-ptr" />
        </svg>
        <div className="kb-center">
          {state === 'ok' ? (ok ? <><b className="kb-big">✓</b><span>Kıbledesin</span></> : <><b className="kb-big">{Math.round(Math.abs(rel))}°</b><span>{rel > 0 ? 'Sağa dön' : 'Sola dön'}</span></>)
            : <><b className="kb-big">{Math.round(q.bearing)}°</b><span>{yon(q.bearing)}</span></>}
        </div>
      </div>
      {state === 'need' && <button className="btn btn-lg wide" onClick={ask}><LuCompass size={18} /> Pusulayı başlat</button>}
      {state === 'none' && <p className="muted center small">Bu cihazda pusula bulunamadı. Kuzeyi (K) bulup telefonu ona çevir; Kâbe işareti kıble yönünü gösterir.</p>}
      {state === 'ok' && <p className="muted center small">Telefonu yere paralel tut. Yön tutarsızsa telefonu havada 8 çizerek pusulayı ayarla; metal ve mıknatıstan uzak dur.</p>}
      <section className="card kb-info">
        <div className="kb-2">
          <div><span>Kıble</span><b>{Math.round(q.bearing)}°</b><small>{yon(q.bearing)}</small></div>
          <div><span>Kâbe</span><b>{Math.round(q.km).toLocaleString('tr-TR')} km</b><small>kuş uçuşu</small></div>
        </div>
        {sunT && <div className="kb-sun"><LuSun size={18} /><span>Güneş kıble yönünde</span><b>{hm(sunT)}</b></div>}
        {sunT && <span className="muted small">Bu saatte güneşe dönen kıbleye dönmüş olur; pusulasız da yön bulmanın sağlam yoludur.</span>}
      </section>
    </div>
  );
}
