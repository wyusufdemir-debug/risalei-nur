// Vazifeler: çay-ikram, temizlik, nöbet, ders okutma ...
// Takvimi herkes görür. Sorumlu (ve grup yöneticisi) kişi atar, sırayla dağıtır, değişim isteklerini karara bağlar.
import { useEffect, useMemo, useState } from 'react';
import { LuCheck, LuArrowLeftRight, LuPlus, LuShuffle, LuTrash2, LuMessageCircle, LuChevronRight, LuSearch, LuPencil, LuCalendarDays, LuBookOpen } from 'react-icons/lu';
import { db, fmtDate, waLink, shareText } from './lib';
import { useApp } from './ctx';
import { Header, Empty, Sheet, Stepper, useAsync, Loading, useToast, go, back, Star } from './ui';
import { ProgramForm } from './pages-ev';
import { addDays, isoDow, diffDays, longDate, whenText, useHesapsiz, useDiniGunler } from './core';
export { addDays, longDate, whenText };
import { LuHouse, LuClock, LuUsers, LuMapPin, LuCircleCheck, LuHeart, LuChevronDown, LuChevronUp, LuTableProperties, LuTriangleAlert, LuShare2, LuGraduationCap, LuEye } from 'react-icons/lu';

const WEEK: [number, string][] = [[1, 'Pzt'], [2, 'Sal'], [3, 'Çar'], [4, 'Per'], [5, 'Cum'], [6, 'Cmt'], [7, 'Paz']];
const ST: Record<string, string> = { atandi: 'Yeni', kabul: 'Kabul edildi', degisim: 'Değişim istendi', tamam: 'Yapıldı' };
const first = (n: string) => (n || '').trim().split(/\s+/)[0] || '';
// Uygulamasız kardeşe vazife verilince: bildirim gitmez, WhatsApp'la haber verme önerisi
const hsToast = (members: any[], user: string, vazife: string, date: string) => {
  const m = (members || []).find((x: any) => x.id === user);
  const ad = m?.name || 'Kardeş';
  return m?.phone
    ? { text: `Vazife verildi. ${ad} uygulamayı kullanmıyor; WhatsApp'la haber ver.`, ms: 8000, action: { label: 'WhatsApp', run: () => { window.open(waLink(m.phone, remindText(ad, vazife, date)), '_blank'); } } }
    : { text: `Vazife verildi. ${ad} uygulamayı kullanmıyor ve telefonu kayıtlı değil; kendisine sen haber ver.`, ms: 7000 };
};
// Birden fazla kardeşe sırayla verir (kandil gibi kalabalık günler; 3 Aralık). Verilemeyenler adıyla ve sebebiyle döner.
async function topluVer(users: string[], members: any[], ver: (u: string) => Promise<any>) {
  const ok: string[] = [], hata: string[] = [];
  for (const u of users) {
    try { await ver(u); ok.push(u); }
    catch (e: any) { hata.push(`${(members || []).find((m: any) => m.id === u)?.name || 'Kardeş'}: ${e.message}`); }
  }
  return { ok, hata };
}
const topluToast = (r: { ok: string[]; hata: string[] }, hs: Set<string>, members: any[], vazife: string, date: string) => {
  if (r.ok.length === 1 && !r.hata.length && hs.has(r.ok[0])) return hsToast(members, r.ok[0], vazife, date);
  const hsN = r.ok.filter((u) => hs.has(u)).length, appN = r.ok.length - hsN;
  const t: string[] = [];
  if (r.ok.length) t.push(`${r.ok.length === 1 ? 'Vazife verildi' : `${r.ok.length} kardeşe vazife verildi`}${appN ? '; bildirim gitti' : ''}.`);
  if (hsN) t.push(`Uygulamasız ${hsN} kardeşe sen haber ver.`);
  if (r.hata.length) t.push(`Verilemedi: ${r.hata.join(' · ')}`);
  return { text: t.join(' '), ms: r.hata.length || hsN ? 9000 : 4000 };
};
const remindText = (name: string, duty: string, date: string) =>
  `Selamün aleyküm ${first(name)} kardeşim. ${longDate(date)} günü ${duty} vazifen var. Allah kolaylık versin, hizmetin kabul olsun.`;

type Sh = null | { kind: 'assign'; duty?: string; date?: string } | { kind: 'rotate' } | { kind: 'swap'; slot: any } | { kind: 'decide'; swap: any } | { kind: 'report'; slot: any } | { kind: 'program'; duty: any };

