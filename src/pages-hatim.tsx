// Kur'an-ı Kerim hatmi: grup yöneticisi açar; kardeşler boş cüz alır, sayfa girer, gerekirse takas eder.
import { useEffect, useState } from 'react';
import { LuBookOpen, LuCheck, LuX, LuArrowLeftRight, LuPlus, LuBellRing, LuUserPlus, LuChevronRight, LuSparkles, LuPencil, LuHeart } from 'react-icons/lu';
import { db, fmtDate } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Stepper, Seg, Ring, Progress, useAsync, Loading, Empty, useToast, go, back } from './ui';
import { CUZ, useHatims, activeCuz, useHesapsiz } from './core';
export { CUZ, useHatims, activeCuz };

const dayLeft = (n: number) => (n > 1 ? `${n} gün var` : n === 1 ? 'yarın son gün' : n === 0 ? 'bugün son gün' : 'süresi geçti');

// ---------- Talebe: hatim sayfası ----------
export function HatimHome() {
  const list = useHatims();
  const { isBaskan } = useApp();
  useEffect(() => { const h = list.find((x) => x.status === 'acik') || list[0]; if (h) go(`/hatim/${h.id}`); }, [list]);
  if (list.length) return <Loading />;
  return (
    <div className="page">
      <Header title="Kur'an-ı Kerim Hatmi" onBack={() => back('/program')} />
      <Empty title="Şu an açık hatim yok" text={isBaskan ? 'Bir niyetle hatim aç; kardeşler cüzlerini alsın, birlikte bitirelim.' : 'Grup yöneticimiz hatim açtığında burada cüz alabileceksin.'}
        action={isBaskan ? <button className="btn" onClick={() => go('/y/hatim/yeni')}><LuPlus size={15} /> Hatim aç</button> : undefined} />
    </div>
  );
}

