// Sohbet ve yorumlar (1 Aralık 2026): Mesajlar listesi (/sohbet), sohbet odası (/sohbet/:id), ders ve etkinlik yorumları
// (Yorumlar bileşeni), okuma ekranından "Gönder" (GruptaPaylas), yönetici sohbet ayarları (/y/sohbet).
// Veri: supabase/asama13_sohbet.sql RPC'leri. Canlı güncelleme: canli.ts (yoksa aralıklı yenileme).
// Tikler ve "Kimler gördü" (asama22): tek gri gönderildi, çift gri herkese ulaştı, mavi herkes gördü; yalnız özel/grup/vakıf/duyuru.
// Kural: 18 yaşından küçük kardeşler özel mesaj gönderemez ve alamaz (veritabanında zorunlu).
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LuChevronLeft, LuBell, LuBellOff, LuPhone, LuSendHorizontal, LuPlus, LuX, LuReply, LuCopy, LuPin, LuPinOff, LuTrash2, LuFlag,
  LuMessageCircle, LuSquarePen, LuSearch, LuCheck, LuClock, LuArrowDown, LuCalendarDays, LuMegaphone, LuUsers, LuBookOpen, LuTent, LuEllipsis,
  LuShieldCheck, LuChevronRight, LuCheckCheck, LuEye } from 'react-icons/lu';
import { db, store, fmtDate, trToday } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Loading, Empty, Seg, useToast, go, back, MihrabIcon } from './ui';
import { MesajSekme, sohbetDurt } from './core';
import { canli, canliAcik } from './canli';

type Tepki = { e: string; n: number; ben: boolean; kim: string };
type Msg = { id: string; uid: string | null; ad: string; rol: string | null; metin: string; ek: any; yanit: { id: string; ad: string; metin: string } | null;
  soru: boolean; sabit: boolean; silindi: boolean; at: string; tepki: Tepki[] | null; cevaplandi: boolean | null; bekliyor?: boolean;
  d?: { t: number; u: number; o: number } | null };  // kendi mesajımda: t alıcı, u ulaşan, o gören
type Uye = { id: string; ad: string };
type Oda = { id: string; tur: string; mod: boolean; yazamaz: string | null; ben: string; bildirim: string; ref_id: string | null; ref_date: string | null;
  group_id: string | null; org: string | null; uyeler: Uye[] | null; baslik: string; alt: string; href?: string; karsi?: { id: string; ad: string; tel: string | null } };
type OdaVeri = { oda: Oda; sabit: { id: string; metin: string }[]; mesajlar: Msg[]; daha: boolean };

export const TEPKILER: [string, string][] = [['🤲', 'Âmin'], ['👍', 'Tamam'], ['❤️', 'Sevgi'], ['🌹', 'Maşallah'], ['😊', 'Sevindim']];
const HIZLI = ['Aleyküm selam', 'Allah razı olsun', 'Dua ediyorum', 'İnşallah', 'Âmin'];
const lf = (s: string) => (s || '').toLocaleLowerCase('tr');

// ---------- Küçük parçalar ----------
const hash = (s = '') => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
const bas = (ad = '') => ad.trim().split(/\s+/).slice(0, 2).map((w) => (w[0] || '').toLocaleUpperCase('tr')).join('') || '?';
export function Avatar({ id, ad, size = 40 }: { id?: string | null; ad: string; size?: number }) {
  return <span className={'av av' + (hash(id || ad) % 6)} style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden="true">{bas(ad)}</span>;
}
const TZ = 'Europe/Istanbul';
const gunOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso));
const saat = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
export function kisaZaman(iso: string) {
  const g = gunOf(iso), t = trToday(0);
  if (g === t) return saat(iso);
  if (g === trToday(1)) return 'Dün';
  if ((Date.parse(t) - Date.parse(g)) / 864e5 < 7) return new Date(iso).toLocaleDateString('tr-TR', { weekday: 'short', timeZone: TZ });
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: TZ });
}
const gunBaslik = (g: string) => (g === trToday(0) ? 'Bugün' : g === trToday(1) ? 'Dün' : fmtDate(g, { weekday: 'long', day: 'numeric', month: 'long' }));

// Metin: bağlantılar tıklanır, @anma vurgulanır
function Metin({ t, adlar }: { t: string; adlar: string[] }) {
  const re = useMemo(() => {
    const ns = [...adlar].filter(Boolean).sort((a, b) => b.length - a.length).map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`(https?:\\/\\/[^\\s<]+${ns.length ? '|@(?:' + ns.join('|') + ')' : ''}|@[\\p{L}]+)`, 'gu');
  }, [adlar.join('|')]);
  const parts = t.split(re);
  return <>{parts.map((p, i) => (i % 2 === 1
    ? p.startsWith('http') ? <a key={i} href={p} target="_blank" rel="noopener noreferrer">{p}</a> : <span key={i} className="anma">{p}</span>
    : <Fragment key={i}>{p}</Fragment>))}</>;
}

// Alıntıya dokununca kitabın başına değil, alıntılanan paragrafa git (okuma ekranı nt_oku_goto'yu okur)
function okuyaGit(ek: any) {
  const m = /^\/oku\/(\d+)\/(\d+)$/.exec(ek.href || '');
  if (m) sessionStorage.setItem('nt_oku_goto', JSON.stringify({ b: +m[1], s: +m[2], i: typeof ek.i === 'number' ? ek.i : null, t: ek.metin || '' }));
  go(ek.href);
}

const TUR_AD: Record<string, string> = { ders: 'DERS', sohbet: 'SOHBET', ev: 'EV DERSİ', etkinlik: 'ETKİNLİK', kamp: 'KAMP', gezi: 'GEZİ', vazife: 'VAZİFE', hatim: 'HATİM' };
function Ek({ ek }: { ek: any }) {
  if (!ek) return null;
  if (ek.t === 'alinti' || ek.t === 'ayet') return (
    <button className="ek-alinti" onClick={(e) => { e.stopPropagation(); if (ek.href) okuyaGit(ek); }} aria-label="Okuma ekranında, bu paragrafta aç">
      <span className="ek-k">{ek.t === 'ayet' ? 'ÂYET' : 'OKUMA EKRANINDAN'}</span>
      <span className="ek-q">“{ek.metin}”</span>
      <span className="ek-s">{ek.t === 'ayet' ? ek.kaynak : [ek.kitap, ek.bolum].filter(Boolean).join(' · ')}</span>
    </button>
  );
  if (ek.t === 'program') return (
    <div className="ek-prog">
      <span className="ek-k">{TUR_AD[ek.tur] || 'PROGRAM'}</span>
      <b>{ek.baslik}</b>
      {ek.alt && <span>{ek.alt}</span>}
      {ek.href && <button className="btn btn-gold sm" onClick={(e) => { e.stopPropagation(); go(ek.href); }}>Aç, katılımını bildir</button>}
    </div>
  );
  return null;
}

function Tepkiler({ m, onTepki }: { m: Msg; onTepki: (e: string) => void }) {
  if (!m.tepki?.length || m.silindi) return null;
  return (
    <div className="tp-sat">
      {m.tepki.map((t) => (
        <button key={t.e} className={'tp' + (t.ben ? ' ben' : '')} aria-pressed={t.ben} title={t.kim}
          aria-label={`${(TEPKILER.find((x) => x[0] === t.e) || [t.e, t.e])[1]}, ${t.n} kişi${t.ben ? ', sen de' : ''}`} onClick={() => onTepki(t.e)}>
          <span>{t.e}</span>{t.n > 1 || !t.ben ? <b>{t.n}</b> : null}
        </button>
      ))}
    </div>
  );
}