export function Vazifeler() {
  const { bump, refresh, isBaskan } = useApp();
  const [days, setDays] = useState(14);
  const q = useAsync(() => db.duties(days), [bump, days]);
  const [filter, setFilter] = useState('');
  const [sheet, setSheet] = useState<Sh>(null);
  const [showDone, setShowDone] = useState(false);
  const o = q.data;
  if (!o) return <Loading error={q.error} retry={q.reload} />;
  const done = () => { setSheet(null); q.reload(); refresh(); };
  const managed = o.duties.filter((d: any) => d.i_manage);
  const managedPlain = managed.filter((d: any) => !d.group_id), managedEv = managed.filter((d: any) => d.group_id);
  const bagli = (d: any) => !!d.lesson_id || (d.ev_duty_ids || []).length > 0;
  const anyBagli = o.duties.some(bagli);
  const dutyById: Record<string, any> = Object.fromEntries(o.duties.map((d: any) => [d.id, d]));

  if (o.duties.length === 0) {
    return (
      <div className="page">
        <Header title="Vazifeler" onBack={() => back('/')} />
        <Empty title="Henüz vazife tanımlanmadı"
          text={isBaskan ? 'Çay-ikram, temizlik, ders okutma gibi vazifeleri tanımla ve her birine bir sorumlu seç.' : 'Grup yöneticimiz vazifeleri tanımladığında takvim burada görünecek.'}
          action={isBaskan ? <button className="btn" onClick={() => go('/y/vazifeler')}><LuPlus size={15} /> Vazife tanımla</button> : undefined} />
      </div>
    );
  }

  const slots = o.slots.filter((s: any) => !filter || s.duty_id === filter);
  const byDate: Record<string, any[]> = {};
  for (const s of slots) (byDate[s.date] ||= []).push(s);
  const dates = Object.keys(byDate).sort();

  return (
    <div className="page">
      <Header title="Vazifeler" sub="Hizmette sıra, gönülde birlik" onBack={() => back('/')}
        right={isBaskan ? <button className="icon-btn" aria-label="Vazife tanımları" onClick={() => go('/y/vazifeler')}><LuPencil size={16} /></button> : undefined} />

      {anyBagli && (
        <button className="card row-card" onClick={() => go('/vazife/cizelge')}>
          <span className="row-ic gold"><LuTableProperties size={18} /></span>
          <span className="row-t"><b>Vazife çizelgesi</b><span className="muted small">{o.duties.filter(bagli).map((d: any) => d.name).join(' · ')} · ders ve ev dersi günlerine göre</span></span>
          <LuChevronRight size={18} />
        </button>
      )}

      {o.mine.length > 0 && (() => {
        const act = o.mine.filter((s: any) => s.status !== 'tamam'), fin = o.mine.filter((s: any) => s.status === 'tamam').reverse();
        return (
          <section className="stack-s">
            <div className="row-between"><h2 className="h2">Senin vazifelerin</h2><span className="muted small">{act.length} vazife{fin.length ? ` · ${fin.length} tamamlandı` : ''}</span></div>
            {act.length > 0 && <div className="quote ayet"><p>“İyilik ve takva üzerinde yardımlaşın.”</p><small>(Mâide, 2)</small></div>}
            {act.map((s: any) => <MyDuty key={s.id} s={s} today={o.today} onSwap={() => setSheet({ kind: 'swap', slot: s })} onReport={() => setSheet({ kind: 'report', slot: s })} done={done} />)}
            {fin.length > 0 && (
              <button className="link left" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? <LuChevronUp size={15} /> : <LuChevronDown size={15} />} Tamamlananlar ({fin.length})</button>
            )}
            {showDone && fin.map((s: any) => (
              <div key={s.id} className="card row-between done-row">
                <span><b>{s.duty}</b><span className="muted small"> · {fmtDate(s.date, { day: 'numeric', month: 'long' })}</span></span>
                <span className="row-gap">{s.thanked && <span className="pill gold"><LuHeart size={12} /> teşekkür aldın</span>}<StatusPill st="tamam" /></span>
              </div>
            ))}
          </section>
        );
      })()}

      {managed.length > 0 && (
        <section className="card stack">
          <div><h2 className="h2">Sorumlu olduğun vazifeler</h2><span className="muted small">{managed.map((d: any) => d.name).join(' · ')}</span></div>
          {managedEv.map((d: any) => (
            <button key={d.id} className="read-line" onClick={() => go(`/evsira/${d.id}`)}><LuHouse size={15} /><span><span className="muted small">{d.group} · ev dersi</span><b>Gün, saat, ev sahipleri ve sıra</b></span><LuChevronRight size={14} /></button>
          ))}
          {managedPlain.length > 0 && (
            <div className="grid2 duo">
              <button className="btn" onClick={() => setSheet({ kind: 'assign' })}><LuPlus size={15} /> Kişi ata</button>
              {managedPlain.some((d: any) => !bagli(d)) ? <button className="btn btn-ghost" onClick={() => setSheet({ kind: 'rotate' })}><LuShuffle size={15} /> Sırayla dağıt</button>
                : <button className="btn btn-ghost" onClick={() => go('/vazife/cizelge')}><LuTableProperties size={15} /> Çizelge</button>}
            </div>
          )}
          {managedPlain.filter((d: any) => d.has_rsvp || d.has_place).map((d: any) => (
            <button key={d.id} className="read-line" onClick={() => setSheet({ kind: 'program', duty: d })}><LuClock size={15} /><span><span className="muted small">{d.name} akışı</span><b>{d.program?.items?.length ? `${d.program.start || ''} · ${d.program.items.map((x: any) => x.t).join(', ')}` : 'Akışı belirle'}</b></span><LuPencil size={14} /></button>
          ))}
          {o.swaps.length > 0 && (
            <div className="card-sub stack-s">
              <b>Değişim istekleri</b>
              {o.swaps.map((w: any) => <SwapReq key={w.id} w={w} onPick={() => w.is_group ? go(`/evsira/${w.duty_id}`) : setSheet({ kind: 'decide', swap: w })} done={done} />)}
            </div>
          )}
        </section>
      )}

      {o.duties.length > 1 && (
        <div className="chips scroll">
          <button className={'chip' + (!filter ? ' on' : '')} onClick={() => setFilter('')}>Tümü</button>
          {o.duties.map((d: any) => <button key={d.id} className={'chip' + (filter === d.id ? ' on' : '')} onClick={() => setFilter(d.id)}>{d.name}</button>)}
        </div>
      )}

      <section className="stack-s">
        <h2 className="h2">Takvim</h2>
        {dates.length === 0 ? (
          <Empty title="Önümüzdeki günlerde vazife yok"
            text={managed.length ? 'Kişi atayarak ya da sırayla dağıtarak takvimi doldur.' : 'Sorumlu kardeşimiz dağıtım yaptığında burada görünür.'} />
        ) : dates.map((d) => (
          <DayBlock key={d} date={d} slots={byDate[d]} o={o} dutyById={dutyById} onAdd={(duty) => setSheet({ kind: 'assign', duty, date: d })} done={done} />
        ))}
        {days < 112 && <button className="btn btn-ghost" onClick={() => setDays(days + 14)}><LuCalendarDays size={15} /> Sonraki 2 haftayı da göster</button>}
      </section>

      {o.duties.filter((d: any) => d.ask_reading && d.recent?.length && (!filter || filter === d.id)).map((d: any) => (
        <section key={d.id} className="card stack-s">
          <h2 className="h2">{d.name} · son okunanlar</h2>
          <Recent list={d.recent} />
        </section>
      ))}

      <Sheet open={sheet?.kind === 'assign'} onClose={() => setSheet(null)} title="Vazife ver">
        {sheet?.kind === 'assign' && <AssignSheet o={o} preset={sheet} done={done} />}
      </Sheet>
      <Sheet open={sheet?.kind === 'rotate'} onClose={() => setSheet(null)} title="Sırayla dağıt">
        {sheet?.kind === 'rotate' && <RotateSheet o={o} done={done} />}
      </Sheet>
      <Sheet open={sheet?.kind === 'swap'} onClose={() => setSheet(null)} title="Değişim iste">
        {sheet?.kind === 'swap' && <SwapSheet o={o} s={sheet.slot} done={done} />}
      </Sheet>
      <Sheet open={sheet?.kind === 'program'} onClose={() => setSheet(null)} title={sheet?.kind === 'program' ? `${sheet.duty.name} akışı` : 'Akış'}>
        {sheet?.kind === 'program' && <ProgramForm duty={sheet.duty.id} start={sheet.duty.program?.start || '20:30'} items={sheet.duty.program?.items || []} done={done} />}
      </Sheet>
      <Sheet open={sheet?.kind === 'report'} onClose={() => setSheet(null)} title="Okuyacağın bölüm">
        {sheet?.kind === 'report' && <ReportSheet o={o} s={sheet.slot} done={done} />}
      </Sheet>
      <Sheet open={sheet?.kind === 'decide'} onClose={() => setSheet(null)} title="Vazifeyi kime verelim?">
        {sheet?.kind === 'decide' && <DecideSheet o={o} w={sheet.swap} done={done} />}
      </Sheet>
    </div>
  );
}

function StatusPill({ st }: { st: string }) { return <span className={'st ' + st}>{ST[st] || st}</span>; }

function Recent({ list }: { list: any[] }) {
  return (
    <div className="stack-s">
      {list.map((r: any, i: number) => (
        <div key={i} className="recent"><span className="muted small">{fmtDate(r.date, { day: 'numeric', month: 'short' })}</span><span><b>{r.text}</b><span className="muted small"> · {r.name}</span></span></div>
      ))}
    </div>
  );
}