export function Hatim({ id }: { id: string }) {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.hatimView(id), [id, bump]);
  const toast = useToast();
  const [sheet, setSheet] = useState<null | { kind: 'pages'; n: number } | { kind: 'swap'; n: number } | { kind: 'cell'; c: any }>(null);
  const h = q.data;
  if (q.loading && !h) return <Loading />;
  if (!h) return <div className="page"><Header title="Kur'an-ı Kerim Hatmi" onBack={() => back('/program')} /><Empty title="Hatim bulunamadı" text={q.error || ''} /></div>;
  const done = () => { setSheet(null); q.reload(); refresh(); };
  const open = h.status === 'acik';
  const pct = Math.round((h.done / 30) * 100);
  const active = h.mine.filter((c: any) => !c.done), finished = h.mine.filter((c: any) => c.done);
  const canTake = open && h.is_member && active.length < h.max_per;
  const run = async (f: () => Promise<any>, ok: string) => { try { await f(); toast({ text: ok }); done(); } catch (e: any) { toast({ text: e.message }); } };
  const tapCell = (c: any) => {
    if (c.free && canTake) return setSheet({ kind: 'cell', c });
    if (c.mine && !c.done) return setSheet({ kind: 'pages', n: c.n });
    toast({ text: `${c.n}. cüz · ${c.done ? 'tamamlandı' : c.free ? 'boş' : `${c.pages}/${CUZ} sayfa`}${c.name && !c.mine ? ' · ' + c.name : ''}` });
  };
  return (
    <div className="page">
      <Header title="Kur'an-ı Kerim Hatmi" sub={`${h.title} · son gün ${fmtDate(h.end, { day: 'numeric', month: 'long' })}`} onBack={() => back('/program')}
        right={h.can_manage ? <button className="icon-btn" aria-label="Hatim takibi" onClick={() => go(`/y/hatim/${h.id}`)}><LuPencil size={16} /></button> : undefined} />

      <section className="hero">
        <div className="hero-txt">
          <span>{h.status === 'bitti' ? 'Hatim tamamlandı, elhamdülillah' : h.status === 'kapandi' ? 'Hatim kapandı' : dayLeft(h.days_left)}</span>
          <b className="hero-num">{h.done}/30</b>
          <p>cüz tamamlandı{h.free ? ` · ${h.free} cüz boşta` : ''}</p>
          {h.dua && <p>Hatim duası: {h.dua}</p>}
          {h.groups.length > 0 && <p>{h.groups.join(', ')}</p>}
        </div>
        <Ring value={h.done} max={30} light size={96} label={`%${pct}`} />
      </section>

      {h.offers_in.map((o: any) => (
        <section key={o.id} className="card stack warnbox-card">
          <b>Takas teklifi geldi</b>
          <span>{o.name}, {o.from_n}. cüzünü seninkiyle ({o.to_n}. cüz) değiştirmek istiyor.</span>
          <div className="swap-pair"><span>{o.to_n}</span><LuArrowLeftRight size={16} /><span>{o.from_n}</span></div>
          <div className="grid2">
            <button className="btn btn-ghost" onClick={() => run(() => db.hatimOfferAnswer(o.id, false), 'Teklif reddedildi.')}><LuX size={15} /> Reddet</button>
            <button className="btn" onClick={() => run(() => db.hatimOfferAnswer(o.id, true), `Artık ${o.from_n}. cüz sende.`)}><LuCheck size={15} /> Kabul et</button>
          </div>
        </section>
      ))}

      {active.map((c: any) => (
        <section key={c.n} className="card stack">
          <div className="row-between"><span className="muted small">Senin cüzün</span><span className="muted small">{dayLeft(h.days_left)}</span></div>
          <div className="row-between"><b className="big-n">{c.n}. Cüz</b><span><b>{c.pages}</b> / {CUZ} sayfa</span></div>
          <Progress pct={(c.pages / CUZ) * 100} />
          <div className="grid2 duo">
            <button className="btn btn-ghost" disabled={!open} onClick={() => setSheet({ kind: 'pages', n: c.n })}><LuPlus size={15} /> Sayfa gir</button>
            <button className="btn" disabled={!open} onClick={() => confirm(`${c.n}. cüzü tamamladın mı?`) && run(() => db.hatimDone(h.id, c.n), 'Allah kabul etsin; cüzün tamamlandı.')}><LuCheck size={15} /> Cüzü tamamladım</button>
          </div>
          <button className="btn btn-ghost" onClick={() => go(`/kuran/${Math.min(604, (c.n <= 1 ? 1 : 20 * (c.n - 1) + 2) + Math.min(c.pages, CUZ - 1))}`)}><LuBookOpen size={15} /> {c.pages ? `Kaldığın yerden oku (${c.pages + 1}. sayfa)` : 'Uygulamada oku'}</button>
          {open && <button className="link left" onClick={() => setSheet({ kind: 'swap', n: c.n })}><LuArrowLeftRight size={14} /> Takas et veya bırak</button>}
        </section>
      ))}
      {finished.length > 0 && <div className="okbox"><LuHeart size={16} /><span>{finished.map((c: any) => c.n + '.').join(', ')} cüzü tamamladın. Allah kabul etsin, okuduğun her harf için on sevap umulur.</span></div>}
      {canTake && active.length === 0 && h.free > 0 && <div className="infobox"><span>Haritada boş bir cüze dokun, senin olsun. Birlikte bitirelim inşallah.</span></div>}

      <section className="card stack">
        <h2 className="h2">Cüz haritası</h2>
        <div className="cuz-grid">
          {h.cells.map((c: any) => (
            <button key={c.n} className={'cuz' + (c.done ? ' done' : c.mine ? ' mine' : c.free ? ' free' : ' reading')} aria-label={`${c.n}. cüz${c.free ? ', boş, al' : ''}`} onClick={() => tapCell(c)}>
              <b>{c.n}</b>{c.swap && <i className="cuz-swap" aria-hidden="true" />}
              {!c.done && !c.free && <span className="cuz-bar"><span style={{ width: (c.pages / CUZ) * 100 + '%' }} /></span>}
            </button>
          ))}
        </div>
        <div className="legend wrap"><span><i className="lg cz-done" /> Tamamlandı</span><span><i className="lg cz-reading" /> Okunuyor</span><span><i className="lg cz-mine" /> Senin</span><span><i className="lg cz-free" /> Boş, dokun al</span></div>
        {!h.show_names && <span className="muted small">Bu hatimde kimin hangi cüzü aldığı gizli.</span>}
      </section>
      <div className="infobox"><span>“Kur'an okuyun; çünkü o, kıyamet günü okuyanlarına şefaatçi olarak gelecektir.” <small>(Müslim)</small></span></div>

      <Sheet open={sheet?.kind === 'cell'} onClose={() => setSheet(null)} title={sheet?.kind === 'cell' ? `${sheet.c.n}. cüz` : ''}>
        {sheet?.kind === 'cell' && (
          <div className="stack">
            <p className="muted">{sheet.c.pages ? `Bu cüzün ${sheet.c.pages} sayfası okunmuş; ${sheet.c.pages + 1}. sayfadan devam edersin.` : 'Bu cüzü alırsan hatimde senin payın olur.'} Son gün {fmtDate(h.end, { day: 'numeric', month: 'long' })}.</p>
            <button className="btn btn-lg" onClick={() => run(() => db.hatimTake(h.id, sheet.c.n), `${sheet.c.n}. cüz senin. Allah kolaylık versin.`)}><LuBookOpen size={16} /> Bu cüzü al</button>
          </div>
        )}
      </Sheet>
      <Sheet open={sheet?.kind === 'pages'} onClose={() => setSheet(null)} title="Sayfa gir">
        {sheet?.kind === 'pages' && <PagesForm h={h} n={sheet.n} done={done} />}
      </Sheet>
      <Sheet open={sheet?.kind === 'swap'} onClose={() => setSheet(null)} title="Cüz takası">
        {sheet?.kind === 'swap' && <SwapForm h={h} n={sheet.n} done={done} />}
      </Sheet>
    </div>
  );
}