// Basılı tutunca menü (telefonda), sağ tıkla (bilgisayarda)
function useBasili(fn: () => void) {
  const t = useRef<any>(null), st = useRef<{ x: number; y: number } | null>(null), fired = useRef(0);
  const fire = () => { fired.current = Date.now(); try { navigator.vibrate?.(12); } catch {} fn(); };
  const stop = () => { clearTimeout(t.current); t.current = null; };
  return {
    onPointerDown: (e: React.PointerEvent) => { if (e.button) return; st.current = { x: e.clientX, y: e.clientY }; stop(); t.current = setTimeout(() => { t.current = null; fire(); }, 450); },
    onPointerMove: (e: React.PointerEvent) => { if (st.current && Math.hypot(e.clientX - st.current.x, e.clientY - st.current.y) > 10) stop(); },
    onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop,
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if (Date.now() - fired.current > 800) fire(); },
  };
}

// ---------- Oda verisi: ilk yükleme, yenileme, eski mesajlar, canlı akış ----------
function useOda(id: string | null) {
  const [d, setD] = useState<OdaVeri | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const oldest = useRef<string | null>(null), daha = useRef(false), okundu = useRef(''), busy = useRef(false), again = useRef(false);
  const son = useRef<OdaVeri | null>(null);
  son.current = d;
  const okudum = useCallback((v: OdaVeri) => {
    const son = v.mesajlar[v.mesajlar.length - 1]?.at || '';
    if (!id || document.visibilityState !== 'visible' || son === okundu.current) return;
    okundu.current = son; db.sohbetOkudum(id).then(sohbetDurt).catch(() => {});
  }, [id]);
  const load = useCallback(async (mode: 'ilk' | 'yenile' = 'yenile') => {
    if (!id) return;
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    try {
      const r: OdaVeri = await db.sohbetMesajlar(id, mode === 'yenile' ? oldest.current : null);
      if (mode === 'ilk' || !oldest.current) { oldest.current = r.mesajlar[0]?.at || null; daha.current = r.daha; }
      const v = { ...r, daha: daha.current };
      setD(v); setErr(null); okudum(v);
    } catch (e: any) { setErr(e.message); }
    finally { busy.current = false; if (again.current) { again.current = false; load('yenile'); } }
  }, [id, okudum]);
  const eski = useCallback(async () => {
    if (!id || !oldest.current) return;
    const r: OdaVeri = await db.sohbetMesajlar(id, null, oldest.current);
    oldest.current = r.mesajlar[0]?.at || oldest.current; daha.current = r.daha;
    setD((x) => (x ? { ...x, mesajlar: [...r.mesajlar, ...x.mesajlar], daha: r.daha } : x));
  }, [id]);
  useEffect(() => {
    if (!id) return;
    oldest.current = null; okundu.current = ''; setD(null); load('ilk');
    let t: any = null;
    const soon = () => { clearTimeout(t); t = setTimeout(() => load('yenile'), 250); };
    const off = canli('oda-' + id, 'sohbet_id=eq.' + id, soon);
    // Biri okudu / bildirim düştü: yalnız görülmeyi bekleyen kendi mesajım varsa tikleri yenile
    const bekleyen = () => !!son.current?.mesajlar.some((m) => m.d && m.d.t > 0 && m.d.o < m.d.t);
    const off2 = canli('durt-' + id, 'sohbet_id=eq.' + id, () => { if (bekleyen()) soon(); }, 'sohbet_durt');
    const iv = setInterval(() => { if (document.visibilityState === 'visible' && !canliAcik()) load('yenile'); }, 5000);
    const iv2 = setInterval(() => { if (document.visibilityState === 'visible') load('yenile'); }, 45000);
    const vis = () => { if (document.visibilityState === 'visible') load('yenile'); };
    document.addEventListener('visibilitychange', vis);
    return () => { off(); off2(); clearInterval(iv); clearInterval(iv2); clearTimeout(t); document.removeEventListener('visibilitychange', vis); };
  }, [id]);
  return { d, setD, err, load, eski };
}

// Tepkiyi beklemeden ekranda göster (sonra sunucudan doğrusu gelir)
function tepkiYerel(list: Msg[], mid: string, e: string): Msg[] {
  return list.map((m) => {
    if (m.id !== mid) return m;
    const mine = m.tepki?.find((t) => t.ben);
    let ts = (m.tepki || []).map((t) => (t.ben ? { ...t, n: t.n - 1, ben: false } : t)).filter((t) => t.n > 0);
    if (mine?.e !== e) {
      const ex = ts.find((t) => t.e === e);
      ts = ex ? ts.map((t) => (t.e === e ? { ...t, n: t.n + 1, ben: true } : t)) : [...ts, { e, n: 1, ben: true, kim: 'Sen' }];
    }
    return { ...m, tepki: ts.length ? ts : null };
  });
}

// ---------- Tikler ----------
const TIK_ODA = ['ozel', 'grup', 'vakif', 'duyuru'];
type TikK = 'g' | 'u' | 'o';
function tikOf(d: Msg['d']): TikK { return !d || !d.t ? 'g' : d.o >= d.t ? 'o' : d.u >= d.t ? 'u' : 'g'; }
function TikIc({ k, size = 15 }: { k: TikK; size?: number }) { return k === 'g' ? <LuCheck size={size} /> : <LuCheckCheck size={size} />; }
const tikAd = (k: TikK, grup: boolean) => (k === 'o' ? (grup ? 'Herkes gördü' : 'Görüldü') : k === 'u' ? (grup ? 'Herkese ulaştı' : 'Ulaştı') : 'Gönderildi');

// Balondaki tik: grupta kaç kişinin gördüğü de yazar; dokununca "Kimler gördü"
function Tik({ m, grup, onAc }: { m: Msg; grup: boolean; onAc?: () => void }) {
  if (m.bekliyor) return <LuClock size={12} aria-label="Gönderiliyor" />;
  const k = tikOf(m.d), sayi = grup && m.d && m.d.o > 0 && k !== 'o' ? m.d.o : 0;
  if (!m.d || !onAc) return <span className={'tik ' + k} aria-label={tikAd(k, grup)}><TikIc k={k} /></span>;
  return (
    <button className={'tik ' + k} onClick={(e) => { e.stopPropagation(); onAc(); }}
      aria-label={`${tikAd(k, grup)}${grup ? `, ${m.d.t} kişiden ${m.d.o} kişi gördü` : ''}. Kimler gördü`}>
      {sayi > 0 && <span className="tik-n"><LuEye size={11} />{sayi}</span>}<TikIc k={k} />
    </button>
  );
}

