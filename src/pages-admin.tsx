import { useEffect, useMemo, useState } from 'react';
import { LuChevronRight, LuShare2, LuMessageCircle, LuSearch, LuMegaphone, LuUsers, LuBookOpen, LuPlus, LuTrash2, LuRefreshCw, LuCheck, LuX, LuHandHeart, LuShuffle, LuSettings, LuHouse, LuCalendarDays, LuGraduationCap, LuTent, LuVote, LuChartColumn, LuLightbulb, LuPhone, LuBookOpenCheck, LuUserRoundPlus, LuNotebookPen, LuChevronLeft, LuLink, LuPencilLine, LuChevronDown, LuUserCheck, LuArrowLeftRight, LuHeartHandshake, LuInfo } from 'react-icons/lu';
import { useSummary } from './pages-talebe';
import { SetupChecklist, ModeBtn, ModeHint } from './pages-kolay';
import { MesajBtn, useHesapsiz } from './core';
import { db, fmtNum, fmtDate, waLink, halText, tebrikText, shareText, CITIES, telGoster, telGecerli, adDuzelt } from './lib';
import { useApp } from './ctx';
import { Header, Progress, Empty, Stepper, Seg, useAsync, Loading, useToast, go, Sheet, LookBtn, Star } from './ui';

const tone = (p: number) => (p >= 100 ? 'var(--green)' : p >= 60 ? 'var(--gold)' : 'var(--red)');
const inviteText = (mem: any) => `Selamün aleyküm. Nur Takip'te ${mem.vakif_name} vakfımıza katılmak için: ${location.origin}${location.pathname}?kod=${mem.invite_code} · Davet kodu: ${mem.invite_code}`;

// Vakıf / grup paneli (3 Aralık gece yeni düzen, grup yöneticisi "hepsini yap" dedi; asama29):
// Yapılacaklar tek kartta · haftalık kart (sayfa, hedefe ulaşma, 7 gün çubukları) · 4 kısayol · okumayı aksatanlar (3+ gün)
// · gruplara göre (yalnız 2+ grup) · bu haftanın gayretlileri (seri 3+ gün ya da haftalık hedef). Davet kodu kartı kalktı (Talebeler başlığında).
const GUN_K = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const GUN_U = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const GRUPSUZ_ID = '00000000-0000-0000-0000-000000000000';
const AKSATAN_GUN = 3;
type Is = { ic: any; t: string; sub?: string; n?: number; run: () => void };