function PagesForm({ h, n, done }: { h: any; n: number; done: () => void }) {
  const toast = useToast();
  const c = h.mine.find((x: any) => x.n === n);
  const left = CUZ - (c?.pages || 0);
  const [p, setP] = useState(Math.min(5, left));
  const [busy, setBusy] = useState(false);
  return (
    <div className="stack">
      <span className="muted">{n}. cüz · {c?.pages || 0}/{CUZ} sayfa okundu, {left} sayfa kaldı.</span>
      <Stepper value={p} set={setP} min={1} max={left} unit="sayfa okudum" />
      <div className="chips">{[1, 2, 5, 10].filter((x) => x <= left).map((x) => <button key={x} className={'chip' + (p === x ? ' on' : '')} onClick={() => setP(x)}>{x}</button>)}
        <button className={'chip' + (p === left ? ' on' : '')} onClick={() => setP(left)}>Kalanın hepsi</button></div>
      <span className="muted small">Okuman ayrıca okuma geçmişine “Kur'an” olarak yazılır; günlük Risale hedefine sayılmaz.</span>
      <button className="btn btn-lg" disabled={busy || p < 1} onClick={async () => {
        setBusy(true);
        try { const r = await db.hatimPages(h.id, n, p); toast({ text: r >= CUZ ? 'Cüzün tamamlandı; Allah kabul etsin.' : `${r}/${CUZ} sayfa. Allah kabul etsin.` }); done(); }
        catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
      }}>Kaydet</button>
    </div>
  );
}

