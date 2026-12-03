// Etkinlikler (kamp, gezi, şehir içi program) ve anketler.
import { useEffect, useState } from 'react';
import { LuChevronRight, LuPlus, LuX, LuUsers, LuCar, LuWallet, LuShieldCheck, LuHeartPulse, LuMegaphone, LuClock, LuTarget, LuBookOpen,
  LuSparkles, LuMessageCircle, LuTrash2, LuStar, LuCopy, LuListChecks, LuVote, LuBellRing, LuPencil, LuTent } from 'react-icons/lu';
import { db, fmtDate, fmtNum, waLink, addMin, store } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Stepper, Seg, Progress, useAsync, Loading, Empty, useToast, go, back } from './ui';
import { addDays } from './pages-vazife';
import { Timeline, ProgramEditor, cleanProgram } from './pages-ev';
import { PlaceCard } from './pages-program';
import { Yorumlar } from './pages-sohbet';

type Item = { t: string; m: number; k?: string };
const EV_MAX = 40; // etkinlikte bir günün en çok bölüm sayısı (sunucu: event_program_ok)
const KIND: Record<string, string> = { kamp: 'Okuma kampı', gezi: 'Şehir dışı gezi', sehir: 'Şehir içi program', diger: 'Etkinlik' };
const dayCount = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 86400000) + 1;
const nowHM = () => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const short = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short' });

// Yönetim sayfalarından geri: grup yöneticisi Program yönetimine, etkinlik sorumlusu Etkinlikler listesine döner
const yonGeri = () => (store.get('nt_cache_mem')?.role === 'baskan' ? '/y/program' : '/etkinlik');

function statusText(mine: any, e: any) {
  if (!mine) return null;
  return mine.status === 'kayitli' ? 'Kaydın onaylı' : mine.status === 'yedek' ? `Yedek listede${mine.queue ? ` · ${mine.queue}. sıradasın` : ''}` : mine.status === 'belki' ? 'Belki dedin' : 'Katılmıyorsun';
}

// ---------- Talebe: etkinlik listesi ----------
export function Etkinlikler() {
  const { bump, isBaskan, isEtkinlik } = useApp();
  const sorumlu = !isBaskan && isEtkinlik;
  const q = useAsync(() => db.eventList(), [bump]);
  const o = q.data;
  if (!o) return <Loading error={q.error} retry={q.reload} />;
  const up = o.events.filter((e: any) => e.end >= o.today), past = o.events.filter((e: any) => e.end < o.today).reverse();
  const polls = o.polls.filter((p: any) => p.status === 'acik' && p.deadline >= o.today);
  return (
    <div className="page">
      <Header title="Etkinlikler" sub="Kamp, gezi ve okuma programları" onBack={() => back('/program')}
        right={isEtkinlik ? <button className="btn sm" onClick={() => go('/y/etkinlik/yeni')}><LuPlus size={15} /> Etkinlik</button> : undefined} />
      {sorumlu && <div className="okbox small"><span>Etkinlik sorumlususun: bütün kamp, gezi, etkinlik ve anketleri açıp yönetebilirsin. Etkinliğe girip sağ üstteki kalemle yönetim sayfasını açarsın.</span></div>}
      {isEtkinlik && (up.length > 0 || past.length > 0) && (
        <div className="row-between">
          <button className="link left" onClick={() => go('/y/anket/yeni')}><LuVote size={15} /> Anket aç</button>
          {isBaskan && <button className="link" onClick={() => go('/y/etkinlik-sorumlulari')}>Etkinlik sorumluları</button>}
        </div>
      )}
      {polls.map((p: any) => (
        <button key={p.id} className="band gold" onClick={() => go(`/anket/${p.id}`)}><LuVote size={16} />
          <span>Anket: {p.title}<small className="band-sub">{short(p.deadline)} gününe kadar · {p.voted ? 'oy verdin' : 'henüz oy vermedin'}</small></span><LuChevronRight size={16} /></button>
      ))}
      {up.length === 0 && past.length === 0 ? (
        <Empty title="Şu an etkinlik yok" text={isEtkinlik ? 'Kamp, gezi ya da okuma programı aç; kayıt, kontenjan ve ulaşım burada takip edilir.' : 'Yeni etkinlik açıldığında burada görünür ve gelen kutuna haber gelir.'}
          action={isEtkinlik ? <div className="row-gap"><button className="btn" onClick={() => go('/y/etkinlik/yeni')}><LuPlus size={15} /> Etkinlik oluştur</button><button className="btn btn-ghost" onClick={() => go('/y/anket/yeni')}>Anket aç</button></div> : undefined} />
      ) : null}
      {up.map((e: any) => (
        <button key={e.id} className="card ev-card" onClick={() => go(`/etkinlik/${e.id}`)}>
          <div className="row-between"><span className="muted small">{KIND[e.kind]}</span>
            {e.status === 'taslak' ? <span className="tag none">Taslak</span> : e.mine && e.mine !== 'gelmiyor' ? <span className={'tag ' + (e.mine === 'kayitli' ? 'ok' : 'gold')}>{statusText({ status: e.mine }, e)}</span> : null}</div>
          <b className="big">{e.title}</b>
          <span className="muted small">{e.when}{e.place ? ' · ' + e.place : ''}{e.groups.length ? ' · ' + e.groups.join(', ') : ''}</span>
          {e.capacity && e.heads >= e.capacity ? <span className="warn-t">Kontenjan doldu · {e.heads}/{e.capacity}{e.yedek ? ` · ${e.yedek} yedek` : ''}</span>
            : e.open ? <span className="ok-t">Kayıt açık{e.capacity ? ` · ${e.heads}/${e.capacity}` : ''}{e.deadline ? ` · son kayıt ${short(e.deadline)}` : ''}</span>
            : e.status === 'acik' ? <span className="muted small">Kayıt kapandı</span> : null}
          {isEtkinlik && e.paid_wait > 0 && <span className="muted small">{e.paid_wait} ödeme bekliyor</span>}
        </button>
      ))}
      {past.length > 0 && (<>
        <h2 className="h2">Geçmiş</h2>
        {past.map((e: any) => (
          <div key={e.id} className="card row-between">
            <button className="link-row" onClick={() => go(`/etkinlik/${e.id}`)}><b>{e.title}</b><span className="muted small">{e.mine === 'kayitli' ? `Katıldın${e.my_pages ? ` · ${fmtNum(e.my_pages)} sayfa okudun` : ''}` : e.when}</span></button>
            {e.mine === 'kayitli' && !e.rated && <button className="btn btn-ghost sm" onClick={() => go(`/etkinlik/${e.id}`)}><LuStar size={14} /> Değerlendir</button>}
          </div>
        ))}
      </>)}
    </div>
  );
}

// ---------- Etkinlik detayı ----------
function Live({ e }: { e: any }) {
  const { openAdd } = useApp();
  const idx = dayCount(e.start, e.today) - 1;
  const day = e.program?.days?.[idx];
  const now = toMin(nowHM());
  let cur: any = null, next: any = null;
  if (day?.start && day.items?.length) {
    let t = day.start;
    for (const it of day.items) { const s = toMin(t), en = s + Number(it.m); if (!cur && now >= s && now < en) cur = { ...it, from: t, to: addMin(t, it.m) }; else if (!next && s > now) next = { ...it, from: t }; t = addMin(t, it.m); }
  }
  const pct = e.goal_pages ? Math.round((e.goal_done / e.goal_pages) * 100) : 0;
  return (
    <section className="hero col live">
      <div className="row-between"><span className="small">{e.title} · {idx + 1}. gün</span><span className="pill live-pill">Kamptayız</span></div>
      {cur ? (<><span className="small">ŞU AN · {cur.from}–{cur.to}</span><b className="hero-num ev-host">{cur.t}</b></>) : <b className="hero-num ev-host">{next ? 'Birazdan başlıyor' : 'Günün programı tamam'}</b>}
      {next && <span className="small">Sıradaki · {next.from} {next.t}</span>}
      {e.my_duty && <div className="live-box"><span className="small">Bugünkü vazifen</span><b>{e.my_duty}</b></div>}
      {e.goal_pages ? (<div className="live-box"><span className="small">Ortak hedef · %{pct}</span><b>{fmtNum(e.goal_done)} / {fmtNum(e.goal_pages)} sayfa · senin katkın {fmtNum(e.my_pages)}</b></div>) : null}
      <button className="btn btn-gold" onClick={() => openAdd()}><LuPlus size={16} /> Okuma ekle</button>
    </section>
  );
}