function Gorenler({ m, oda }: { m: Msg; oda: Oda }) {
  const [r, setR] = useState<{ liste: { id: string; ad: string; d: TikK }[]; duyuru: boolean } | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { db.mesajGorenler(m.id).then(setR).catch((e: any) => setErr(e.message)); }, [m.id]);
  if (err) return <p className="muted">{err}</p>;
  if (!r) return <p className="muted gr-yuk">Yükleniyor…</p>;
  const L = r.liste, n = (k: TikK) => L.filter((x) => x.d === k).length;
  const BOL: [TikK, string][] = [['o', 'Gördü'], ['u', 'Ulaştı, henüz açmadı'], ['g', 'Henüz ulaşmadı']];
  return (
    <div className="gr">
      <p className="mm-onizle"><b>{m.uid === oda.ben ? 'Sen' : m.ad}</b> {m.metin ? m.metin.slice(0, 140) : 'Paylaşım'}</p>
      {oda.tur !== 'ozel' && L.length > 0 && (
        <div className="gr-oz">
          <div className="gr-bar" aria-hidden="true"><i className="o" style={{ width: (n('o') / L.length) * 100 + '%' }} /><i className="u" style={{ width: (n('u') / L.length) * 100 + '%' }} /></div>
          <span><b>{n('o')}</b> / {L.length} kardeş gördü</span>
        </div>
      )}
      {L.length === 0 && <p className="muted">Bu mesajı görecek başka kardeş yok.</p>}
      {BOL.map(([k, baslik]) => {
        const l = L.filter((x) => x.d === k);
        if (!l.length) return null;
        return (
          <section key={k} className="gr-bol">
            <h3 className="gr-h"><span className={'tik ' + k}><TikIc k={k} size={16} /></span>{baslik}<small>{l.length}</small></h3>
            <ul className="gr-l">{l.map((x) => <li key={x.id}><Avatar id={x.id} ad={x.ad} size={32} /><span>{x.ad}</span></li>)}</ul>
          </section>
        );
      })}
      <p className="muted small gr-not"><b>Ulaştı:</b> kardeşin uygulaması açıldı ya da bildirimi telefonuna düştü. <b>Gördü:</b> sohbeti açtı{r.duyuru ? ' ya da duyuruyu Bildirimler’de okudu' : ''}.</p>
    </div>
  );
}

// ---------- Mesaj menüsü: tepki ve işlemler ----------
function MesajMenu({ m, oda, onClose, onTepki, onYanit, onYenile, onGorenler }: { m: Msg; oda: Oda; onClose: () => void; onTepki: (e: string) => void; onYanit: () => void; onYenile: () => void; onGorenler?: () => void }) {
  const toast = useToast();
  const [sil, setSil] = useState(false);
  const [baska, setBaska] = useState('');
  const [acBaska, setAcBaska] = useState(false);
  const mine = m.uid === oda.ben;
  const run = async (f: () => Promise<any>, ok?: string) => { try { await f(); if (ok) toast({ text: ok }); onYenile(); } catch (e: any) { toast({ text: e.message }); } onClose(); };
  const benimki = m.tepki?.find((t) => t.ben)?.e;
  return (
    <div className="mm">
      <p className="mm-onizle"><b>{mine ? 'Sen' : m.ad}</b> {m.metin ? m.metin.slice(0, 140) : m.ek ? 'Paylaşım' : ''}</p>
      {!m.silindi && (
        <div className="mm-tepki" role="group" aria-label="Tepki ver">
          {TEPKILER.map(([e, ad]) => (
            <button key={e} className={benimki === e ? 'on' : ''} aria-pressed={benimki === e} aria-label={ad} onClick={() => { onTepki(e); onClose(); }}>
              <span>{e}</span><small>{ad}</small>
            </button>
          ))}
          <button className="mm-arti" aria-label="Başka bir emoji" onClick={() => setAcBaska(!acBaska)}><LuPlus size={18} /></button>
        </div>
      )}
      {acBaska && (
        <form className="mm-baska" onSubmit={(ev) => { ev.preventDefault(); const v = baska.trim(); if (v) { onTepki(Array.from(v).slice(0, 4).join('')); onClose(); } }}>
          <label className="lbl" htmlFor="emj">Telefonun emoji klavyesinden seç</label>
          <div className="row-gap"><input id="emj" className="inp" value={baska} onChange={(e) => setBaska(e.target.value)} maxLength={8} autoFocus placeholder="Bir emoji" /><button className="btn">Ekle</button></div>
        </form>
      )}
      {m.tepki?.length ? <p className="mm-kim">{m.tepki.map((t) => `${t.e} ${t.kim}`).join(' · ')}</p> : null}
      <div className="mm-list">
        {onGorenler && <button onClick={() => { onClose(); onGorenler(); }}><LuEye size={18} />{oda.tur === 'ozel' ? 'Görüldü mü?' : 'Kimler gördü'}</button>}
        {!m.silindi && oda.yazamaz == null && <button onClick={() => { onYanit(); onClose(); }}><LuReply size={18} />Yanıtla</button>}
        {!m.silindi && m.metin && <button onClick={async () => { try { await navigator.clipboard.writeText(m.metin); toast({ text: 'Kopyalandı' }); } catch { toast({ text: 'Kopyalanamadı' }); } onClose(); }}><LuCopy size={18} />Kopyala</button>}
        {!mine && m.uid && oda.tur !== 'ozel' && <button onClick={async () => { try { const sid = await db.sohbetAc('ozel', m.uid); onClose(); go('/sohbet/' + sid); } catch (e: any) { toast({ text: e.message, ms: 5000 }); onClose(); } }}><LuMessageCircle size={18} />{m.ad.split(' ')[0]} kardeşe özelden yaz</button>}
        {oda.mod && !m.silindi && <button onClick={() => run(() => db.mesajSabitle(m.id, !m.sabit), m.sabit ? 'Sabitten kaldırıldı' : 'Sabitlendi')}>{m.sabit ? <LuPinOff size={18} /> : <LuPin size={18} />}{m.sabit ? 'Sabitten kaldır' : 'Sabitle'}</button>}
        {(mine || oda.mod) && !m.silindi && (sil
          ? <button className="kirmizi" onClick={() => run(() => db.mesajSil(m.id), 'Mesaj silindi')}><LuTrash2 size={18} />Evet, herkesten sil</button>
          : <button className="kirmizi" onClick={() => setSil(true)}><LuTrash2 size={18} />{mine ? 'Sil' : 'Sil (yönetici olarak)'}</button>)}
        {!mine && !m.silindi && <button className="kirmizi" onClick={() => run(() => db.mesajBildir(m.id), 'Grup yöneticisine bildirildi')}><LuFlag size={18} />Uygunsuz diye bildir</button>}
      </div>
    </div>
  );
}

// ---------- Mesajlar (liste) ----------
function OdaIkon({ o, size = 40 }: { o: any; size?: number }) {
  if (o.tur === 'ozel') return <Avatar id={o.karsi?.id} ad={o.baslik} size={size} />;
  const ic = o.tur === 'duyuru' ? <LuMegaphone size={18} /> : o.tur === 'grup' ? <LuUsers size={18} /> : o.tur === 'vakif' ? <MihrabIcon size={18} />
    : o.tur === 'ders' ? <LuBookOpen size={18} /> : <LuTent size={18} />;
  return <span className={'ti ti-' + o.tur} style={{ width: size, height: size }} aria-hidden="true">{ic}</span>;
}
const bosMetin = (o: any) => (o.tur === 'grup' ? 'Henüz mesaj yok; ilk selamı sen ver' : o.tur === 'vakif' ? 'Bütün vakfın sohbeti' : o.tur === 'duyuru' ? 'Henüz duyuru yok' : '');