function SwapForm({ h, n, done }: { h: any; n: number; done: () => void }) {
  const toast = useToast();
  const c = h.mine.find((x: any) => x.n === n) || { pages: 0 };
  const free = h.cells.filter((x: any) => x.free);
  const others = h.cells.filter((x: any) => !x.free && !x.done && !x.mine);
  const offerIn = (to: number) => h.offers_in.find((o: any) => o.from_n === to && o.to_n === n);
  const out = h.offers_out.find((o: any) => o.from_n === n);
  const run = async (f: () => Promise<any>, ok: string) => { try { await f(); toast({ text: ok }); done(); } catch (e: any) { toast({ text: e.message }); } };
  return (
    <div className="stack">
      <b>{n}. Cüz senin · {c.pages}/{CUZ} sayfa okudun</b>
      {c.pages > 0 && <span className="muted small">Okuduğun {c.pages} sayfa cüzle birlikte kalır; yeni sahibi {c.pages + 1}. sayfadan devam eder. Sayfalar senin okuma geçmişinde de yazılı kalır.</span>}
      {!h.swap_open ? (
        <div className="infobox"><span>{h.swap_ok ? 'Son 3 günde takas kapanır; değişiklik için grup yöneticisine haber ver.' : 'Bu hatimde takas kapalı; değişiklik için grup yöneticisine haber ver.'}</span></div>
      ) : (<>
        {free.length > 0 && (<>
          <span className="lbl">Boş cüzle hemen değiştir</span>
          <span className="muted small">Onay gerekmez, {n}. cüz boşa çıkar.</span>
          <div className="chips">{free.map((x: any) => <button key={x.n} className="chip cuz-chip" onClick={() => run(() => db.hatimSwapFree(h.id, n, x.n), `Artık ${x.n}. cüz sende.`)}>{x.n}</button>)}</div>
        </>)}
        {others.length > 0 && (<>
          <span className="lbl">Kardeşlerle takas</span>
          <div className="stack-s">{others.map((x: any) => {
            const inc = offerIn(x.n);
            return (
              <div key={x.n} className="swap-row">
                <b className="cuz-n">{x.n}</b>
                <span className="row-t"><b>{x.name || 'Bir kardeş'}</b><span className="muted small">{inc ? 'Sana teklif etti' : x.pages ? `${x.pages}/${CUZ} sayfa` : 'Henüz başlamadı'}</span></span>
                {inc ? <button className="btn sm" onClick={() => run(() => db.hatimOfferAnswer(inc.id, true), `Artık ${x.n}. cüz sende.`)}>Kabul et</button>
                  : <button className="btn btn-ghost sm" disabled={!!out || !x.user_id} onClick={() => run(() => db.hatimOffer(h.id, n, x.n), 'Teklifin iletildi; 48 saat içinde yanıtlanmazsa düşer.')}>Teklif et</button>}
              </div>
            );
          })}</div>
          {!h.show_names && <span className="muted small">İsimler gizli olduğu için teklif ancak grup yöneticisi aracılığıyla yapılabilir.</span>}
        </>)}
        {out && (
          <div className="card-sub stack-s">
            <span className="muted small">Gönderdiğin teklif · {out.to_n}. cüz</span>
            <div className="row-between"><span>{out.name} · 48 saat içinde yanıtlanmazsa düşer</span><button className="btn btn-ghost sm" onClick={() => run(() => db.hatimOfferCancel(out.id), 'Teklif geri çekildi.')}>Geri çek</button></div>
          </div>
        )}
      </>)}
      <button className="btn btn-danger" onClick={() => confirm(`${n}. cüzü bırakmak istiyor musun? Okunan sayfalar cüzde kalır.`) && run(() => db.hatimRelease(h.id, n), 'Cüz boşa çıktı; başka bir kardeş alabilir.')}>Cüzü bırak, boşa çıkar</button>
    </div>
  );
}