function Days({ e }: { e: any }) {
  const n = dayCount(e.start, e.end);
  const [d, setD] = useState(() => { const i = dayCount(e.start, e.today) - 1; return i >= 0 && i < n ? i : 0; });
  const days = e.program?.days || [];
  if (!days.some((x: any) => x?.items?.length)) return null;
  return (
    <section className="card stack">
      <h2 className="h2"><LuClock size={15} /> Program akışı</h2>
      {n > 1 && <div className="chips scroll">{Array.from({ length: n }, (_, i) => <button key={i} className={'chip' + (d === i ? ' on' : '')} onClick={() => setD(i)}>{i + 1}. gün · {fmtDate(addDays(e.start, i), { weekday: 'short', day: 'numeric' })}</button>)}</div>}
      <Timeline start={days[d]?.start || null} items={days[d]?.items || []} />
    </section>
  );
}

export function EtkinlikDetay({ id }: { id: string }) {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.eventView(id), [id, bump]);
  const [reg, setReg] = useState(false);
  const e = q.data;
  if (q.loading && !e) return <Loading />;
  if (!e) return <div className="page"><Header title="Etkinlik" onBack={() => back('/etkinlik')} /><Empty title="Etkinlik bulunamadı" text={q.error || ''} /></div>;
  const done = () => { setReg(false); q.reload(); refresh(); };
  const m = e.mine;
  const full = e.capacity && e.heads >= e.capacity;
  const canReg = e.status === 'acik' && e.is_member && e.phase !== 'sonra';
  return (
    <div className="page">
      <Header title={e.title} sub={`${e.when}`} onBack={() => back('/etkinlik')}
        right={e.can_manage ? <button className="icon-btn" aria-label="Etkinlik yönetimi" onClick={() => go(`/y/etkinlik/${e.id}`)}><LuPencil size={16} /></button> : undefined} />
      {e.status === 'iptal' && <div className="warnbox"><b>Bu etkinlik iptal edildi.</b></div>}
      {e.status === 'taslak' && <div className="infobox"><span>Taslak: kardeşler henüz görmüyor. Yönetim ekranından yayınlayabilirsin.</span></div>}
      {e.phase === 'simdi' && m?.status === 'kayitli' ? <Live e={e} /> : (
        <section className="hero col">
          <span className="small">{KIND[e.kind]}{e.groups.length ? ' · ' + e.groups.join(', ') : ''}</span>
          <b className="hero-num ev-host">{statusText(m, e) || (e.open ? 'Kayıt açık' : e.phase === 'sonra' ? 'Etkinlik tamamlandı' : 'Kayıt kapandı')}</b>
          {e.deadline && e.phase === 'once' && <span className="small">Son kayıt {fmtDate(e.deadline, { day: 'numeric', month: 'long' })}</span>}
          {canReg && <button className="btn btn-gold" onClick={() => setReg(true)}>{m ? 'Kaydımı düzenle' : full ? 'Yedek listeye yazıl' : 'Kaydol'}</button>}
        </section>
      )}
      {e.place && <PlaceCard p={e.place} title="Nerede?" />}
      <div className="grid3">
        <div className="card mini"><b>{e.heads}{e.capacity ? <small>/{e.capacity}</small> : ''}</b><span>katılıyor</span></div>
        <div className="card mini"><b>{e.counts.yedek}</b><span>yedek</span></div>
        {e.cars && m?.status === 'kayitli' ? <div className="card mini"><b className="ell">{m.transport === 'aracim' ? (m.passengers?.length || 0) + ' yolcu' : m.driver || '—'}</b><span>{m.transport === 'aracim' ? 'aracında' : 'aracın'}</span></div>
          : <div className="card mini"><b>{e.counts.belki}</b><span>belki</span></div>}
      </div>
      {e.cars && m?.transport === 'aracim' && m.passengers?.length > 0 && <div className="okbox small"><LuCar size={15} /><span>Aracında: {m.passengers.join(', ')}{e.depart ? ` · kalkış ${e.depart}` : ''}</span></div>}
      {e.cars && m?.transport === 'lazim' && <div className={m.driver ? 'okbox small' : 'infobox'}><LuCar size={15} /><span>{m.driver ? `${m.driver} kardeşimizin aracına eşleştin${e.depart ? ' · kalkış ' + e.depart : ''}.` : 'Araç eşleştirmesi yapılınca haber vereceğiz.'}</span></div>}
      {e.goal_title && (
        <section className="card stack-s">
          <div className="row-between"><h2 className="h2"><LuTarget size={15} /> Ortak okuma hedefi</h2>{e.phase === 'once' && <span className="muted small">etkinlikte başlar</span>}</div>
          <span>{e.goal_title}{e.goal_pages ? ` · toplam ${fmtNum(e.goal_pages)} sayfa` : ''}</span>
          {e.goal_pages && e.phase !== 'once' ? (<><Progress pct={(e.goal_done / e.goal_pages) * 100} /><span className="muted small">{fmtNum(e.goal_done)} / {fmtNum(e.goal_pages)} sayfa{e.my_pages ? ` · senin katkın ${fmtNum(e.my_pages)}` : ''}</span></>) : null}
        </section>
      )}
      <Days e={e} />
      {e.fee && m && m.status !== 'gelmiyor' && (
        <section className="card stack-s">
          <div className="row-between"><span className="muted small">Katılım ücreti</span><span className={m.paid === 'bekliyor' ? 'warn-t' : 'ok-t'}>{m.paid === 'bekliyor' ? 'Ödenmedi' : 'Tamam'}</span></div>
          <b>{e.fee}</b>{e.pay_info && <span className="muted small">{e.pay_info}</span>}
        </section>
      )}
      {e.note && <div className="infobox"><span>{e.note}</span></div>}
      {e.phase === 'sonra' && m?.status === 'kayitli' && <Feedback e={e} done={done} />}
      {e.status !== 'taslak' && <Yorumlar tur="etkinlik" refId={e.id} />}
      <Sheet open={reg} onClose={() => setReg(false)} title={e.kind === 'kamp' ? 'Kampa kayıt' : 'Etkinliğe kayıt'}><RegForm e={e} done={done} /></Sheet>
    </div>
  );
}