function OdaSatir({ o }: { o: any }) {
  const on = o.okunmamis > 0;
  return (
    <button className={'sh-row' + (on ? ' on' : '')} onClick={() => go('/sohbet/' + o.id)}>
      <OdaIkon o={o} />
      <span className="sh-t">
        <span className="sh-l1"><b>{o.baslik}{o.tur === 'ders' && o.ref_date ? <span className="sh-d"> · {fmtDate(o.ref_date, { day: 'numeric', month: 'short' })}</span> : null}</b>
          {o.bildirim === 'kapali' && <LuBellOff size={13} aria-label="Sessizde" />}
          <span className="sh-z">{o.son_at ? kisaZaman(o.son_at) : ''}</span></span>
        <span className="sh-l2">
          <span className="sh-p">{o.son_metin ? <>{o.tur === 'ozel' && o.son_ben && o.son_d ? <span className={'tik ' + o.son_d} aria-label={tikAd(o.son_d, false)}><TikIc k={o.son_d} size={14} /></span>
            : (o.tur !== 'ozel' || o.son_ben) && o.son_kim ? <b>{o.son_ben ? 'Sen' : o.son_kim}: </b> : null}{o.son_metin}</> : <i>{bosMetin(o)}</i>}</span>
          {on && <span className="sh-n">{o.okunmamis > 99 ? '99+' : o.okunmamis}</span>}
        </span>
      </span>
    </button>
  );
}

function Bolum({ baslik, alt, list, bos }: { baslik: string; alt?: string; list: any[]; bos?: any }) {
  if (!list.length && !bos) return null;
  return (
    <section className="sh-bolum">
      <h2 className="h2">{baslik}{alt && <small className="muted"> · {alt}</small>}</h2>
      {list.length ? <div className="card sh-kart">{list.map((o) => <OdaSatir key={o.id} o={o} />)}</div> : bos}
    </section>
  );
}

export function Sohbetler() {
  const [d, setD] = useState<any>(() => store.get('nt_cache_sohbetler'));
  const [err, setErr] = useState<string | null>(null);
  const [yeni, setYeni] = useState(false);
  const load = useCallback(() => db.sohbetListem().then((x: any) => { store.set('nt_cache_sohbetler', x); setD(x); setErr(null); }).catch((e: any) => setErr(e.message)), []);
  useEffect(() => {
    load();
    let t: any = null;
    const soon = () => { clearTimeout(t); t = setTimeout(load, 600); };
    const off = canli('liste', null, soon);
    const iv = setInterval(() => { if (document.visibilityState === 'visible') load(); }, canliAcik() ? 60000 : 15000);
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { off(); clearInterval(iv); clearTimeout(t); document.removeEventListener('visibilitychange', vis); };
  }, []);
  const o: any[] = d?.odalar || [];
  const vakfim = o.filter((x) => x.tur === 'duyuru' || x.tur === 'vakif' || (x.tur === 'grup' && x.uye));
  const diger = o.filter((x) => x.tur === 'grup' && !x.uye);
  const dersEt = o.filter((x) => x.tur === 'ders' || x.tur === 'etkinlik');
  const ozel = o.filter((x) => x.tur === 'ozel');
  return (
    <div className="page">
      <Header title="Mesajlar" onBack={() => back('/')} right={<button className="icon-btn" aria-label="Yeni özel mesaj" onClick={() => setYeni(true)}><LuSquarePen size={18} /></button>} />
      <MesajSekme on="sohbet" />
      {!d ? <Loading error={err} retry={load} /> : (<>
        <Bolum baslik="Vakfım" list={vakfim} />
        <Bolum baslik="Diğer gruplar" alt="yönetici olarak görüyorsun" list={diger} />
        <Bolum baslik="Ders ve etkinlik" list={dersEt} />
        <Bolum baslik="Özel" list={ozel} bos={
          <div className="card sh-bos">
            <p className="muted small">{d.ben?.kucuk ? '18 yaşından küçük kardeşler için özel mesaj kapalı; grup sohbetinde yazışabilirsin.'
              : d.ayar?.ozel === 'kapali' ? 'Özel mesaj bu vakıfta kapalı.'
              : d.ayar?.ozel === 'rehber' ? 'Grup rehberine ve grup yöneticisine buradan özel yazabilirsin.' : 'Kardeşlerine buradan özel yazabilirsin.'}</p>
            {!d.ben?.kucuk && d.ayar?.ozel !== 'kapali' && <button className="btn btn-ghost sm" onClick={() => setYeni(true)}><LuSquarePen size={15} /> Yeni mesaj</button>}
          </div>} />
      </>)}
      <Sheet open={yeni} onClose={() => setYeni(false)} title="Yeni özel mesaj"><YeniMesaj /></Sheet>
    </div>
  );
}