function MyDuty({ s, today, onSwap, onReport, done }: { s: any; today: string; onSwap: () => void; onReport: () => void; done: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const act = async (a: 'kabul' | 'vazgec') => {
    setBusy(true);
    try { await db.dutyRespond(s.id, a); toast({ text: a === 'kabul' ? 'Allah razı olsun, hizmetin bereketli olsun.' : 'Değişim isteğin geri alındı.' }); done(); }
    catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  const finish = async () => {
    setBusy(true);
    try { await db.dutyDone(s.id); toast({ text: 'Hizmetin kabul olsun; Allah razı olsun.' }); done(); }
    catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  const past = s.date < today, canDone = s.date <= today && !s.has_place && !s.has_rsvp;
  return (
    <div className="card stack-s">
      <div className="row-between">
        <div><b>{s.duty}</b><div className="muted small">{longDate(s.date)} · {past ? 'geçti' : whenText(s.date, today)}</div>{s.note && <div className="muted small">{s.note}</div>}</div>
        <StatusPill st={s.status} />
      </div>
      {s.has_place && s.status !== 'degisim' && (
        <button className={s.place ? 'read-line' : 'btn btn-gold'} onClick={() => go(`/ev/${s.id}`)}>
          {s.place ? <><LuHouse size={15} /><span><span className="muted small">Ders senin evinde{s.start ? ' · ' + s.start : ''}</span><b>Ders sayfası, katılım sayısı</b></span><LuChevronRight size={15} /></> : <><LuMapPin size={16} /> Adresini ekle</>}
        </button>
      )}
      {s.ask_reading && s.status !== 'degisim' && (s.read ? (
        <button className="read-line" onClick={onReport}><LuBookOpen size={15} /><span><span className="muted small">Okuyacağın</span><b>{s.read}</b></span><LuPencil size={14} /></button>
      ) : (
        <button className="btn btn-gold" onClick={onReport}><LuBookOpen size={16} /> Okuyacağın bölümü bildir</button>
      ))}
      {s.status === 'degisim' ? (
        <div className="row-between">
          <span className="muted small">{s.is_group ? 'Mazeretin sorumluya iletildi; yeni ev sahibini o belirleyecek' : `İsteğin sorumluya iletildi${s.swap_to_name ? ` · yerine: ${s.swap_to_name}` : ''}`}</span>
          <button className="btn btn-ghost sm" disabled={busy} onClick={() => act('vazgec')}>Vazgeç</button>
        </div>
      ) : (
        <div className="row-gap wrap">
          {canDone && <button className="btn sm" disabled={busy} onClick={finish}><LuCircleCheck size={15} /> Yaptım</button>}
          {!past && s.status !== 'kabul' && !s.ask_reading && <button className={'btn sm' + (canDone ? ' btn-ghost' : '')} disabled={busy} onClick={() => act('kabul')}><LuCheck size={15} /> Kabul ettim</button>}
          {!past && (s.is_group
            ? <button className="btn btn-ghost sm" disabled={busy} onClick={() => go(`/ev/${s.id}`)}>Yapamıyorum</button>
            : <button className="btn btn-ghost sm" disabled={busy} onClick={onSwap}><LuArrowLeftRight size={15} /> {canDone ? 'Mazeret bildir' : 'Değişim iste'}</button>)}
        </div>
      )}
    </div>
  );
}

function SwapReq({ w, onPick, done }: { w: any; onPick: () => void; done: () => void }) {
  const toast = useToast();
  const decide = async (ok: boolean) => {
    if (ok && !w.swap_to) return onPick();
    try { await db.dutyDecideSwap(w.id, ok, w.swap_to || null); toast({ text: ok ? 'Vazife devredildi; iki kardeşe de bildirim gitti.' : 'İstek reddedildi; vazife kendisinde kaldı.' }); done(); }
    catch (e: any) { toast({ text: e.message }); }
  };
  return (
    <div className="swap">
      <span><b>{w.name}</b> · {w.duty}</span>
      <span className="muted small">{longDate(w.date)}{w.is_group ? ' · yapamayacağını bildirdi' : w.swap_to_name ? ` · yerine: ${w.swap_to_name}` : ' · yerine kimse önerilmedi'}</span>
      {w.swap_note && <span className="small">“{w.swap_note}”</span>}
      <div className="row-gap">
        <button className="btn sm" onClick={() => w.is_group ? onPick() : decide(true)}><LuCheck size={15} /> {w.is_group ? 'Yeni ev sahibi seç' : w.swap_to ? 'Onayla' : 'Kişi seç'}</button>
        <button className="btn btn-ghost sm" onClick={() => decide(false)}>{w.is_group ? 'Ders onda kalsın' : 'Reddet'}</button>
      </div>
    </div>
  );
}

function DayBlock({ date, slots, o, dutyById, onAdd, done }: { date: string; slots: any[]; o: any; dutyById: Record<string, any>; onAdd: (duty: string) => void; done: () => void }) {
  const toast = useToast();
  const phones: Record<string, string> = useMemo(() => Object.fromEntries((o.members || []).filter((m: any) => m.phone).map((m: any) => [m.id, m.phone])), [o.members]);
  const hs = useHesapsiz();
  const yerine = async (s: any, durum: 'kabul' | 'tamam') => {
    try { await db.vazifeYerine(s.id, durum); toast({ text: durum === 'tamam' ? `${s.name} için yapıldı işaretlendi.` : `${s.name} için kabul işaretlendi.` }); done(); } catch (e: any) { toast({ text: e.message }); }
  };
  const ids = o.duties.map((d: any) => d.id).filter((id: string) => slots.some((s) => s.duty_id === id));
  const remove = async (s: any) => {
    if (!confirm(`${s.name} bu vazifeden çıkarılsın mı? Kendisine bildirim gider.`)) return;
    try { await db.dutyUnassign(s.id); toast({ text: 'Çıkarıldı' }); done(); } catch (e: any) { toast({ text: e.message }); }
  };
  return (
    <div className="card day">
      <div className="day-h"><b>{longDate(date)}</b><span className="muted small">{whenText(date, o.today)}</span></div>
      {ids.map((id: string) => {
        const d = dutyById[id]; const list = slots.filter((s) => s.duty_id === id); const missing = d.per_day - list.length;
        return (
          <div key={id} className="day-duty">
            <span className="muted small">{d.name}{missing > 0 ? ` · ${missing} kişi eksik` : ''}</span>
            {list.map((s) => (
              <div key={s.id} className={'slot' + (s.mine ? ' mine' : '')}>
                <span className={'dot ' + s.status} aria-hidden="true" />
                {(d.has_place || d.has_rsvp) ? (
                  <button className="slot-n slot-link" onClick={() => go(`/ev/${s.id}`)}>
                    <span>{s.name}{s.mine ? ' (sen)' : ''} <LuChevronRight size={14} /></span>
                    <span className={'slot-r' + (s.place || !d.has_place ? '' : ' none')}>
                      {s.start && <><LuClock size={13} /> {s.start} · </>}{d.has_place && (s.place ? <><LuHouse size={13} /> adres var</> : 'adres bekleniyor')}{d.has_rsvp && <> · <LuUsers size={13} /> {s.heads || 0} kişi</>}
                    </span>
                  </button>
                ) : (
                <span className="slot-n">{s.name}{s.mine ? ' (sen)' : ''}{hs.has(s.user_id) && <span className="slot-r">uygulamasız{phones[s.user_id] ? '' : ' · telefonu yok'}</span>}
                  {d.ask_reading && <span className={'slot-r' + (s.read ? '' : ' none')}>{s.read ? <><LuBookOpen size={13} /> {s.read}</> : 'bölüm henüz bildirilmedi'}</span>}
                </span>
                )}
                <span className="muted small">{s.status === 'kabul' ? 'kabul' : s.status === 'degisim' ? (d.group_id ? 'mazeret' : 'değişim') : s.status === 'tamam' ? 'yapıldı' : ''}</span>
                {d.i_manage && hs.has(s.user_id) && s.status !== 'tamam' && (date <= o.today
                  ? <button className="btn btn-ghost sm" onClick={() => yerine(s, 'tamam')}><LuCheck size={14} /> Yaptı</button>
                  : s.status === 'atandi' ? <button className="btn btn-ghost sm" onClick={() => yerine(s, 'kabul')}><LuCheck size={14} /> Kabul etti</button> : null)}
                {d.i_manage && s.status === 'tamam' && !s.mine && !hs.has(s.user_id) && (s.thanked ? <span className="icon-btn sm thanked" aria-label="Teşekkür edildi"><LuHeart size={15} /></span>
                  : <button className="icon-btn sm" aria-label={`${s.name} kardeşe teşekkür et`} onClick={async () => { try { await db.dutyThank(s.id); toast({ text: 'Teşekkürün iletildi.' }); done(); } catch (e: any) { toast({ text: e.message }); } }}><LuHeart size={15} /></button>)}
                {d.i_manage && phones[s.user_id] && !s.mine && (
                  <a className="icon-btn sm" href={waLink(phones[s.user_id], remindText(s.name, d.name, date))} target="_blank" rel="noreferrer" aria-label={`${s.name} kardeşe WhatsApp ile hatırlat`}><LuMessageCircle size={15} /></a>
                )}
                {d.i_manage && <button className="icon-btn sm" aria-label={`${s.name} kardeşi vazifeden çıkar`} onClick={() => remove(s)}><LuTrash2 size={15} /></button>}
              </div>
            ))}
            {d.i_manage && missing > 0 && <button className="add-slot" onClick={() => onAdd(id)}><LuPlus size={14} /> Kişi ekle</button>}
          </div>
        );
      })}
    </div>
  );
}

export function PersonPicker({ members, value, set, multi, disabled, note }: { members: any[]; value: string | string[]; set: (v: any) => void; multi?: boolean; disabled?: Set<string>; note?: string | ((id: string) => string) }) {
  const [q, setQ] = useState('');
  const hs = useHesapsiz();
  const list = members.filter((m) => m.name.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')));
  const sel = new Set(multi ? (value as string[]) : [value as string]);
  const acik = members.filter((m) => !disabled?.has(m.id)); // "Tümünü seç" seçilemeyenleri almaz
  const all = multi && acik.length > 0 && acik.every((m) => sel.has(m.id));
  return (
    <div className="stack-s">
      {members.length > 6 && <div className="search"><LuSearch size={16} /><input aria-label="Kardeş ara" placeholder="İsimle ara" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      {multi && (
        <div className="row-between">
          <span className="muted small">{(value as string[]).length} kardeş seçili</span>
          <button className="link" onClick={() => set(all ? [] : acik.map((m) => m.id))}>{all ? 'Seçimi temizle' : 'Tümünü seç'}</button>
        </div>
      )}
      <div className={'pick' + (multi ? '' : ' single')} role="group" aria-label="Kardeşler">
        {list.map((m) => {
          const on = sel.has(m.id), dis = !!disabled?.has(m.id);
          return (
            <button key={m.id} className={'pick-row' + (on ? ' on' : '')} disabled={dis} aria-pressed={on}
              onClick={() => multi ? set(on ? (value as string[]).filter((x) => x !== m.id) : [...(value as string[]), m.id]) : set(on ? '' : m.id)}>
              <span className="pick-box">{on && <LuCheck size={14} />}</span>
              <span className="pick-n">{m.name}</span>
              {dis ? <span className="muted small">{(typeof note === 'function' ? note(m.id) : note) || 'o gün var'}</span> : hs.has(m.id) ? <span className="muted small">uygulamasız</span> : m.minor ? <span className="muted small">18 yaş altı</span> : null}
            </button>
          );
        })}
        {list.length === 0 && <p className="muted small pad">Bu isimde kardeş yok.</p>}
      </div>
    </div>
  );
}

function DutySelect({ duties, value, set }: { duties: any[]; value: string; set: (v: string) => void }) {
  if (duties.length === 1) return <b>{duties[0].name}</b>;
  return <select className="inp" aria-label="Vazife" value={value} onChange={(e) => set(e.target.value)}>{duties.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>;
}

function AssignSheet({ o, preset, done }: { o: any; preset: { duty?: string; date?: string }; done: () => void }) {
  const toast = useToast();
  const managed = o.duties.filter((d: any) => d.i_manage && !d.group_id);
  const [duty, setDuty] = useState<string>(preset.duty || managed[0]?.id);
  const [date, setDate] = useState<string>(preset.date || o.today);
  const [users, setUsers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const taken = new Set<string>(o.slots.filter((s: any) => s.duty_id === duty && s.date === date).map((s: any) => s.user_id));
  const hs = useHesapsiz();
  useEffect(() => { setUsers((u) => u.filter((x) => !taken.has(x))); }, [duty, date]);
  const save = async () => {
    setBusy(true);
    try {
      const r = await topluVer(users, o.members, (u) => db.dutyAssign(duty, date, u));
      toast(topluToast(r, hs, o.members, managed.find((d: any) => d.id === duty)?.name || 'Vazife', date));
      if (r.ok.length) done();
    } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="lbl">Vazife</span>
      <DutySelect duties={managed} value={duty} set={setDuty} />
      <label className="lbl" htmlFor="vtar">Tarih</label>
      <input id="vtar" type="date" className="inp" min={o.today} value={date} onChange={(e) => setDate(e.target.value)} />
      {date && <span className="muted small">{longDate(date)} · {whenText(date, o.today)}</span>}
      <span className="lbl">Kardeş(ler)</span>
      <span className="muted small">Kalabalık günlerde birden fazla kardeş seçebilirsin.</span>
      <PersonPicker members={o.members || []} value={users} set={setUsers} disabled={taken} note="zaten bu vazifede" multi />
      <button className="btn btn-lg" disabled={!users.length || !date || !duty || busy} onClick={save}>{users.length > 1 ? `${users.length} kardeşe ver` : 'Vazifeyi ver'}</button>
    </div>
  );
}

function RotateSheet({ o, done }: { o: any; done: () => void }) {
  const toast = useToast();
  const managed = o.duties.filter((d: any) => d.i_manage && !d.group_id && !d.lesson_id && !(d.ev_duty_ids || []).length);
  const [duty, setDuty] = useState<string>(managed[0]?.id);
  const d = managed.find((x: any) => x.id === duty);
  const [from, setFrom] = useState<string>(o.today);
  const [to, setTo] = useState<string>(addDays(o.today, 27));
  const [wd, setWd] = useState<number[]>([]);
  const [per, setPer] = useState<number>(d?.per_day || 1);
  const [users, setUsers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setPer(d?.per_day || 1); }, [duty]);
  const span = from && to ? diffDays(from, to) : -1;
  const nDates = useMemo(() => { if (span < 0 || span > 92) return 0; let n = 0; for (let i = 0; i <= span; i++) if (wd.includes(isoDow(addDays(from, i)))) n++; return n; }, [from, to, wd, span]);
  const err = span < 0 ? 'Bitiş tarihi başlangıçtan önce olamaz.' : span > 92 ? 'Tek seferde en fazla 3 aylık dağıtım yapılabilir.' : from < o.today ? 'Başlangıç bugün ya da sonrası olmalı.' : '';
  const total = nDates * per;
  const run = async () => {
    setBusy(true);
    try {
      const r = await db.dutyRotate(duty, from, to, [...wd].sort(), users, per);
      toast({ text: r.created ? `${r.created} vazife dağıtıldı; kardeşlere bildirim gitti.${r.short ? ` ${r.short} yer boş kaldı (yeterli kişi yok).` : ''}` : 'Seçilen günlerin hepsi zaten dolu; yeni vazife eklenmedi.', ms: 5000 });
      done();
    } catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="lbl">Vazife</span>
      <DutySelect duties={managed} value={duty} set={setDuty} />
      <div className="grid2">
        <div className="stack-s"><label className="lbl" htmlFor="rfrom">Başlangıç</label><input id="rfrom" type="date" className="inp" min={o.today} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="stack-s"><label className="lbl" htmlFor="rto">Bitiş</label><input id="rto" type="date" className="inp" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      <span className="lbl">Hangi günler?</span>
      <div className="wk-pick" role="group" aria-label="Günler">
        {WEEK.map(([n, l]) => <button key={n} aria-pressed={wd.includes(n)} className={wd.includes(n) ? 'on' : ''} onClick={() => setWd(wd.includes(n) ? wd.filter((x) => x !== n) : [...wd, n])}>{l}</button>)}
      </div>
      <span className="lbl">Her gün kaç kişi?</span>
      <Stepper value={per} set={setPer} min={1} max={10} unit="kişi" />
      <span className="lbl">Kimler arasında?</span>
      <PersonPicker members={o.members || []} value={users} set={setUsers} multi />
      {err ? <p className="err">{err}</p> : (
        <div className="okbox small"><div className="stack-s">
          <b>{wd.length === 0 ? 'Hangi günler olduğunu seç.' : `${nDates} gün × ${per} kişi = en çok ${total} vazife`}{wd.length > 0 && users.length > 0 ? ` · ${users.length} kardeş arasında, kişi başı yaklaşık ${Math.max(1, Math.round(total / users.length))}` : ''}</b>
          <span>Dolu yerlere dokunulmaz, yalnızca eksikler doldurulur. Son zamanlarda daha az vazife almış olan öne alınır.</span>
        </div></div>
      )}
      <button className="btn btn-lg" disabled={!!err || !wd.length || !users.length || busy} onClick={run}><LuShuffle size={16} /> Dağıt</button>
    </div>
  );
}

function SwapSheet({ o, s, done }: { o: any; s: any; done: () => void }) {
  const { uid } = useApp();
  const toast = useToast();
  const hs = useHesapsiz();
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const taken = new Set<string>(o.slots.filter((x: any) => x.duty_id === s.duty_id && x.date === s.date).map((x: any) => x.user_id));
  const send = async () => {
    setBusy(true);
    try { await db.dutyRespond(s.id, 'degisim', to || null, note.trim() || null); toast({ text: 'İsteğin sorumluya iletildi.' }); done(); }
    catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="muted">{s.duty} · {longDate(s.date)}</span>
      <span className="lbl">Yerine kim alabilir? (isteğe bağlı)</span>
      <span className="muted small">Önce kardeşinle konuşman iyi olur. Seçmezsen sorumlu birini bulur.</span>
      <PersonPicker members={(o.members || []).filter((m: any) => m.id !== uid && !hs.has(m.id))} value={to} set={setTo} disabled={taken} />
      <label className="lbl" htmlFor="snote">Kısa not</label>
      <textarea id="snote" className="inp" rows={2} maxLength={200} placeholder="Örnek: O gün şehir dışındayım" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn btn-lg" disabled={busy} onClick={send}><LuArrowLeftRight size={16} /> Değişim iste</button>
    </div>
  );
}

const norm = (t: string) => t.toLocaleLowerCase('tr').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');

function ReportSheet({ o, s, done }: { o: any; s: any; done: () => void }) {
  const toast = useToast();
  const books = useAsync(() => db.books(), []);
  const duty = o.duties.find((d: any) => d.id === s.duty_id);
  const all: any[] = books.data || [];
  const lah = all.filter((b) => norm(b.name).includes('lahika'));
  const list = lah.length ? lah : all;
  const lastBook = duty?.recent?.[0]?.book_id;
  const [book, setBook] = useState<string>(s.read_book_id || '');
  const [section, setSection] = useState<string>(s.read_section_id || '');
  const [note, setNote] = useState<string>(s.read_note || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!book && list.length) setBook(lastBook && list.some((b) => b.id === lastBook) ? lastBook : list[0].id); }, [books.data]);
  const secs: any[] = (all.find((b) => b.id === book)?.sections) || [];
  const send = async () => {
    setBusy(true);
    try { await db.dutyReport(s.id, book || null, section || null, note.trim() || null); toast({ text: 'Sorumluya iletildi. Allah okumanı bereketli kılsın.' }); done(); }
    catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="muted">{s.duty} · {longDate(s.date)}</span>
      {duty?.recent?.length > 0 && (
        <div className="okbox"><div className="stack-s"><b className="small">Son okunanlar</b><Recent list={duty.recent.slice(0, 3)} /></div></div>
      )}
      <label className="lbl" htmlFor="rbook">Kitap</label>
      {books.loading && !books.data ? <span className="muted small">Kitaplar yükleniyor…</span> : (
        <select id="rbook" className="inp" value={book} onChange={(e) => { setBook(e.target.value); setSection(''); }}>
          <option value="">Kitap seçmeden yaz</option>
          {list.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}
      {secs.length > 0 && (<>
        <label className="lbl" htmlFor="rsec">Bölüm</label>
        <select id="rsec" className="inp" value={section} onChange={(e) => setSection(e.target.value)}>
          <option value="">Bölüm seçmeden</option>
          {secs.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
      </>)}
      <label className="lbl" htmlFor="rnote">Mektup ya da sayfa</label>
      <input id="rnote" className="inp" maxLength={120} placeholder="Örnek: 12. Mektup ya da s. 45-48" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn btn-lg" disabled={busy || (!book && !note.trim())} onClick={send}><LuBookOpen size={16} /> {s.read ? 'Güncelle' : 'Bildir'}</button>
    </div>
  );
}

function DecideSheet({ o, w, done }: { o: any; w: any; done: () => void }) {
  const toast = useToast();
  const [user, setUser] = useState<string>(w.swap_to || '');
  const taken = new Set<string>(o.slots.filter((x: any) => x.duty_id === w.duty_id && x.date === w.date).map((x: any) => x.user_id));
  const save = async () => {
    try { await db.dutyDecideSwap(w.id, true, user); toast({ text: 'Vazife devredildi; iki kardeşe de bildirim gitti.' }); done(); }
    catch (e: any) { toast({ text: e.message }); }
  };
  return (
    <div className="stack">
      <span className="muted">{w.name} · {w.duty} · {longDate(w.date)}</span>
      {w.swap_note && <span className="small">“{w.swap_note}”</span>}
      <PersonPicker members={(o.members || []).filter((m: any) => m.id !== w.user_id)} value={user} set={setUser} disabled={taken} />
      <button className="btn btn-lg" disabled={!user} onClick={save}>Vazifeyi devret</button>
    </div>
  );
}

// ---------- grup yöneticisi: vazife tanımları ve sorumlular ----------
type Tpl = { n: string; per: number; ask?: boolean; place?: boolean; rsvp?: boolean; program?: any };
const TEMPLATES: Tpl[] = [
  { n: 'Çay ve ikram', per: 2 }, { n: 'Temizlik', per: 2 }, { n: 'Ders okutma', per: 1 }, { n: 'Nöbet', per: 1 },
  { n: 'Lahika okuma', per: 1, ask: true },
];

export function VazifeTanim() {
  const { bump, refresh, reloadMem } = useApp();
  const q = useAsync(() => db.duties(7), [bump]);
  const [edit, setEdit] = useState<any>(null);
  const o = q.data;
  if (!o) return <Loading error={q.error} retry={q.reload} />;
  const done = async () => { setEdit(null); q.reload(); await reloadMem(); refresh(); };
  const blank = (t: Partial<Tpl> = {}) => ({ id: null, name: t.n || '', note: '', per_day: t.per || 1, ask_reading: !!t.ask, has_place: !!t.place, has_rsvp: !!t.rsvp, program: t.program || null, managers: [] as string[], lesson_id: '', ev_duty_ids: [] as string[] });
  // Grupların ev dersleri burada listelenmez: Gruplar sayfasındaki "Bu grupta ev dersi var mı?" ile açılıp kapanır
  const plain = o.duties.filter((d: any) => !d.group_id), evler = o.duties.filter((d: any) => d.group_id);
  const have = new Set(plain.map((d: any) => d.name.toLocaleLowerCase('tr')));
  const rest = TEMPLATES.filter((t) => !have.has(t.n.toLocaleLowerCase('tr')));
  return (
    <div className="page">
      <Header title="Vazife tanımları" sub="Vazifeler ve sorumluları" onBack={() => back('/y/ayarlar')}
        right={<button className="btn sm" onClick={() => setEdit(blank())}><LuPlus size={15} /> Yeni</button>} />
      <div className="list">
        {plain.map((d: any) => (
          <button key={d.id} className="card row-card" onClick={() => setEdit({ id: d.id, name: d.name, note: d.note || '', per_day: d.per_day, ask_reading: !!d.ask_reading, has_place: !!d.has_place, has_rsvp: !!d.has_rsvp, program: null, managers: d.managers.map((m: any) => m.id), lesson_id: d.lesson_id || '', ev_duty_ids: d.ev_duty_ids || [] })}>
            <span className="row-ic"><LuCalendarDays size={18} /></span>
            <span className="row-t">
              <b>{d.name}</b>
              <span className="muted small">Günde {d.per_day} kişi · {d.managers.length ? 'Sorumlu: ' + d.managers.map((m: any) => m.name).join(', ') : 'Sorumlu seçilmedi (sen yönetirsin)'}</span>
              {d.ask_reading && <span className="small ok-t">Görevli okuyacağı bölümü bildirir</span>}
              {(d.has_place || d.has_rsvp) && <span className="small ok-t">{[d.has_place && 'adres ve yol tarifi', d.has_rsvp && 'katılım sayısı', d.program?.items?.length && 'akış'].filter(Boolean).join(' · ')}</span>}
              {(d.lesson_id || d.ev_duty_ids?.length > 0) && <span className="small ok-t">Bağlı: {[o.lessons?.find((l: any) => l.id === d.lesson_id)?.name, ...evler.filter((e: any) => d.ev_duty_ids?.includes(e.id)).map((e: any) => `${e.group} ev dersi`)].filter(Boolean).join(' · ')}</span>}
              {d.note && <span className="muted small">{d.note}</span>}
            </span>
            <LuPencil size={16} />
          </button>
        ))}
      </div>
      <button className="card row-card" onClick={() => go('/y/gruplar')}>
        <span className="row-ic"><LuHouse size={18} /></span>
        <span className="row-t"><b>Ev dersleri</b><span className="muted small">{evler.length ? `${evler.map((d: any) => d.group).join(' · ')} · ` : ''}Gruba bağlıdır; Gruplar sayfasında “Bu grupta ev dersi var mı?” ile açılıp kapanır.</span></span>
        <LuChevronRight size={18} />
      </button>
      {rest.length > 0 && (
        <section className="card stack">
          <div><b>{plain.length === 0 ? 'Hazır başlıklardan başla' : 'Hazır başlıklar'}</b><div className="muted small">Dokun, sorumlusunu seç, kaydet. Adını istediğin gibi değiştirebilirsin (örnek: Çay nöbeti).</div></div>
          <div className="chips">{rest.map((t) => <button key={t.n} className="chip" onClick={() => setEdit(blank(t))}><LuPlus size={14} /> {t.n}</button>)}</div>
        </section>
      )}
      {o.duties.length > 0 && (
        <button className="card row-card" onClick={() => go('/vazife')}>
          <span className="row-ic"><LuShuffle size={18} /></span>
          <span className="row-t"><b>Vazife takvimi</b><span className="muted small">Kişi ata, sırayla dağıt, değişim isteklerine bak</span></span>
          <LuChevronRight size={18} />
        </button>
      )}
      <div className="infobox">Vazife sorumlusu yalnızca kendi vazifesinin takvimini düzenler ve kardeşlerin adlarını görür. Kimsenin okuma kaydını göremez.</div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Vazifeyi düzenle' : 'Yeni vazife'}>
        {edit && <DutyForm o={o} v={edit} done={done} />}
      </Sheet>
    </div>
  );
}

function DutyForm({ o, v, done }: { o: any; v: any; done: () => void }) {
  const toast = useToast();
  const hs = useHesapsiz();
  const [name, setName] = useState<string>(v.name);
  const [note, setNote] = useState<string>(v.note);
  const [per, setPer] = useState<number>(v.per_day);
  const [mgr, setMgr] = useState<string[]>(v.managers);
  const [ask, setAsk] = useState<boolean>(!!v.ask_reading);
  const [place, setPlace] = useState<boolean>(!!v.has_place);
  const [rsvp, setRsvp] = useState<boolean>(!!v.has_rsvp);
  const [lesson, setLesson] = useState<string>(v.lesson_id || '');
  const [evs, setEvs] = useState<string[]>(v.ev_duty_ids || []);
  const [busy, setBusy] = useState(false);
  const evler = o.duties.filter((d: any) => d.group_id);
  const save = async () => {
    setBusy(true);
    try {
      const id = await db.dutySave(v.id, name.trim(), note.trim(), per, mgr, { ask, place, rsvp, program: v.program });
      if (lesson !== (v.lesson_id || '') || evs.join() !== (v.ev_duty_ids || []).join()) await db.vazifeBagla(v.id || id, lesson || null, evs);
      toast({ text: v.id ? 'Kaydedildi' : 'Vazife eklendi; sorumlulara bildirim gitti.' }); done();
    }
    catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!confirm(`“${v.name}” vazifesi kaldırılsın mı? İleri tarihli atamalar da silinir.`)) return;
    try { await db.dutyRemove(v.id); toast({ text: 'Vazife kaldırıldı' }); done(); } catch (e: any) { toast({ text: e.message }); }
  };
  return (
    <div className="stack">
      <label className="lbl" htmlFor="dname">Vazifenin adı</label>
      <input id="dname" className="inp" maxLength={60} placeholder="Örnek: Çay ve ikram" value={name} onChange={(e) => setName(e.target.value)} />
      <label className="lbl" htmlFor="dnote">Açıklama (isteğe bağlı)</label>
      <textarea id="dnote" className="inp" rows={2} maxLength={300} placeholder="Örnek: Ders bitiminde çay demlenir, bardaklar yıkanır." value={note} onChange={(e) => setNote(e.target.value)} />
      <span className="lbl">Her gün kaç kişi?</span>
      <Stepper value={per} set={setPer} min={1} max={10} unit="kişi" />
      <label className="check"><input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} /> Görevli, okuyacağı bölümü sorumluya bildirsin</label>
      {ask && <span className="muted small">Lahika nöbeti gibi vazifeler için. Görevli kitabı ve mektup/sayfayı yazar, sorumluya bildirim gider; son okunanlar takvimde görünür.</span>}
      <label className="check"><input type="checkbox" checked={place} onChange={(e) => setPlace(e.target.checked)} /> Görevli adresini girsin (yol tarifi)</label>
      <label className="check"><input type="checkbox" checked={rsvp} onChange={(e) => setRsvp(e.target.checked)} /> Cemaat katılımını ve yanında kaç kişi geleceğini bildirsin</label>
      {(place || rsvp) && <span className="muted small">Ev dersi gibi vazifeler için. Akışı (saat ve adımlar) sorumlu, Vazifeler ekranından belirler.</span>}
      {!place && !rsvp && o.lessons && (o.lessons.length > 0 || evler.length > 0) && (
        <div className="stack-s">
          <span className="lbl">Hangi derste?</span>
          <span className="muted small">Bağlarsan vazife o dersin günlerine göre çizelgeye girer ve ders sayfasında görünür.</span>
          <div className="chips">
            <button className={'chip' + (!lesson ? ' on' : '')} aria-pressed={!lesson} onClick={() => setLesson('')}>Bağlı değil</button>
            {(o.lessons || []).map((l: any) => <button key={l.id} className={'chip' + (lesson === l.id ? ' on' : '')} aria-pressed={lesson === l.id} onClick={() => setLesson(l.id)}><LuGraduationCap size={14} /> {l.name}</button>)}
          </div>
          {evler.length > 0 && (<>
            <span className="lbl">Ev derslerinde de olsun mu?</span>
            <span className="muted small">Ev dersinde o grubun kardeşleri arasında dağıtılır; ev sahibine o gün başka vazife verilmez.</span>
            <div className="chips">
              {evler.map((e: any) => { const on = evs.includes(e.id); return <button key={e.id} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setEvs(on ? evs.filter((x) => x !== e.id) : [...evs, e.id])}><LuHouse size={14} /> {e.group}</button>; })}
            </div>
          </>)}
        </div>
      )}
      <span className="lbl">Sorumlu(lar)</span>
      <span className="muted small">Takvimi bu kişiler tanzim eder. Seçmezsen sen yönetirsin.</span>
      <PersonPicker members={(o.members || []).filter((m: any) => !hs.has(m.id))} value={mgr} set={setMgr} multi />
      <button className="btn btn-lg" disabled={!name.trim() || busy} onClick={save}>Kaydet</button>
      {v.id && <button className="btn btn-ghost" onClick={remove}><LuTrash2 size={15} /> Vazifeyi kaldır</button>}
    </div>
  );
}

// ---------- Vazife çizelgesi (derse ve grup ev derslerine bağlı vazifeler) ----------
// Kural sunucuda: aynı gün bir kardeşe tek vazife (ev dersi sahipliği de vazife sayılır). Ev dersindeki vazife o grubun kardeşlerine.
type CzSh = null | { kind: 'olustur' } | { kind: 'ata'; ev: any; duty: any; slot: any | null };
const dutiesFor = (c: any, ev: any) => c.duties.filter((d: any) => ev.kind === 'ders' ? d.lesson_id === ev.ref : d.ev.some((x: any) => x.id === ev.ref));
// Ev dersinde grup adının "(gün)" eki atılır; gün zaten tarih rozetinde (3 Aralık)
const evAdi = (ev: any) => ev.kind === 'ev' ? `${(ev.group || ev.title || '').replace(/\s*\([^)]*\)\s*$/, '')} ev dersi` : ev.title;

export function Cizelge() {
  const { bump, refresh, isBaskan } = useApp();
  const [days, setDays] = useState(35);
  const q = useAsync(() => db.cizelge(null, days), [bump, days]);
  const [sh, setSh] = useState<CzSh>(null);
  // Vazife süzgeci (3 Aralık): tek vazifeyi seçince yalnız onun satırları ve onun olduğu dersler görünür
  const [vz, setVzRaw] = useState<string>(() => { try { return sessionStorage.getItem('nt_cz_vz') || ''; } catch { return ''; } });
  const setVz = (v: string) => { setVzRaw(v); try { sessionStorage.setItem('nt_cz_vz', v); } catch { /* yok say */ } };
  const c = q.data;
  // Kandil ve dinî günler (erken dönüşten önce: kanca sırası sabit kalsın)
  const dini = useDiniGunler(c?.today || '', ((c?.events || []) as any[]).reduce((m: string, e: any) => (e.date > m ? e.date : m), ''));
  if (!c) return <div className="page"><Header title="Vazife çizelgesi" onBack={() => back('/vazife')} /><Loading error={q.error} retry={q.reload} /></div>;
  const done = () => { setSh(null); q.reload(); refresh(); };
  const yonet = c.duties.filter((d: any) => d.i_manage);
  const secili = c.duties.some((d: any) => d.id === vz) ? vz : '';
  const vzOf = (ev: any) => dutiesFor(c, ev).filter((d: any) => !secili || d.id === secili);
  const olaylar = (c.events as any[]).filter((ev) => vzOf(ev).length > 0);
  const paylas = () => {
    const L = [`*${secili ? c.duties.find((d: any) => d.id === secili).name + ' çizelgesi' : 'Vazife çizelgesi'}*`];
    for (const ev of olaylar) {
      L.push('', `*${fmtDate(ev.date, { day: 'numeric', month: 'long', weekday: 'long' })}* · ${evAdi(ev)}${ev.kind === 'ev' && ev.host ? ` (${ev.host})` : ''}${ev.start ? ' · ' + ev.start : ''}`);
      if (dini.get(ev.date)) L.push(`_${dini.get(ev.date)!.join(' · ')}_`);
      for (const du of vzOf(ev)) L.push(`• ${du.name}: ${ev.slots.filter((s: any) => s.duty_id === du.id).map((s: any) => s.name).join(', ') || '—'}`);
    }
    L.push('', 'Hizmetiniz kabul olsun.');
    shareText(L.join('\n'));
  };
  if (!c.duties.length) {
    return (
      <div className="page">
        <Header title="Vazife çizelgesi" onBack={() => back('/vazife')} />
        <Empty title="Derse bağlı vazife yok"
          text={isBaskan ? 'Vazife tanımlarında Çay ve ikram, Lahika okuma gibi bir vazifeyi Medrese dersine ya da ev derslerine bağla; çizelge burada oluşur.' : 'Grup yöneticimiz vazifeleri derslere bağladığında çizelge burada görünür.'}
          action={isBaskan ? <button className="btn" onClick={() => go('/y/vazifeler')}><LuPencil size={15} /> Vazife tanımları</button> : undefined} />
      </div>
    );
  }
  return (
    <div className="page">
      <Header title="Vazife çizelgesi" sub={c.duties.map((d: any) => d.name).join(' · ')} onBack={() => back('/vazife')} />
      <div className={'cz-ust-dugme' + (yonet.length ? ' iki' : '')}>
        {yonet.length > 0 && <button className="btn sm" onClick={() => setSh({ kind: 'olustur' })}><LuShuffle size={15} /> Çizelge oluştur</button>}
        <button className="btn btn-ghost sm" onClick={paylas}><LuShare2 size={15} /> Paylaş</button>
      </div>
      {c.duties.length > 1 && (
        <div className="chips scroll cz-suz" role="group" aria-label="Vazife">
          <button className={'chip' + (!secili ? ' on' : '')} aria-pressed={!secili} onClick={() => setVz('')}>Tümü</button>
          {c.duties.map((d: any) => <button key={d.id} className={'chip' + (secili === d.id ? ' on' : '')} aria-pressed={secili === d.id} onClick={() => setVz(d.id)}>{d.name}</button>)}
        </div>
      )}
      {olaylar.length === 0 ? (
        <Empty title="Bu aralıkta ders günü yok" text="Ev dersi günleri, ev dersi sırası oluşturulunca burada görünür." />
      ) : <div className="cz-liste">{olaylar.map((ev: any) => (
        <CzGun key={ev.date + ev.kind + ev.ref} ev={ev} c={c} duties={vzOf(ev)} dini={dini.get(ev.date)} onTap={(duty, slot) => setSh({ kind: 'ata', ev, duty, slot })} />
      ))}</div>}
      {days < 119 && <button className="btn btn-ghost" onClick={() => setDays(days + 28)}><LuCalendarDays size={15} /> Sonraki 4 haftayı da göster</button>}
      <p className="muted small cz-kural">Aynı gün bir kardeşe tek vazife verilir; ev dersi kimdeyse o gün başka vazife almaz.</p>
      <div className="infobox"><span>“İyilik ve takva üzerinde yardımlaşın.” <small>(Mâide, 2)</small></span></div>

      <Sheet open={sh?.kind === 'olustur'} onClose={() => setSh(null)} title="Çizelge oluştur">
        {sh?.kind === 'olustur' && <CizelgeOlustur c={c} done={done} />}
      </Sheet>
      <Sheet open={sh?.kind === 'ata'} onClose={() => setSh(null)} title={sh?.kind === 'ata' ? `${sh.duty.name} · ${fmtDate(sh.ev.date, { day: 'numeric', month: 'long' })}` : ''}>
        {sh?.kind === 'ata' && <CzAta c={c} ev={sh.ev} duty={sh.duty} slot={sh.slot} done={done} />}
      </Sheet>
    </div>
  );
}

function CzGun({ ev, c, duties, dini, onTap }: { ev: any; c: any; duties: any[]; dini?: string[]; onTap: (duty: any, slot: any | null) => void }) {
  const [y, m, d] = ev.date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const past = ev.date < c.today, bugun = ev.date === c.today;
  const hs = useHesapsiz();
  const meta = [dt.toLocaleDateString('tr-TR', { weekday: 'long' }), ev.start, whenText(ev.date, c.today), ev.kind === 'ev' && ev.host ? `ev sahibi ${ev.host}` : ''].filter(Boolean).join(' · ');
  return (
    <section className={'card cz-gun2' + (ev.kind === 'ev' ? ' ev' : '') + (past ? ' past' : '') + (bugun ? ' bugun' : '')} aria-label={`${fmtDate(ev.date, { day: 'numeric', month: 'long' })} ${evAdi(ev)}`}>
      <div className="cz-ust">
        <div className="cz-tarih2" aria-hidden="true"><b>{d}</b><span>{dt.toLocaleDateString('tr-TR', { month: 'short' })}</span></div>
        <div className="cz-bas2">
          <b>{ev.kind === 'ev' ? <LuHouse size={14} /> : <LuGraduationCap size={14} />}<span>{evAdi(ev)}</span></b>
          <span className="muted small">{meta}</span>
        </div>
      </div>
      {dini && <span className="ag-dini cz-dini"><Star size={11} /> {dini.join(' · ')}</span>}
      {duties.map((du: any) => {
        const ss = ev.slots.filter((s: any) => s.duty_id === du.id);
        const bos = Math.max(0, du.per_day - ss.length);
        const can = du.i_manage && !past;
        return (
          <div key={du.id} className="cz-r">
            <span className="cz-vz2">{du.name}</span>
            <span className="cz-kisi2">
              {ss.map((s: any) => (
                <button key={s.id} className={'cz-ad2' + (s.mine ? ' mine' : '') + (s.cakisma ? ' uyari' : '') + (hs.has(s.user_id) ? ' hs' : '')} disabled={!can} onClick={() => onTap(du, s)}
                  title={hs.has(s.user_id) ? 'Uygulamayı kullanmıyor' : undefined}>
                  <span>{s.name}{s.mine ? ' (sen)' : ''}</span>
                  {s.cakisma && <small><LuTriangleAlert size={12} /> Aynı gün: {s.cakisma}</small>}
                </button>
              ))}
              {Array.from({ length: bos }).map((_, i) => can
                ? <button key={i} className="cz-bos2" onClick={() => onTap(du, null)}><LuPlus size={14} /> Ata</button>
                : <span key={i} className="cz-bos2 off">boş</span>)}
              {can && bos === 0 && <button className="cz-bos2 ekle" aria-label={`${du.name} için bir kardeş daha ekle`} title="Kardeş ekle" onClick={() => onTap(du, null)}><LuPlus size={16} /></button>}
            </span>
          </div>
        );
      })}
    </section>
  );
}

function CizelgeOlustur({ c, done }: { c: any; done: () => void }) {
  const toast = useToast();
  const yonet = c.duties.filter((d: any) => d.i_manage);
  const [duty, setDuty] = useState<string>(yonet[0]?.id);
  const d = yonet.find((x: any) => x.id === duty);
  const [from, setFrom] = useState<string>(c.today);
  const [to, setTo] = useState<string>(addDays(c.today, 27));
  const [users, setUsers] = useState<string[]>(() => (c.members || []).map((m: any) => m.id));
  const [plan, setPlan] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const hs = useHesapsiz();
  useEffect(() => { setPlan(null); }, [duty, from, to, users.join()]);
  const span = from && to ? diffDays(from, to) : -1;
  const err = span < 0 ? 'Bitiş tarihi başlangıçtan önce olamaz.' : span > 92 ? 'Tek seferde en fazla 3 aylık çizelge yapılabilir.' : from < c.today ? 'Başlangıç bugün ya da sonrası olmalı.' : d?.lesson && !users.length ? `${d.lesson} için en az bir kardeş seç.` : '';
  const run = async (dry: boolean) => {
    setBusy(true);
    try {
      const r = await db.cizelgeOlustur(duty, from, to, users, dry);
      if (dry) setPlan(r);
      else { toast({ text: r.created ? `${r.created} vazife dağıtıldı; kardeşlere bildirim gitti.${r.short ? ` ${r.short} yer boş kaldı.` : ''}${users.some((u) => hs.has(u)) || (d?.ev.length && hs.size) ? ' Uygulamasız kardeşlere Paylaş ile WhatsApp’tan gönder.' : ''}` : 'Boş yer yoktu; yeni vazife eklenmedi.', ms: 6000 }); done(); }
    } catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="lbl">Vazife</span>
      <div className="chips">{yonet.map((x: any) => <button key={x.id} className={'chip' + (x.id === duty ? ' on' : '')} aria-pressed={x.id === duty} onClick={() => setDuty(x.id)}>{x.name}</button>)}</div>
      {d && <span className="muted small">{[d.lesson, ...d.ev.map((e: any) => `${e.group} ev dersi`)].filter(Boolean).join(' · ')} · her seferinde {d.per_day} kişi</span>}
      <div className="grid2">
        <div className="stack-s"><label className="lbl" htmlFor="czf">Başlangıç</label><input id="czf" type="date" className="inp" min={c.today} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="stack-s"><label className="lbl" htmlFor="czt">Bitiş</label><input id="czt" type="date" className="inp" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      {d?.lesson && (<>
        <span className="lbl">{d.lesson} için kimler arasında?</span>
        <PersonPicker members={c.members || []} value={users} set={setUsers} multi />
      </>)}
      {d?.ev.length > 0 && <div className="infobox small"><span>Ev derslerinde o grubun kardeşleri arasında dağıtılır; ev sahibi o gün başka vazife almaz.</span></div>}
      <div className="okbox small"><span>Dolu yerlere dokunulmaz, yalnız boşlar doldurulur. Aynı gün başka vazifesi olana verilmez; son zamanlarda az vazife alan öne alınır.</span></div>
      {err && <p className="err">{err}</p>}
      {!plan ? (
        <button className="btn btn-lg" disabled={!!err || !d || busy} onClick={() => run(true)}><LuEye size={16} /> Önizle</button>
      ) : (
        <div className="stack-s cz-plan">
          <b>{plan.created ? `${plan.created} vazife dağıtılacak` : 'Doldurulacak boş yer yok'}{plan.short ? ` · ${plan.short} yer boş kalacak` : ''}</b>
          {plan.plan.map((p: any, i: number) => (
            <div key={i} className="cz-plan-r">
              <span><b>{fmtDate(p.date, { day: 'numeric', month: 'short', weekday: 'short' })}</b> <span className="muted small">{p.yer}</span></span>
              <span className={p.name ? '' : 'err'}>{p.name || 'kimse kalmadı'}</span>
            </div>
          ))}
          <span className="muted small">Onaylayınca kardeşlere bildirim gider.</span>
          <button className="btn btn-lg" disabled={!plan.created || busy} onClick={() => run(false)}><LuCheck size={16} /> Onayla, kardeşlere bildir</button>
        </div>
      )}
    </div>
  );
}

function CzAta({ c, ev, duty, slot, done }: { c: any; ev: any; duty: any; slot: any | null; done: () => void }) {
  const toast = useToast();
  // Kişiye dokunulduysa değiştir/çıkar (tek kişi); boş yer ya da "+" ise birden fazla kardeş seçilebilir (kandiller kalabalık olur)
  const [user, setUser] = useState<string>(slot?.user_id || '');
  const [users, setUsers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const aday = (c.members || []).filter((m: any) => ev.kind === 'ders' || m.group_id === ev.group_id);
  // O gün çizelgede başka vazifesi görünenler (sunucu ayrıca bütün vazifelere bakar)
  const mesgul = new Map<string, string>();
  for (const e of c.events.filter((x: any) => x.date === ev.date)) {
    if (e.kind === 'ev' && e.host_id) mesgul.set(e.host_id, 'o gün ev sahibi');
    for (const s of e.slots) if (s.id !== slot?.id) mesgul.set(s.user_id, s.duty_id === duty.id ? 'zaten bu vazifede' : `o gün ${c.duties.find((x: any) => x.id === s.duty_id)?.name || 'vazifeli'}`);
  }
  const dis = new Set([...mesgul.keys()].filter((id) => id !== slot?.user_id));
  const hs = useHesapsiz();
  const simdi = ev.slots.filter((s: any) => s.duty_id === duty.id).length;
  const save = async () => {
    setBusy(true);
    try { await db.vazifeAta(duty.id, ev.date, ev.kind === 'ev' ? ev.ref : null, user, slot.id); toast(hs.has(user) ? hsToast(c.members, user, duty.name, ev.date) : { text: 'Değiştirildi; ikisine de bildirim gitti.' }); done(); }
    catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  const ver = async () => {
    setBusy(true);
    try {
      const r = await topluVer(users, c.members, (u) => db.vazifeAta(duty.id, ev.date, ev.kind === 'ev' ? ev.ref : null, u, null));
      toast(topluToast(r, hs, c.members, duty.name, ev.date));
      if (r.ok.length) done();
    } finally { setBusy(false); }
  };
  const cikar = async () => {
    setBusy(true);
    try { await db.dutyUnassign(slot.id); toast({ text: 'Vazifeden çıkarıldı.' }); done(); }
    catch (e: any) { toast({ text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="muted small">{longDate(ev.date)} · {evAdi(ev)}{ev.kind === 'ev' ? ` · ev sahibi ${ev.host}` : ''}</span>
      {ev.kind === 'ev' && <span className="muted small">Ev dersindeki vazife o grubun kardeşlerine verilir.</span>}
      {slot ? (<>
        <PersonPicker members={aday} value={user} set={setUser} disabled={dis} note={(id) => mesgul.get(id) || ''} />
        <button className="btn btn-lg" disabled={!user || user === slot.user_id || busy} onClick={save}>Bu kardeşe ver</button>
        <button className="btn btn-ghost" disabled={busy} onClick={cikar}><LuTrash2 size={15} /> {slot.name} vazifeden çıkarılsın</button>
      </>) : (<>
        <span className="muted small">{simdi ? `Bu gün ${simdi} kardeş var. ` : ''}Kandil gibi kalabalık günlerde birden fazla kardeş seçebilirsin.</span>
        <PersonPicker members={aday} value={users} set={setUsers} disabled={dis} note={(id) => mesgul.get(id) || ''} multi />
        <button className="btn btn-lg" disabled={!users.length || busy} onClick={ver}>{users.length > 1 ? `${users.length} kardeşe ver` : 'Vazifeyi ver'}</button>
      </>)}
    </div>
  );
}
