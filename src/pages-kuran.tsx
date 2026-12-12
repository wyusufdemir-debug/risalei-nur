// Kur'ân-ı Kerîm: sûre/cüz listesi ve mushaf sayfası (604 sayfa, cüz başına 20 sayfa).
// Metin, okunuş ve mealler: Açık Kuran (acikkuran.com) API'si; edge function "kuran" üzerinden, yalnız etkin kardeşlere.
// Anahtar sunucuda; gelen sayfalar telefonda (Cache Storage "nt-kuran-1") saklanır.
import { useEffect, useRef, useState, Fragment } from 'react';
import { LuChevronRight, LuChevronLeft, LuBookOpen, LuSearch, LuCheck, LuALargeSmall, LuMinus, LuPlus, LuArrowRight } from 'react-icons/lu';
import { db, store, uuid, trToday, cheer, SB_URL, SB_KEY, freshToken, ReadingRow } from './lib';
import { useApp } from './ctx';
import { Header, Seg, Loading, Empty, Progress, useToast, go, back, Star, Sheet } from './ui';
import { CUZ, useHatims, activeCuz } from './core';

export const KURAN_KAYNAK = 'Arapça metin, okunuş ve meal: Açık Kuran (acikkuran.com)';
const kaynakYazi = (k?: string, meal?: string) => (k === 'diyanet' ? 'Metin ve meal: Diyanet İşleri Başkanlığı' : 'Arapça metin ve okunuş: Açık Kuran (acikkuran.com)' + (meal ? ` · Meal: ${meal}` : ''));
export const SAYFA = 604;
type Sure = { id: number; ad: string; ar: string; ayet: number; sayfa: number; besmele: boolean };
type Meal = { id: number; ad: string; aciklama: string };
type Ayet = [number, number, string, string, string, string[]]; // sûre, âyet, Arapça, meal, okunuş, dipnotlar
type Sayfa = { kaynak?: string; meal?: { id: number; ad: string }; ayetler: Ayet[] };
type Gorunum = 'arapca' | 'ikisi' | 'meal';
type Ayar = { gor: Gorunum; boy: number; okunus: boolean; m: number };
const ayar = (): Ayar => ({ gor: 'arapca', boy: 1, okunus: false, m: 0, ...(store.get('nt_kuran_ayar') || {}) });

// Türkiye mushafı (Açık Kuran sayfaları): her cüz 20 sayfa, n. cüz 20(n-1)+1'de başlar; 1. sayfada Fâtiha ile Bakara'nın başı, 30. cüz 581-604
export const cuzBasi = (n: number) => 20 * (Math.max(1, Math.min(30, n)) - 1) + 1;
export const cuzOf = (p: number) => Math.min(30, Math.floor((p - 1) / 20) + 1);
const arRakam = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ’'`\-\s]/g, '').replace(/ı/g, 'i');

