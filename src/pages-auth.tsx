import { useEffect, useState } from 'react';
import { LuMail, LuShare2, LuCheck, LuBookOpen, LuBellRing, LuCalendarClock, LuMegaphone, LuMoonStar, LuHandHeart } from 'react-icons/lu';
import { auth, db, getSession, googleEnabled, CITIES, shareText, store, adDuzelt, adTamam, telDuzelt, telGecerli, telGoster } from './lib';
import { useToast, Spinner } from './ui';
import { usePush } from './pages-kolay';
import { HedefSecici } from './core';

// Giriş ekranının üstünde Risâle-i Nûr fotoğrafı + Zübeyir Gündüzalp'in sözü (9 Aralık gece, grup yöneticisi istedi;
// görseli grup yöneticisi verdi: kırmızı-altın kitap yığını `public/giris-yigin.webp`, 385×415, düşük çözünürlüklü olduğu için koyu yeşil örtü ve hafif yumuşatmayla zemin).
function GirisUst() {
  return <div className="g-ust" aria-hidden="true" />;
}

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
  const [sifreli, setSifreli] = useState(false);
  const [pw, setPw] = useState('');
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

  const sifreGir = async () => {
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e) || !pw) { setErr('E-posta ve şifreyi yaz.'); return; }
    setBusy(true); setErr(null);
    try { await auth.password(e, pw); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  };

  return (
    <main className="auth giris">
      <GirisUst />
      <Brand />
      <blockquote className="g-soz">“Okumak bir şeydir, ama her şey o bir şeyden çıkıyor.”<cite>Zübeyir Gündüzalp</cite></blockquote>
      <section className="card stack">
        {sifreli ? (
          <>
            <label className="lbl" htmlFor="email">E-posta</label>
            <input id="email" className="inp" type="email" inputMode="email" autoComplete="username"
              value={email} onChange={(e) => setEmail(e.target.value)} />
            <label className="lbl" htmlFor="pw">Şifre</label>
            <input id="pw" className="inp" type="password" autoComplete="current-password"
              value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sifreGir()} />
            <button className="btn btn-lg" disabled={busy} onClick={sifreGir}>Giriş yap</button>
            <button className="link" onClick={() => { setSifreli(false); setPw(''); setErr(null); }}>Geri dön</button>
          </>
        ) : <>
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
            <button className="btn btn-lg" disabled={busy} onClick={send}><LuMail size={16} /> Giriş bağlantısı gönder</button>
            <p className="note">İlk kez mi? Gir, sonra vakfının davet kodunu yaz.</p>
          </>
        ) : (
          <>
            <div className="okbox"><LuCheck size={16} /><span><b>{email}</b> adresine giriş bağlantısı gönderdik. E-postadaki bağlantıya dokun. Bağlantı tarayıcıda açılırsa bu ekrana geri dön; çoğu telefonda giriş kendiliğinden tamamlanır.</span></div>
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
        </>}
        {err && <p className="err" role="alert">{err}</p>}
      </section>
      <p className="note center"><a href="gizlilik.html" target="_blank" rel="noreferrer">Gizlilik</a>{!sifreli && !sent && <> · <button className="link muted g-sifre" onClick={() => { setSifreli(true); setErr(null); }}>Şifreyle giriş</button></>}</p>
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
    if (!adTamam(name)) return setErr('Adını ve soyadını birlikte yaz.');
    if (!telGecerli(phone)) return setErr('Telefonunu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).');
    if (!minor) return setErr('Yaş grubunu seç.');
    if (minor === 'kucuk' && !telGecerli(parent)) return setErr('Velinin telefonunu 0 ile başlayan 11 haneli yaz.');
    if (!ok) return setErr('Aydınlatma metnini onayla.');
    setBusy(true); setErr(null);
    try { await db.requestJoin(code.trim(), adDuzelt(name), telDuzelt(phone), minor === 'kucuk', telDuzelt(parent)); reload(); }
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
          <div className="okbox"><LuCheck size={16} /><span>Kod doğru: <b>{vakif}</b></span></div>
          <AdTel name={name} setName={setName} phone={phone} setPhone={setPhone} />
          <span className="lbl">Yaşın</span>
          <div className="seg" role="group" aria-label="Yaş">
            <button aria-pressed={minor === 'yetiskin'} className={minor === 'yetiskin' ? 'on' : ''} onClick={() => setMinor('yetiskin')}>18 ve üzeri</button>
            <button aria-pressed={minor === 'kucuk'} className={minor === 'kucuk' ? 'on' : ''} onClick={() => setMinor('kucuk')}>18'den küçük</button>
          </div>
          {minor === 'kucuk' && (
            <>
              <label className="lbl" htmlFor="veli">Velinin telefonu</label>
              <input id="veli" className="inp" type="tel" inputMode="tel" autoComplete="off" placeholder="0555 123 45 67" value={parent} onChange={(e) => setParent(e.target.value)} onBlur={() => telGecerli(parent) && setParent(telGoster(parent))} />
              <p className="note">Grup yöneticisi velinle konuşup onay aldıktan sonra hesabın açılır.</p>
            </>
          )}
          <div className="infobox">
            Okuma kayıtlarını kişi bazında yalnızca sen, grup yöneticisi ve varsa grup rehberin görür. Diğer kardeşler yalnızca toplamları görür; sıralama yoktur.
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
  const [me, setMe] = useState(mem?.full_name ? adDuzelt(mem.full_name) : '');
  const [tel, setTel] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ invite_code: string } | null>(null);
  const toast = useToast();

  async function submit() {
    if (name.trim().length < 2) return setErr('Vakfın adını yaz.');
    if (!city) return setErr('Şehri seç.');
    if (!adTamam(me)) return setErr('Adını ve soyadını birlikte yaz.');
    if (!telGecerli(tel)) return setErr('Telefonunu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).');
    setBusy(true); setErr(null);
    try {
      const r = await db.createVakif(name.trim(), city, adDuzelt(me));
      const uid = getSession()?.user?.id;
      if (uid) await db.updateProfile(uid, { phone: telDuzelt(tel) }).catch(() => {});
      setDone(r);
    } catch (x: any) { setErr(x.message); }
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
          <AdTel name={me} setName={setMe} phone={tel} setPhone={setTel} label="Senin adın ve soyadın" />
          <button className="btn btn-lg" disabled={busy} onClick={submit}>Vakfı kur</button>
          {err && <p className="err" role="alert">{err}</p>}
        </section>
      ) : (
        <section className="card stack center">
          <h2 className="h2">Vakfın hazır, hayırlı olsun</h2>
          <p className="note">Kardeşlerin bu kodla katılır; istekleri senin Onaylar ekranına düşer.</p>
          <div className="bigcode">{done.invite_code}</div>
          <button className="btn btn-lg" onClick={async () => { const r = await shareText(shareMsg(done.invite_code)); if (r === 'copied') toast({ text: 'Davet metni kopyalandı' }); }}><LuShare2 size={16} /> Daveti paylaş</button>
          <button className="btn btn-lg btn-ghost" onClick={() => { location.hash = '/y'; reload(); }}>Başla</button>
          <p className="note">Kitap listesi hazır geldi. Bölümleri (fihristi) Ayarlar › Fihrist’ten ekleyebilirsin.</p>
        </section>
      )}
      {!done && <div className="auth-foot"><a className="link" href="#/">Davet kodum var</a><button className="link muted" onClick={() => auth.signOut()}>Çıkış</button></div>}
    </main>
  );
}