function YeniMesaj() {
  const toast = useToast();
  const [d, setD] = useState<any>(null);
  const [q, setQ] = useState('');
  useEffect(() => { db.sohbetKisiler().then(setD).catch((e: any) => setD({ neden: e.message, kisiler: [] })); }, []);
  if (!d) return <Loading />;
  const list = (d.kisiler || []).filter((k: any) => lf(k.ad).includes(lf(q)));
  return (
    <div className="stack">
      {d.neden ? <div className="infobox">{d.neden}</div> : d.mod === 'rehber' && <p className="muted small">Bu vakıfta özel mesaj, grup rehberi ve grup yöneticisiyle açık. 18 yaşından küçük kardeşlerle özel mesaj her zaman kapalı.</p>}
      {(d.kisiler || []).length > 6 && <div className="search"><LuSearch size={16} /><input aria-label="Kişi ara" placeholder="İsimle ara" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      <div className="yk-list">
        {list.map((k: any) => (
          <button key={k.id} className="yk" onClick={async () => { try { const sid = await db.sohbetAc('ozel', k.id); go('/sohbet/' + sid); } catch (e: any) { toast({ text: e.message }); } }}>
            <Avatar id={k.id} ad={k.ad} size={36} />
            <span className="yk-t"><b>{k.ad}</b><span className="muted small">{[k.rol, k.grup].filter(Boolean).join(' · ') || 'kardeş'}</span></span>
            <LuChevronRight size={16} />
          </button>
        ))}
        {!d.neden && list.length === 0 && <p className="muted small">Yazabileceğin kimse bulunamadı.</p>}
      </div>
    </div>
  );
}

// ---------- Sohbet odası ----------
function Balon({ m, oda, ilk, adlar, onMenu, onTepki, onGor }: { m: Msg; oda: Oda; ilk: boolean; adlar: string[]; onMenu: (m: Msg) => void; onTepki: (m: Msg, e: string) => void; onGor: (m: Msg) => void }) {
  const mine = m.uid === oda.ben, press = useBasili(() => !m.bekliyor && onMenu(m));
  const duyuru = m.ek?.t === 'duyuru';
  const adGoster = !mine && ilk && oda.tur !== 'ozel';
  return (
    <div className={'bl-sat' + (mine ? ' ben' : '')} id={'m-' + m.id}>
      {!mine && oda.tur !== 'ozel' && <span className="bl-av">{ilk ? <Avatar id={m.uid} ad={m.ad} size={30} /> : null}</span>}
      <div className="bl-sut">
        <div className={'bl' + (mine ? ' ben' : '') + (m.silindi ? ' silik' : '') + (duyuru ? ' duyuru' : '') + (m.bekliyor ? ' gidiyor' : '') + (m.ek && !m.metin ? ' sade' : '')} {...press}>
          {adGoster && <span className="bl-ad"><b className={'nm' + (hash(m.uid || m.ad) % 6)}>{m.ad}</b>{m.rol && <small>{m.rol}</small>}</span>}
          {duyuru && <span className="bl-etk"><LuMegaphone size={12} /> {m.ek.onemli ? 'Önemli duyuru' : 'Duyuru'}</span>}
          {m.yanit && <button className="bl-yanit" onClick={(e) => { e.stopPropagation(); document.getElementById('m-' + m.yanit!.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>
            <b><LuReply size={11} /> {m.yanit.ad}</b><span>{m.yanit.metin}</span></button>}
          {!m.silindi && <Ek ek={m.ek} />}
          {m.silindi ? <i className="bl-silindi">Bu mesaj silindi</i> : m.metin ? <span className="bl-m"><Metin t={m.metin} adlar={adlar} /></span> : null}
          <span className="bl-z">{m.sabit && <LuPin size={11} aria-label="Sabit" />}{saat(m.at)}{mine && <Tik m={m} grup={oda.tur !== 'ozel'} onAc={m.d ? () => onGor(m) : undefined} />}</span>
          {!m.bekliyor && !m.silindi && <button className="bl-menu" aria-label="Mesaj seçenekleri" onClick={(e) => { e.stopPropagation(); onMenu(m); }}><LuEllipsis size={16} /></button>}
        </div>
        <Tepkiler m={m} onTepki={(e) => onTepki(m, e)} />
      </div>
    </div>
  );
}

function Yaz({ oda, yanit, setYanit, onGonder, onEkle }: { oda: Oda; yanit: Msg | null; setYanit: (m: Msg | null) => void; onGonder: (t: string, anilan: string[]) => void; onEkle?: () => void }) {
  const key = 'nt_taslak_' + oda.id;
  const [t, setT] = useState(() => { try { return sessionStorage.getItem(key) || ''; } catch { return ''; } });
  const [anilan, setAnilan] = useState<Record<string, string>>({});
  const [caret, setCaret] = useState(0);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 132) + 'px'; try { sessionStorage.setItem(key, t); } catch {} }, [t]);
  useEffect(() => { if (yanit) ta.current?.focus(); }, [yanit]);
  const m = /(?:^|\s)@([\p{L}]*)$/u.exec(t.slice(0, caret));
  const oneri = m && oda.uyeler?.length ? oda.uyeler.filter((u) => lf(u.ad).split(' ').some((w) => w.startsWith(lf(m[1]))) || lf(u.ad).startsWith(lf(m[1]))).slice(0, 5) : [];
  const sec = (u: Uye) => {
    const bas = t.slice(0, caret).replace(/@([\p{L}]*)$/u, '@' + u.ad + ' ');
    const yeni = bas + t.slice(caret);
    setT(yeni); setAnilan({ ...anilan, [u.ad]: u.id });
    requestAnimationFrame(() => { const el = ta.current; if (el) { el.focus(); el.setSelectionRange(bas.length, bas.length); setCaret(bas.length); } });
  };
  const gonder = () => {
    const v = t.trim(); if (!v) return;
    onGonder(v, Object.entries(anilan).filter(([ad]) => v.includes('@' + ad)).map(([, id]) => id as string));
    setT(''); setAnilan({});
  };
  const fine = typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine)').matches;
  return (
    <div className="yaz">
      {oneri.length > 0 && (
        <div className="yaz-oneri" role="listbox" aria-label="Anılacak kişi">
          {oneri.map((u) => <button key={u.id} role="option" aria-selected="false" onClick={() => sec(u)}><Avatar id={u.id} ad={u.ad} size={26} />{u.ad}</button>)}
        </div>
      )}
      {yanit && (
        <div className="yaz-yanit"><LuReply size={14} /><span><b>{yanit.uid === oda.ben ? 'Kendine' : yanit.ad}</b> {yanit.metin || 'Paylaşım'}</span>
          <button className="icon-btn sm" aria-label="Yanıtı kaldır" onClick={() => setYanit(null)}><LuX size={14} /></button></div>
      )}
      {oda.tur === 'ozel' && !t && (
        <div className="yaz-hizli" role="group" aria-label="Hızlı cevap">{HIZLI.map((h) => <button key={h} onClick={() => onGonder(h, [])}>{h}</button>)}</div>
      )}
      <div className="yaz-sat">
        {onEkle && <button className="yaz-arti" aria-label="Ders ya da etkinlik paylaş" onClick={onEkle}><LuPlus size={20} /></button>}
        <label className="sr" htmlFor={'yz-' + oda.id}>Mesaj</label>
        <textarea id={'yz-' + oda.id} ref={ta} rows={1} value={t} maxLength={2000} placeholder={oda.tur === 'ozel' ? `${oda.baslik.split(' ')[0]} kardeşe yaz…` : oda.tur === 'duyuru' ? 'Duyuru yaz…' : 'Mesaj yaz…'}
          onChange={(e) => { setT(e.target.value); setCaret(e.target.selectionStart || 0); }} onSelect={(e) => setCaret((e.target as HTMLTextAreaElement).selectionStart || 0)}
          onKeyDown={(e) => { if (fine && e.key === 'Enter' && !e.shiftKey && !oneri.length) { e.preventDefault(); gonder(); } }} />
        <button className="yaz-gonder" aria-label="Gönder" disabled={!t.trim()} onClick={gonder}><LuSendHorizontal size={19} /></button>
      </div>
    </div>
  );
}

function ProgramSec({ onSec }: { onSec: (ek: any) => void }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => { db.programFeed(21).then(setD).catch(() => setD({ items: [] })); }, []);
  if (!d) return <Loading />;
  const items = (d.items || []).filter((i: any) => i.href && !i.cancelled).slice(0, 20);
  if (!items.length) return <p className="muted">Önümüzdeki üç haftada paylaşılacak ders ya da etkinlik yok.</p>;
  return (
    <div className="yk-list">
      {items.map((i: any, k: number) => {
        const alt = `${fmtDate(i.date, { weekday: 'long', day: 'numeric', month: 'long' })}${i.time ? ' · ' + i.time : ''}${i.sub ? ' · ' + i.sub : ''}`;
        return (
          <button key={k} className="yk" onClick={() => onSec({ t: 'program', tur: i.kind, baslik: i.title, alt, href: i.href })}>
            <span className="ti ti-ders" style={{ width: 36, height: 36 }} aria-hidden="true"><LuCalendarDays size={16} /></span>
            <span className="yk-t"><b>{i.title}</b><span className="muted small">{alt}</span></span><LuChevronRight size={16} />
          </button>
        );
      })}
    </div>
  );
}