// ---------- Veri ----------
const CACHE = 'nt-kuran-1';
const mem = new Map<string, any>();
class KuranHata extends Error { constructor(m: string, public status: number) { super(m); } }
const yolda = new Map<string, Promise<any>>();
// Aynı sayfa için aynı anda tek istek (önceden yükleme ile açılış çakışmasın)
function kuran(q: string): Promise<any> {
  if (mem.has(q)) return Promise.resolve(mem.get(q));
  if (!yolda.has(q)) yolda.set(q, kuranGetir(q).finally(() => yolda.delete(q)));
  return yolda.get(q)!;
}
async function kuranGetir(q: string): Promise<any> {
  const key = new Request(location.origin + '/__kuran/' + q);
  let c: Cache | null = null;
  try { c = await caches.open(CACHE); const hit = await c.match(key); if (hit) { const j = await hit.json(); mem.set(q, j); return j; } } catch {}
  const tok = await freshToken();
  let r: Response;
  try { r = await fetch(`${SB_URL}/functions/v1/kuran?${q}`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${tok || SB_KEY}` } }); }
  catch { throw new KuranHata('İnternet bağlantısı yok. Daha önce açtığın sayfalar internetsiz de açılır.', 0); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new KuranHata(j?.error || 'Kur’an sayfası getirilemedi.', r.status);
  mem.set(q, j);
  try { await c?.put(key, new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json' } })); } catch {}
  return j;
}
const sureListesi = (): Promise<Sure[]> => kuran('liste=1').then((j) => j.sureler || []);
const sayfaGetir = (n: number, m: number): Promise<Sayfa> => kuran(`sayfa=${n}` + (m ? `&m=${m}` : ''));
const mealListesi = (): Promise<{ varsayilan: number; mealler: Meal[] }> => kuran('mealler=1');

function useSureler() {
  const [s, setS] = useState<{ list: Sure[] | null; err: string | null }>(() => ({ list: store.get('nt_kuran_sureler') || null, err: null }));
  const [n, setN] = useState(0);
  useEffect(() => {
    sureListesi().then((list) => { if (list.length) store.set('nt_kuran_sureler', list); setS({ list, err: null }); })
      .catch((e) => setS((o) => ({ list: o.list, err: o.list ? null : e.message })));
  }, [n]);
  return { ...s, reload: () => setN((x) => x + 1) };
}
type Son = { p: number; at: number };
const sonSayfa = (): Son | null => store.get('nt_kuran_son');
const okunan = (): Record<string, string> => store.get('nt_kuran_okundu') || {};

// Sayfanın sûre adları: sayfadaki âyetlerin sûreleri
const sureAdi = (list: Sure[] | null, id: number) => list?.find((s) => s.id === id)?.ad || `${id}. sûre`;
const sayfaninSuresi = (list: Sure[] | null, p: number) => { if (!list) return null; let r: Sure | null = null; for (const s of list) if (s.sayfa <= p) r = s; return r; };

// ---------- Kur'an ana ekranı ----------
export function KuranHome() {
  const { list, err, reload } = useSureler();
  const [sek, setSek] = useState<'sure' | 'cuz'>(() => (sessionStorage.getItem('nt_kuran_sek') as any) || 'sure');
  const [q, setQ] = useState('');
  const [git, setGit] = useState(false);
  const son = sonSayfa();
  const cz = activeCuz(useHatims());
  useEffect(() => { sessionStorage.setItem('nt_kuran_sek', sek); }, [sek]);
  const fq = fold(q.trim());
  const sureler = (list || []).filter((s) => !fq || fold(s.ad).includes(fq) || String(s.id) === q.trim());
  const czSayfa = cz ? Math.min(SAYFA, cuzBasi(cz.cuz.n) + cz.cuz.pages) : 0;
  return (
    <div className="page">
      <Header title="Kur’ân-ı Kerîm" sub="“Kur’an okunduğu zaman onu dinleyin.” (A’râf, 204)" onBack={() => back('/kulliyat')} />
      {son && (
        <button className="card row-card" onClick={() => go(`/kuran/${son.p}`)}>
          <span className="row-ic gold"><LuBookOpen size={18} /></span>
          <span className="row-t"><span className="muted small">Kaldığın yerden devam et</span><b>{sayfaninSuresi(list, son.p)?.ad || 'Sayfa'} · {son.p}. sayfa</b><span className="muted small">{cuzOf(son.p)}. cüz</span></span>
          <LuChevronRight size={18} />
        </button>
      )}
      {cz && (
        <button className="card row-card" onClick={() => go(`/kuran/${czSayfa}`)}>
          <span className="row-ic"><Star size={16} /></span>
          <span className="row-t"><span className="muted small">Hatimdeki cüzün</span><b>{cz.cuz.n}. cüz · {cz.cuz.pages}/{CUZ} sayfa</b><Progress pct={(cz.cuz.pages / CUZ) * 100} /></span>
          <span className="kr-git">Oku <LuChevronRight size={16} /></span>
        </button>
      )}
      <div className="row-gap">
        <Seg label="Liste" items={[['sure', 'Sûreler'], ['cuz', 'Cüzler']]} value={sek} set={setSek} />
        <button className="btn btn-ghost nowrap" onClick={() => setGit(true)}>Sayfaya git</button>
      </div>
      {sek === 'sure' ? (
        !list ? <Loading error={err} retry={reload} /> : (<>
          <div className="search"><LuSearch size={16} /><input aria-label="Sûre ara" placeholder="Sûre adı ya da numarası" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <section className="card kr-liste">
            {sureler.map((s) => (
              <button key={s.id} className="kr-sure" onClick={() => go(`/kuran/${s.sayfa}`)}>
                <span className="kr-no" aria-hidden="true"><Star size={30} fill="none" stroke="var(--gold)" sw={6} /><b>{s.id}</b></span>
                <span className="row-t"><b>{s.ad}</b><span className="muted small">{s.ayet} âyet · {cuzOf(s.sayfa)}. cüz · {s.sayfa}. sayfa</span></span>
                <span className="kr-ar" dir="rtl" lang="ar">{s.ar}</span>
              </button>
            ))}
            {sureler.length === 0 && <Empty title="Sûre bulunamadı" />}
          </section>
        </>)
      ) : (
        <section className="card">
          <div className="kr-cuzler">
            {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
              <button key={n} className={'kr-cuz' + (cz?.cuz.n === n ? ' mine' : '') + (son && cuzOf(son.p) === n ? ' son' : '')} onClick={() => go(`/kuran/${cuzBasi(n)}`)} aria-label={`${n}. cüz, ${cuzBasi(n)}. sayfa`}>
                <b>{n}</b><span>s. {cuzBasi(n)}</span>
              </button>
            ))}
          </div>
          <p className="muted small kr-not">Altın çerçeve: hatimdeki cüzün · Yeşil nokta: kaldığın cüz</p>
        </section>
      )}
      <p className="note center">{KURAN_KAYNAK}</p>
      <SayfayaGit open={git} onClose={() => setGit(false)} />
    </div>
  );
}

function SayfayaGit({ open, onClose, now }: { open: boolean; onClose: () => void; now?: number }) {
  const [v, setV] = useState('');
  useEffect(() => { if (open) setV(now ? String(now) : ''); }, [open]);
  const n = Number(v), ok = Number.isInteger(n) && n >= 1 && n <= SAYFA;
  const ac = () => { if (!ok) return; onClose(); go(`/kuran/${n}`); };
  return (
    <Sheet open={open} onClose={onClose} title="Sayfaya git">
      <div className="stack">
        <div className="row-gap">
          <input className="inp grow" inputMode="numeric" aria-label="Sayfa numarası" placeholder={`1-${SAYFA}`} value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 3))} onKeyDown={(e) => e.key === 'Enter' && ac()} autoFocus />
          <button className="btn" disabled={!ok} onClick={ac}><LuArrowRight size={16} /> Aç</button>
        </div>
        {ok && <span className="muted small">{n}. sayfa · {cuzOf(n)}. cüz</span>}
      </div>
    </Sheet>
  );
}

// ---------- Mushaf sayfası ----------
export function KuranSayfa({ p }: { p: number }) {
  const { mem: uye, uid, refresh, online } = useApp();
  const toast = useToast();
  const { list } = useSureler();
  const [st, setSt] = useState<{ a: Ayet[] | null; d?: Sayfa; err: string | null; status?: number }>({ a: null, err: null });
  const [mealler, setMealler] = useState<{ varsayilan: number; mealler: Meal[] } | null>(null);
  const [n, setN] = useState(0);
  const [a, setA] = useState<Ayar>(ayar);
  const [gorAc, setGorAc] = useState(false);
  const [git, setGit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(() => okunan()[p] === trToday(0));
  const cz = activeCuz(useHatims());
  const sx = useRef<{ x: number; y: number } | null>(null);
  const valid = Number.isInteger(p) && p >= 1 && p <= SAYFA;

  useEffect(() => {
    if (!valid) return;
    let alive = true; setSt({ a: null, err: null });
    sayfaGetir(p, a.m).then((x) => { if (!alive) return; setSt({ a: x.ayetler || [], d: x, err: null }); store.set('nt_kuran_son', { p, at: Date.now() });
      if (p < SAYFA) sayfaGetir(p + 1, a.m).catch(() => {}); })
      .catch((e) => alive && setSt({ a: null, err: e.message, status: e.status }));
    return () => { alive = false; };
  }, [p, n, a.m]);
  useEffect(() => { if (gorAc && !mealler) mealListesi().then(setMealler).catch(() => {}); }, [gorAc]);
  const setAyar = (x: Partial<Ayar>) => { const y = { ...a, ...x }; setA(y); store.set('nt_kuran_ayar', y); };
  const ileri = () => p < SAYFA && go(`/kuran/${p + 1}`);
  const geri = () => p > 1 && go(`/kuran/${p - 1}`);
  // Mushafta sonraki sayfa soldadır: sağa kaydırınca sonraki, sola kaydırınca önceki
  const onTS = (e: React.TouchEvent) => { const t = e.touches[0]; sx.current = { x: t.clientX, y: t.clientY }; };
  const onTE = (e: React.TouchEvent) => {
    const s = sx.current; sx.current = null; if (!s) return;
    const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) (dx > 0 ? ileri : geri)();
  };

  const cuz = cuzOf(p);
  const benimCuz = !!cz && cz.cuz.n === cuz && cz.cuz.pages < CUZ;
  async function okudum() {
    setBusy(true);
    try {
      if (benimCuz && online) {
        const r = await db.hatimPages(cz!.hatim.id, cz!.cuz.n, 1);
        toast({ text: r >= CUZ ? `${cz!.cuz.n}. cüzün tamamlandı; Allah kabul etsin.` : `${cz!.cuz.n}. cüz: ${r}/${CUZ} sayfa. Allah kabul etsin.`, ms: 4500 });
      } else {
        const row: ReadingRow = { id: uuid(), vakif_id: uye.vakif_id, user_id: uid, read_on: trToday(0), pages: 1, kind: 'okudum', content: 'kuran', book_id: null, section_id: null };
        const how = await db.addReading(row);
        toast({ text: (how === 'queued' ? 'Cihaza kaydedildi · ' : '') + cheer('okuma'), ms: 4500, action: { label: 'Geri al', run: async () => { await db.undoReading(row.id); const o = okunan(); delete o[p]; store.set('nt_kuran_okundu', o); setOk(false); refresh(); } } });
      }
      const o = okunan(); o[p] = trToday(0);
      const t = trToday(-30); for (const k of Object.keys(o)) if (o[k] < t) delete o[k];
      store.set('nt_kuran_okundu', o); setOk(true); refresh();
    } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  }

  if (!valid) return <div className="page"><Header title="Kur’ân-ı Kerîm" onBack={() => go('/kuran')} /><Empty title="Sayfa bulunamadı" text={`Sayfalar 1 ile ${SAYFA} arasında.`} /></div>;
  const ayetler = st.a || [];
  const sureler = [...new Set<number>(ayetler.map((x) => x[0]))];
  const baslik = sureler.length ? sureler.map((id) => sureAdi(list, id)).join(' · ') : sayfaninSuresi(list, p)?.ad || 'Kur’ân-ı Kerîm';
  const boy = { fontSize: `${a.boy}rem` } as React.CSSProperties;

  return (
    <div className="page kr-page">
      <Header title={baslik} sub={`${p}. sayfa · ${cuz}. cüz`} onBack={() => back('/kuran')}
        right={<button className="icon-btn" aria-label="Görünüm" onClick={() => setGorAc(true)}><LuALargeSmall size={18} /></button>} />
      <Seg label="Görünüm" items={[['arapca', 'Arapça'], ['ikisi', 'Arapça + meal'], ['meal', 'Meal']]} value={a.gor} set={(g) => setAyar({ gor: g })} />
      {!st.a ? <Loading error={st.err} retry={st.status === 403 ? undefined : () => setN((x) => x + 1)} /> : (
        <article className={'kr-mushaf ' + a.gor} onTouchStart={onTS} onTouchEnd={onTE} style={boy}>
          {a.gor === 'arapca' ? (
            <div className="kr-akis" dir="rtl" lang="ar">
              {ayetler.map(([s, n, ar]) => (
                <Fragment key={s + ':' + n}>
                  {n === 1 && <SureBas s={s} list={list} />}
                  <span className="kr-ayet"><AyetMetni ar={ar} n={n} /> </span>
                </Fragment>
              ))}
            </div>
          ) : ayetler.map(([s, n, ar, meal, okunus, notlar], i) => {
            // Mealde birlikte çevrilen âyetler ("(1-5) De ki: …") her âyette tekrar gelir: meal grubun son âyetinde bir kez gösterilir
            const sonraki = ayetler[i + 1];
            const grupta = !!sonraki && sonraki[0] === s && sonraki[3] === meal && !!meal;
            let bas = i; while (bas > 0 && ayetler[bas - 1][0] === s && ayetler[bas - 1][3] === meal && meal) bas--;
            const etiket = bas < i ? `${ayetler[bas][1]}-${n}` : String(n);
            const gm = meal.match(/^\((\d+\s*-\s*\d+)\)\s*/);
            const okunusVar = a.okunus && !!okunus;
            if (a.gor === 'meal' && grupta && !okunusVar) return n === 1 ? <SureBas key={s + ':' + n} s={s} list={list} /> : null;
            return (
              <Fragment key={s + ':' + n}>
                {n === 1 && <SureBas s={s} list={list} />}
                <div className={'kr-blok' + (grupta ? ' grupta' : '')}>
                  {a.gor === 'ikisi' && <p className="kr-ar-satir" dir="rtl" lang="ar"><AyetMetni ar={ar} n={n} /></p>}
                  {okunusVar && <p className="kr-okunus">{a.gor === 'meal' && <b className="kr-mn">{n}.</b>} {okunus}</p>}
                  {!grupta && <p className="kr-meal"><b className="kr-mn">{gm ? gm[1].replace(/\s/g, '') : etiket}.</b> {gm ? meal.slice(gm[0].length) : meal}</p>}
                  {!grupta && notlar?.length > 0 && <ul className="kr-dipnot">{notlar.map((t, j) => <li key={j}>{t}</li>)}</ul>}
                </div>
              </Fragment>
            );
          })}
          <div className="kr-alt-no"><Star size={10} /> {p} <Star size={10} /></div>
        </article>
      )}

      <div className="kr-nav">
        <button className="btn btn-ghost" disabled={p >= SAYFA} onClick={ileri} aria-label="Sonraki sayfa"><LuChevronLeft size={18} /> Sonraki</button>
        <button className="btn btn-ghost kr-no-btn" onClick={() => setGit(true)} aria-label="Sayfaya git">{p}</button>
        <button className="btn btn-ghost" disabled={p <= 1} onClick={geri} aria-label="Önceki sayfa">Önceki <LuChevronRight size={18} /></button>
      </div>
      {st.a && uye?.vakif_id && (
        <button className={'btn btn-lg kr-okudum' + (ok ? ' ok' : '')} disabled={busy || ok} onClick={okudum}>
          <LuCheck size={18} /> {ok ? 'Bu sayfayı bugün okudun' : benimCuz ? `Bu sayfayı okudum · ${cuz}. cüzüme yaz` : 'Bu sayfayı okudum'}
        </button>
      )}
      <p className="note center">{kaynakYazi(st.d?.kaynak, st.d?.meal?.ad)}</p>

      <Sheet open={gorAc} onClose={() => setGorAc(false)} title="Görünüm">
        <div className="stack">
          <div className="row-between"><span>Yazı boyutu</span>
            <div className="stepper">
              <button aria-label="Küçült" onClick={() => setAyar({ boy: Math.max(0.8, +(a.boy - 0.1).toFixed(2)) })}><LuMinus size={16} /></button>
              <span><b>%{Math.round(a.boy * 100)}</b></span>
              <button aria-label="Büyüt" onClick={() => setAyar({ boy: Math.min(1.8, +(a.boy + 0.1).toFixed(2)) })}><LuPlus size={16} /></button>
            </div>
          </div>
          <label className="row-between kr-sec"><span>Okunuşu da göster <small className="muted">(Arapça + meal ve Meal görünümünde)</small></span>
            <input type="checkbox" checked={a.okunus} onChange={(e) => setAyar({ okunus: e.target.checked })} /></label>
          {mealler && mealler.mealler.length > 1 && (
            <label className="stack kr-sec"><span>Meal</span>
              <select className="inp" value={a.m || mealler.varsayilan} onChange={(e) => setAyar({ m: Number(e.target.value) })}>
                {mealler.mealler.map((x) => <option key={x.id} value={x.id}>{x.ad}{x.id === mealler.varsayilan ? ' (önerilen)' : ''}</option>)}
              </select>
            </label>
          )}
          <p className="muted small">Sayfayı sağa kaydırınca sonraki, sola kaydırınca önceki sayfa açılır (mushaftaki gibi).</p>
        </div>
      </Sheet>
      <SayfayaGit open={git} onClose={() => setGit(false)} now={p} />
    </div>
  );
}

// Âyet sonu işareti son kelimeyle aynı satırda kalsın (tek başına alt satıra düşmesin)
function AyetMetni({ ar, n }: { ar: string; n: number }) {
  const t = ar.trim(), i = t.lastIndexOf(' ');
  return <>{i > 0 ? t.slice(0, i) + ' ' : ''}<span className="kr-nw">{i > 0 ? t.slice(i + 1) : t} <span className="kr-son">{'\u06DD' + arRakam(n)}</span></span></>;
}

function SureBas({ s, list }: { s: number; list: Sure[] | null }) {
  const su = list?.find((x) => x.id === s);
  const besmele = s !== 1 && s !== 9 && su?.besmele !== false;
  return (
    <div className="kr-sure-bas" dir="rtl">
      <div className="kr-sb-band"><span lang="ar">{su ? `سورة ${su.ar}` : ''}</span><b>{su?.ad || `${s}. sûre`}</b></div>
      {besmele && <p className="kr-besmele" lang="ar">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّح۪يمِ</p>}
    </div>
  );
}