// ---------- grup yöneticisi: hatim takibi ----------
export function HatimTakip({ id }: { id: string }) {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.hatimView(id), [id, bump]);
  const toast = useToast();
  const [f, setF] = useState<'all' | 'behind' | 'free' | 'done'>('all');
  const [assign, setAssign] = useState<any>(null);
  const [who, setWho] = useState('');
  const hs = useHesapsiz();
  const h = q.data;
  if (q.loading && !h) return <Loading />;
  if (!h) return <div className="page"><Header title="Hatim takibi" onBack={() => back('/y/program')} /><Empty title="Hatim bulunamadı" /></div>;
  const run = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast({ text: ok }); setAssign(null); q.reload(); refresh(); } catch (e: any) { toast({ text: e.message }); } };
  const rank = (c: any) => (c.behind ? 0 : c.swap ? 1 : c.free ? 3 : c.done ? 4 : 2);
  const rows = h.cells.filter((c: any) => f === 'all' || (f === 'behind' && c.behind) || (f === 'free' && c.free) || (f === 'done' && c.done))
    .sort((a: any, b: any) => rank(a) - rank(b) || a.n - b.n);
  const open = h.status === 'acik';
  return (
    <div className="page">
      <Header title="Hatim takibi" sub={`${h.title} · son gün ${fmtDate(h.end, { day: 'numeric', month: 'long' })}`} onBack={() => back('/y/program')}
        right={open ? <button className="btn sm" onClick={() => go(`/y/hatim/${h.id}/duzenle`)}><LuPencil size={14} /> Düzenle</button> : undefined} />
      <div className="grid4">
        <div className="card mini"><b>{h.done}</b><span>Tamam</span></div>
        <div className="card mini"><b>{h.reading}</b><span>Okunuyor</span></div>
        <div className="card mini"><b>{h.free}</b><span>Boş</span></div>
        <div className={'card mini' + (h.behind ? ' warn' : '')}><b>{h.behind}</b><span>Geride</span></div>
      </div>
      <Seg label="Süzgeç" items={[['all', 'Tümü'], ['behind', 'Geride'], ['free', 'Boş'], ['done', 'Biten']]} value={f} set={setF} />
      {rows.length === 0 ? <Empty title="Bu süzgeçte cüz yok" /> : (
        <div className="card fi-list">
          {rows.map((c: any) => (
            <div key={c.n} className="hrow">
              <b className={'cuz-n' + (c.done ? ' done' : c.free ? ' free' : c.behind ? ' risk' : '')}>{c.n}</b>
              <span className="row-t">
                <b>{c.free ? 'Boş cüz' : c.name}{!c.free && hs.has(c.user_id) && <span className="hs-pill">uygulamasız</span>}</b>
                {c.done ? <span className="muted small">Tamamlandı · {fmtDate(c.done_at, { day: 'numeric', month: 'long' })}</span>
                  : c.free ? <span className="muted small">{c.pages ? `${c.pages}/${CUZ} sayfası okunmuş · kimse almadı` : 'Kimse almadı'}</span>
                  : <><Progress pct={(c.pages / CUZ) * 100} tone={c.behind ? 'var(--gold)' : undefined} /><span className="muted small">%{Math.round((c.pages / CUZ) * 100)}{c.behind ? ' · geride' : ''}</span></>}
              </span>
              {c.swap ? <span className="tag blue">Takasta</span>
                : open && !c.done && !c.free && hs.has(c.user_id) ? <button className="btn btn-ghost sm" onClick={() => confirm(`${c.name}, ${c.n}. cüzü bitirdi mi?`) && run(() => db.hatimYerine(h.id, c.n), 'Cüz tamamlandı olarak işaretlendi.')}><LuCheck size={14} /> Okudu</button>
                : open && !c.done && !c.free ? <button className="btn btn-ghost sm" onClick={() => run(() => db.hatimRemind(h.id, c.n), `${c.name} kardeşe hatırlatıldı.`)}><LuBellRing size={14} /> Hatırlat</button>
                : open && c.free ? <button className="btn sm" onClick={() => { setAssign(c); setWho(''); }}><LuUserPlus size={14} /> Ata</button> : null}
            </div>
          ))}
        </div>
      )}
      {open && <button className="btn btn-ghost wide" onClick={() => confirm('Hatim kapatılsın mı? Kardeşler artık cüz alamaz ve sayfa giremez.') && run(() => db.hatimClose(h.id), 'Hatim kapatıldı.')}>Hatmi kapat</button>}
      <button className="btn btn-ghost wide" onClick={() => go(`/hatim/${h.id}`)}><LuBookOpen size={15} /> Talebe görünümü</button>
      <Sheet open={!!assign} onClose={() => setAssign(null)} title={assign ? `${assign.n}. cüzü ata` : ''}>
        {assign && (
          <div className="stack">
            <select className="inp" aria-label="Kardeş" value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Kardeş seç</option>
              {(h.members || []).map((m: any) => <option key={m.id} value={m.id}>{m.name}{hs.has(m.id) ? ' · uygulamasız' : ''}{m.count ? ` · ${m.count} cüzü var` : ''}</option>)}
            </select>
            <button className="btn btn-lg" disabled={!who} onClick={() => run(() => db.hatimAssign(h.id, assign.n, who), hs.has(who) ? 'Cüz verildi. Uygulamayı kullanmadığı için kendisine sen haber ver; bitirince “Okudu” de.' : 'Cüz verildi; kardeşe bildirildi.')}>Ata</button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

// ---------- grup yöneticisi: hatim aç / düzenle ----------
export function HatimAc({ id }: { id?: string }) {
  const { refresh } = useApp();
  const toast = useToast();
  const groups = useAsync(() => db.groups(), []);
  const cur = useAsync(() => (id ? db.hatimView(id) : Promise.resolve(null)), [id]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  const plus = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const [title, setTitle] = useState('');
  const [gs, setGs] = useState<string[]>([]);
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(plus(today, 20));
  const [max, setMax] = useState<'1' | '2' | '3'>('1');
  const [swap, setSwap] = useState(true);
  const [names, setNames] = useState(true);
  const [remind, setRemind] = useState(true);
  const [dua, setDua] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const h = cur.data; if (!h) return;
    setTitle(h.title); setGs(h.group_ids || []); setStart(h.start); setEnd(h.end); setMax(String(h.max_per) as any); setSwap(h.swap_ok); setNames(h.show_names); setRemind(h.remind); setDua(h.dua || ''); }, [cur.data]);
  if (id && cur.loading) return <Loading />;
  const ok = title.trim() && start && end && end >= start;
  const save = async () => {
    setBusy(true);
    try {
      const r = await db.hatimSave(id || null, { title: title.trim(), group_ids: gs, start, end, max_per: Number(max), swap_ok: swap, show_names: names, remind, dua });
      toast({ text: id ? 'Hatim güncellendi.' : 'Hatim açıldı ve cemaate duyuruldu. Allah tamamlamayı nasip etsin.' }); refresh(); go(`/y/hatim/${r}`);
    } catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="page">
      <Header title={id ? 'Hatmi düzenle' : 'Yeni hatim aç'} onBack={() => back('/y/program')} />
      <section className="card stack">
        <label className="lbl" htmlFor="hn">Hatmin niyeti</label>
        <input id="hn" className="inp" maxLength={80} placeholder="Örnek: Şehitlerimizin ruhuna" value={title} onChange={(e) => setTitle(e.target.value)} />
        {(groups.data || []).length > 0 && (<>
          <span className="lbl">Katılacak gruplar</span>
          <div className="chips">
            <button className={'chip' + (gs.length === 0 ? ' on' : '')} onClick={() => setGs([])}>Tüm vakıf</button>
            {groups.data!.map((g: any) => <button key={g.id} className={'chip' + (gs.includes(g.id) ? ' on' : '')} aria-pressed={gs.includes(g.id)} onClick={() => setGs(gs.includes(g.id) ? gs.filter((x) => x !== g.id) : [...gs, g.id])}>{g.name}</button>)}
          </div>
        </>)}
        <div className="grid2">
          <div className="stack-s"><label className="lbl" htmlFor="hs">Başlangıç</label><input id="hs" type="date" className="inp" value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div className="stack-s"><label className="lbl" htmlFor="he">Son gün</label><input id="he" type="date" className="inp" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></div>
        </div>
        <span className="lbl">Kişi başı en fazla</span>
        <Seg label="Kişi başı en fazla cüz" items={[['1', '1 cüz'], ['2', '2 cüz'], ['3', '3 cüz']]} value={max} set={setMax} />
        <label className="check"><input type="checkbox" checked={swap} onChange={(e) => setSwap(e.target.checked)} /> <span>Cüz takasına izin ver<small className="muted block">Son 3 günde kapanır; atamayı sen yaparsın</small></span></label>
        <label className="check"><input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} /> Kimin hangi cüzü aldığı cemaate görünsün</label>
        <label className="check"><input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} /> Bitmeyen cüzler için son 3 gün hatırlat</label>
        <label className="lbl" htmlFor="hd">Hatim duası (isteğe bağlı)</label>
        <input id="hd" className="inp" maxLength={200} placeholder="Örnek: 21 Aralık, yatsıdan sonra · Merkez Dershane" value={dua} onChange={(e) => setDua(e.target.value)} />
        <button className="btn btn-lg" disabled={!ok || busy} onClick={save}><LuSparkles size={16} /> {id ? 'Kaydet' : 'Hatmi aç ve cemaate duyur'}</button>
      </section>
    </div>
  );
}