export function SohbetOda({ id }: { id: string }) {
  const toast = useToast();
  const { mem } = useApp();
  const { d, setD, err, load, eski } = useOda(id);
  const [menu, setMenu] = useState<Msg | null>(null);
  const [gor, setGor] = useState<Msg | null>(null);
  const [yanit, setYanit] = useState<Msg | null>(null);
  const [bild, setBild] = useState(false);
  const [ekle, setEkle] = useState(false);
  const [gid, setGid] = useState<Msg[]>([]);
  const [yeniVar, setYeniVar] = useState(false);
  const altta = useRef(true), ilk = useRef(true), sonSay = useRef(0);
  useEffect(() => {
    const f = () => { altta.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160; if (altta.current) setYeniVar(false); };
    window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f);
  }, []);
  const n = (d?.mesajlar.length || 0) + gid.length;
  useEffect(() => {
    if (!d) return;
    if (ilk.current) { ilk.current = false; requestAnimationFrame(() => window.scrollTo(0, document.documentElement.scrollHeight)); }
    else if (n > sonSay.current) { if (altta.current) requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })); else setYeniVar(true); }
    sonSay.current = n;
  }, [n, !!d]);
  if (!d) return err ? <div className="page"><Header title="Sohbet" onBack={() => back('/sohbet')} /><Empty title="Açılamadı" text={err} /></div> : <Loading />;
  const oda = d.oda;
  const adlar = [...(oda.uyeler || []).map((u) => u.ad), mem?.full_name || ''];
  const tepki = async (m: Msg, e: string) => {
    setD((x) => (x ? { ...x, mesajlar: tepkiYerel(x.mesajlar, m.id, e) } : x));
    try { await db.sohbetTepki(m.id, e); } catch (er: any) { toast({ text: er.message }); }
    load();
  };
  const gonder = async (metin: string, anilan: string[], ek?: any) => {
    const tmp: Msg = { id: 'tmp-' + Date.now(), uid: oda.ben, ad: '', rol: null, metin, ek: ek || null, yanit: yanit ? { id: yanit.id, ad: yanit.ad, metin: yanit.metin } : null,
      soru: false, sabit: false, silindi: false, at: new Date().toISOString(), tepki: null, cevaplandi: null, bekliyor: true };
    const y = yanit; setYanit(null); altta.current = true; setGid((g) => [...g, tmp]);
    try { await db.sohbetYaz(id, metin, { yanit: y?.id, ek, anilan }); await load(); }
    catch (e: any) { toast({ text: e.message, ms: 6000, action: { label: 'Tekrar dene', run: () => gonder(metin, anilan, ek) } }); }
    finally { setGid((g) => g.filter((x) => x.id !== tmp.id)); }
  };
  const list = [...d.mesajlar, ...gid];
  // Kendi mesajım ya da (grup yöneticisi için) herhangi bir duyuru
  const gorAcilir = (m: Msg) => !m.silindi && !m.bekliyor && TIK_ODA.includes(oda.tur) && (!!m.d || (m.ek?.t === 'duyuru' && mem?.role === 'baskan'));
  return (
    <div className="page chat">
      <header className="ch-hdr">
        <button className="icon-btn" aria-label="Geri" onClick={() => back('/sohbet')}><LuChevronLeft size={20} /></button>
        <OdaIkon o={oda} size={36} />
        <div className="ch-t"><b>{oda.baslik}</b><span>{oda.tur === 'ders' && oda.ref_date ? fmtDate(oda.ref_date, { day: 'numeric', month: 'long' }) + ' · ' : ''}{oda.alt}</span></div>
        {oda.karsi?.tel && <a className="icon-btn" href={'tel:' + oda.karsi.tel.replace(/[^\d+]/g, '')} aria-label={`${oda.baslik} ara`}><LuPhone size={18} /></a>}
        {oda.href && <button className="icon-btn" aria-label={oda.tur === 'ders' ? 'Ders sayfasına git' : 'Etkinlik sayfasına git'} onClick={() => go(oda.href!)}><LuCalendarDays size={18} /></button>}
        <button className="icon-btn" aria-label={oda.bildirim === 'kapali' ? 'Bildirim kapalı; değiştir' : 'Bildirim ayarı'} onClick={() => setBild(true)}>{oda.bildirim === 'kapali' ? <LuBellOff size={18} /> : <LuBell size={18} />}</button>
      </header>
      {d.sabit.length > 0 && (
        <button className="ch-sabit" onClick={() => document.getElementById('m-' + d.sabit[0].id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
          <LuPin size={14} /><span><b>Sabit:</b> {d.sabit[0].metin}</span>{d.sabit.length > 1 && <small>+{d.sabit.length - 1}</small>}
        </button>
      )}
      {oda.tur === 'ozel' && <p className="ch-not"><LuShieldCheck size={13} /> Özel mesajları yalnızca ikiniz görürsünüz.</p>}
      {d.daha && <button className="link center" onClick={eski}>Daha eski mesajlar</button>}
      {list.length === 0 && <p className="ch-bos muted">{oda.tur === 'duyuru' ? 'Henüz duyuru yok.' : 'Henüz mesaj yok. Selamla başla.'}</p>}
      <div className="bl-list">
        {list.map((m, i) => {
          const p = list[i - 1], g = gunOf(m.at);
          const yeniGun = !p || gunOf(p.at) !== g;
          const ilkMi = yeniGun || !p || p.uid !== m.uid || Date.parse(m.at) - Date.parse(p.at) > 5 * 60000 || !!p.ek?.t;
          return (
            <Fragment key={m.id}>
              {yeniGun && <div className="bl-gun">{gunBaslik(g)}</div>}
              <Balon m={m} oda={oda} ilk={ilkMi} adlar={adlar} onMenu={setMenu} onTepki={tepki} onGor={setGor} />
            </Fragment>
          );
        })}
      </div>
      {yeniVar && <button className="ch-yeni" onClick={() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })}><LuArrowDown size={14} /> Yeni mesaj</button>}
      {oda.yazamaz ? <div className="yaz yaz-kapali"><p>{oda.yazamaz}{oda.tur === 'duyuru' ? ' Tepki verebilirsin.' : ''}</p></div>
        : <Yaz oda={oda} yanit={yanit} setYanit={setYanit} onGonder={(t, a) => gonder(t, a)} onEkle={oda.tur !== 'duyuru' ? () => setEkle(true) : undefined} />}
      <Sheet open={!!menu} onClose={() => setMenu(null)} title="Mesaj">
        {menu && <MesajMenu m={menu} oda={oda} onClose={() => setMenu(null)} onTepki={(e) => tepki(menu, e)} onYanit={() => setYanit(menu)} onYenile={() => load()}
          onGorenler={gorAcilir(menu) ? () => setGor(menu) : undefined} />}
      </Sheet>
      <Sheet open={!!gor} onClose={() => setGor(null)} title={oda.tur === 'ozel' ? 'Görüldü mü?' : 'Kimler gördü'}>
        {gor && <Gorenler m={gor} oda={oda} />}
      </Sheet>
      <Sheet open={bild} onClose={() => setBild(false)} title="Bu sohbetin bildirimi">
        <BildirimSec oda={oda} onKayit={() => { setBild(false); load(); sohbetDurt(); }} />
      </Sheet>
      <Sheet open={ekle} onClose={() => setEkle(false)} title="Ders ya da etkinlik paylaş">
        {ekle && <ProgramSec onSec={(ek) => { setEkle(false); gonder('', [], ek); }} />}
      </Sheet>
    </div>
  );
}