export function Panel() {
  const { mem, isBaskan, bump, uid } = useApp();
  const q = useAsync(() => db.overview(null), [bump]);
  const feed = useAsync(() => db.programFeed(1).catch(() => null), [bump]);
  const oneri = useAsync(() => (isBaskan ? db.oneriSayac().catch(() => 0) : Promise.resolve(0)), [bump, isBaskan]);
  const { sum } = useSummary();
  const [tumu, setTumu] = useState(false);
  const [bilgi, setBilgi] = useState(false);
  const o = q.data;
  if (!o) return <Loading error={q.error} retry={q.reload} />;
  const takip: any[] = o.members.filter((m: any) => m.okuma !== false);
  const aksatan = takip.filter((m) => m.idle && !m.hesapsiz).sort((a, b) => b.gun - a.gun || a.name.localeCompare(b.name, 'tr'));
  const hsGir = takip.filter((m) => m.hesapsiz && m.gun >= AKSATAN_GUN);
  const gayretli = takip.filter((m) => m.streak >= 3 || (m.pct >= 100 && m.week > 0))
    .sort((a, b) => b.streak - a.streak || b.week - a.week || a.name.localeCompare(b.name, 'tr')).slice(0, 3);
  const dutyPending = sum?.duty_pending || 0;
  const todays = (feed.data?.items || []).filter((i: any) => i.date === feed.data.today && i.kind === 'ders' && !i.cancelled);
  const groups = [...o.groups].sort((a: any, b: any) => (a.name ? (b.name ? a.name.localeCompare(b.name, 'tr') : -1) : 1));
  const cokGrup = groups.length > 1;
  const eksik: any[] = o.kayit_eksik || [];
  const aksatanaGit = () => document.getElementById('aksatan')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const isler: Is[] = [];
  if (isBaskan && o.pending) isler.push({ ic: LuUserCheck, t: 'Onay bekleyen istek', sub: 'Katılım ve hedef önerileri', n: o.pending, run: () => go('/y/onaylar') });
  if (dutyPending) isler.push({ ic: LuArrowLeftRight, t: 'Vazife değişimi kararını bekliyor', n: dutyPending, run: () => go('/vazife') });
  for (const e of eksik.slice(0, 2)) isler.push({ ic: LuNotebookPen, t: `${e.name} kaydı girilmedi`, sub: `${e.d === o.today ? 'Bugün' : fmtDate(e.d, { day: 'numeric', month: 'long', weekday: 'long' })} · nerede kaldınız, kimler geldi?`, run: () => go(`/ders/${e.id}/${e.d}`) });
  if (eksik.length > 2) isler.push({ ic: LuNotebookPen, t: `${eksik.length - 2} ders kaydı daha girilmedi`, run: () => go(isBaskan ? '/y/program' : '/program') });
  if (aksatan.length) isler.push({ ic: LuHeartHandshake, t: `${aksatan.length} kardeşin hâl-hatırını sor`, sub: `${AKSATAN_GUN} gün ve daha uzun süredir okuma girmedi`, run: aksatanaGit });
  if (hsGir.length) isler.push({ ic: LuNotebookPen, t: `Uygulamasız ${hsGir.length} kardeşin okumasını gir`, run: () => go('/y/okuma-girisi') });
  if (isBaskan && (oneri.data || 0) > 0) isler.push({ ic: LuLightbulb, t: 'Kardeşlerden yeni öneri', n: oneri.data, run: () => go('/y/oneriler') });
  const raporGrup = (gid: string | null) => {
    try { const x = JSON.parse(sessionStorage.getItem('nt_rapor') || 'null') || {}; sessionStorage.setItem('nt_rapor', JSON.stringify({ sort: 'az', ...x, k: x.k || '10', group: gid || GRUPSUZ_ID })); } catch { /* yok say */ }
    go('/y/rapor');
  };
  const gunIdx = Math.max(0, Math.min(6, (o.days_elapsed || 1) - 1));
  const aralik = gunIdx === 0 ? GUN_U[0] : `${GUN_K[0]}–${GUN_K[gunIdx]}`;
  const durum = (m: any) => !m.last_read ? `henüz okuma girmedi · katılalı ${m.gun} gün` : `${m.gun} gündür okumadı${m.week === 0 ? ' · bu hafta hiç' : ''}`;
  const gosterilen = tumu ? aksatan : aksatan.slice(0, 5);
  return (
    <div className="page">
      <header className="hello">
        <div><h1>{isBaskan ? 'Vakıf paneli' : 'Grup paneli'}</h1><span className="muted pn-vakif">{mem.vakif_name}</span></div>
        <div className="row-gap hello-r">
          <ModeBtn />
          <MesajBtn />
          {isBaskan && <button className="icon-btn" aria-label="Vakıf ayarları" onClick={() => go('/y/ayarlar')}><LuSettings size={18} /></button>}
          <LookBtn />
        </div>
      </header>

      <ModeHint />
      {todays.map((it: any, i: number) => (
        <button key={i} className="band" onClick={() => go(it.href)}><LuHouse size={16} /><span>Bugün {it.time} · <b>{it.title}</b>{it.sub ? ` · ${it.sub}` : ''}</span><LuChevronRight size={16} /></button>
      ))}

      {isler.length > 0 && (
        <section className="card pn-liste pn-isler" aria-label="Yapılacaklar">
          <div className="pn-lb"><b>Yapılacaklar</b><span className="pn-say">{isler.length}</span></div>
          {isler.map((x, i) => (
            <button key={i} className="pn-is" onClick={x.run}>
              <x.ic size={18} aria-hidden="true" />
              <span className="pn-ist"><b>{x.t}</b>{x.sub && <span>{x.sub}</span>}</span>
              {x.n ? <b className="count">{x.n}</b> : null}
              <LuChevronRight size={16} aria-hidden="true" />
            </button>
          ))}
        </section>
      )}

      {isBaskan && <SetupChecklist />}

      <section className="hero col pn-hafta">
        <div className="pn-ust"><span>Bu hafta · {aralik}</span><span>geçen hafta %{o.last_pct}</span></div>
        <div className="pn-bas">
          <b className="hero-num">{fmtNum(o.pages)}<small> sayfa</small></b>
          <button className="pn-oran" aria-expanded={bilgi} onClick={() => setBilgi(!bilgi)}>hedefe ulaşma <b>%{o.pct}</b> <LuInfo size={14} aria-hidden="true" /></button>
        </div>
        {bilgi && <span className="small pn-bilgi">Her kardeşin bu haftaki okumasının, bugüne kadarki günlük hedeflerinin toplamına oranı; vakfın ortalaması. Geçen hafta tam haftaya göre.</span>}
        {(o.gunler || []).length === 7 && <HaftaCubuk gunler={o.gunler} today={o.today} />}
        <div className="grid2 tight">
          <div><b>{o.on_track} / {o.count}</b><span>hedefinde</span></div>
          <div><b>{o.entered} / {o.count}</b><span>bu hafta okudu</span></div>
        </div>
        {o.takipsiz > 0 && <span className="small pn-dip">{o.count} kardeş takipte · {o.takipsiz} takip dışı</span>}
      </section>

      <div className="pn-kisa">
        <button className="ana" onClick={() => go('/y/rapor')}><LuChartColumn size={18} /><span>OKUMA RAPORU</span></button>
        <button onClick={() => go('/y/okuma-girisi')}><LuNotebookPen size={18} /><span>Okuma girişi</span></button>
        {isBaskan
          ? <button onClick={() => go('/y/duyuru')}><LuMegaphone size={18} /><span>Duyuru yaz</span></button>
          : <button onClick={() => go('/y/talebeler')}><LuUsers size={18} /><span>Talebeler</span></button>}
        <button onClick={() => go('/vazife/cizelge')}><LuCalendarDays size={18} /><span>Vazife çizelgesi</span></button>
      </div>

      <section className="card pn-liste" id="aksatan" aria-label="Okumayı aksatanlar">
        <div className="pn-lb"><h2 className="h2">Okumayı aksatanlar</h2>{aksatan.length > 0 && <span className="pn-say">{aksatan.length}</span>}<span className="muted small pn-esik">{AKSATAN_GUN}+ gün</span></div>
        {aksatan.length === 0
          ? <p className="muted small pn-bos">{AKSATAN_GUN} günden uzun süredir okumayan yok, elhamdülillah.</p>
          : gosterilen.map((m: any) => (
            <div key={m.id} className="pn-kisi">
              <span className="tl-av" aria-hidden="true">{basHarf(m.name)}</span>
              <button className="pn-kt" onClick={() => go(`/y/talebe/${m.id}`)}><b>{m.name}</b><span>{durum(m)}{cokGrup && m.group ? ` · ${kisaGrup(m.group)}` : ''}</span></button>
              {m.phone
                ? <a className="icon-btn pn-wa" href={waLink(m.phone, halText(m.name))} target="_blank" rel="noreferrer" aria-label={`${m.name}: hâl-hatır sor`} title="Hâl-hatır sor"><LuMessageCircle size={18} /></a>
                : <span className="muted small">telefon yok</span>}
            </div>
          ))}
        {aksatan.length > 5 && <button className="pn-daha" onClick={() => setTumu(!tumu)}>{tumu ? 'Daha az göster' : `${aksatan.length - 5} kişi daha`}</button>}
      </section>

      {cokGrup && (
        <section className="card pn-liste" aria-label="Gruplara göre">
          <div className="pn-lb"><h2 className="h2">Gruplara göre</h2>{isBaskan && <button className="link" onClick={() => go('/y/gruplar')}>Grupları yönet</button>}</div>
          {groups.map((g: any) => {
            const hedefte = takip.filter((m) => (m.group_id || null) === (g.id || null) && m.pct >= 100).length;
            return (
              <button key={g.id || 'none'} className="pn-grup" onClick={() => raporGrup(g.id)}>
                <span className="pn-gust"><b>{g.name ? kisaGrup(g.name) : 'Grubu olmayanlar'}</b><span>{hedefte}/{g.members} hedefte · %{g.pct}</span></span>
                <Progress pct={g.pct} tone={tone(g.pct)} />
              </button>
            );
          })}
        </section>
      )}

      {gayretli.length > 0 && (
        <section className="card pn-liste" aria-label="Bu haftanın gayretlileri">
          <div className="pn-lb"><h2 className="h2">Bu haftanın gayretlileri</h2></div>
          {gayretli.map((m: any) => (
            <div key={m.id} className="pn-kisi">
              <span className="tl-av altin" aria-hidden="true">{basHarf(m.name)}</span>
              <button className="pn-kt" onClick={() => go(`/y/talebe/${m.id}`)}><b>{m.name}{m.id === uid ? ' (sen)' : ''}</b><span>{m.streak >= 3 ? `${m.streak} gündür her gün okuyor` : 'bu haftaki hedefini tuttu'} · bu hafta {fmtNum(m.week)} sayfa</span></button>
              {m.phone && m.id !== uid && <a className="btn btn-ghost sm" href={waLink(m.phone, tebrikText(m.streak))} target="_blank" rel="noreferrer">Tebrik et</a>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

// Haftanın 7 günü: o günün Risale sayfası (okuma takibindekiler). Dokununca o günün sayısı ve okuyan kişi.
function HaftaCubuk({ gunler, today }: { gunler: { d: string; sayfa: number; kisi: number }[]; today: string }) {
  const toast = useToast();
  const max = Math.max(1, ...gunler.map((g) => g.sayfa));
  const ozet = gunler.filter((g) => g.d <= today).map((g, i) => `${GUN_U[i]} ${g.sayfa} sayfa`).join(', ');
  return (
    <div className="pn-cubuk" role="group" aria-label={`Günlere göre okuma: ${ozet}`}>
      {gunler.map((g, i) => {
        const gelecek = g.d > today, bugun = g.d === today;
        const h = gelecek ? 2 : g.sayfa ? Math.max(4, Math.round((g.sayfa / max) * 44)) : 2;
        return (
          <button key={g.d} className={'pn-c' + (bugun ? ' bugun' : '') + (gelecek ? ' gelecek' : '')} disabled={gelecek}
            aria-label={`${GUN_U[i]}: ${gelecek ? 'henüz gelmedi' : `${g.sayfa} sayfa, ${g.kisi} kardeş okudu`}`}
            onClick={() => toast({ text: `${GUN_U[i]} ${fmtDate(g.d, { day: 'numeric', month: 'long' })}: ${fmtNum(g.sayfa)} sayfa · ${g.kisi} kardeş okudu${bugun ? ' (gün sürüyor)' : ''}` })}>
            <span className="pn-cs">{!gelecek && g.sayfa ? fmtNum(g.sayfa) : ''}</span>
            <i style={{ height: h }} />
            <span className="pn-cg">{bugun ? 'Bugün' : GUN_K[i]}</span>
          </button>
        );
      })}
    </div>
  );
}

// Talebeler (3 Aralık gece, grup yöneticisi istedi): başlıkta Davet et + Uygulamasız ekle + Okuma girişi (simge),
// arama ile grup açılır menüsü yan yana, durum süzgeci, gruplara ayrılmış sıkı liste; seçim ve kaydırma yeri kişiden dönünce korunur.
const TL_KEY = 'nt_talebeler', TL_Y = 'nt_talebeler_y';
type TlSuz = { g: string; k: string; q: string };
const TL_TUR: [string, string, (m: any) => boolean][] = [
  ['hs', 'Uygulamasız', (m) => !!m.hesapsiz],
  ['tel', 'Telefonu yok', (m) => !m.phone],
  ['gorev', 'Görevli', (m) => m.role === 'baskan' || !!m.rehber || !!m.etkinlik || (m.vazife || []).length > 0 || (m.ders || []).length > 0],
  ['takip', 'Okuma takibi yok', (m) => m.okuma === false],
  ['kucuk', '18 yaş altı', (m) => !!m.is_minor],
];
const basHarf = (ad: string) => { const p = ad.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toLocaleUpperCase('tr'); };
const rakam = (s: string) => s.replace(/\D/g, '');

export function Members() {
  const { mem, isBaskan, bump, uid, refresh } = useApp();
  const [suz, setSuzRaw] = useState<TlSuz>(() => { try { return { g: '', k: '', q: '', ...JSON.parse(sessionStorage.getItem(TL_KEY) || '{}') }; } catch { return { g: '', k: '', q: '' }; } });
  const setSuz = (p: Partial<TlSuz>) => setSuzRaw((s) => { const n = { ...s, ...p }; try { sessionStorage.setItem(TL_KEY, JSON.stringify(n)); } catch { /* yok say */ } return n; });
  const [ekle, setEkle] = useState(false);
  const q = useAsync(() => db.uyeListesi(), [bump]);
  const groups = useAsync(() => db.groups(), [bump]);
  const toast = useToast();
  const all: any[] = q.data || [];
  // Gruplar kişi listesinden çıkar (rehber yalnız kendi grubunu görür; grup listesi geç gelse de bölümler doğru olur), sıra grup listesinden
  const gruplar = useMemo(() => {
    const sira = new Map<string, number>((groups.data || []).map((x: any, i: number) => [x.id, i]));
    const m = new Map<string, { id: string; name: string; n: number }>();
    for (const k of all) if (k.group_id) { const e = m.get(k.group_id) || { id: k.group_id, name: k.group || 'Grup', n: 0 }; e.n++; m.set(k.group_id, e); }
    return [...m.values()].sort((a, b) => (sira.get(a.id) ?? 999) - (sira.get(b.id) ?? 999) || a.name.localeCompare(b.name, 'tr'));
  }, [groups.data, all]);
  const grupsuz = all.filter((m: any) => !m.group_id).length;
  const g = suz.g === '-' ? (grupsuz ? '-' : '') : gruplar.some((x: any) => x.id === suz.g) ? suz.g : '';
  const grupta = all.filter((m: any) => !g || (g === '-' ? !m.group_id : m.group_id === g));
  const turlar = TL_TUR.map(([id, ad, f]) => ({ id, ad, f, n: grupta.filter(f).length })).filter((t) => t.n > 0);
  const tur = turlar.find((t) => t.id === suz.k);
  const ara = suz.q.trim().toLocaleLowerCase('tr'), araNo = rakam(suz.q);
  const list = useMemo(() => grupta
    .filter((m: any) => !tur || tur.f(m))
    .filter((m: any) => !ara || m.name.toLocaleLowerCase('tr').includes(ara) || (araNo.length >= 3 && rakam(m.phone || '').includes(araNo)))
    .sort((a: any, b: any) => a.name.localeCompare(b.name, 'tr')), [grupta, tur, ara, araNo]);
  // Gruplara ayır (menüdeki sırayla); grubu olmayanlar en sonda
  const bolumler = useMemo(() => {
    const b = gruplar.map((x: any) => ({ id: x.id, ad: x.name, kisi: list.filter((m: any) => m.group_id === x.id) }));
    b.push({ id: '-', ad: 'Grubu olmayanlar', kisi: list.filter((m: any) => !m.group_id || !gruplar.some((x: any) => x.id === m.group_id)) });
    return b.filter((x) => x.kisi.length);
  }, [gruplar, list]);
  const kapsam = (groups.data || []).filter((x: any) => isBaskan || x.lead_id === uid);
  // Kişiden geri dönünce kaldığı yere kaydır
  useEffect(() => {
    if (!q.data) return;
    const y = Number(sessionStorage.getItem(TL_Y) || 0);
    if (y > 0) { sessionStorage.removeItem(TL_Y); requestAnimationFrame(() => window.scrollTo(0, y)); }
  }, [!!q.data]);
  const ac = (id: string) => { try { sessionStorage.setItem(TL_Y, String(Math.round(window.scrollY))); } catch { /* yok say */ } go(`/y/talebe/${id}`); };
  const davet = async () => { const r = await shareText(inviteText(mem)); if (r === 'copied') toast({ text: 'Davet metni kopyalandı' }); };
  const suzlu = !!(g || tur || ara);
  return (
    <div className="page">
      <Header title="Talebeler" sub={q.data ? `${all.length} kardeş` : ''}
        right={<>
          {isBaskan && <button className="btn sm tl-davet" onClick={davet} aria-label="Davet et"><LuShare2 size={15} /><span>Davet et</span></button>}
          <button className="icon-btn" onClick={() => setEkle(true)} aria-label="Uygulamasız kardeş ekle" title="Uygulamasız kardeş ekle"><LuUserRoundPlus size={18} /></button>
          <button className="icon-btn" onClick={() => go('/y/okuma-girisi')} aria-label="Okuma girişi" title="Okuma girişi"><LuNotebookPen size={18} /></button>
        </>} />
      <button className="band" onClick={() => go('/y/rapor')}><LuChartColumn size={16} /><span>Kim ne kadar okudu? Okuma raporu</span><LuChevronRight size={16} /></button>
      <Sheet open={ekle} onClose={() => setEkle(false)} title="Uygulamasız kardeş ekle">
        {ekle && <UygulamasizForm groups={kapsam} done={(id) => { setEkle(false); q.reload(); refresh(); if (id) go(`/y/talebe/${id}`); }} />}
      </Sheet>
      <div className="tl-suz">
        <div className="search"><LuSearch size={16} /><input aria-label="İsim ya da telefonla ara" placeholder="İsimle ara" value={suz.q} onChange={(e) => setSuz({ q: e.target.value })} />
          {suz.q && <button className="tl-sil" aria-label="Aramayı temizle" onClick={() => setSuz({ q: '' })}><LuX size={15} /></button>}
        </div>
        {(gruplar.length > 1 || (isBaskan && grupsuz > 0)) && (
          <label className="rp-grup">
            <select aria-label="Grup" value={g} onChange={(e) => setSuz({ g: e.target.value })}>
              <option value="">Bütün gruplar · {all.length}</option>
              {gruplar.map((x: any) => <option key={x.id} value={x.id}>{x.name} · {x.n}</option>)}
              {grupsuz > 0 && <option value="-">Grubu olmayanlar · {grupsuz}</option>}
            </select>
            <LuChevronDown size={16} aria-hidden="true" />
          </label>
        )}
      </div>
      {turlar.length > 0 && (
        <div className="chips scroll tl-tur" role="group" aria-label="Durum">
          <button className={'chip' + (!tur ? ' on' : '')} aria-pressed={!tur} onClick={() => setSuz({ k: '' })}>Hepsi</button>
          {turlar.map((t) => <button key={t.id} className={'chip' + (tur?.id === t.id ? ' on' : '')} aria-pressed={tur?.id === t.id} onClick={() => setSuz({ k: tur?.id === t.id ? '' : t.id })}>{t.ad} <span className="tl-n">{t.n}</span></button>)}
        </div>
      )}
      {!q.data ? <Loading error={q.error} retry={q.reload} /> : list.length === 0 ? (
        <Empty title={all.length ? 'Bu süzgeçte kimse yok' : 'Henüz talebe yok'} text={all.length ? '' : 'Davet kodunu paylaş; katılım istekleri Onaylar ekranına düşer.'}
          action={all.length && suzlu ? <button className="btn btn-ghost" onClick={() => setSuz({ g: '', k: '', q: '' })}>Süzgeci temizle</button> : undefined} />
      ) : bolumler.map((b) => (
        <section key={b.id} className="tl-bolum" aria-label={b.ad}>
          <h2 className="tl-gh"><Star size={10} /><span>{b.ad}</span><small>{b.kisi.length}</small></h2>
          <div className="card tl-kart">
            {b.kisi.map((m: any) => {
              const not = [m.is_minor && '18 yaş altı', m.okuma === false && 'okuma takibi yok', m.hesapsiz && !m.phone && 'telefon yok'].filter(Boolean).join(' · ');
              return (
                <button key={m.id} className={'tl-row' + (m.hesapsiz ? ' hs' : '')} onClick={() => ac(m.id)}>
                  <span className="tl-av" aria-hidden="true">{basHarf(m.name)}</span>
                  <span className="tl-t">
                    <b><span className="tl-ad">{m.name}{m.id === uid ? ' (sen)' : ''}</span>{m.hesapsiz && <span className="hs-pill">uygulamasız</span>}</b>
                    {not && <span className="tl-not">{not}</span>}
                    <Gorevler m={m} />
                  </span>
                  <LuChevronRight size={16} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

// Rehber rozetinde grup adının parantezli gün eki atılır: "MEZUNLAR GRUBU (Perşembe)" → "MEZUNLAR GRUBU"
const kisaGrup = (s: string) => s.split(',').map((x) => x.replace(/\s*\([^)]*\)\s*$/, '').trim()).join(', ');
function Gorevler({ m }: { m: any }) {
  const g: string[] = [];
  if (m.role === 'baskan') g.push('Grup yöneticisi');
  if (m.rehber) g.push('Rehber · ' + kisaGrup(m.rehber));
  if (m.etkinlik) g.push('Etkinlik sorumlusu');
  (m.vazife || []).forEach((v: string) => g.push(v.startsWith('Ev dersi') ? 'Ev dersi sorumlusu' : v + ' sorumlusu'));
  (m.ders || []).forEach((d: string) => g.push(d + ' kaydı'));
  if (!g.length) return null;
  return <span className="gorev-pills">{g.map((x, i) => <span key={i} className={'pill' + (i === 0 && m.role === 'baskan' ? '' : ' gold')}>{x}</span>)}</span>;
}

export function MemberDetail({ id }: { id: string }) {
  const { isBaskan, uid, refresh, bump } = useApp();
  const d = useAsync(() => db.memberDetail(id), [id, bump]);
  const groups = useAsync(() => db.groups(), []);
  const pend = useAsync(() => (isBaskan ? db.pending() : Promise.resolve([])), [bump]);
  const toast = useToast();
  const [t, setT] = useState<number | null>(null);
  const [duz, setDuz] = useState(false);
  const m = d.data;
  if (!m) return <Loading error={d.error} retry={d.reload} />;
  const target = t ?? m.daily_target;
  const targetReq = (pend.data || []).find((r: any) => r.type === 'target' && r.user_id === id);
  const run = async (f: () => Promise<any>, ok: string) => { try { await f(); toast({ text: ok }); refresh(); } catch (e: any) { toast({ text: e.message }); } };
  return (
    <div className="page">
      <Header title={m.name} sub={`${m.group || 'Grubu yok'}${m.hesapsiz ? ' · uygulamasız' : ''}${m.is_minor ? ' · 18 yaş altı' : ''}`} onBack={() => go('/y/talebeler')}
        right={m.hesapsiz ? <button className="icon-btn" aria-label="Adı ve telefonu düzenle" onClick={() => setDuz(true)}><LuPencilLine size={18} /></button> : undefined} />
      {m.hesapsiz && (<>
        <div className="infobox"><span><b>Uygulamayı kullanmıyor</b>{m.ekleyen ? ` · ${m.ekleyen} ekledi` : ''}. Okumasını Okuma girişinden sen girersin. Vazife, ev dersi ve hatim cüzü verilebilir; bildirim gitmediği için WhatsApp'la haber ver. Uygulamaya katılırsa Onaylar'da eşleştirince geçmişi kendi hesabına geçer.</span></div>
        <button className="band" onClick={() => go('/y/okuma-girisi')}><LuNotebookPen size={16} /><span>Okumasını gir</span><LuChevronRight size={16} /></button>
        <Sheet open={duz} onClose={() => setDuz(false)} title="Uygulamasız kardeşi düzenle">
          {duz && <UygulamasizForm groups={[]} edit={m} done={() => { setDuz(false); d.reload(); refresh(); }} />}
        </Sheet>
      </>)}
      <section className="card stack-s">
        <div className="row-between"><span className="muted">Telefon</span><b>{m.phone ? telGoster(m.phone) : 'kayıtlı değil'}</b></div>
        {m.phone && id !== uid && (
          <div className="grid2 duo">
            <a className="btn btn-ghost" href={waLink(m.phone, halText(m.name))} target="_blank" rel="noreferrer"><LuMessageCircle size={15} /> Hâl-hatır sor</a>
            <a className="btn btn-ghost" href={`tel:${m.phone}`}><LuPhone size={15} /> Ara</a>
          </div>
        )}
      </section>
      {m.okuma_takibi !== false
        ? <button className="band" onClick={() => go('/y/rapor')}><LuChartColumn size={16} /><span>Okumasını Okuma raporunda gör</span><LuChevronRight size={16} /></button>
        : <p className="note">Okuma takibinde değil: raporda ve panelde görünmez.</p>}
      {targetReq && (
        <section className="card stack warnbox">
          <b>Hedef önerisi: {targetReq.payload.from} → {targetReq.payload.to} sayfa{targetReq.payload.weeks ? ` · ${targetReq.payload.weeks} hafta` : ''}</b>
          {targetReq.payload.reason && <span className="muted">“{targetReq.payload.reason}”</span>}
          <div className="row-gap">
            <button className="btn" onClick={() => run(() => db.decideTarget(targetReq.id, true, null), 'Hedef güncellendi')}>Uygula</button>
            <button className="btn btn-ghost" onClick={() => run(() => db.decideTarget(targetReq.id, false, null), 'Öneri reddedildi')}>Reddet</button>
          </div>
        </section>
      )}
      {isBaskan && (<>
        <section className="card stack">
          <h2 className="h2">Grubu ve okuması</h2>
          {(groups.data || []).length > 0 && (<>
            <label className="lbl" htmlFor="grp">Grubu</label>
            <select id="grp" className="inp" value={m.group_id || ''} onChange={(e) => run(() => db.setMember(id, e.target.value ? { group: e.target.value } : { clearGroup: true }), 'Grup değişti')}>
              <option value="">Grubu yok</option>{groups.data!.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </>)}
          <div className="yt-row">
            <span className="yt-t"><b>Okuma takibinde</b><span className="muted small">{m.okuma_takibi !== false ? 'Okuma raporunda ve panelde görünür; akşam okuma hatırlatması gider' : 'Raporda görünmez, okuma hatırlatması gitmez; ana sayfasında hedef kartı yok'}</span></span>
            <button className={'anahtar' + (m.okuma_takibi !== false ? ' on' : '')} role="switch" aria-checked={m.okuma_takibi !== false} aria-label="Okuma takibinde"
              onClick={() => run(async () => { await db.okumaTakibiAyarla(id, m.okuma_takibi === false); d.reload(); }, m.okuma_takibi === false ? 'Okuma takibine alındı' : 'Okuma takibinden çıkarıldı')}><i /></button>
          </div>
          {m.okuma_takibi !== false && <>
          <span className="lbl">Günlük okuma hedefi</span>
          <Stepper value={target} set={setT} unit="sayfa/gün" />
          {target !== m.daily_target && <button className="btn" onClick={() => run(() => db.setMember(id, { target }), 'Hedef kaydedildi; kardeşe bildirildi')}>Hedefi kaydet ({target * 7} sayfa/hafta)</button>}
          </>}
        </section>
        {!m.hesapsiz && <GorevYetki id={id} />}
        {m.hesapsiz && <button className="btn btn-danger" onClick={() => confirm(`${m.name} kaydı silinsin mi? Girilen okumaları, vazifeleri ve cüzleri de silinir. Uygulamaya katılacaksa silme; Onaylar'da eşleştir.`) && run(async () => { await db.uygulamasizSil(id); go('/y/talebeler'); }, 'Kayıt silindi')}><LuTrash2 size={15} /> Kaydı sil</button>}
        {id !== uid && !m.hesapsiz && <button className="btn btn-danger" onClick={() => confirm(`${m.name} vakıftan çıkarılsın mı? Okuma kayıtları silinmez.`) && run(async () => { await db.removeMember(id); go('/y/talebeler'); }, 'Vakıftan çıkarıldı')}>Vakıftan çıkar</button>}
      </>)}
      <p className="note center">Bu sayfayı yalnızca grup yöneticisi ve grup rehberi görür.</p>
    </div>
  );
}

// Görev ve yetkiler: grup yöneticisi tek yerden verir, alır; kardeşe bildirim gider
function GorevYetki({ id }: { id: string }) {
  const { bump, refresh, uid, reloadMem } = useApp();
  const q = useAsync(() => db.uyeYetkileri(id), [id, bump]);
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const y = q.data;
  if (!y) return <Loading error={q.error} />;
  const ver = async (key: string, tur: any, ref: string | null, on: boolean, msg: string, onay?: string) => {
    if (onay && !confirm(onay)) return;
    setBusy(key);
    try { await db.uyeYetkiVer(id, tur, ref, on); toast({ text: msg }); q.reload(); refresh(); if (id === uid) await reloadMem(); }
    catch (e: any) { toast({ text: e.message }); }
    setBusy(null);
  };
  const ilk = (y.name || '').split(' ')[0];
  const Row = ({ k, title, sub, on, onToggle, disabled }: { k: string; title: string; sub: string; on: boolean; onToggle: () => void; disabled?: boolean }) => (
    <div className="yt-row">
      <span className="yt-t"><b>{title}</b><span className="muted small">{sub}</span></span>
      <button className={'anahtar' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label={title} disabled={disabled || busy === k} onClick={onToggle}><i /></button>
    </div>
  );
  const yon = y.role === 'baskan';
  const vazife = (y.vazifeler as any[]).filter((d) => !d.ev), ev = (y.vazifeler as any[]).filter((d) => d.ev);
  return (
    <section className="card stack-s">
      <h2 className="h2">Görev ve yetkiler</h2>
      <span className="muted small">Açtığın ya da kapattığın her görev {y.ben ? 'hemen geçerli olur' : `${ilk} kardeşe bildirim olarak gider`}.</span>
      <div className="yt-grup">Yönetim</div>
      <Row k="yon" title="Grup yöneticisi" sub="Bütün vakfı yönetir: onaylar, gruplar, dersler, vazifeler, duyurular" on={yon}
        disabled={(!yon && y.is_minor) || (yon && y.yonetici_sayisi <= 1)}
        onToggle={() => ver('yon', 'yonetici', null, !yon, yon ? 'Grup yöneticiliği kaldırıldı' : 'Grup yöneticisi yapıldı',
          yon ? (y.ben ? 'Kendi grup yöneticiliğini kaldırmak istediğine emin misin? Yönetim sayfaları kapanır.' : `${y.name} kardeşin grup yöneticiliği kaldırılsın mı?`) : `${y.name} de grup yöneticisi olsun mu? Bütün vakfı yönetebilecek.`)} />
      {y.group ? (
        <Row k="reh" title={`${y.group.name} rehberi`} on={y.group.lead_id === y.id}
          sub={y.group.lead_id === y.id ? 'Grubunun okumasını, raporunu ve hâl-hatırını takip eder' : y.group.lead ? `Şu an rehber ${y.group.lead}; açarsan rehberlik ${ilk} kardeşe geçer` : 'Grubunun okumasını, raporunu ve hâl-hatırını takip eder'}
          onToggle={() => ver('reh', 'rehber', y.group.id, y.group.lead_id !== y.id, y.group.lead_id === y.id ? 'Rehberlik kaldırıldı' : 'Grup rehberi yapıldı')} />
      ) : <p className="muted small">Grup rehberi olabilmesi için önce bir gruba yerleştir.</p>}
      {y.rehber_diger.length > 0 && <p className="muted small">Ayrıca rehberi olduğu grup: {y.rehber_diger.join(', ')}</p>}
      <div className="yt-grup">Etkinlik</div>
      <Row k="etk" title="Etkinlik sorumlusu" sub="Bütün kamp, gezi, etkinlik ve anketleri açar ve yönetir" on={!!y.etkinlik || yon}
        disabled={yon} onToggle={() => ver('etk', 'etkinlik', null, !y.etkinlik, y.etkinlik ? 'Etkinlik sorumluluğu kaldırıldı' : 'Etkinlik sorumlusu yapıldı')} />
      {(vazife.length > 0 || ev.length > 0) && <div className="yt-grup">Vazifeler ve ev dersi</div>}
      {vazife.map((d) => (
        <Row key={d.id} k={'v' + d.id} title={`${d.name} sorumlusu`} on={d.on} sub={`Vazife takvimini tanzim eder${d.diger ? ` · diğer sorumlu: ${d.diger}` : ''}`}
          onToggle={() => ver('v' + d.id, 'vazife', d.id, !d.on, d.on ? 'Vazife sorumluluğu kaldırıldı' : 'Vazife sorumlusu yapıldı')} />
      ))}
      {ev.map((d) => (
        <Row key={d.id} k={'v' + d.id} title={d.name.replace(/^Ev dersi · /, '') + ' ev dersi sorumlusu'} on={d.on} sub={`Günü, saati, ev sahiplerini ve sırayı belirler${d.diger ? ` · diğer sorumlu: ${d.diger}` : ''}`}
          onToggle={() => ver('v' + d.id, 'vazife', d.id, !d.on, d.on ? 'Ev dersi sorumluluğu kaldırıldı' : 'Ev dersi sorumlusu yapıldı')} />
      ))}
      {(y.dersler as any[]).length > 0 && <div className="yt-grup">Ders kaydı</div>}
      {(y.dersler as any[]).map((l) => (
        <Row key={l.id} k={'d' + l.id} title={`${l.name} sorumlusu`} on={l.on} sub={l.diger && !l.on ? `Ders sonu kaydını şu an ${l.diger} giriyor; açarsan ${ilk} kardeşe geçer` : 'Ders sonu kaydını girer: nerede kalındı, kimler geldi'}
          onToggle={() => ver('d' + l.id, 'ders', l.id, !l.on, l.on ? 'Ders sorumluluğu kaldırıldı' : 'Ders sorumlusu yapıldı')} />
      ))}
      {yon && <p className="muted small">Grup yöneticisi her şeyi zaten yönetebilir; ayrıca görev vermek bildirim ve sorumluluk listesi içindir.</p>}
    </section>
  );
}

export function Approvals() {
  const { refresh, bump } = useApp();
  const q = useAsync(() => db.pending(), [bump]);
  const groups = useAsync(() => db.groups(), []);
  const [f, setF] = useState<'all' | 'join' | 'target'>('all');
  const list = (q.data || []).filter((r: any) => f === 'all' || r.type === f);
  const { sum } = useSummary();
  return (
    <div className="page">
      <Header title="Onaylar" sub="Kararını bekleyenler" onBack={() => go('/y')} />
      {(sum?.duty_pending || 0) > 0 && <button className="band gold" onClick={() => go('/vazife')}><span>Vazife değişim istekleri</span><b className="count">{sum.duty_pending}</b><LuChevronRight size={16} /></button>}
      <Seg label="Filtre" items={[['all', 'Tümü'], ['join', 'Katılım'], ['target', 'Hedef']]} value={f} set={setF} />
      {!q.data ? <Loading error={q.error} retry={q.reload} /> : list.length === 0 ? <Empty title="Bekleyen karar yok" text="Yeni katılım istekleri ve hedef önerileri burada görünür." /> : (
        <div className="list">{list.map((r: any) => r.type === 'join'
          ? <JoinCard key={r.id} r={r} groups={groups.data || []} done={() => { q.reload(); refresh(); }} />
          : <TargetCard key={r.id} r={r} done={() => { q.reload(); refresh(); }} />)}</div>
      )}
    </div>
  );
}

function JoinCard({ r, groups, done }: { r: any; groups: any[]; done: () => void }) {
  const toast = useToast();
  const [esle, setEsle] = useState(false);
  const [g, setG] = useState('');
  const [t, setT] = useState(10);
  const [parentOk, setParentOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const eslestir = async (shadow: string) => {
    if (r.is_minor && !parentOk) return toast({ text: 'Önce veli onayını işaretle' });
    setBusy(true);
    try { await db.uygulamasizEsle(r.id, shadow, parentOk); toast({ text: `${r.full_name} aramıza katıldı; geçmiş kayıtları hesabına geçti` }); done(); } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  const go2 = async (approve: boolean) => {
    setBusy(true);
    try { await db.decideJoin(r.id, approve, g || null, t, parentOk); toast({ text: approve ? `${r.full_name} aramıza katıldı` : 'İstek reddedildi' }); done(); } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  return (
    <section className="card stack">
      <div className="row-between"><b>{r.full_name}</b><span className="pill">Katılım</span></div>
      <span className="muted small">{fmtDate(r.created_at, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}{r.phone ? ' · ' + r.phone : ''}</span>
      {r.is_minor && (
        <div className="warnbox stack-s">
          <b>18 yaş altı · veli onayı gerekli</b>
          {r.parent_phone && <a className="btn btn-ghost sm" target="_blank" rel="noreferrer" href={waLink(r.parent_phone, `Selamün aleyküm. Çocuğunuz ${r.full_name}, Nur Takip uygulamasında vakfımızın okuma programına katılmak istiyor. Onay veriyor musunuz?`)}><LuMessageCircle size={15} /> Veliye WhatsApp ile yaz</a>}
          <label className="check"><input type="checkbox" checked={parentOk} onChange={(e) => setParentOk(e.target.checked)} /> Veli onayı alındı</label>
        </div>
      )}
      {r.esles && (
        <div className="hs-esles stack-s">
          <span><LuLink size={15} className="inl" /> Bu {r.esles.phone && r.esles.phone === r.phone ? 'telefon' : 'isim'} uygulamasız listede kayıtlı: <b>{r.esles.ad}</b>{r.esles.grup ? `, ${r.esles.grup}` : ''}.</span>
          <span className="muted small">{[r.esles.gun ? `${r.esles.gun} okuma günü` : '', r.esles.vazife ? `${r.esles.vazife} vazife` : '', r.esles.cuz ? `${r.esles.cuz} hatim cüzü` : ''].filter(Boolean).join(', ') || 'Henüz kaydı yok'}; eşleştirirsen grubu, hedefi ve geçmişi bu hesaba geçer.</span>
          <button className="btn" disabled={busy || (r.is_minor && !parentOk)} onClick={() => eslestir(r.esles.id)}><LuLink size={15} /> Eşleştir ve onayla</button>
        </div>
      )}
      {!r.esles && <button className="link left" onClick={() => setEsle(true)}><LuLink size={14} /> Uygulamasız biriyle eşleştir</button>}
      <Sheet open={esle} onClose={() => setEsle(false)} title="Uygulamasız kardeşle eşleştir">
        {esle && <EslePick ad={r.full_name} pick={(id) => { setEsle(false); eslestir(id); }} />}
      </Sheet>
      <span className="lbl">{r.esles ? 'Ayrı kişi olarak onaylarsan günlük hedef' : 'Günlük hedef'}</span>
      <Stepper value={t} set={setT} unit="sayfa" />
      {groups.length > 0 && (
        <select className="inp" aria-label="Grup" value={g} onChange={(e) => setG(e.target.value)}>
          <option value="">Grup seçme (grupsuz katılır)</option>{groups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      <div className="row-gap">
        <button className={'btn' + (r.esles ? ' btn-ghost' : '')} disabled={busy || (r.is_minor && !parentOk)} onClick={() => go2(true)}><LuCheck size={15} /> {r.esles ? 'Ayrı kişi olarak onayla' : 'Onayla'}</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => go2(false)}><LuX size={15} /> Reddet</button>
      </div>
    </section>
  );
}

function TargetCard({ r, done }: { r: any; done: () => void }) {
  const toast = useToast();
  const [t, setT] = useState<number>(r.payload.to);
  const act = async (approve: boolean) => { try { await db.decideTarget(r.id, approve, approve ? t : null); toast({ text: approve ? 'Hedef güncellendi' : 'Öneri reddedildi' }); done(); } catch (e: any) { toast({ text: e.message }); } };
  return (
    <section className="card stack">
      <div className="row-between"><b>{r.full_name}</b><span className="pill">Hedef</span></div>
      <span>Günde {r.payload.from} → <b>{r.payload.to}</b> sayfa{r.payload.weeks ? ` · ${r.payload.weeks} hafta` : ''}</span>
      {r.payload.reason && <span className="muted">“{r.payload.reason}”</span>}
      <Stepper value={t} set={setT} unit="sayfa" />
      <div className="row-gap"><button className="btn" onClick={() => act(true)}>Uygula</button><button className="btn btn-ghost" onClick={() => act(false)}>Reddet</button></div>
    </section>
  );
}

// Okuma takibi listesi (asama23): seçili kardeşlerin okuması raporda ve panelde görünür; diğerleri yalnız
// namaz vakti, ev dersi, vazife, kütüphane gibi bölümleri kullanır. Kardeşe bildirim gitmez.
export function OkumaTakibi() {
  const { bump, refresh } = useApp();
  const people = useAsync(() => db.overview(null), [bump]);
  const toast = useToast();
  const [sec, setSec] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!people.data) return <Loading error={people.error} retry={people.reload} />;
  const uyeler: any[] = (people.data.members || []).slice().sort((a: any, b: any) =>
    (a.group || '￿').localeCompare(b.group || '￿', 'tr') || a.name.localeCompare(b.name, 'tr'));
  const ilk: string[] = uyeler.filter((m) => m.okuma !== false).map((m) => m.id);
  const secili = sec ?? ilk;
  const degisti = secili.length !== ilk.length || secili.some((x) => !ilk.includes(x));
  const kaydet = async () => {
    setBusy(true);
    try { await db.okumaTakibiKaydet(secili); setSec(null); people.reload(); refresh(); toast({ text: 'Kaydedildi; okuma raporu güncellendi.' }); }
    catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  const gruplar: [string, any[]][] = [];
  uyeler.forEach((m) => { const g = m.group || 'Grubu olmayanlar'; const x = gruplar.find((y) => y[0] === g); if (x) x[1].push(m); else gruplar.push([g, [m]]); });
  const tek = gruplar.length === 1;
  return (
    <div className="page">
      <Header title="Okuma takibi" sub={`${secili.length} / ${uyeler.length} kardeş takipte`} onBack={() => go('/y/ayarlar')} />
      <div className="infobox"><span>İşaretli kardeşlerin okuması takip edilir: <b>Okuma raporunda ve panelde</b> görünür, akşam okuma hatırlatması gider, ana sayfasında günlük hedef kartı olur. İşaretsiz kardeşler namaz vakitleri, ev dersi, vazifeler, sohbet ve kütüphaneyi aynen kullanır; okuma hedefi ve rapor onlara görünmez. Kardeşe bildirim gitmez.</span></div>
      {gruplar.map(([g, l]) => {
        const hepsi = l.every((m) => secili.includes(m.id));
        return (
          <section key={g} className="stack-s">
            {!tek && (
              <div className="row-between ot-bas">
                <span className="yt-grup">{g}</span>
                <button className="link" onClick={() => setSec(hepsi ? secili.filter((x) => !l.some((m) => m.id === x)) : [...new Set([...secili, ...l.map((m) => m.id)])])}>{hepsi ? 'Hiçbirini' : 'Hepsini'} seç</button>
              </div>
            )}
            <div className="pick" role="group" aria-label={g}>
              {l.map((m) => {
                const on = secili.includes(m.id);
                return (
                  <button key={m.id} className={'pick-row' + (on ? ' on' : '')} aria-pressed={on}
                    onClick={() => setSec(on ? secili.filter((x) => x !== m.id) : [...secili, m.id])}>
                    <span className="pick-box">{on && <LuCheck size={14} />}</span>
                    <span className="pick-n">{m.name}</span>
                    <span className="muted small">{on ? `günde ${m.daily_target} sayfa` : 'takip dışında'}</span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      <button className="btn btn-lg" disabled={busy || !degisti} onClick={kaydet}>{degisti ? 'Kaydet' : 'Değişiklik yok'}</button>
    </div>
  );
}

export function EtkinlikSorumlulari() {
  const { bump, refresh } = useApp();
  const people = useAsync(() => db.overview(null), [bump]);
  const cur = useAsync(() => db.etkinlikSorumlulari(), [bump]);
  const hs = useHesapsiz();
  const toast = useToast();
  const [sec, setSec] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!people.data || !cur.data) return <Loading error={people.error || cur.error} />;
  const ilk: string[] = (cur.data as any[]).map((x) => x.id);
  const secili = sec ?? ilk;
  const uyeler = (people.data.members || []).filter((m: any) => !hs.has(m.id)).sort((a: any, b: any) => a.name.localeCompare(b.name, 'tr'));
  const degisti = secili.length !== ilk.length || secili.some((x) => !ilk.includes(x));
  const kaydet = async () => {
    setBusy(true);
    try { await db.etkinlikSorumlulariniKaydet(secili); setSec(null); cur.reload(); refresh(); toast({ text: 'Kaydedildi; değişen kardeşlere bildirim gitti.' }); }
    catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  return (
    <div className="page">
      <Header title="Etkinlik sorumluları" sub="Kamp, gezi, etkinlik ve anketler" onBack={() => go('/y/ayarlar')} />
      <div className="infobox"><span>Seçtiğin kardeşler bütün kamp, gezi, etkinlik ve anketleri senin gibi açar, düzenler ve iptal eder: program, kayıtlar, yedek liste, ödeme, araç, veli izni, duyuru ve hatırlatma. Kayıt olanların sağlık notunu ve acil durum kişisini görürler; kardeşlerin okuma kayıtlarını göremezler.</span></div>
      <div className="pick" role="group" aria-label="Kardeşler">
        {uyeler.map((m: any) => {
          const yon = m.role === 'baskan', on = yon || secili.includes(m.id);
          return (
            <button key={m.id} className={'pick-row' + (on ? ' on' : '')} disabled={yon} aria-pressed={on}
              onClick={() => setSec(on ? secili.filter((x) => x !== m.id) : [...secili, m.id])}>
              <span className="pick-box">{on && <LuCheck size={14} />}</span>
              <span className="pick-n">{m.name}</span>
              {yon ? <span className="muted small">grup yöneticisi, zaten yetkili</span> : m.group ? <span className="muted small">{m.group}</span> : null}
            </button>
          );
        })}
      </div>
      <button className="btn btn-lg" disabled={busy || !degisti} onClick={kaydet}>Kaydet</button>
    </div>
  );
}

export function Groups() {
  const { mem, refresh, bump } = useApp();
  const q = useAsync(() => db.groups(), [bump]);
  const people = useAsync(() => db.overview(null), [bump]);
  const evq = useAsync(async () => { const [d, m] = await Promise.all([db.grupEvDersleri(), db.evSorumlulari()]); return { d: d as any[], m: m as any[] }; }, [bump]);
  const hs = useHesapsiz();
  const toast = useToast();
  const [edit, setEdit] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const evOf = (gid: string) => (evq.data?.d || []).find((x: any) => x.group_id === gid);
  const open = (g: any) => {
    const ev = g.id ? evOf(g.id) : null;
    const mg = ev ? (evq.data?.m || []).filter((x: any) => x.duty_id === ev.id).map((x: any) => x.user_id) : [];
    setEdit({ ...g, ev_on: g.id ? !!g.has_home_lesson : null, ev_id: ev?.id || null, sorumlu: mg[0] || g.lead_id || '' });
  };
  const save = async () => {
    const row = { name: edit.name.trim(), lead_id: edit.lead_id || null, is_minor_group: !!edit.is_minor_group };
    if (!row.name) return toast({ text: 'Grup adını yaz' });
    if (edit.ev_on === null) return toast({ text: 'Bu grupta ev dersi olup olmadığını seç' });
    setBusy(true);
    try {
      let id = edit.id;
      if (id) await db.updateGroup(id, row); else { const r: any = await db.addGroup({ ...row, vakif_id: mem.vakif_id }); id = (Array.isArray(r) ? r[0] : r)?.id; }
      let evId: string | null = null;
      if (id && (edit.ev_on || edit.has_home_lesson)) evId = await db.evDersiAyarla(id, !!edit.ev_on, edit.ev_on && edit.sorumlu ? [edit.sorumlu] : []);
      setEdit(null); q.reload(); evq.reload(); refresh();
      toast(edit.ev_on && evId
        ? { text: edit.ev_id ? 'Grup kaydedildi' : 'Grup kaydedildi; ev dersi açıldı. Sorumlu günü, saati ve sırayı belirleyecek.', ms: 6000, action: { label: 'Ev dersi', run: () => go(`/evsira/${evId}`) } }
        : { text: 'Grup kaydedildi' });
    } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  const members = people.data?.members || [];
  const inGroup = (gid: string) => members.filter((m: any) => m.group_id === gid);
  const yetkili = members.filter((m: any) => !hs.has(m.id));
  return (
    <div className="page">
      <Header title="Gruplar" sub="İsteğe bağlı" onBack={() => go('/y/ayarlar')} right={<button className="btn sm" onClick={() => open({ name: '' })}><LuPlus size={15} /> Grup</button>} />
      <div className="infobox">Gruplar isteğe bağlıdır. Grup yokken herkes vakıf olarak birlikte görünür. Grup açarsan kardeşleri gruplara Talebe detayından ya da onay sırasında yerleştirirsin.</div>
      {!q.data ? <Loading error={q.error} /> : q.data.length === 0 ? <Empty title="Henüz grup yok" action={<button className="btn" onClick={() => open({ name: '' })}><LuPlus size={15} /> Grup oluştur</button>} /> : (
        <div className="list">{q.data.map((g: any) => (
          <button key={g.id} className="card row-card" onClick={() => open(g)}>
            <span className="row-ic"><LuUsers size={18} /></span>
            <span className="row-t"><b>{g.name}</b><span className="muted small">{inGroup(g.id).length} kişi · rehber {members.find((m: any) => m.id === g.lead_id)?.name || 'yok'}{g.is_minor_group ? ' · 18 yaş altı' : ''}{g.has_home_lesson ? ' · ev dersi var' : ''}</span></span>
            <LuChevronRight size={18} />
          </button>
        ))}</div>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Grubu düzenle' : 'Grup oluştur'}>
        {edit && (
          <div className="stack">
            <label className="lbl" htmlFor="gad">Grup adı</label>
            <input id="gad" className="inp" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <label className="lbl" htmlFor="gso">Grup rehberi</label>
            <select id="gso" className="inp" value={edit.lead_id || ''} onChange={(e) => setEdit({ ...edit, lead_id: e.target.value, sorumlu: edit.sorumlu || e.target.value })}>
              <option value="">Rehber yok</option>{yetkili.map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={!!edit.is_minor_group} onChange={(e) => setEdit({ ...edit, is_minor_group: e.target.checked })} /> 18 yaş altı grup (veli onayı zorunlu)</label>
            <div className="ev-soru">
              <span className="lbl"><LuHouse size={15} /> Bu grupta ev dersi var mı?</span>
              <div className="grid2">
                <button className={'choice' + (edit.ev_on === true ? ' on' : '')} aria-pressed={edit.ev_on === true} onClick={() => setEdit({ ...edit, ev_on: true, sorumlu: edit.sorumlu || edit.lead_id || '' })}><LuCheck size={16} /> Evet, var</button>
                <button className={'choice' + (edit.ev_on === false ? ' on no' : '')} aria-pressed={edit.ev_on === false} onClick={() => setEdit({ ...edit, ev_on: false })}><LuX size={16} /> Hayır</button>
              </div>
              {edit.ev_on && (<>
                <span className="muted small">Gruptaki herkes ev dersine katılır. Dersin kimlerin evinde yapılacağını, gününü, saatini ve sırasını sorumlu belirler; kardeşler sırayı kendi aralarında değiştiremez.</span>
                <label className="lbl" htmlFor="gev">Ev dersi sorumlusu</label>
                <select id="gev" className="inp" value={edit.sorumlu || ''} onChange={(e) => setEdit({ ...edit, sorumlu: e.target.value })}>
                  <option value="">Sorumlu yok (grup yöneticisi düzenler)</option>
                  {edit.id && inGroup(edit.id).some((m: any) => !hs.has(m.id)) && <optgroup label="Bu gruptan">{inGroup(edit.id).filter((m: any) => !hs.has(m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>}
                  <optgroup label={edit.id ? 'Diğer kardeşler' : 'Kardeşler'}>{yetkili.filter((m: any) => !edit.id || m.group_id !== edit.id).map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>
                </select>
                {edit.ev_id && <button className="link left" onClick={() => go(`/evsira/${edit.ev_id}`)}>Ev dersi gününü, saatini ve sırasını aç <LuChevronRight size={14} /></button>}
              </>)}
              {edit.ev_on === false && edit.has_home_lesson && <span className="warn-t small">Kaydedince bu grubun ev dersi kapanır; sıradaki dersler takvimden kalkar.</span>}
            </div>
            <button className="btn btn-lg" disabled={busy} onClick={save}>Kaydet</button>
            {edit.id && <button className="btn btn-danger" onClick={async () => { if (!confirm('Grup silinsin mi? Üyeler grupsuz kalır' + (edit.has_home_lesson ? ', ev dersi kapanır.' : '.'))) return; try { await db.deleteGroup(edit.id); setEdit(null); q.reload(); refresh(); } catch (e: any) { toast({ text: e.message }); } }}><LuTrash2 size={15} /> Grubu sil</button>}
          </div>
        )}
      </Sheet>
    </div>
  );
}

export function Announce() {
  const { mem, uid, refresh } = useApp();
  const groups = useAsync(() => db.groups(), []);
  const people = useAsync(() => db.overview(null), []);
  const toast = useToast();
  const [to, setTo] = useState('');
  const [body, setBody] = useState('');
  const [imp, setImp] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = (people.data?.members || []).filter((m: any) => !to || m.group_id === to || m.role === 'baskan').length;
  return (
    <div className="page">
      <Header title="Duyuru gönder" onBack={() => go('/y')} />
      <section className="card stack">
        <span className="lbl">Kime</span>
        <div className="chips">
          <button className={'chip' + (!to ? ' on' : '')} onClick={() => setTo('')}>Tüm vakıf</button>
          {(groups.data || []).map((g: any) => <button key={g.id} className={'chip' + (to === g.id ? ' on' : '')} onClick={() => setTo(g.id)}>{g.name}</button>)}
        </div>
        <label className="lbl" htmlFor="msj">Mesaj</label>
        <textarea id="msj" className="inp" rows={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Örnek: Bu Cuma ders yatsıdan sonra Merkez'de." />
        <Seg label="Önem" items={[['n', 'Normal'], ['i', 'Önemli']]} value={imp ? 'i' : 'n'} set={(v) => setImp(v === 'i')} />
        {body.trim() && <div className={'card msg unread' + (imp ? ' imp' : '')}><b>Duyuru · {mem.full_name}</b><p>{body}</p></div>}
        <button className="btn btn-lg" disabled={busy || !body.trim()} onClick={async () => {
          setBusy(true);
          try { await db.announce(mem.vakif_id, uid, body.trim(), imp, to || null); setBody(''); refresh(); toast({ text: 'Duyuru gönderildi' }); go('/y'); } catch (e: any) { toast({ text: e.message }); }
          setBusy(false);
        }}><LuMegaphone size={16} /> {count} kardeşe gönder</button>
        <span className="muted small">Duyuru kardeşlerin bildirimlerine ve Vakıf duyuruları sohbetine düşer; bildirimi açık olanın telefonuna da gider.</span>
      </section>
    </div>
  );
}

export function Settings() {
  const { mem, reloadMem, refresh } = useApp();
  const toast = useToast();
  const quotes = useAsync(() => db.quotes(), []);
  const [name, setName] = useState(mem.vakif_name);
  const [city, setCity] = useState(mem.city);
  const [back, setBack] = useState<number>(mem.backfill_days);
  const [qt, setQt] = useState(''); const [qs, setQs] = useState('');
  return (
    <div className="page">
      <Header title="Vakıf ayarları" onBack={() => go('/y')} />
      <h2 className="h2">Kişiler</h2>
      <div className="list">
        <button className="card row-card" onClick={() => go('/y/onaylar')}><span className="row-ic"><LuCheck size={18} /></span><span className="row-t"><b>Onaylar</b><span className="muted small">Katılım istekleri, hedef önerileri</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/y/gruplar')}><span className="row-ic"><LuUsers size={18} /></span><span className="row-t"><b>Gruplar</b><span className="muted small">Gruplar, rehberler, ev dersleri</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/y/okuma-girisi')}><span className="row-ic"><LuNotebookPen size={18} /></span><span className="row-t"><b>Uygulamasız kardeşler</b><span className="muted small">Ekle, okumasını haftalık gir</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/y/okuma-takibi')}><span className="row-ic"><LuBookOpenCheck size={18} /></span><span className="row-t"><b>Okuma takibi</b><span className="muted small">Okuma raporunda kimler görünsün</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/y/etkinlik-sorumlulari')}><span className="row-ic"><LuTent size={18} /></span><span className="row-t"><b>Etkinlik sorumluları</b><span className="muted small">Kamp ve etkinlikleri yönetecek kardeşler</span></span><LuChevronRight size={18} /></button>
      </div>
      <h2 className="h2">Program</h2>
      <div className="list">
        <button className="card row-card" onClick={() => go('/y/program')}><span className="row-ic"><LuCalendarDays size={18} /></span><span className="row-t"><b>Program ve dersler</b><span className="muted small">Medrese dersi, sohbet, özel tarihler</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/y/vazifeler')}><span className="row-ic"><LuHandHeart size={18} /></span><span className="row-t"><b>Vazifeler ve sorumlular</b><span className="muted small">Çay-ikram, Lahika, temizlik; derse bağlama</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/fihrist')}><span className="row-ic"><LuBookOpen size={18} /></span><span className="row-t"><b>Fihrist</b><span className="muted small">Kitaplar, bölümler, sayfa sayıları</span></span><LuChevronRight size={18} /></button>
      </div>
      <h2 className="h2">İletişim</h2>
      <div className="list">
        <button className="card row-card" onClick={() => go('/y/duyuru')}><span className="row-ic"><LuMegaphone size={18} /></span><span className="row-t"><b>Duyuru gönder</b><span className="muted small">Bütün vakfa ya da bir gruba</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/y/sohbet')}><span className="row-ic"><LuMessageCircle size={18} /></span><span className="row-t"><b>Sohbet ayarları</b><span className="muted small">Odalar, özel mesaj, bildirilen mesajlar</span></span><LuChevronRight size={18} /></button>
        <button className="card row-card" onClick={() => go('/y/oneriler')}><span className="row-ic gold"><LuLightbulb size={18} /></span><span className="row-t"><b>Öneriler</b><span className="muted small">Kardeşlerin öneri, sorun ve teşekkürleri</span></span><LuChevronRight size={18} /></button>
      </div>
      <section className="card stack">
        <h2 className="h2">Davet kodu</h2>
        <div className="row-between"><b className="code">{mem.invite_code}</b>
          <div className="row-gap">
            <button className="btn btn-ghost sm" onClick={async () => { const r = await shareText(inviteText(mem)); if (r === 'copied') toast({ text: 'Davet metni kopyalandı' }); }}><LuShare2 size={15} /> Paylaş</button>
            <button className="btn btn-ghost sm" onClick={async () => { if (!confirm('Yeni kod üretilsin mi? Eski kod çalışmaz.')) return; await db.regenerateInvite(); await reloadMem(); toast({ text: 'Yeni kod hazır' }); }}><LuRefreshCw size={15} /> Yenile</button>
          </div>
        </div>
      </section>
      <section className="card stack">
        <h2 className="h2">Vakıf bilgileri</h2>
        <label className="lbl" htmlFor="van">Vakfın adı</label><input id="van" className="inp" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="lbl" htmlFor="vsh">Şehir</label>
        <select id="vsh" className="inp" value={city || ''} onChange={(e) => setCity(e.target.value)}>
          <option value="">Seç</option>{(CITIES.includes(city) || !city ? CITIES : [city, ...CITIES]).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <span className="muted small">Namaz vaktine bağlı ders saatleri bu şehre göre hesaplanır (dersin konumu girildiyse o konuma göre).</span>
        <span className="lbl">Geriye dönük okuma girişi</span>
        <Stepper value={back} set={setBack} min={0} max={7} unit="gün" />
        <button className="btn" onClick={async () => { try { await db.updateVakif(name, city, back); await reloadMem(); refresh(); toast({ text: 'Kaydedildi' }); } catch (e: any) { toast({ text: e.message }); } }}>Kaydet</button>
      </section>
      <section className="card stack">
        <h2 className="h2">Günün Nuru</h2>
        <span className="muted small">Her gün sırayla biri gösterilir. Yalnızca doğruluğundan emin olduğun ayet ve sözleri kaynağıyla ekle.</span>
        {(quotes.data || []).map((x: any) => (
          <div key={x.id} className="row-between quote-row"><span>“{x.text}” <small className="muted">{x.source}</small></span>
            <button className="icon-btn" aria-label="Sil" onClick={async () => { if (!confirm('Silinsin mi?')) return; await db.deleteQuote(x.id); quotes.reload(); }}><LuTrash2 size={15} /></button></div>
        ))}
        <input className="inp" aria-label="Metin" placeholder="Metin" value={qt} onChange={(e) => setQt(e.target.value)} />
        <input className="inp" aria-label="Kaynak" placeholder="Kaynak (örnek: Bakara, 152)" value={qs} onChange={(e) => setQs(e.target.value)} />
        <button className="btn btn-ghost" disabled={!qt.trim() || !qs.trim()} onClick={async () => { try { await db.addQuote(mem.vakif_id, qt.trim(), qs.trim(), (quotes.data || []).length + 1); setQt(''); setQs(''); quotes.reload(); } catch (e: any) { toast({ text: e.message }); } }}><LuPlus size={15} /> Ekle</button>
      </section>
    </div>
  );
}

export function CreateMenu({ close }: { close: () => void }) {
  const { openAdd } = useApp();
  const [more, setMore] = useState(false);
  const item = (icon: any, label: string, sub: string, run: () => void) => (
    <button className="tile-btn" onClick={() => { close(); run(); }}>{icon}<span>{label}<small className="muted tile-sub">{sub}</small></span></button>
  );
  if (more) return (
    <div className="stack">
      <div className="tile-grid">
        {item(<LuTent size={20} />, 'Etkinlik', 'kamp, gezi, program', () => go('/y/etkinlik/yeni'))}
        {item(<LuVote size={20} />, 'Anket', 'tarih ya da fikir sor', () => go('/y/anket/yeni'))}
        {item(<LuBookOpen size={20} />, 'Hatim', "Kur'an hatmi aç", () => go('/y/hatim/yeni'))}
      </div>
      <button className="btn btn-ghost" onClick={() => setMore(false)}>Geri</button>
    </div>
  );
  return (
    <div className="tile-grid">
      {item(<LuPlus size={20} />, 'Okumamı ekle', 'kendi okuman', () => openAdd())}
      {item(<LuMegaphone size={20} />, 'Duyuru', 'gelen kutularına', () => go('/y/duyuru'))}
      {item(<LuGraduationCap size={20} />, 'Ders', 'ders ya da tarihe özel değişiklik', () => go('/y/program/yeni'))}
      {item(<LuShuffle size={20} />, 'Vazife', 'kişi ata, sırayla dağıt', () => go('/vazife'))}
      <button className="tile-btn wide" onClick={() => setMore(true)}><LuTent size={20} /><span>Etkinlik · Anket · Hatim<small className="muted tile-sub">kamp, gezi, anket, Kur'an hatmi</small></span></button>
    </div>
  );
}

// ---------- Uygulamasız kardeş (asama26) ----------
// Ekle ya da düzenle. Grup yöneticisi her gruba, grup rehberi kendi grubuna ekler.
function UygulamasizForm({ groups, edit, done }: { groups: any[]; edit?: any; done: (id?: string) => void }) {
  const { isBaskan } = useApp();
  const toast = useToast();
  const [ad, setAd] = useState<string>(edit?.name || '');
  const [tel, setTel] = useState<string>(edit?.phone ? telGoster(edit.phone) : '');
  const [grp, setGrp] = useState<string>(edit ? '' : (groups.length === 1 ? groups[0].id : ''));
  const [minor, setMinor] = useState<boolean>(!!edit?.is_minor);
  const [hedef, setHedef] = useState(10);
  const [takip, setTakip] = useState(true);
  const [busy, setBusy] = useState(false);
  const adOk = adDuzelt(ad).split(' ').filter(Boolean).length >= 2;
  const telOk = !tel.trim() || telGecerli(tel);
  const grupGerek = !edit && !isBaskan;
  const kaydet = async () => {
    if (!adOk) return toast({ text: 'Adını ve soyadını birlikte yaz' });
    if (!telOk) return toast({ text: 'Telefonu 0 ile başlayan 11 haneli yaz (ör. 0555 123 45 67)' });
    if (grupGerek && !grp) return toast({ text: 'Grubunu seç' });
    setBusy(true);
    try {
      if (edit) { await db.uygulamasizDuzenle(edit.id, adDuzelt(ad), tel, minor); toast({ text: 'Kaydedildi' }); done(); }
      else { const id = await db.uygulamasizEkle({ ad: adDuzelt(ad), tel, group: grp || null, minor, hedef, takip }); toast({ text: `${adDuzelt(ad)} eklendi` }); done(id); }
    } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  return (
    <div className="stack">
      {!edit && <span className="muted small">Uygulamayı kullanmayan kardeş için: okumasını sen girersin; vazife, ev dersi ve hatim cüzü verebilirsin. Bildirim gitmez.</span>}
      <label className="lbl" htmlFor="hs-ad">Adı soyadı</label>
      <input id="hs-ad" className="inp" autoComplete="off" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Mehmet Kaya" />
      {ad.trim() && adDuzelt(ad) !== ad.trim() && <span className="muted small">Şöyle kaydedilecek: {adDuzelt(ad)}</span>}
      <label className="lbl" htmlFor="hs-tel">Telefonu (isteğe bağlı)</label>
      <input id="hs-tel" className="inp" type="tel" inputMode="tel" autoComplete="off" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="0555 123 45 67" />
      {!telOk ? <span className="warn-t small">0 ile başlayan 11 haneli yaz</span> : <span className="muted small">WhatsApp'la haber vermek ve uygulamaya katılınca eşleştirmek için.</span>}
      {!edit && groups.length > 0 && (<>
        <label className="lbl" htmlFor="hs-grp">Grubu</label>
        <select id="hs-grp" className="inp" value={grp} onChange={(e) => setGrp(e.target.value)}>
          {isBaskan ? <option value="">Grubu yok</option> : <option value="">Seç</option>}
          {groups.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </>)}
      <label className="check"><input type="checkbox" checked={minor} onChange={(e) => setMinor(e.target.checked)} /> 18 yaşından küçük</label>
      {!edit && (<>
        <div className="yt-row">
          <span className="yt-t"><b>Okuma takibinde</b><span className="muted small">{takip ? 'Okumasını girersin; raporda ve panelde görünür' : 'Yalnız vazife, ev dersi ve hatim için'}</span></span>
          <button className={'anahtar' + (takip ? ' on' : '')} role="switch" aria-checked={takip} aria-label="Okuma takibinde" onClick={() => setTakip(!takip)}><i /></button>
        </div>
        {takip && (<><span className="lbl">Günlük okuma hedefi</span><Stepper value={hedef} set={setHedef} unit="sayfa/gün" /></>)}
      </>)}
      <button className="btn btn-lg" disabled={busy} onClick={kaydet}>{edit ? 'Kaydet' : 'Ekle'}</button>
    </div>
  );
}

// Onaylar: katılım isteğini listedeki bir uygulamasız kardeşle eşleştir (telefon ya da ad tutmadıysa elle seçilir)
function EslePick({ ad, pick }: { ad: string; pick: (id: string) => void }) {
  const q = useAsync(() => db.uyeListesi(), []);
  const l = ((q.data || []) as any[]).filter((m) => m.hesapsiz).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  if (!q.data) return <Loading error={q.error} />;
  if (!l.length) return <p className="muted">Uygulamasız kayıtlı kardeş yok.</p>;
  return (
    <div className="stack-s">
      <span className="muted small">{ad} hangisi? Seçtiğin kişinin grubu, hedefi, okumaları, vazifeleri ve cüzleri bu hesaba geçer; uygulamasız kayıt silinir.</span>
      <div className="pick" role="group" aria-label="Uygulamasız kardeşler">
        {l.map((m) => (
          <button key={m.id} className="pick-row" onClick={() => confirm(`${ad}, uygulamasız kayıttaki ${m.name} ile eşleşsin mi?`) && pick(m.id)}>
            <span className="pick-n">{m.name}</span><span className="muted small">{[m.group, m.phone ? telGoster(m.phone) : ''].filter(Boolean).join(' · ')}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const gunEkle = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const GUN_KISA = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];

// Haftalık okuma girişi: uygulamasız kardeşlerin günlük Risale sayfası, kâğıttaki çizelge gibi
export function OkumaGirisi() {
  const { isBaskan, uid, refresh } = useApp();
  const [from, setFrom] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const q = useAsync(() => db.okumaGirisi(from), [from, n]);
  const groups = useAsync(() => db.groups(), []);
  const toast = useToast();
  const [ed, setEd] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [ekle, setEkle] = useState(false);
  const [grp, setGrp] = useState('');
  const r = q.data;
  const kapsam = (groups.data || []).filter((g: any) => isBaskan || g.lead_id === uid);
  const dirty = Object.keys(ed).length > 0;
  const hafta = (k: number) => { if (dirty && !confirm('Kaydedilmemiş değişiklikler var; vazgeçilsin mi?')) return; setEd({}); setFrom(gunEkle(r.from, 7 * k)); };
  if (!r) return <Loading error={q.error} retry={q.reload} />;
  const days = Array.from({ length: 7 }, (_, i) => gunEkle(r.from, i));
  const kisiler: any[] = (r.kisiler || []).filter((k: any) => !grp || k.group_id === grp);
  const deger = (k: any, d: string) => { const key = k.id + '|' + d; return key in ed ? ed[key] : (k.gunler?.[d] != null ? String(k.gunler[d]) : ''); };
  const yaz = (k: any, d: string, v: string) => {
    const key = k.id + '|' + d, temiz = v.replace(/\D/g, '').slice(0, 4), ilk = k.gunler?.[d] != null ? String(k.gunler[d]) : '';
    setEd((e) => { const x = { ...e }; if ((temiz || '') === ilk || (!temiz && !ilk)) delete x[key]; else x[key] = temiz; return x; });
  };
  const kaydet = async () => {
    const list = Object.entries(ed).map(([key, v]: [string, string]) => { const [u, d] = key.split('|'); return { u, d, s: v ? Math.min(1000, parseInt(v, 10)) : 0 }; });
    setBusy(true);
    try { await db.okumaGirisiKaydet(list); setEd({}); setN((x) => x + 1); refresh(); toast({ text: `Kaydedildi · ${list.length} gün` }); }
    catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  const ileri = gunEkle(r.from, 7) > r.today;
  const aralik = `${fmtDate(days[0], { day: 'numeric', month: 'short' })} – ${fmtDate(days[6], { day: 'numeric', month: 'short' })}`;
  return (
    <div className="page">
      <Header title="Okuma girişi" sub="Uygulamasız kardeşler" onBack={() => (dirty && !confirm('Kaydedilmemiş değişiklikler var; çıkılsın mı?') ? null : go('/y/talebeler'))}
        right={<button className="btn sm" onClick={() => setEkle(true)}><LuUserRoundPlus size={15} /> Ekle</button>} />
      <div className="og-hafta">
        <button className="icon-btn" aria-label="Önceki hafta" onClick={() => hafta(-1)}><LuChevronLeft size={18} /></button>
        <b>{aralik}</b>
        <button className="icon-btn" aria-label="Sonraki hafta" disabled={ileri} onClick={() => hafta(1)}><LuChevronRight size={18} /></button>
      </div>
      {(r.groups || []).length > 1 && (r.kisiler || []).length > 0 && (
        <div className="chips scroll">
          <button className={'chip' + (!grp ? ' on' : '')} onClick={() => setGrp('')}>Tümü</button>
          {r.groups.filter((g: any) => (r.kisiler || []).some((k: any) => k.group_id === g.id)).map((g: any) => <button key={g.id} className={'chip' + (grp === g.id ? ' on' : '')} onClick={() => setGrp(g.id)}>{g.name}</button>)}
        </div>
      )}
      {(r.kisiler || []).length === 0 ? (
        <Empty title="Uygulamasız kardeş yok" text="Uygulamayı kullanmayan kardeşi ekle; okumasını burada haftalık girersin, vazife ve cüz de verebilirsin."
          action={<button className="btn" onClick={() => setEkle(true)}><LuUserRoundPlus size={15} /> Kardeş ekle</button>} />
      ) : (
        <div className="list">
          {kisiler.map((k: any) => {
            const top = days.reduce((a, d) => a + (parseInt(deger(k, d) || '0', 10) || 0), 0);
            return (
              <section key={k.id} className="card og-kisi">
                <div className="row-between">
                  <button className="link-row" onClick={() => go(`/y/talebe/${k.id}`)}><b>{k.ad}</b><span className="muted small">{[k.grup, k.takip === false ? 'okuma takibi yok' : `hedef ${k.hedef}/gün`].filter(Boolean).join(' · ')}</span></button>
                  <span className="og-top"><b>{fmtNum(top)}</b><small className="muted">sayfa</small></span>
                </div>
                <div className="og-gunler">
                  {days.map((d) => {
                    const gelecek = d > r.today, key = k.id + '|' + d, v = deger(k, d), hedefte = !!v && k.hedef && parseInt(v, 10) >= k.hedef;
                    return (
                      <label key={d} className={'og-gun' + (d === r.today ? ' bugun' : '') + (key in ed ? ' degisti' : '') + (hedefte ? ' tam' : '')}>
                        <span>{GUN_KISA[new Date(d + 'T12:00:00Z').getUTCDay()]} {Number(d.slice(8))}</span>
                        <input inputMode="numeric" pattern="[0-9]*" aria-label={`${k.ad} ${fmtDate(d, { day: 'numeric', month: 'long' })}`} placeholder={gelecek ? '' : '–'}
                          disabled={gelecek} value={v} onChange={(e) => yaz(k, d, e.target.value)} />
                      </label>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {(r.kisiler || []).length > 0 && <p className="note">Girdiğin sayfalar kardeşin okuma raporuna ve Nur Bahçesi'ne kendi okuması gibi yazılır. Boş gün okunmadı sayılır; yanlış girdiyi silip kaydetmen yeter.</p>}
      {dirty && <div className="og-kaydet"><button className="btn btn-lg" disabled={busy} onClick={kaydet}>{busy ? 'Kaydediliyor…' : `Kaydet · ${Object.keys(ed).length} gün`}</button></div>}
      <Sheet open={ekle} onClose={() => setEkle(false)} title="Uygulamasız kardeş ekle">
        {ekle && <UygulamasizForm groups={kapsam} done={() => { setEkle(false); setN((x) => x + 1); refresh(); }} />}
      </Sheet>
    </div>
  );
}