// Program sekmesi ve yönetim için hatim satırı
export function HatimRow({ h, admin, ikon }: { h: any; admin?: boolean; ikon?: boolean }) {
  const mine = (h.mine || []).find((c: any) => !c.done);
  const sub = admin
    ? `Son gün ${fmtDate(h.end, { day: 'numeric', month: 'long' })} · ${h.free} cüz boşta${h.behind ? ` · ${h.behind} geride` : ''}`
    : mine ? `${mine.pages}/${CUZ} sayfa · ${dayLeft(h.days_left)}` : h.status !== 'acik' ? (h.status === 'bitti' ? 'Tamamlandı, elhamdülillah' : 'Kapandı') : h.free > 0 && h.can_take ? `${h.free} cüz boşta, dokun al` : `${h.done}/30 cüz tamamlandı`;
  return (
    <button className="fi" onClick={() => go(admin ? `/y/hatim/${h.id}` : `/hatim/${h.id}`)}>
      {ikon ? <span className="row-ic"><LuBookOpen size={16} /></span> : <i className="fi-bar" style={{ background: '#5FAE87' }} aria-hidden="true" />}
      <span className="row-t"><b>{admin ? `${h.done}/30 cüz tamamlandı` : `Kur'an hatmi${mine ? ` · ${mine.n}. cüz` : ''}`}</b><span className="muted small">{admin ? h.title + ' · ' : ''}{sub}</span></span>
      <LuChevronRight size={16} />
    </button>
  );
}
