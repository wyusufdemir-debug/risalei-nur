import { useEffect, useState } from 'react';
import { LuMail, LuShare2, LuCheck, LuBookOpen } from 'react-icons/lu';
import { auth, db, googleEnabled, CITIES, shareText, store } from './lib';
import { useToast } from './ui';

function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark"><LuBookOpen size={30} /></div>
      <h1>Nur Takip</h1>
      <p>Okumanı takip et, kardeşlerinle hayırda ortak ol.</p>
    </div>
  );
}

export function Login() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [google, setGoogle] = useState<boolean>(() => !!store.get('nt_google'));
  useEffect(() => { googleEnabled().then((g) => { setGoogle(g); store.set('nt_google', g); }); }, []);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const send = async () => {
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) { setErr('Geçerli bir e-posta yaz.'); return; }
    setBusy(true); setErr(null);
    try { await auth.sendEmail(e); setSent(true); setWait(60); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  };
  const verify = async () => {
    setBusy(true); setErr(null);
    try { await auth.verifyCode(email.trim().toLowerCase(), code.trim()); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  };

  return (
    <main className="auth">
      <Brand />
      <section className="card stack">
        {google && !sent && (
          <>
            <button className="btn btn-lg btn-light" onClick={() => auth.google()}>
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Google ile giriş
            </button>
            <div className="or"><span>ya da</span></div>
          </>
        )}
        {!sent ? (
          <>
            <label className="lbl" htmlFor="email">E-posta adresin</label>
            <input id="email" className="inp" type="email" inputMode="email" autoComplete="email" placeholder="ornek@gmail.com"
              value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
            <button className="btn btn-lg" disabled={busy} onClick={send}><LuMail size={18} /> Giriş bağlantısı gönder</button>
            <p className="note">İlk kez mi? Gir, sonra vakfının davet kodunu yaz.</p>
          </>
        ) : (
          <>
            <div className="okbox"><LuCheck size={18} /><span><b>{email}</b> adresine giriş bağlantısı gönderdik. E-postadaki bağlantıya dokun.</span></div>
            <label className="lbl" htmlFor="code">E-postada 6 haneli kod varsa buraya da yazabilirsin</label>
            <input id="code" className="inp inp-code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="______"
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            <button className="btn btn-lg" disabled={busy || code.length < 6} onClick={verify}>Kodla giriş yap</button>
            <div className="row-between">
              <button className="link" onClick={() => { setSent(false); setCode(''); }}>Farklı e-posta</button>
              <button className="link" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? `Yeniden gönder (${wait})` : 'Yeniden gönder'}</button>
            </div>
            <p className="note">E-posta gelmediyse “Gereksiz” klasörüne bak.</p>
          </>
        )}
        {err && <p className="err" role="alert">{err}</p>}
      </section>
      <p className="note center"><a href="gizlilik.html" target="_blank" rel="noreferrer">Gizlilik</a></p>
    </main>
  );
}

export function Join({ mem, reload }: { mem: any; reload: () => void }) {
  const [code, setCode] = useState('');
  const [vakif, setVakif] = useState<string | null>(null);
  const [name, setName] = useState(mem?.full_name || '');
  const [phone, setPhone] = useState('');
  const [minor, setMinor] = useState<'yetiskin' | 'kucuk' | ''>('');
  const [parent, setParent] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { const c = new URLSearchParams(location.search).get('kod') || store.get('nt_kod'); if (c && /^\d{6}$/.test(c)) { setCode(c); check(c); } }, []);
  async function check(c = code) {
    setErr(null); setBusy(true);
    try { const r = await db.lookupInvite(c.trim()); if (!r) setErr('Bu davet kodu bulunamadı. Grup yöneticine sor.'); else setVakif(r.vakif_name); }
    catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  async function submit() {
    if (name.trim().length < 2) return setErr('Adını ve soyadını yaz.');
    if (!minor) return setErr('Yaş grubunu seç.');
    if (minor === 'kucuk' && parent.replace(/\D/g, '').length < 10) return setErr('Velinin telefonunu yaz.');
    if (!ok) return setErr('Aydınlatma metnini onayla.');
    setBusy(true); setErr(null);
    try { await db.requestJoin(code.trim(), name.trim(), phone.trim(), minor === 'kucuk', parent.trim()); reload(); }
    catch (x: any) { setErr(x.message); }
    setBusy(false);
  }

  return (
    <main className="auth">
      <Brand />
      {!vakif ? (
        <section className="card stack">
          <h2 className="h2">Vakfına katıl</h2>
          <label className="lbl" htmlFor="kod">Grup yöneticinden aldığın 6 haneli davet kodu</label>
          <input id="kod" className="inp inp-code" inputMode="numeric" maxLength={6} placeholder="______" value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && code.length === 6 && check()} />
          <button className="btn btn-lg" disabled={busy || code.length !== 6} onClick={() => check()}>Devam</button>
          {err && <p className="err" role="alert">{err}</p>}
        </section>
      ) : (
        <section className="card stack">
          <div className="okbox"><LuCheck size={18} /><span>Kod doğru: <b>{vakif}</b></span></div>
          <label className="lbl" htmlFor="ad">Adın ve soyadın</label>
          <input id="ad" className="inp" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="lbl" htmlFor="tel">Telefonun (isteğe bağlı, hâl-hatır için)</label>
          <input id="tel" className="inp" type="tel" inputMode="tel" placeholder="05xx xxx xx xx" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <span className="lbl">Yaşın</span>
          <div className="seg" role="group" aria-label="Yaş">
            <button aria-pressed={minor === 'yetiskin'} className={minor === 'yetiskin' ? 'on' : ''} onClick={() => setMinor('yetiskin')}>18 ve üzeri</button>
            <button aria-pressed={minor === 'kucuk'} className={minor === 'kucuk' ? 'on' : ''} onClick={() => setMinor('kucuk')}>18'den küçük</button>
          </div>
          {minor === 'kucuk' && (
            <>
              <label className="lbl" htmlFor="veli">Velinin telefonu</label>
              <input id="veli" className="inp" type="tel" inputMode="tel" value={parent} onChange={(e) => setParent(e.target.value)} />
              <p className="note">Grup yöneticisi velinle konuşup onay aldıktan sonra hesabın açılır.</p>
            </>
          )}
          <div className="infobox">
            Okuma kayıtlarını kişi bazında yalnızca sen, grup yöneticisi ve varsa grup sorumlun görür. Diğer kardeşler yalnızca toplamları görür; sıralama yoktur.
          </div>
          <label className="check"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> Okudum, kabul ediyorum</label>
          <button className="btn btn-lg" disabled={busy} onClick={submit}>Katılım isteği gönder</button>
          <button className="link" onClick={() => { setVakif(null); setCode(''); }}>Kodu değiştir</button>
          {err && <p className="err" role="alert">{err}</p>}
        </section>
      )}
      <div className="auth-foot">
        <a className="link" href="#/kurulum">Yeni vakıf kur</a>
        <button className="link muted" onClick={() => auth.signOut()}>Çıkış</button>
      </div>
    </main>
  );
}