export function Pending({ mem, reload }: { mem: any; reload: () => void }) {
  useEffect(() => { const t = setInterval(reload, 30000); return () => clearInterval(t); }, []);
  const p = usePush();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <main className="auth">
      <Brand />
      <section className="card stack center">
        <h2 className="h2">Onay bekleniyor</h2>
        <p><b>{mem.vakif_name}</b> grup yöneticisine katılım isteğin iletildi. Onaylanınca burası kendiliğinden açılır.</p>
        {mem.is_minor && <p className="note">18 yaş altı olduğun için grup yöneticisi önce velinle konuşacak.</p>}
        {/* Onay bildirimi: uygulamayı kapatsa da onaylanınca telefonuna "Hoş geldin" gelsin */}
        {p.state === 'on' ? <p className="okbox">Onaylanınca telefonuna bildirim gelecek.</p>
          : p.state === 'off' ? (
            <button className="btn btn-gold btn-lg" disabled={busy} onClick={async () => {
              setBusy(true);
              try { const r = await p.enable(); toast({ text: r === 'ok' ? 'Tamam; onaylanınca telefonuna bildirim gelecek.' : 'İzin verilmedi; onay sonrası uygulamayı açınca görürsün.' }); }
              catch (e: any) { toast({ text: e.message || 'Bildirim açılamadı' }); }
              setBusy(false);
            }}><LuBellRing size={18} /> Onaylanınca bana haber ver</button>
          ) : p.state === 'install' ? <p className="note">iPhone’da bildirim için uygulamayı ana ekrana ekleyip oradan açman gerekiyor. Şimdilik bu sayfayı açık bırakabilir ya da sonra tekrar bakabilirsin.</p>
          : p.state === 'denied' ? <p className="note">Bildirim izni kapalı; onaylanınca uygulamayı açtığında görürsün.</p> : null}
        <button className={'btn ' + (p.state === 'off' ? 'btn-ghost' : 'btn-lg')} onClick={reload}>Yenile</button>
        <button className="link" onClick={async () => { await db.cancelJoin(); reload(); }}>İsteği geri çek</button>
      </section>
      <div className="auth-foot"><button className="link muted" onClick={() => auth.signOut()}>Çıkış</button></div>
    </main>
  );
}