function RegForm({ e, done }: { e: any; done: () => void }) {
  const toast = useToast();
  const m = e.mine;
  const [st, setSt] = useState<'geliyor' | 'belki' | 'gelmiyor'>(m ? (m.status === 'belki' ? 'belki' : m.status === 'gelmiyor' ? 'gelmiyor' : 'geliyor') : 'geliyor');
  const [g, setG] = useState<number>(m?.guests || 0);
  const [tr, setTr] = useState<'kendim' | 'aracim' | 'lazim'>(m?.transport || 'kendim');
  const [seats, setSeats] = useState<number>(m?.seats || 3);
  const [health, setHealth] = useState<string>(m?.health || '');
  const [emg, setEmg] = useState<string>(m?.emergency || '');
  const [busy, setBusy] = useState(false);
  const full = e.capacity && (m?.status === 'kayitli' ? e.heads - 1 - (m.guests || 0) : e.heads) + 1 + g > e.capacity;
  const hint = st === 'gelmiyor' ? 'Katılamayacağını bildirmek de düzen için önemli; Allah razı olsun.' : st === 'belki' ? 'Kontenjana sayılmazsın; kesinleşince güncelle.' : full && m?.status !== 'kayitli' ? 'Kontenjan dolu; yedek listeye alınırsın, yer açılınca haber gelir.' : 'Kontenjana yazılırsın.';
  const save = async () => {
    setBusy(true);
    try {
      const r = await db.eventRegister(e.id, { status: st, guests: st === 'gelmiyor' ? 0 : g, transport: e.cars && st !== 'gelmiyor' ? tr : null, seats, health, emergency: emg });
      toast({ text: r === 'kayitli' ? 'Kaydın alındı; Allah hayırlı eylesin.' : r === 'yedek' ? 'Kontenjan dolu; yedek listeye alındın. Yer açılınca haber vereceğiz.' : 'Bildirdin; Allah razı olsun.' }); done();
    } catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="muted small">{e.title}{e.deadline ? ` · son kayıt ${fmtDate(e.deadline, { day: 'numeric', month: 'long' })}` : ''}</span>
      <span className="lbl">Katılıyor musun?</span>
      <Seg label="Katılım" items={[['geliyor', 'Katılıyorum'], ['belki', 'Belki'], ['gelmiyor', 'Katılamıyorum']]} value={st} set={setSt} />
      <span className="muted small">{hint}</span>
      {st !== 'gelmiyor' && (<>
        <span className="lbl">Yanımda gelecek{e.capacity ? <small className="muted"> · kontenjandan düşer</small> : null}</span>
        <Stepper value={g} set={setG} min={0} max={10} unit="kişi" />
        {e.cars && (<>
          <span className="lbl">Ulaşım</span>
          <Seg label="Ulaşım" items={[['kendim', 'Kendim gelirim'], ['aracim', 'Aracım var'], ['lazim', 'Araç lazım']]} value={tr} set={setTr} />
          {tr === 'aracim' && (<><span className="lbl">Aracında boş yer</span><Stepper value={seats} set={setSeats} min={1} max={8} unit="kişi" /></>)}
          {m?.driver && tr === 'lazim' && <div className="okbox small"><span>{m.driver} kardeşimizin aracına eşleştin{e.depart ? ` · kalkış ${e.depart}` : ''}.</span></div>}
        </>)}
        {e.ask_health && (<>
          <label className="lbl" htmlFor="rh">Özel durum <small className="muted">(alerji, ilaç, beslenme)</small></label>
          <input id="rh" className="inp" maxLength={300} value={health} onChange={(x) => setHealth(x.target.value)} />
          <label className="lbl" htmlFor="re">Acil durumda aranacak kişi</label>
          <input id="re" className="inp" maxLength={120} placeholder="Ad ve telefon" value={emg} onChange={(x) => setEmg(x.target.value)} />
          <span className="muted small">Bu bilgileri yalnızca grup yöneticisi görür.</span>
        </>)}
        {e.fee && (
          <div className="card-sub stack-s">
            <div className="row-between"><span className="lbl">Katılım ücreti</span><span className={m?.paid && m.paid !== 'bekliyor' ? 'ok-t' : 'warn-t'}>{m?.paid && m.paid !== 'bekliyor' ? 'Tamam' : 'Ödenmedi'}</span></div>
            <b>{e.fee}</b>
            <span className="muted small">{e.pay_info ? e.pay_info + ' ' : ''}Ödeme durumunu yalnızca grup yöneticisi görür; imkânı olmayan kardeşler grup yöneticisiyle konuşabilir.</span>
          </div>
        )}
        {e.parent_ok && e.is_minor && <div className="infobox"><span>18 yaşından küçük kardeşlerin velisinden bu etkinlik için ayrıca izin alınır.</span></div>}
      </>)}
      <button className="btn btn-lg" disabled={busy} onClick={save}>{m ? 'Kaydımı güncelle' : 'Kaydol'}</button>
    </div>
  );
}