export function Setup({ mem, reload }: { mem: any; reload: () => void }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [me, setMe] = useState(mem?.full_name || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ invite_code: string } | null>(null);
  const toast = useToast();

  async function submit() {
    if (name.trim().length < 2) return setErr('Vakfın adını yaz.');
    if (!city) return setErr('Şehri seç.');
    if (me.trim().length < 2) return setErr('Adını yaz.');
    setBusy(true); setErr(null);
    try { setDone(await db.createVakif(name.trim(), city, me.trim())); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  const shareMsg = (c: string) => `Selamün aleyküm. Nur Takip'te ${name} vakfımıza katılmak için: ${location.origin}${location.pathname}?kod=${c} · Davet kodu: ${c}`;

  return (
    <main className="auth">
      <div className="steps"><span className="on">1 · Vakıf</span><span className={done ? 'on' : ''}>2 · Davet</span></div>
      {!done ? (
        <section className="card stack">
          <h2 className="h2">Yeni vakıf kur</h2>
          <p className="note">Kuran kişi vakfın grup yöneticisi olur. Gruplar isteğe bağlıdır; istersen sonra açarsın.</p>
          <label className="lbl" htmlFor="vk">Vakfın ya da dershanenin adı</label>
          <input id="vk" className="inp" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="lbl" htmlFor="sh">Şehir (namaz vakitleri için)</label>
          <select id="sh" className="inp" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">Seç</option>{CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="lbl" htmlFor="me">Senin adın</label>
          <input id="me" className="inp" value={me} onChange={(e) => setMe(e.target.value)} />
          <button className="btn btn-lg" disabled={busy} onClick={submit}>Vakfı kur</button>
          {err && <p className="err" role="alert">{err}</p>}
        </section>
      ) : (
        <section className="card stack center">
          <h2 className="h2">Vakfın hazır, hayırlı olsun</h2>
          <p className="note">Kardeşlerin bu kodla katılır; istekleri senin Onaylar ekranına düşer.</p>
          <div className="bigcode">{done.invite_code}</div>
          <button className="btn btn-lg" onClick={async () => { const r = await shareText(shareMsg(done.invite_code)); if (r === 'copied') toast({ text: 'Davet metni kopyalandı' }); }}><LuShare2 size={18} /> Daveti paylaş</button>
          <button className="btn btn-lg btn-ghost" onClick={() => { location.hash = '/y'; reload(); }}>Başla</button>
          <p className="note">Kitap listesi hazır geldi. Bölümleri (fihristi) Külliyat ekranından ekleyebilirsin.</p>
        </section>
      )}
      {!done && <div className="auth-foot"><a className="link" href="#/">Davet kodum var</a><button className="link muted" onClick={() => auth.signOut()}>Çıkış</button></div>}
    </main>
  );
}

export function Pending({ mem, reload }: { mem: any; reload: () => void }) {
  useEffect(() => { const t = setInterval(reload, 30000); return () => clearInterval(t); }, []);
  return (
    <main className="auth">
      <Brand />
      <section className="card stack center">
        <h2 className="h2">Onay bekleniyor</h2>
        <p><b>{mem.vakif_name}</b> grup yöneticisine katılım isteğin iletildi. Onaylanınca burası kendiliğinden açılır.</p>
        {mem.is_minor && <p className="note">18 yaş altı olduğun için grup yöneticisi önce velinle konuşacak.</p>}
        <button className="btn btn-lg" onClick={reload}>Yenile</button>
        <button className="link" onClick={async () => { await db.cancelJoin(); reload(); }}>İsteği geri çek</button>
      </section>
      <div className="auth-foot"><button className="link muted" onClick={() => auth.signOut()}>Çıkış</button></div>
    </main>
  );
}