// Ad soyad + telefon alanları (katılım, vakıf kurma, bilgileri tamamla)
export function AdTel({ name, setName, phone, setPhone, label = 'Adın ve soyadın' }: { name: string; setName: (s: string) => void; phone: string; setPhone: (s: string) => void; label?: string }) {
  const duz = adDuzelt(name);
  const telHata = phone.trim() && !telGecerli(phone);
  return (<>
    <label className="lbl" htmlFor="ad">{label}</label>
    <input id="ad" className="inp" autoComplete="name" autoCapitalize="words" placeholder="Örnek: Ahmet Yılmaz" value={name}
      onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && setName(duz)} />
    {name.trim() && duz !== name.trim() && <span className="muted small">Şöyle kaydedilecek: <b>{duz}</b></span>}
    {name.trim() && !adTamam(name) && <span className="warn-t small">Adını ve soyadını birlikte yaz.</span>}
    <label className="lbl" htmlFor="tel">Telefonun</label>
    <input id="tel" className="inp" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="0555 123 45 67" value={phone}
      onChange={(e) => setPhone(e.target.value)} onBlur={() => telGecerli(phone) && setPhone(telGoster(phone))} />
    {telHata ? <span className="warn-t small">0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).</span>
      : <span className="muted small">Hâl-hatır ve ev dersi için. Grup yöneticisi, rehberin, vazife sorumluları ve özelden yazıştığın kardeşler görebilir; herkese açık listelerde görünmez.</span>}
  </>);
}