function BildirimSec({ oda, onKayit }: { oda: Oda; onKayit: () => void }) {
  const toast = useToast();
  const vars = oda.tur === 'ozel' ? 'hepsi' : 'anilinca';
  const cur = oda.bildirim === 'varsayilan' ? vars : oda.bildirim;
  const items: [string, string, string][] = [
    ['hepsi', 'Her mesajda', 'Telefonuna her yeni mesajda bildirim gelir'],
    ['anilinca', 'Bana yazılınca', 'Yalnızca adın anılınca ya da mesajına cevap gelince'],
    ['kapali', 'Kapalı', 'Bildirim gelmez, sayaçta da görünmez'],
  ];
  return (
    <div className="stack">
      {items.map(([k, b, a]) => (
        <button key={k} className={'secim' + (cur === k ? ' on' : '')} aria-pressed={cur === k}
          onClick={async () => { try { await db.sohbetBildirim(oda.id, k === vars ? 'varsayilan' : k); onKayit(); } catch (e: any) { toast({ text: e.message }); } }}>
          <span className="secim-o" aria-hidden="true" /><span><b>{b}</b><small>{a}</small></span>
        </button>
      ))}
      <p className="muted small">Gece 22:30–07:00 arası bildirimler sessizdir (Profil'den değiştirilebilir).</p>
    </div>
  );
}

// ---------- Ders yorumları ve etkinlik soru-cevap (ders/etkinlik sayfasının altında) ----------
function Yorum({ m, oda, adlar, onMenu, onTepki, onYanit, org }: { m: Msg; oda: Oda; adlar: string[]; onMenu: (m: Msg) => void; onTepki: (m: Msg, e: string) => void; onYanit: (m: Msg) => void; org?: boolean }) {
  const press = useBasili(() => !m.bekliyor && onMenu(m));
  return (
    <div className={'yr' + (org ? ' org' : '')} id={'m-' + m.id} {...press}>
      <Avatar id={m.uid} ad={m.ad} size={30} />
      <div className="yr-g">
        <span className="yr-b"><b>{m.uid === oda.ben ? 'Sen' : m.ad}</b>{m.rol && <small>{m.rol}</small>}<small>{kisaZaman(m.at)}</small>
          {m.sabit && <span className="yr-et"><LuPin size={11} /> Sabit</span>}
          {m.soru && (m.cevaplandi ? <span className="yr-et ok"><LuCheck size={11} /> Cevaplandı</span> : <span className="yr-et">Cevap bekliyor</span>)}
          <button className="bl-menu" aria-label="Yorum seçenekleri" onClick={(e) => { e.stopPropagation(); onMenu(m); }}><LuEllipsis size={15} /></button>
        </span>
        {m.silindi ? <i className="bl-silindi">Bu yorum silindi</i> : <>{m.soru ? <b className="yr-soru"><Metin t={m.metin} adlar={adlar} /></b> : m.metin && <span className="yr-m"><Metin t={m.metin} adlar={adlar} /></span>}<Ek ek={m.ek} /></>}
        <span className="yr-alt">
          <Tepkiler m={m} onTepki={(e) => onTepki(m, e)} />
          {!m.silindi && oda.yazamaz == null && !m.bekliyor && <button className="link sm" onClick={() => onYanit(m)}>Yanıtla</button>}
        </span>
      </div>
    </div>
  );
}

export function Yorumlar({ tur, refId, date }: { tur: 'ders' | 'etkinlik'; refId: string; date?: string }) {
  const toast = useToast();
  const { mem } = useApp();
  const [sid, setSid] = useState<string | null>(null);
  const [kapali, setKapali] = useState(false);
  useEffect(() => { db.sohbetAc(tur, refId, date || null).then(setSid).catch(() => setKapali(true)); }, [tur, refId, date]);
  const { d, setD, load } = useOda(sid);
  const [menu, setMenu] = useState<Msg | null>(null);
  const [yanit, setYanit] = useState<Msg | null>(null);
  const [t, setT] = useState('');
  const [soru, setSoru] = useState<'soru' | 'yorum'>('soru');
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 132) + 'px'; } }, [t]);
  if (kapali) return null;
  if (!d) return <section className="card stack yr-kart"><h2 className="h2">{tur === 'ders' ? 'Yorumlar' : 'Soru-cevap'}</h2><Loading /></section>;
  const oda = d.oda, adlar = [...(oda.uyeler || []).map((u) => u.ad), mem?.full_name || ''];
  const ids = new Set(d.mesajlar.map((m) => m.id));
  const kok = (m: Msg): string => { let cur: Msg | undefined = m; const seen = new Set<string>(); while (cur?.yanit && ids.has(cur.yanit.id) && !seen.has(cur.id)) { seen.add(cur.id); const pid: string = cur.yanit.id; cur = d.mesajlar.find((x) => x.id === pid); } return cur?.id || m.id; };
  const ust = d.mesajlar.filter((m) => !m.yanit || !ids.has(m.yanit.id));
  const alt = (id: string) => d.mesajlar.filter((m) => m.yanit && ids.has(m.yanit.id) && kok(m) === id);
  const sirali = [...ust.filter((m) => m.sabit), ...ust.filter((m) => !m.sabit)];
  const orgMu = (m: Msg) => m.rol === 'grup yöneticisi' || (!!oda.org && m.uid === oda.org);
  const tepki = async (m: Msg, e: string) => { setD((x) => (x ? { ...x, mesajlar: tepkiYerel(x.mesajlar, m.id, e) } : x)); try { await db.sohbetTepki(m.id, e); } catch (er: any) { toast({ text: er.message }); } load(); };
  const gonder = async () => {
    const v = t.trim(); if (!v || !sid) return;
    setBusy(true);
    try { await db.sohbetYaz(sid, v, { yanit: yanit?.id, soru: tur === 'etkinlik' && !yanit && soru === 'soru' }); setT(''); setYanit(null); await load(); }
    catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  const say = d.mesajlar.filter((m) => !m.silindi).length;
  return (
    <section className="card stack yr-kart" aria-label={tur === 'ders' ? 'Yorumlar' : 'Soru-cevap'}>
      <h2 className="h2">{tur === 'ders' ? 'Yorumlar' : 'Soru-cevap'}{say > 0 && <small className="muted"> · {say}</small>}</h2>
      {sirali.length === 0 && <p className="muted small">{tur === 'ders' ? 'Bu derse dair ilk notu sen yaz: araç, kitap, gelemeyecek olan…' : 'Etkinlikle ilgili sorunu düzenleyene buradan sor; cevabı herkes görür.'}</p>}
      <div className="yr-list">
        {sirali.map((m) => (
          <div key={m.id} className={'yr-agac' + (m.soru ? ' soru' : '')}>
            <Yorum m={m} oda={oda} adlar={adlar} onMenu={setMenu} onTepki={tepki} onYanit={(x) => { setYanit(x); ta.current?.focus(); }} />
            {alt(m.id).length > 0 && <div className="yr-alt-list">{alt(m.id).map((c) => <Yorum key={c.id} m={c} oda={oda} adlar={adlar} org={m.soru && orgMu(c)} onMenu={setMenu} onTepki={tepki} onYanit={(x) => { setYanit(x); ta.current?.focus(); }} />)}</div>}
          </div>
        ))}
      </div>
      {oda.yazamaz ? <p className="muted small">{oda.yazamaz}</p> : (
        <div className="yr-yaz">
          {tur === 'etkinlik' && !yanit && <Seg label="Gönderi türü" items={[['soru', 'Soru sor'], ['yorum', 'Yorum yaz']]} value={soru} set={setSoru} />}
          {yanit && <div className="yaz-yanit"><LuReply size={14} /><span><b>{yanit.ad}</b> kişisine yanıt</span><button className="icon-btn sm" aria-label="Yanıtı kaldır" onClick={() => setYanit(null)}><LuX size={14} /></button></div>}
          <div className="yaz-sat">
            <label className="sr" htmlFor={'yr-' + oda.id}>{tur === 'ders' ? 'Yorum' : 'Soru ya da yorum'}</label>
            <textarea id={'yr-' + oda.id} ref={ta} rows={1} value={t} maxLength={2000} onChange={(e) => setT(e.target.value)}
              placeholder={yanit ? 'Yanıtını yaz…' : tur === 'ders' ? 'Derse yorum yaz…' : soru === 'soru' ? 'Düzenleyene sorunu yaz…' : 'Yorum yaz…'} />
            <button className="yaz-gonder" aria-label="Gönder" disabled={!t.trim() || busy} onClick={gonder}><LuSendHorizontal size={19} /></button>
          </div>
        </div>
      )}
      <Sheet open={!!menu} onClose={() => setMenu(null)} title="Yorum">
        {menu && <MesajMenu m={menu} oda={oda} onClose={() => setMenu(null)} onTepki={(e) => tepki(menu, e)} onYanit={() => { setYanit(menu); setTimeout(() => ta.current?.focus(), 50); }} onYenile={() => load()} />}
      </Sheet>
    </section>
  );
}