function Stars({ value, set, label }: { value: number; set: (n: number) => void; label: string }) {
  return (
    <div className="row-between"><span>{label}</span>
      <span className="stars" role="radiogroup" aria-label={label}>{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} yıldız`} aria-pressed={value >= n} className={value >= n ? 'on' : ''} onClick={() => set(n)}><LuStar size={20} /></button>)}</span>
    </div>
  );
}
function Feedback({ e, done }: { e: any; done: () => void }) {
  const toast = useToast();
  const f = e.feedback || {};
  const [a, setA] = useState<number>(f.akis || 0), [d, setD] = useState<number>(f.ders || 0), [k, setK] = useState<number>(f.konak || 0);
  const [note, setNote] = useState<string>(f.note || '');
  return (
    <section className="card stack">
      <h2 className="h2">Değerlendirme</h2>
      <span className="muted small">{e.feedback ? 'Değerlendirmen alındı; dilersen güncelleyebilirsin.' : 'Bir sonraki etkinliği daha güzel yapmak için iki dakikanı ayırır mısın?'}</span>
      <Stars label="Program akışı" value={a} set={setA} />
      <Stars label="Dersler" value={d} set={setD} />
      {e.kind !== 'sehir' && <Stars label="Konaklama ve yemek" value={k} set={setK} />}
      <input className="inp" aria-label="İsteğin" maxLength={400} placeholder="Bir dahaki sefere isteğin (isteğe bağlı)" value={note} onChange={(x) => setNote(x.target.value)} />
      <button className="btn" disabled={!a && !d && !k} onClick={async () => { try { await db.eventFeedback(e.id, { akis: a || null, ders: d || null, konak: k || null, note }); toast({ text: 'Teşekkürler; Allah razı olsun.' }); done(); } catch (x: any) { toast({ text: x.message }); } }}>Gönder</button>
    </section>
  );
}

// ---------- Anket ----------
export function Anket({ id }: { id: string }) {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.pollView(id), [id, bump]);
  const toast = useToast();
  const o = q.data;
  const [ans, setAns] = useState<number[][] | null>(null);
  const [text, setText] = useState('');
  useEffect(() => { if (o) { setAns(o.mine?.answers || o.questions.map(() => [])); setText(o.mine?.text || ''); } }, [o]);
  if (!o || !ans) return q.error ? <div className="page"><Header title="Anket" onBack={() => back('/etkinlik')} /><Empty title="Anket bulunamadı" text={q.error} /></div> : <Loading />;
  const toggle = (qi: number, oi: number, multi: boolean) => setAns(ans.map((a, i) => (i !== qi ? a : multi ? (a.includes(oi) ? a.filter((x) => x !== oi) : [...a, oi]) : [oi])));
  const ok = ans.every((a) => a.length > 0);
  const r = o.results;
  return (
    <div className="page">
      <Header title={o.title} sub={`${fmtDate(o.deadline, { day: 'numeric', month: 'long' })} gününe kadar${o.by ? ' · ' + o.by + ' sordu' : ''}`} onBack={() => back('/etkinlik')} />
      {o.event_id && <button className="band" onClick={() => go(`/etkinlik/${o.event_id}`)}><LuTent size={16} /><span>Etkinlik kesinleşti; kaydını yap</span><LuChevronRight size={16} /></button>}
      {o.is_member && o.questions.map((qq: any, qi: number) => (
        <section key={qi} className="card stack-s">
          <b>{qi + 1}. {qq.q}</b><span className="muted small">{qq.multi ? 'Birden fazla seçebilirsin' : 'Bir tane seç'}</span>
          {qq.options.map((op: string, oi: number) => (
            <button key={oi} className={'opt' + (ans[qi].includes(oi) ? ' on' : '')} aria-pressed={ans[qi].includes(oi)} disabled={!o.open} onClick={() => toggle(qi, oi, !!qq.multi)}><b>{op}</b></button>
          ))}
        </section>
      ))}
      {o.is_member && o.allow_text && o.open && <input className="inp" aria-label="Önerin" maxLength={300} placeholder="Önerin varsa yaz (isteğe bağlı)" value={text} onChange={(x) => setText(x.target.value)} />}
      {o.is_member && (o.open ? (<>
        <span className="muted small">Sonuçları grup yöneticisi görür. Etkinlik kesinleşince kayıt açılır ve haber verilir.</span>
        <button className="btn btn-lg" disabled={!ok} onClick={async () => { try { await db.pollVote(o.id, ans, text); toast({ text: 'Oyun alındı; Allah razı olsun.' }); q.reload(); refresh(); } catch (x: any) { toast({ text: x.message }); } }}>{o.mine ? 'Oyumu güncelle' : 'Oyumu gönder'}</button>
      </>) : <div className="infobox"><span>Anket kapandı.</span></div>)}
      {r && (
        <section className="card stack">
          <div className="row-between"><h2 className="h2">Sonuçlar</h2><span className="muted small">{r.votes}/{r.members} kardeş yanıtladı</span></div>
          {o.questions.map((qq: any, qi: number) => {
            const counts: number[] = r.counts?.[qi] || []; const max = Math.max(1, ...counts);
            return (
              <div key={qi} className="stack-s">
                <b>{qq.q}</b>
                {qq.options.map((op: string, oi: number) => (
                  <div key={oi} className="res-row"><span>{op}</span><span className="res-bar"><span style={{ width: (counts[oi] / max) * 100 + '%' }} className={counts[oi] === max && max > 0 ? 'top' : ''} /></span><b>{counts[oi] || 0}</b></div>
                ))}
              </div>
            );
          })}
          {r.texts.length > 0 && (<><b>Öneriler ({r.texts.length})</b>{r.texts.slice(0, 8).map((t: string, i: number) => <span key={i} className="muted small">“{t}”</span>)}</>)}
          <div className="stack-s">
            {o.open && r.votes < r.members && <button className="btn btn-ghost" onClick={async () => { try { const n = await db.pollRemind(o.id); toast({ text: `${n} kardeşe hatırlatıldı.` }); } catch (x: any) { toast({ text: x.message }); } }}><LuBellRing size={15} /> Oy vermeyenlere hatırlat</button>}
            {!o.event_id && <button className="btn" onClick={() => go(`/y/etkinlik/yeni/anket/${o.id}`)}><LuSparkles size={15} /> Kesinleştir ve etkinliği oluştur</button>}
            {o.open && <button className="btn btn-ghost" onClick={async () => { if (!confirm('Anket kapatılsın mı?')) return; await db.pollClose(o.id).catch(() => {}); q.reload(); }}>Anketi kapat</button>}
          </div>
        </section>
      )}
    </div>
  );
}

export function AnketForm() {
  const toast = useToast();
  const { refresh } = useApp();
  const groups = useAsync(() => db.groups(), []);
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState(addDays(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date()), 7));
  const [gs, setGs] = useState<string[]>([]);
  const [qs, setQs] = useState<{ q: string; multi: boolean; options: string[] }[]>([{ q: 'Hangi tarihler sana uygun?', multi: true, options: ['', ''] }]);
  const [allow, setAllow] = useState(true);
  const [busy, setBusy] = useState(false);
  const setQ = (i: number, patch: any) => setQs(qs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const clean = qs.map((x) => ({ q: x.q.trim(), multi: x.multi, options: x.options.map((o) => o.trim()).filter(Boolean) }));
  const ok = title.trim() && deadline && clean.every((x) => x.q && x.options.length >= 2);
  return (
    <div className="page">
      <Header title="Anket aç" onBack={() => back(yonGeri())} />
      <section className="card stack">
        <label className="lbl" htmlFor="at">Anketin başlığı</label>
        <input id="at" className="inp" maxLength={80} placeholder="Örnek: Bahar gezisi ne zaman olsun?" value={title} onChange={(x) => setTitle(x.target.value)} />
        <label className="lbl" htmlFor="ad">Son gün</label>
        <input id="ad" type="date" className="inp" value={deadline} onChange={(x) => setDeadline(x.target.value)} />
        {(groups.data || []).length > 0 && (<><span className="lbl">Kimlere</span><div className="chips">
          <button className={'chip' + (gs.length === 0 ? ' on' : '')} onClick={() => setGs([])}>Tüm vakıf</button>
          {groups.data!.map((g: any) => <button key={g.id} className={'chip' + (gs.includes(g.id) ? ' on' : '')} onClick={() => setGs(gs.includes(g.id) ? gs.filter((x) => x !== g.id) : [...gs, g.id])}>{g.name}</button>)}
        </div></>)}
      </section>
      {qs.map((x, i) => (
        <section key={i} className="card stack-s">
          <div className="row-between"><span className="lbl">{i + 1}. soru</span>{qs.length > 1 && <button className="icon-btn sm" aria-label="Soruyu sil" onClick={() => setQs(qs.filter((_, j) => j !== i))}><LuTrash2 size={15} /></button>}</div>
          <input className="inp" maxLength={120} aria-label={`${i + 1}. soru`} value={x.q} onChange={(ev) => setQ(i, { q: ev.target.value })} />
          <Seg label="Seçim türü" items={[['1', 'Bir tane seçilir'], ['n', 'Birden fazla']]} value={x.multi ? 'n' : '1'} set={(v) => setQ(i, { multi: v === 'n' })} />
          {x.options.map((op, oi) => (
            <div key={oi} className="row-gap"><input className="inp" maxLength={80} aria-label={`${oi + 1}. seçenek`} placeholder={`${oi + 1}. seçenek`} value={op} onChange={(ev) => setQ(i, { options: x.options.map((y, k) => (k === oi ? ev.target.value : y)) })} />
              {x.options.length > 2 && <button className="icon-btn sm" aria-label="Seçeneği sil" onClick={() => setQ(i, { options: x.options.filter((_, k) => k !== oi) })}><LuX size={15} /></button>}</div>
          ))}
          {x.options.length < 8 && <button className="add-slot" onClick={() => setQ(i, { options: [...x.options, ''] })}><LuPlus size={14} /> Seçenek ekle</button>}
        </section>
      ))}
      {qs.length < 5 && <button className="btn btn-ghost" onClick={() => setQs([...qs, { q: '', multi: false, options: ['', ''] }])}><LuPlus size={15} /> Soru ekle</button>}
      <label className="check"><input type="checkbox" checked={allow} onChange={(x) => setAllow(x.target.checked)} /> Kardeşler öneri de yazabilsin</label>
      <button className="btn btn-lg" disabled={!ok || busy} onClick={async () => {
        setBusy(true);
        try { const id = await db.pollSave({ title: title.trim(), deadline, group_ids: gs, questions: clean, allow_text: allow }); toast({ text: 'Anket açıldı ve duyuruldu.' }); refresh(); go(`/anket/${id}`); }
        catch (x: any) { toast({ text: x.message }); } finally { setBusy(false); }
      }}><LuVote size={16} /> Anketi aç ve duyur</button>
    </div>
  );
}

// ---------- grup yöneticisi: etkinlik oluştur / düzenle ----------
export function EtkinlikForm({ id, pollId, copyId }: { id?: string; pollId?: string; copyId?: string }) {
  const toast = useToast();
  const { refresh } = useApp();
  const groups = useAsync(() => db.groups(), []);
  const src = useAsync(() => (id || copyId ? db.eventView((id || copyId)!) : pollId ? db.pollView(pollId) : Promise.resolve(null)), [id, copyId, pollId]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  const [f, setF] = useState<any>({ kind: 'kamp', title: '', start: addDays(today, 14), end: addDays(today, 16), place_address: '', place_detail: '', group_ids: [], capacity: 24, capOn: true,
    deadline: addDays(today, 10), fee: '', pay_info: '', cars: false, depart: '', parent_ok: false, ask_health: false, goal_title: '', goal_pages: '', note: '', days: [] as { start: string; items: Item[] }[] });
  const [day, setDay] = useState(0);
  const [busy, setBusy] = useState(false);
  const status = id && src.data?.status;
  useEffect(() => {
    const s = src.data; if (!s) return;
    if (pollId) { setF((x: any) => ({ ...x, title: s.title.replace(/\s*anketi?$/i, '').replace(/\?$/, '') })); return; }
    setF({ kind: s.kind, title: s.title, start: copyId ? addDays(today, 14) : s.start, end: copyId ? addDays(today, 14 + dayCount(s.start, s.end) - 1) : s.end,
      place_address: s.place?.address || '', place_detail: s.place?.detail || '', group_ids: s.group_ids || [], capacity: s.capacity || 24, capOn: !!s.capacity,
      deadline: copyId ? addDays(today, 10) : s.deadline || '', fee: s.fee || '', pay_info: s.pay_info || '', cars: s.cars, depart: s.depart || '', parent_ok: s.parent_ok, ask_health: s.ask_health,
      goal_title: s.goal_title || '', goal_pages: s.goal_pages ? String(s.goal_pages) : '', note: s.note || '', days: s.program?.days || [] });
  }, [src.data]);
  if ((id || copyId || pollId) && src.loading) return <Loading />;
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const nDays = f.start && f.end && f.end >= f.start ? Math.min(31, dayCount(f.start, f.end)) : 1;
  const days = Array.from({ length: nDays }, (_, i) => f.days[i] || { start: i === 0 ? '10:00' : '07:00', items: [] });
  const setDayData = (i: number, patch: any) => { const d = days.slice(); d[i] = { ...d[i], ...patch }; set('days', d); };
  const ok = f.title.trim() && f.start && f.end >= f.start;
  const save = async (st: 'taslak' | 'acik') => {
    setBusy(true);
    try {
      const program = { days: days.map((d) => ({ start: d.start, items: cleanProgram(d.items.filter((x: Item) => x.t.trim())) })) };
      const r = await db.eventSave(id || null, { ...f, capacity: f.capOn ? f.capacity : '', goal_pages: f.goal_pages || '', deadline: f.deadline || '', program, status: st, poll_id: pollId || '' });
      toast({ text: st === 'acik' && status !== 'acik' ? 'Yayınlandı; kayıt açıldı ve duyuruldu.' : 'Kaydedildi.' }); refresh(); go(`/y/etkinlik/${r}`);
    } catch (x: any) { toast({ text: x.message }); } finally { setBusy(false); }
  };
  return (
    <div className="page">
      <Header title={id ? 'Etkinliği düzenle' : 'Yeni etkinlik'} onBack={() => back(yonGeri())} />
      {!id && !pollId && <button className="band" onClick={() => go('/y/anket/yeni')}><LuVote size={16} /><span>Tarih belli değil mi? Önce anketle sor</span><LuChevronRight size={16} /></button>}
      <section className="card stack">
        <span className="lbl">Tür</span>
        <div className="chips">{Object.entries(KIND).map(([k, l]) => <button key={k} className={'chip' + (f.kind === k ? ' on' : '')} onClick={() => set('kind', k)}>{l}</button>)}</div>
        <label className="lbl" htmlFor="et">Etkinliğin adı</label>
        <input id="et" className="inp" maxLength={80} placeholder="Örnek: Kış okuma kampı" value={f.title} onChange={(x) => set('title', x.target.value)} />
        <div className="grid2">
          <div className="stack-s"><label className="lbl" htmlFor="es">Başlangıç</label><input id="es" type="date" className="inp" value={f.start} onChange={(x) => setF({ ...f, start: x.target.value, end: f.end < x.target.value ? x.target.value : f.end })} /></div>
          <div className="stack-s"><label className="lbl" htmlFor="ee">Bitiş</label><input id="ee" type="date" className="inp" value={f.end} min={f.start} onChange={(x) => set('end', x.target.value)} /></div>
        </div>
        <label className="lbl" htmlFor="ep">Yer</label>
        <input id="ep" className="inp" maxLength={200} placeholder="Kamp yeri ya da adres" value={f.place_address} onChange={(x) => set('place_address', x.target.value)} />
        <input className="inp" aria-label="Yer açıklaması" maxLength={160} placeholder="Örnek: 2 gece konaklamalı" value={f.place_detail} onChange={(x) => set('place_detail', x.target.value)} />
        {(groups.data || []).length > 0 && (<><span className="lbl">Katılım</span><div className="chips">
          <button className={'chip' + (f.group_ids.length === 0 ? ' on' : '')} onClick={() => set('group_ids', [])}>Tüm vakıf</button>
          {groups.data!.map((g: any) => <button key={g.id} className={'chip' + (f.group_ids.includes(g.id) ? ' on' : '')} onClick={() => set('group_ids', f.group_ids.includes(g.id) ? f.group_ids.filter((x: string) => x !== g.id) : [...f.group_ids, g.id])}>{g.name}</button>)}
        </div></>)}
        <label className="check"><input type="checkbox" checked={f.capOn} onChange={(x) => set('capOn', x.target.checked)} /> <span>Kontenjan<small className="muted block">Dolunca yedek liste açılır</small></span></label>
        {f.capOn && <Stepper value={f.capacity} set={(v) => set('capacity', v)} min={1} max={2000} unit="kişi" />}
        <label className="lbl" htmlFor="edl">Son kayıt günü</label>
        <input id="edl" type="date" className="inp" value={f.deadline} max={f.end} onChange={(x) => set('deadline', x.target.value)} />
      </section>
      <section className="card stack">
        <label className="lbl" htmlFor="ef">Katılım ücreti (isteğe bağlı)</label>
        <input id="ef" className="inp" maxLength={120} placeholder="Örnek: Kişi başı 500 TL · yol, yemek, konaklama" value={f.fee} onChange={(x) => set('fee', x.target.value)} />
        {f.fee && <input className="inp" aria-label="Ödeme bilgisi" maxLength={300} placeholder="Nasıl ödenir? (elden sorumluya ya da vakıf hesabı IBAN)" value={f.pay_info} onChange={(x) => set('pay_info', x.target.value)} />}
        <label className="check"><input type="checkbox" checked={f.cars} onChange={(x) => set('cars', x.target.checked)} /> <span>Araç eşleştirme<small className="muted block">Aracı olanlar ile ihtiyacı olanlar</small></span></label>
        {f.cars && <input className="inp" aria-label="Kalkış" maxLength={120} placeholder="Kalkış: Merkez Medrese · Cuma 16:00" value={f.depart} onChange={(x) => set('depart', x.target.value)} />}
        <label className="check"><input type="checkbox" checked={f.parent_ok} onChange={(x) => set('parent_ok', x.target.checked)} /> <span>18 yaş altına veli izni<small className="muted block">Bu etkinlik için ayrıca istenir</small></span></label>
        <label className="check"><input type="checkbox" checked={f.ask_health} onChange={(x) => set('ask_health', x.target.checked)} /> <span>Özel durum ve acil kişi sor<small className="muted block">Konaklamalı etkinliklerde önerilir</small></span></label>
        <label className="lbl" htmlFor="eg">Ortak okuma hedefi (isteğe bağlı)</label>
        <input id="eg" className="inp" maxLength={120} placeholder="Örnek: Haşir Risalesi'ni bitirmek" value={f.goal_title} onChange={(x) => set('goal_title', x.target.value)} />
        {f.goal_title && <input className="inp" aria-label="Toplam sayfa hedefi" inputMode="numeric" placeholder="Toplam sayfa hedefi" value={f.goal_pages} onChange={(x) => set('goal_pages', x.target.value.replace(/\D/g, '').slice(0, 6))} />}
        <label className="lbl" htmlFor="en">Not (isteğe bağlı)</label>
        <input id="en" className="inp" maxLength={500} placeholder="Yanına alması gerekenler vb." value={f.note} onChange={(x) => set('note', x.target.value)} />
      </section>
      <section className="card stack">
        <h2 className="h2">Gün gün akış</h2>
        {nDays > 1 && <div className="chips scroll">{days.map((_, i) => <button key={i} className={'chip' + (day === i ? ' on' : '')} onClick={() => setDay(i)}>{i + 1}. gün</button>)}</div>}
        {days[Math.min(day, nDays - 1)] && (() => { const i = Math.min(day, nDays - 1), d = days[i]; return (<>
          <label className="lbl" htmlFor="eds">{i + 1}. gün başlangıç · {fmtDate(addDays(f.start, i), { weekday: 'long', day: 'numeric', month: 'long' })}</label>
          <input id="eds" type="time" className="inp" value={d.start} onChange={(x) => setDayData(i, { start: x.target.value })} />
          {d.items.length ? <ProgramEditor start={d.start} list={d.items} setList={(l) => setDayData(i, { items: l })} max={EV_MAX} maxLen={60} maxMin={600} allowEmpty />
            : (() => {
              // Boş gün: sıfırdan başla ya da en yakın dolu günün akışını kopyala
              const src = [...days.slice(0, i)].reverse().findIndex((x) => x.items.length);
              const k = src < 0 ? -1 : i - 1 - src;
              return (
                <div className="row-gap wrap">
                  <button className="add-slot" onClick={() => setDayData(i, { items: [{ t: 'Risale-i Nur dersi', m: 60 }] })}><LuPlus size={14} /> Akış ekle</button>
                  {k >= 0 && <button className="add-slot" onClick={() => setDayData(i, { start: days[k].start, items: days[k].items.map((x: Item) => ({ t: x.t, m: x.m })) })}><LuCopy size={14} /> {k + 1}. günün akışını kopyala</button>}
                </div>
              );
            })()}
        </>); })()}
        <span className="muted small">Bir güne en çok {EV_MAX} bölüm eklenir; oklarla sırayı değiştir. Namaz vakitlerini akışa kendin ekle (örnek: “Öğle namazı · 20 dk”).</span>
      </section>
      {status === 'acik' ? <button className="btn btn-lg" disabled={!ok || busy} onClick={() => save('acik')}>Kaydet</button> : (<>
        <button className="btn btn-lg" disabled={!ok || busy} onClick={() => save('acik')}><LuSparkles size={16} /> Yayınla, kaydı aç</button>
        <button className="btn btn-ghost" disabled={!ok || busy} onClick={() => save('taslak')}>Taslak kaydet</button>
      </>)}
    </div>
  );
}

// ---------- grup yöneticisi: etkinlik yönetimi ----------
export function EtkinlikYonetim({ id }: { id: string }) {
  const { bump, refresh, isBaskan, mem } = useApp();
  const q = useAsync(() => db.eventView(id), [id, bump]);
  const toast = useToast();
  const [sheet, setSheet] = useState<null | 'ann' | 'parent' | 'health' | 'list'>(null);
  const [msg, setMsg] = useState('');
  const e = q.data;
  if (q.loading && !e) return <Loading />;
  if (!e?.admin) return <div className="page"><Header title="Etkinlik" onBack={() => back(yonGeri())} /><Empty title="Etkinlik bulunamadı" text={q.error || ''} /></div>;
  const a = e.admin, regs: any[] = a.regs;
  const kay = regs.filter((r) => r.status === 'kayitli'), yed = regs.filter((r) => r.status === 'yedek');
  const paid = kay.filter((r) => r.paid !== 'bekliyor').length;
  const need = kay.filter((r) => r.transport === 'lazim'), seated = need.filter((r) => r.driver_id).length;
  const minors = kay.filter((r) => r.minor), minorsOk = minors.filter((r) => r.parent_ok).length;
  const health = kay.filter((r) => r.health || r.emergency);
  const run = async (f: () => Promise<any>, ok: string) => { try { await f(); toast({ text: ok }); setSheet(null); q.reload(); refresh(); } catch (x: any) { toast({ text: x.message }); } };
  const row = (icon: any, title: string, sub: string, onClick: () => void, warn?: boolean) => (
    <button className="card row-card" onClick={onClick}><span className={'row-ic' + (warn ? ' gold' : '')}>{icon}</span><span className="row-t"><b>{title}</b><span className={warn ? 'warn-t' : 'muted small'}>{sub}</span></span><LuChevronRight size={18} /></button>
  );
  const fb = a.feedback;
  return (
    <div className="page">
      <Header title={e.title} sub={`${e.when}${e.deadline && e.phase === 'once' ? ' · kayıt ' + fmtDate(e.deadline, { day: 'numeric', month: 'long' }) + "'de kapanır" : ''}`} onBack={() => back(yonGeri())}
        right={e.status !== 'iptal' ? <button className="btn sm" onClick={() => go(`/y/etkinlik/${e.id}/duzenle`)}><LuPencil size={14} /> Düzenle</button> : undefined} />
      {e.status === 'taslak' && <div className="warnbox"><b>Taslak</b><span>Kardeşler henüz görmüyor.</span><button className="btn" onClick={() => go(`/y/etkinlik/${e.id}/duzenle`)}>Yayınla, kaydı aç</button></div>}
      {e.phase === 'sonra' && (
        <section className="hero col">
          <span className="small">Etkinlik tamamlandı · {e.when}</span>
          {e.goal_pages ? <><b className="hero-num">{fmtNum(e.goal_done)} <small>/ {fmtNum(e.goal_pages)} sayfa</small></b><span className="small">{e.goal_done >= e.goal_pages ? `Hedef aşıldı · ${e.goal_title}` : e.goal_title}</span></> : <b className="hero-num ev-host">Allah kabul etsin</b>}
          <div className="grid2 tight">
            <div><b>{kay.length}</b><span>katıldı</span></div>
            {e.fee ? <div><b>{paid}/{kay.length}</b><span>ödeme</span></div> : <div><b>{a.duties_done}/{a.duties_today}</b><span>vazife</span></div>}
          </div>
        </section>
      )}
      <div className="grid3">
        <div className={'card mini' + (e.capacity && e.heads >= e.capacity ? ' warn' : '')}><b>{e.heads}{e.capacity ? <small>/{e.capacity}</small> : ''}</b><span>{e.capacity && e.heads >= e.capacity ? 'kontenjan dolu' : 'kişi'}</span></div>
        <div className="card mini"><b>{e.counts.yedek}</b><span>yedek</span></div>
        <div className="card mini"><b>{e.counts.belki}</b><span>belki</span></div>
        <div className="card mini"><b>{e.counts.gelmiyor}</b><span>gelemez</span></div>
        <div className="card mini"><b>{e.counts.yanitsiz}</b><span>yanıtsız</span></div>
        <button className="card mini" onClick={() => setSheet('list')}><b><LuUsers size={16} /></b><span>liste</span></button>
      </div>
      <div className="list">
        {e.fee && row(<LuWallet size={18} />, `Ödeme · ${paid}/${kay.length}`, kay.length - paid ? `${kay.length - paid} bekliyor` : 'Hepsi tamam', () => go(`/y/etkinlik/${e.id}/odeme`), kay.length - paid > 0)}
        {e.cars && row(<LuCar size={18} />, `Ulaşım · ${seated}/${need.length} yolcu`, need.length - seated ? `${need.length - seated} kişi araç bekliyor` : `${kay.filter((r) => r.transport === 'aracim').length} araç`, () => go(`/y/etkinlik/${e.id}/arac`), need.length - seated > 0)}
        {e.parent_ok && minors.length > 0 && row(<LuShieldCheck size={18} />, `Veli izni · ${minorsOk}/${minors.length}`, minors.length - minorsOk ? `${minors.length - minorsOk} velinin izni yok` : 'Hepsi tamam', () => setSheet('parent'), minors.length - minorsOk > 0)}
        {e.ask_health && row(<LuHeartPulse size={18} />, `Özel durum · ${health.length}`, 'Alerji, ilaç notu, acil kişi', () => setSheet('health'))}
        {row(<LuClock size={18} />, 'Gün gün program akışı', `${dayCount(e.start, e.end)} gün · ${(e.program?.days || []).reduce((s: number, d: any) => s + (d?.items?.length || 0), 0)} oturum`, () => go(`/y/etkinlik/${e.id}/duzenle`))}
        {(isBaskan || mem.duty_manager) && row(<LuListChecks size={18} />, 'Etkinlik vazifeleri', 'Yemek, temizlik, uyandırma ekipleri Vazifeler’den verilir', () => go('/vazife'))}
        {row(<LuMegaphone size={18} />, 'Katılımcılara duyuru', 'Gelen kutularına gider', () => { setMsg(''); setSheet('ann'); })}
      </div>
      {yed.length > 0 && (
        <section className="card stack-s">
          <h2 className="h2">Yedek liste</h2>
          {yed.map((r, i) => (
            <div key={r.id} className="row-between"><span><b className="cuz-n sm">{i + 1}</b> {r.name}{r.guests ? ` (+${r.guests})` : ''}</span>
              {i === 0 ? <button className="btn sm" onClick={() => run(() => db.eventSetReg(e.id, r.id, { status: 'kayitli' }), `${r.name} kontenjana alındı.`)}>Kontenjana al</button> : <span className="muted small">sırada</span>}</div>
          ))}
          <span className="muted small">Biri vazgeçince sıradaki otomatik alınır ve bilgilendirilir.</span>
        </section>
      )}
      {e.phase === 'sonra' && fb && fb.n > 0 && (
        <section className="card stack-s">
          <h2 className="h2">Değerlendirme · {fb.n} yanıt</h2>
          {[['Program akışı', fb.akis], ['Dersler', fb.ders], ['Konaklama ve yemek', fb.konak]].filter(([, v]) => v).map(([l, v]: any) => <div key={l} className="row-between"><span>{l}</span><b>{String(v).replace('.', ',')} / 5</b></div>)}
          {fb.notes.slice(0, 6).map((t: string, i: number) => <span key={i} className="muted small">“{t}”</span>)}
        </section>
      )}
      {e.phase === 'sonra' && <button className="btn" onClick={() => { setMsg(`Allah razı olsun kardeşlerim. ${e.title} için gösterdiğiniz gayret ve hizmet için teşekkür ederiz. Okuduğumuz her sayfa ve kurduğumuz her sohbet inşallah defterimize yazılmıştır.`); setSheet('ann'); }}><LuMessageCircle size={15} /> Katılımcılara teşekkür mesajı gönder</button>}
      <button className="btn btn-ghost" onClick={() => go(`/y/etkinlik/yeni/kopya/${e.id}`)}><LuCopy size={15} /> Bu etkinliği şablon yap</button>
      <button className="btn btn-ghost" onClick={() => go(`/etkinlik/${e.id}`)}><LuBookOpen size={15} /> Talebe görünümü</button>
      {e.status !== 'iptal' && e.phase !== 'sonra' && <button className="btn btn-danger" onClick={() => { const r = prompt(e.status === 'taslak' ? 'Taslak silinsin mi? (Tamam)' : 'İptal nedeni (kayıtlı kardeşlere gider):', ''); if (r !== null) run(() => db.eventCancel(e.id, r), e.status === 'taslak' ? 'Taslak silindi.' : 'Etkinlik iptal edildi; kardeşlere bildirildi.').then(() => e.status === 'taslak' && go(yonGeri())); }}><LuTrash2 size={15} /> {e.status === 'taslak' ? 'Taslağı sil' : 'Etkinliği iptal et'}</button>}

      <Sheet open={sheet === 'ann'} onClose={() => setSheet(null)} title="Katılımcılara duyuru">
        <div className="stack">
          <textarea className="inp" rows={5} maxLength={1000} value={msg} onChange={(x) => setMsg(x.target.value)} placeholder="Örnek: Kalkış saati 16:30'a alındı." />
          <button className="btn btn-lg" disabled={!msg.trim()} onClick={async () => { try { const n = await db.eventAnnounce(e.id, msg, false); toast({ text: `${n} kardeşe gönderildi.` }); setSheet(null); } catch (x: any) { toast({ text: x.message }); } }}><LuMegaphone size={16} /> {kay.length} katılımcıya gönder</button>
        </div>
      </Sheet>
      <Sheet open={sheet === 'parent'} onClose={() => setSheet(null)} title="Veli izni">
        <div className="stack-s">{minors.map((r) => (
          <div key={r.id} className="row-between swap-row"><span className="row-t"><b>{r.name}</b><span className={r.parent_ok ? 'ok-t' : 'warn-t'}>{r.parent_ok ? 'İzin alındı' : 'İzin bekleniyor'}</span></span>
            {r.parent_phone && <a className="icon-btn sm" aria-label="Veliye yaz" target="_blank" rel="noreferrer" href={waLink(r.parent_phone, `Selamün aleyküm. Çocuğunuz ${r.name}, ${e.title} (${e.when}) etkinliğimize katılmak istiyor.${e.place?.address ? ' Yer: ' + e.place.address + '.' : ''} İzin veriyor musunuz?`)}><LuMessageCircle size={15} /></a>}
            <button className="btn btn-ghost sm" onClick={() => run(() => db.eventSetReg(e.id, r.id, { parent_ok: !r.parent_ok }), r.parent_ok ? 'İzin kaldırıldı.' : 'Veli izni işaretlendi.')}>{r.parent_ok ? 'Geri al' : 'İzin alındı'}</button></div>
        ))}</div>
      </Sheet>
      <Sheet open={sheet === 'health'} onClose={() => setSheet(null)} title="Özel durum ve acil kişi">
        <div className="stack-s">{health.length === 0 ? <p className="muted">Not yazan yok.</p> : health.map((r) => (
          <div key={r.id} className="swap-row"><span className="row-t"><b>{r.name}</b>{r.health && <span>{r.health}</span>}{r.emergency && <span className="muted small">Acil: {r.emergency}</span>}</span></div>
        ))}<span className="muted small">Bu bilgiler yalnızca sende görünür.</span></div>
      </Sheet>
      <Sheet open={sheet === 'list'} onClose={() => setSheet(null)} title="Katılımcılar">
        <div className="stack-s">
          {[['kayitli', 'Katılıyor'], ['yedek', 'Yedek'], ['belki', 'Belki'], ['gelmiyor', 'Gelemez']].map(([k, l]) => { const list = regs.filter((r) => r.status === k); return list.length ? (
            <div key={k} className="stack-s"><b>{l} ({list.length})</b><span className="muted small">{list.map((r) => r.name + (r.guests ? ` (+${r.guests})` : '')).join(', ')}</span></div>) : null; })}
          {a.silent.length > 0 && <div className="stack-s"><b>Yanıtsız ({a.silent.length})</b><span className="muted small">{a.silent.map((s: any) => s.name).join(', ')}</span></div>}
        </div>
      </Sheet>
    </div>
  );
}

// ---------- grup yöneticisi: araç eşleştirme ----------
export function AracEslestir({ id }: { id: string }) {
  const { bump } = useApp();
  const q = useAsync(() => db.eventView(id), [id, bump]);
  const toast = useToast();
  const [pick, setPick] = useState<any>(null);
  const e = q.data;
  if (!e?.admin) return <Loading error={q.error} />;
  const kay = e.admin.regs.filter((r: any) => r.status === 'kayitli');
  const cars = kay.filter((r: any) => r.transport === 'aracim');
  const need = kay.filter((r: any) => r.transport === 'lazim');
  const load = (d: any) => need.filter((r: any) => r.driver_id === d.id).reduce((s: number, r: any) => s + 1 + r.guests, 0);
  const seats = cars.reduce((s: number, c: any) => s + c.seats, 0), people = need.reduce((s: number, r: any) => s + 1 + r.guests, 0);
  const waiting = need.filter((r: any) => !r.driver_id);
  const run = async (f: () => Promise<any>, ok: string) => { try { const r = await f(); toast({ text: typeof r === 'number' ? `${r} kardeş araca yerleşti.` : ok }); setPick(null); q.reload(); } catch (x: any) { toast({ text: x.message }); } };
  return (
    <div className="page">
      <Header title="Araç eşleştirme" sub={e.depart ? `Kalkış: ${e.depart}` : e.title} onBack={() => back(`/y/etkinlik/${id}`)} />
      <div className="grid3"><div className="card mini"><b>{cars.length}</b><span>araç</span></div><div className="card mini"><b>{seats}</b><span>koltuk</span></div><div className="card mini"><b>{people}</b><span>yolcu</span></div></div>
      {people > seats && <div className="warnbox"><span>{people - seats} yolcuya yer yok. Bir araç daha bul ya da toplu taşıma öner.</span></div>}
      {waiting.length > 0 && cars.length > 0 && <button className="btn" onClick={() => run(() => db.eventAutoCars(id), '')}><LuSparkles size={15} /> Otomatik eşleştir</button>}
      {cars.map((c: any) => (
        <section key={c.id} className="card stack-s">
          <div className="row-between"><b><LuCar size={15} /> {c.name}</b><span className={load(c) >= c.seats ? 'warn-t' : 'muted small'}>{load(c)}/{c.seats} dolu</span></div>
          {need.filter((r: any) => r.driver_id === c.id).map((r: any) => (
            <div key={r.id} className="row-between"><span>{r.name}{r.guests ? ` (+${r.guests})` : ''}</span><button className="icon-btn sm" aria-label="Araçtan çıkar" onClick={() => run(() => db.eventSetReg(id, r.id, { driver_id: '' }), 'Araçtan çıkarıldı.')}><LuX size={15} /></button></div>
          ))}
        </section>
      ))}
      {cars.length === 0 && <Empty title="Henüz aracını bildiren yok" text="Kayıt ekranında “Aracım var” diyenler burada görünür." />}
      {waiting.length > 0 && (
        <section className="card stack-s">
          <h2 className="h2">Yer bekleyenler</h2>
          {waiting.map((r: any) => <div key={r.id} className="row-between"><span>{r.name}{r.guests ? ` (+${r.guests})` : ''}</span><button className="btn btn-ghost sm" disabled={!cars.length} onClick={() => setPick(r)}>Araca ata</button></div>)}
        </section>
      )}
      <span className="muted small">Otomatik eşleştirme önce aynı gruptan, sonra kayıt sırasına göre yerleştirir. Sürücü ve yolculara bildirim gider.</span>
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick ? `${pick.name} · araç seç` : ''}>
        <div className="stack-s">{cars.map((c: any) => <button key={c.id} className="opt" disabled={load(c) + 1 + (pick?.guests || 0) > c.seats} onClick={() => run(() => db.eventSetReg(id, pick.id, { driver_id: c.id }), 'Araca yerleşti; bildirildi.')}><b>{c.name}</b><span className="muted small">{load(c)}/{c.seats} dolu</span></button>)}</div>
      </Sheet>
    </div>
  );
}

// ---------- grup yöneticisi: ödeme takibi ----------
export function OdemeTakip({ id }: { id: string }) {
  const { bump } = useApp();
  const q = useAsync(() => db.eventView(id), [id, bump]);
  const toast = useToast();
  const [f, setF] = useState<'all' | 'wait' | 'paid'>('wait');
  const e = q.data;
  if (!e?.admin) return <Loading error={q.error} />;
  const kay = e.admin.regs.filter((r: any) => r.status === 'kayitli');
  const wait = kay.filter((r: any) => r.paid === 'bekliyor');
  const list = kay.filter((r: any) => f === 'all' || (f === 'wait' ? r.paid === 'bekliyor' : r.paid !== 'bekliyor'));
  const set = async (r: any, paid: string) => { try { await db.eventSetReg(id, r.id, { paid }); q.reload(); } catch (x: any) { toast({ text: x.message }); } };
  return (
    <div className="page">
      <Header title="Ödeme takibi" sub={`${e.title} · yalnızca grup yöneticisi ve etkinlik sorumluları görür`} onBack={() => back(`/y/etkinlik/${id}`)} />
      <section className="hero col">
        <b className="hero-num">{kay.length - wait.length}/{kay.length} <small>ödedi</small></b>
        <span className="small">{e.fee}{kay.filter((r: any) => r.paid === 'vakif').length ? ` · ${kay.filter((r: any) => r.paid === 'vakif').length} kişi vakıftan` : ''}</span>
      </section>
      <Seg label="Süzgeç" items={[['all', 'Tümü'], ['wait', `Bekleyen (${wait.length})`], ['paid', 'Ödeyen']]} value={f} set={setF} />
      {list.length === 0 ? <Empty title={f === 'wait' ? 'Bekleyen ödeme yok' : 'Kimse yok'} /> : (
        <div className="card fi-list">{list.map((r: any) => (
          <div key={r.id} className="hrow">
            <span className="row-t"><b>{r.name}</b><span className="muted small">{r.guests ? `+${r.guests} kişi · ` : ''}{r.paid === 'odedi' ? 'ödedi' : r.paid === 'vakif' ? 'vakıf karşılıyor' : 'bekliyor'}</span></span>
            <span className="chips nowrap">
              <button className={'chip' + (r.paid === 'odedi' ? ' on' : '')} onClick={() => set(r, 'odedi')}>Ödedi</button>
              <button className={'chip' + (r.paid === 'vakif' ? ' on' : '')} onClick={() => set(r, 'vakif')}>Vakıf</button>
              {r.paid !== 'bekliyor' ? <button className="chip" onClick={() => set(r, 'bekliyor')}>Geri al</button>
                : <button className="chip" aria-label={`${r.name} kardeşe hatırlat`} onClick={async () => { await db.eventRemindPay(id, r.id).catch(() => {}); toast({ text: 'Hatırlatıldı.' }); }}><LuBellRing size={14} /></button>}
            </span>
          </div>
        ))}</div>
      )}
      {wait.length > 1 && <button className="btn btn-ghost" onClick={async () => { try { const n = await db.eventRemindPay(id, null); toast({ text: `${n} kardeşe hatırlatıldı.` }); } catch (x: any) { toast({ text: x.message }); } }}><LuBellRing size={15} /> Bekleyenlerin hepsine hatırlat</button>}
      <span className="muted small">“Vakıf karşılıyor” işaretlenen kardeş hatırlatma almaz; durumu kimseye görünmez, kendi ekranında “Tamam” görür.</span>
    </div>
  );
}

// Program sekmesi için kısa özet satırı
export function useEvents() {
  const { bump } = useApp();
  return useAsync(() => db.eventList().catch(() => null), [bump]);
}
export function EventsCard({ o, satir }: { o: any; satir?: boolean }) {
  const up = (o?.events || []).filter((e: any) => e.end >= o.today && e.status === 'acik');
  const polls = (o?.polls || []).filter((p: any) => p.status === 'acik' && p.deadline >= o.today && !p.voted);
  const sub = [up[0] ? `${up[0].title}${up.length > 1 ? ` +${up.length - 1}` : ''}` : '', polls.length ? `${polls.length} anket` : ''].filter(Boolean).join(' · ');
  // Program'daki liste kartında satır olarak (3 Aralık sabah)
  if (satir) return (
    <button className="fi" onClick={() => go('/etkinlik')}>
      <span className="row-ic blue"><LuTent size={16} /></span>
      <span className="row-t"><b>Etkinlikler</b><span className={polls.length ? 'warn-t small' : 'muted small'}>{sub || 'Kamp, gezi, anket'}</span></span>
      <LuChevronRight size={16} />
    </button>
  );
  return (
    <button className="card hub" onClick={() => go('/etkinlik')}>
      <span className="row-ic blue"><LuTent size={18} /></span>
      <b>Etkinlikler</b>
      <span className={polls.length ? 'warn-t' : 'muted small'}>{sub || 'Kamp, gezi, anket'}</span>
    </button>
  );
}