// Telefonu ya da soyadı eksik olan kardeş uygulamaya girmeden önce tamamlar
export function Tamamla({ mem, reload }: { mem: any; reload: () => void }) {
  const [name, setName] = useState(adDuzelt(mem.full_name || ''));
  const [phone, setPhone] = useState(mem.phone ? telGoster(mem.phone) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save() {
    if (!adTamam(name)) return setErr('Adını ve soyadını birlikte yaz.');
    if (!telGecerli(phone)) return setErr('Telefonunu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67).');
    setBusy(true); setErr(null);
    try {
      const uid = getSession()?.user?.id;
      if (!uid) throw new Error('Oturum bulunamadı; yeniden giriş yap.');
      await db.updateProfile(uid, { full_name: adDuzelt(name), phone: telDuzelt(phone) });
      reload();
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <main className="auth">
      <Brand />
      <section className="card stack">
        <h2 className="h2">Bilgilerini tamamla</h2>
        <p className="note">Kardeşlerinle irtibat kopmasın diye ad soyad ve telefon artık zorunlu. Bir kez yazman yeter.</p>
        <AdTel name={name} setName={setName} phone={phone} setPhone={setPhone} />
        <button className="btn btn-lg" disabled={busy} onClick={save}>Kaydet ve devam et</button>
        {err && <p className="err" role="alert">{err}</p>}
      </section>
      <div className="auth-foot"><button className="link muted" onClick={() => auth.signOut()}>Çıkış</button></div>
    </main>
  );
}

// Yeni kardeş (asama28): onaydan sonra ilk açılışta günlük okuma hedefini bir kez kendisi seçer; seçmeden uygulama açılmaz.
export function HedefIlk({ mem, reload }: { mem: any; reload: () => void }) {
  const [v, setV] = useState<number>(mem.daily_target || 10);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ad = adDuzelt(mem.full_name || '').split(' ')[0];
  async function save() {
    setBusy(true); setErr(null);
    try { await db.hedefBelirle(v); reload(); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <main className="auth">
      <Brand />
      <section className="card stack">
        <h2 className="h2">Günlük okuma hedefin</h2>
        <p className="note">{ad ? `Hoş geldin ${ad} kardeşim. ` : ''}Her gün Risale-i Nur'dan kaç sayfa okumaya niyet ediyorsun? Az ama devamlı olanı seç; hedefini tuttuğun her gün Nur Bahçesi'ndeki fidanın büyür.</p>
        <HedefSecici value={v} set={setV} />
        <button className="btn btn-lg" disabled={busy} onClick={save}>Günde {v} sayfa ile başla</button>
        {err && <p className="err" role="alert">{err}</p>}
        <span className="muted small">Sonra değiştirmek istersen Profil'den hedef önerisi gönderebilirsin.</span>
      </section>
      <div className="auth-foot"><button className="link muted" onClick={() => auth.signOut()}>Çıkış</button></div>
    </main>
  );
}

// Kurulu uygulamanın (Play / ana ekran) ilk açılışında bir kez: bildirim izni (telefonun izin penceresi
// ancak bir dokunuşla açılabilir; kendiliğinden soramayız). Atlanırsa ana sayfadaki "Bildirimleri aç" kartı kalır.
export function BildirimIlk({ done }: { done: () => void }) {
  const p = usePush();
  const [busy, setBusy] = useState(false);
  const [red, setRed] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const bitir = () => { store.set('nt_bildirim_ilk', true); done(); };
  useEffect(() => { if (p.state === 'on' || p.state === 'unsupported') bitir(); }, [p.state]);
  async function ac() {
    setBusy(true); setErr(null);
    try { const r = await p.enable(); if (r === 'ok') bitir(); else setRed(true); }
    catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  if (p.state === 'loading') return <div className="center-full"><Spinner /></div>;
  return (
    <main className="auth">
      <Brand />
      <section className="card stack">
        <span className="bi-ic" aria-hidden><LuBellRing size={26} /></span>
        <h2 className="h2">Hatırlatmalar telefonuna gelsin</h2>
        {!red && p.state !== 'denied' ? (
          <>
            <p className="note">Bildirimleri açarsan hiçbir dersi, vazifeyi ve duyuruyu kaçırmazsın. Gece 22:30 ile sabah 07:00 arası sessizdir; istediğin zaman Profil › Bildirimler'den kapatırsın.</p>
            <ul className="bi-liste">
              <li><LuCalendarClock size={16} /> Ders ve ev dersi hatırlatması</li>
              <li><LuHandHeart size={16} /> Vazifen yaklaşınca haber</li>
              <li><LuMegaphone size={16} /> Vakfın duyuruları ve mesajlar</li>
              <li><LuMoonStar size={16} /> İstersen namaz vakti bildirimi</li>
            </ul>
            <button className="btn btn-lg" disabled={busy} onClick={ac}><LuBellRing size={16} /> Bildirimleri aç</button>
            <p className="muted small center">Telefon bir izin penceresi açacak; "İzin ver"e dokun.</p>
            <button className="link muted" onClick={bitir}>Şimdi değil</button>
          </>
        ) : (
          <>
            <p className="note">Bildirim izni kapalı kaldı. Açmak istersen telefonun <b>Ayarlar › Uygulamalar › Nur Takip › Bildirimler</b> bölümünden izin verebilirsin; sonra Profil › Bildirimler'den aç.</p>
            <button className="btn btn-lg" onClick={bitir}>Devam et</button>
          </>
        )}
        {err && <p className="err" role="alert">{err}</p>}
      </section>
    </main>
  );
}