// ---------- Okuma ekranından gönder ----------
export function GruptaPaylas({ ek, onClose }: { ek: any; onClose: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<any>(() => store.get('nt_cache_sohbetler'));
  const [not, setNot] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { db.sohbetListem().then((x: any) => { store.set('nt_cache_sohbetler', x); setD(x); }).catch(() => {}); }, []);
  if (!d) return <Loading />;
  const list = (d.odalar || []).filter((o: any) => (o.tur === 'grup' && o.uye) || o.tur === 'vakif' || o.tur === 'ozel');
  return (
    <div className="stack">
      <div className="ek-onizle"><Ek ek={ek} /></div>
      <label className="lbl" htmlFor="gp-not">Bir not ekle (isteğe bağlı)</label>
      <input id="gp-not" className="inp" value={not} onChange={(e) => setNot(e.target.value)} maxLength={500} placeholder="Bugünkü dersten aklımda kalan…" />
      <div className="yk-list">
        {list.map((o: any) => (
          <button key={o.id} className="yk" disabled={!!busy} onClick={async () => {
            setBusy(o.id);
            try { await db.sohbetYaz(o.id, not, { ek }); onClose(); toast({ text: `${o.baslik} sohbetine gönderildi`, action: { label: 'Sohbete git', run: () => go('/sohbet/' + o.id) } }); }
            catch (e: any) { toast({ text: e.message }); }
            setBusy('');
          }}>
            <OdaIkon o={o} size={36} />
            <span className="yk-t"><b>{o.baslik}</b><span className="muted small">{o.tur === 'ozel' ? 'Özel' : o.alt}</span></span>
            {busy === o.id ? <LuClock size={16} /> : <LuSendHorizontal size={16} />}
          </button>
        ))}
        {list.length === 0 && <p className="muted small">Gönderilebilecek sohbet yok.</p>}
      </div>
    </div>
  );
}

// ---------- Yönetici: sohbet ayarları ----------
export function SohbetAyar() {
  const toast = useToast();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => db.sohbetAyarGet().then(setD).catch((e: any) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (!d) return <div className="page"><Header title="Sohbet ayarları" onBack={() => back('/y/ayarlar')} /><Loading error={err} retry={load} /></div>;
  const a = d.ayar;
  const kaydet = async (x: any) => { const y = { ...a, ...x }; setD({ ...d, ayar: y }); try { await db.sohbetAyarKaydet(y); toast({ text: 'Kaydedildi' }); } catch (e: any) { toast({ text: e.message }); load(); } };
  const Anahtar = ({ k, b, alt }: { k: string; b: string; alt: string }) => (
    <div className="ay-sat">
      <span><b>{b}</b><small>{alt}</small></span>
      <button role="switch" aria-checked={!!a[k]} aria-label={b} className={'anahtar' + (a[k] ? ' on' : '')} onClick={() => kaydet({ [k]: !a[k] })}><i /></button>
    </div>
  );
  return (
    <div className="page">
      <Header title="Sohbet ayarları" sub="Yalnızca grup yöneticisi değiştirebilir" onBack={() => back('/y/ayarlar')} />
      <section className="card">
        <Anahtar k="grup_acik" b="Grup sohbetleri" alt="Her grup için kendiliğinden açılır; rehber düzenler" />
        <Anahtar k="vakif_acik" b="Vakıf sohbeti (herkes)" alt="Bütün vakfın yazabildiği oda" />
        <Anahtar k="yorum_acik" b="Ders ve etkinlik yorumları" alt="Ders sayfasında yorum, etkinlikte soru-cevap" />
        <div className="ay-sat"><span><b>Vakıf duyuruları</b><small>Yalnızca grup yöneticileri yazar, herkes tepki verir</small></span><span className="muted small">Hep açık</span></div>
      </section>
      <h2 className="h2">Özel mesaj</h2>
      <section className="card stack">
        {([['herkes', 'Herkes birbirine yazabilir', 'Yetişkin kardeşler arasında'], ['rehber', 'Yalnızca rehber ve yöneticiyle', 'Talebe, grup rehberine ve grup yöneticisine yazar'], ['kapali', 'Kapalı', 'Yalnızca grup sohbeti ve yorumlar']] as [string, string, string][]).map(([k, b, alt]) => (
          <button key={k} className={'secim' + (a.ozel === k ? ' on' : '')} aria-pressed={a.ozel === k} onClick={() => kaydet({ ozel: k })}>
            <span className="secim-o" aria-hidden="true" /><span><b>{b}</b><small>{alt}</small></span>
          </button>
        ))}
        <div className="warnbox"><b>18 yaşından küçük kardeşler</b><span>Özel mesaj gönderemez ve alamaz; grup sohbetinde ve yorumlarda yazabilir. Bu kural değiştirilemez.{d.kucuk ? ` Vakıfta şu an ${d.kucuk} kardeş bu kapsamda.` : ''}</span></div>
      </section>
      <h2 className="h2">Bildirilen mesajlar{d.sikayetler.length ? <small className="muted"> · {d.sikayetler.length}</small> : null}</h2>
      {d.sikayetler.length === 0 ? <p className="muted small">Bekleyen bildirim yok.</p> : d.sikayetler.map((k: any) => (
        <section key={k.id} className="card stack">
          <span className="muted small">{k.oda} · {kisaZaman(k.at)} · bildiren {k.bildiren}</span>
          <p className="sk-m"><b>{k.yazan || 'Silinmiş hesap'}:</b> {k.metin}</p>
          <div className="row-gap wrap">
            <button className="btn btn-danger sm" onClick={async () => { try { await db.sikayetKapat(k.id, true); toast({ text: 'Mesaj silindi' }); load(); } catch (e: any) { toast({ text: e.message }); } }}><LuTrash2 size={15} /> Mesajı sil</button>
            <button className="btn btn-ghost sm" onClick={async () => { try { await db.sikayetKapat(k.id, false); toast({ text: 'Bildirim kapatıldı' }); load(); } catch (e: any) { toast({ text: e.message }); } }}>Sorun yok</button>
            <button className="btn btn-ghost sm" onClick={() => go('/sohbet/' + k.sohbet)}>Sohbete git</button>
          </div>
        </section>
      ))}
      <p className="note center">Grup yöneticisi bütün grup sohbetlerini görür ve gerekirse mesaj siler; rehber kendi grubunun sohbetini düzenler. Özel mesajları yalnızca iki taraf görür.</p>
    </div>
  );
}
