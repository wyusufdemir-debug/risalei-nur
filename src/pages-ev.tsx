// Ev dersi: ev sahibi adres/konum girer, sorumlu akışı belirler, cemaat katılımını ve yanında kaç kişi geleceğini bildirir.
import { useState, useEffect, ReactNode } from 'react';
import { LuNavigation, LuCopy, LuMapPin, LuPencil, LuShare2, LuMegaphone, LuClock, LuUsers, LuCheck, LuX, LuPlus, LuTrash2, LuMessageCircle, LuLocateFixed, LuHouse, LuPhone, LuBellRing, LuNotebookPen, LuCalendarX, LuListChecks, LuKeyRound, LuChevronRight, LuHandHeart, LuArrowUp, LuArrowDown, LuListPlus, LuChevronUp, LuChevronDown, LuArrowLeftRight, LuRefreshCw, LuCalendarDays } from 'react-icons/lu';
import { db, navLink, mapShareLink, addMin, shareText, waLink, fmtDate, Place } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Stepper, Seg, useAsync, Loading, Empty, useToast, back, go } from './ui';
import { addDays, isoDow } from './core';
import { longDate, whenText } from './pages-vazife';
import { LogForm, ReadingCard } from './pages-program';

type Item = { t: string; m: number; k?: string };
const first = (n: string) => (n || '').trim().split(/\s+/)[0] || '';

const okT = (t: string | null | undefined) => !!t && /^\d{1,2}:\d{2}$/.test(t);
const dakika = (a: string, b: string) => { const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number); return h2 * 60 + m2 - (h1 * 60 + m1); };

export function Timeline({ start, items, end, alt }: { start: string | null; items: Item[]; end?: string | null; alt?: Record<number, ReactNode> }) {
  if (!items?.length) {
    if (start && end) return <p className="tl-bas"><b>{start}–{end}</b><span className="muted small"> · {dakika(start, end)} dk</span></p>;
    return <p className="muted small">Akış henüz belirlenmedi.</p>;
  }
  let t = start || '';
  return (
    <ol className="tl">
      {items.map((it, i) => { const at = t; if (t) t = addMin(t, Number(it.m) || 0); return (
        <li key={i}><b className="tl-t">{at || '—'}</b><span className="tl-n">{it.t}{alt?.[i]}</span><span className="muted small">{it.m} dk</span></li>
      ); })}
      {start && <li className="end"><b className="tl-t">{end || t}</b><span className="tl-n muted">Bitiş</span></li>}
    </ol>
  );
}

export function EvDersi({ id }: { id: string }) {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.dutyEvent(id), [id, bump]);
  const toast = useToast();
  const [sheet, setSheet] = useState<null | 'place' | 'program' | 'start' | 'log' | 'cancel'>(null);
  const e = q.data;
  if (q.loading && !e) return <Loading />;
  if (!e) return <div className="page"><Header title="Ev dersi" onBack={() => back('/vazife')} /><Empty title="Bu ders bulunamadı" text={q.error || 'Kaldırılmış olabilir.'} /></div>;
  const done = () => { setSheet(null); q.reload(); refresh(); };
  const past = e.date < e.today;
  const r = e.rsvp;
  const total = r.coming + r.guests;
  const p: Place | null = e.place;
  const shareMsg = () => {
    const lines = [`${e.duty} · ${longDate(e.date)}${e.start ? ' ' + e.start : ''}`, `${e.host} kardeşimizin evinde.`];
    if (p?.address) lines.push(`Adres: ${p.address}${p.detail ? ' · ' + p.detail : ''}`);
    if (p) lines.push(`Yol tarifi: ${mapShareLink(p)}`);
    if (e.start && e.program.length) { let t = e.start; lines.push(e.program.map((it: Item) => { const s = `${t} ${it.t}`; t = addMin(t, it.m); return s; }).join(' · ')); }
    lines.push(`Katılımını Nur Takip'ten bildir: ${location.origin}${location.pathname}#/ev/${e.id}`);
    return lines.join('\n');
  };
  const announce = async () => {
    if (!confirm('Bütün cemaate bu ders için bildirim gönderilsin mi?')) return;
    try { const n = await db.dutyAnnounce(e.id); toast({ text: `${n} kardeşe duyuruldu.` }); q.reload(); } catch (err: any) { toast({ text: err.message }); }
  };
  return (
    <div className="page">
      <Header title={e.is_group ? 'Ev dersi' : e.duty} sub={`${longDate(e.date)}${e.start ? ' · ' + e.start + (e.end ? '–' + e.end : '') : ''}`} onBack={() => back('/vazife')} />

      <section className="hero col">
        <span className="small">{past ? 'Geçmiş ders' : whenText(e.date, e.today)}{e.group ? ` · ${e.group}` : ''}</span>
        <b className="hero-num ev-host">{e.is_host ? 'Ders senin evinde' : `${e.host} kardeşimizin evinde`}</b>
        {e.has_rsvp && <span className="small">{total > 0 ? `${total} kişi geliyor${r.guests ? ` (${r.guests} misafir dahil)` : ''}` : 'Henüz katılım bildiren yok'}</span>}
      </section>

      {e.is_host && e.status === 'degisim' && !past && (
        <div className="warnbox"><span>Mazeretini sorumluya bildirdin{e.mazeret ? ` (“${e.mazeret}”)` : ''}. Yeni ev sahibini o belirleyecek; değişince bildirim gelir.</span>
          <button className="btn btn-ghost sm" onClick={async () => { try { await db.dutyRespond(e.id, 'vazgec'); toast({ text: 'Ders sende kaldı; Allah kolaylık versin.' }); done(); } catch (err: any) { toast({ text: err.message }); } }}>Vazgeç, ders bende</button>
        </div>
      )}
      {e.can_manage && !e.is_host && e.status === 'degisim' && !past && (
        <button className="band gold" onClick={() => go(`/evsira/${e.duty_id}`)}><span>{e.host} bu dersi yapamayacağını bildirdi{e.mazeret ? `: “${e.mazeret}”` : ''}. Yeni ev sahibini seç.</span><LuChevronRight size={16} /></button>
      )}

      {e.has_place && (
        <section className="card stack">
          <div className="row-between"><h2 className="h2"><LuMapPin size={15} /> Adres ve konum</h2>
            {e.can_place && p && <button className="link" onClick={() => setSheet('place')}><LuPencil size={14} /> Düzenle</button>}</div>
          {e.place_hidden ? <p className="muted small">Ders geçtiği için adres gizlendi.</p> : p ? (<>
            {p.address && <p className="addr">{p.address}</p>}
            {p.detail && <p className="addr-d">{p.detail}</p>}
            {p.note && <p className="ev-not"><LuKeyRound size={15} /><span>{p.note}</span></p>}
            {p.lat != null && <span className="ok-t small"><LuLocateFixed size={13} /> Haritada kesin konum eklendi</span>}
            <div className="grid2 duo">
              <a className="btn" href={navLink(p)} target="_blank" rel="noreferrer"><LuNavigation size={15} /> Yol tarifi</a>
              <button className="btn btn-ghost" onClick={async () => { const t = [p.address, p.detail].filter(Boolean).join(' · ') || mapShareLink(p); try { await navigator.clipboard.writeText(t); toast({ text: 'Adres kopyalandı' }); } catch { toast({ text: t }); } }}><LuCopy size={15} /> Kopyala</button>
            </div>
          </>) : e.can_place ? (<>
            {e.is_host && <span className="muted small">Ders senin evinde. Konumunu, kat-daire bilgisini ve gerekirse bir not (ör. kapı şifresi) paylaş; kardeşler yolu buradan bulur.</span>}
            <button className="btn btn-gold" onClick={() => setSheet('place')}><LuHouse size={16} /> {e.is_host ? 'Konumunu ve adresini paylaş' : 'Adresi ekle'}</button>
          </>) : <p className="muted small">Ev sahibi adresi henüz paylaşmadı.</p>}
          {!e.is_host && !e.can_manage && e.host_phone && !past && (
            <div className="grid2 duo">
              <a className="btn btn-ghost" href={`tel:${e.host_phone}`}><LuPhone size={15} /> Ev sahibini ara</a>
              <a className="btn btn-ghost" href={waLink(e.host_phone, `Selamün aleyküm ${first(e.host)} kardeşim, ${longDate(e.date)} ev dersi için yazıyorum.`)} target="_blank" rel="noreferrer"><LuMessageCircle size={15} /> Yaz</a>
            </div>
          )}
        </section>
      )}

      <section className="card stack">
        <div className="row-between"><h2 className="h2"><LuClock size={15} /> Akış</h2>
          {e.can_manage && <button className="link" onClick={() => e.is_group ? go(`/evsira/${e.duty_id}`) : setSheet('program')}><LuPencil size={14} /> Düzenle</button>}</div>
        <Timeline start={e.start} items={e.program} end={e.end} />
        {e.can_manage && !past && (
          <button className="link left" onClick={() => setSheet('start')}>{e.start_override ? `Bu derse özel saat: ${e.start} · değiştir` : 'Yalnızca bu dersin saatini değiştir'}</button>
        )}
      </section>

      {e.vazifeler?.length > 0 && (
        <section className="card stack-s">
          <h2 className="h2"><LuHandHeart size={15} /> Bu ev dersinin vazifeleri</h2>
          {e.vazifeler.map((d: any, i: number) => <div key={i} className="row-between"><span>{d.duty}</span><span className="muted small">{d.names || 'henüz atanmadı'}</span></div>)}
          <button className="link left" onClick={() => go('/vazife/cizelge')}>Vazife çizelgesi <LuChevronRight size={14} /></button>
        </section>
      )}
      {e.reading?.text && <ReadingCard label={past ? 'Bu derse kadar kalınan yer' : 'Derse hazırlık · geçen ders kalınan yer'} text={e.reading.text} next={e.reading.finished ? e.reading.next : null} bookId={e.reading.book_id} />}

      {e.has_rsvp && !e.is_host && !past && (e.rsvp_closed && !e.rsvp.mine ? (
        <div className="infobox"><span>Katılım bildirme saati geçti. Gelebileceksen ev sahibine haber ver.</span></div>
      ) : <Rsvp e={e} done={done} />)}

      {e.has_rsvp && (
        <section className="card stack">
          <h2 className="h2"><LuUsers size={15} /> Katılım</h2>
          <div className="stats3">
            <div><b>{total}</b><span>toplam kişi</span></div>
            <div><b>{r.coming}</b><span>kardeş</span></div>
            <div><b>{r.guests}</b><span>misafir</span></div>
          </div>
          <span className="muted small">{r.not_coming} gelemiyor · {r.silent} cevap vermedi{e.rsvp_deadline ? ` · son bildirim ${e.rsvp_deadline}` : ''}</span>
          {(e.is_host || e.can_manage) && !past && r.silent > 0 && (
            <button className="btn btn-ghost" onClick={async () => { try { const n = await db.dutyRemindRsvp(e.id); toast({ text: `${n} kardeşe hatırlatma gönderildi.` }); } catch (err: any) { toast({ text: err.message }); } }}><LuBellRing size={15} /> Cevap vermeyenlere hatırlat</button>
          )}
          {e.is_host && !past && <div className="okbox small"><span>Hazırlığını bu sayıya göre yapabilirsin. Bir gün önce akşam son sayı sana ayrıca bildirilir.</span></div>}
          {r.list.length > 0 && (
            <div className="stack-s">
              {r.list.map((x: any, i: number) => (
                <div key={i} className="att"><span className={'dot ' + (x.status === 'geliyor' ? 'kabul' : 'no')} aria-hidden="true" /><span className="slot-n">{x.name}</span>
                  <span className="muted small">{x.status === 'geliyor' ? (x.guests ? `+${x.guests} kişi` : 'geliyor') : 'gelemiyor'}</span></div>
              ))}
            </div>
          )}
        </section>
      )}

      {e.can_record && (
        <section className="card stack">
          <h2 className="h2"><LuNotebookPen size={15} /> Ders sonu kaydı</h2>
          {e.log ? (<>
            <span><b>{e.log.text || 'Okunan yer girilmedi'}</b>{e.log.finished ? ' · bölüm bitti' : ''}</span>
            <span className="muted small">{e.log.attendees.length} kardeş{e.log.guests ? ` + ${e.log.guests} misafir` : ''} katıldı{e.log.pages ? ` · gelenlere ${e.log.pages} sayfa “Derste” yazıldı` : ''}</span>
            <button className="btn btn-ghost" onClick={() => setSheet('log')}><LuPencil size={15} /> Kaydı düzenle</button>
          </>) : (<>
            <span className="muted small">Nerede kaldınız, kimler geldi? Gelenlerin okuma kaydına “Derste” olarak eklenir.</span>
            <button className="btn btn-gold" onClick={() => setSheet('log')}><LuListChecks size={16} /> Ders sonu kaydını gir</button>
          </>)}
        </section>
      )}

      {(e.queue?.length > 1 || (e.is_group && e.can_manage)) && (
        <section className="card stack-s">
          <div className="row-between"><h2 className="h2"><LuHouse size={15} /> Ev sırası</h2>
            {e.is_group && e.can_manage && <button className="link" onClick={() => go(`/evsira/${e.duty_id}`)}><LuPencil size={14} /> Sırayı düzenle</button>}</div>
          {e.queue.map((x: any) => (
            <div key={x.id} className={'att' + (x.mine ? ' mine' : '')}>
              <span className={'dot ' + (x.id === e.id ? 'kabul' : 'no')} aria-hidden="true" />
              <span className="slot-n">{x.name}{x.mine ? ' (sen)' : ''}</span>
              <span className="muted small">{fmtDate(x.date, { day: 'numeric', month: 'short', weekday: 'short' })}</span>
            </div>
          ))}
        </section>
      )}

      {(e.is_host || e.can_manage) && !past && (
        <section className="card stack">
          <h2 className="h2">Cemaate haber ver</h2>
          <div className="stack-s">
            <button className="btn" onClick={announce}><LuMegaphone size={15} /> Uygulamada cemaate duyur</button>
            <button className="btn btn-ghost" onClick={async () => { const res = await shareText(shareMsg()); if (res === 'copied') toast({ text: 'Mesaj kopyalandı; WhatsApp grubuna yapıştırabilirsin.' }); }}><LuShare2 size={15} /> WhatsApp'a paylaş</button>
          </div>
          {e.announced_at && <span className="muted small">Son duyuru: {fmtDate(e.announced_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
          {e.can_manage && !e.is_host && e.host_phone && (
            <a className="btn btn-ghost" href={waLink(e.host_phone, `Selamün aleyküm ${first(e.host)} kardeşim. ${longDate(e.date)} ev dersi sende; şu an ${total} kişi geliyor. Adresini uygulamaya eklersen kardeşler yol tarifini oradan alır. Allah razı olsun.`)} target="_blank" rel="noreferrer"><LuMessageCircle size={15} /> Ev sahibine yaz</a>
          )}
        </section>
      )}

      {e.is_host && !past && e.status !== 'degisim' && (
        <button className="btn btn-ghost wide" onClick={() => setSheet('cancel')}><LuCalendarX size={15} /> Bu dersi yapamıyorum</button>
      )}

      <Sheet open={sheet === 'place'} onClose={() => setSheet(null)} title="Adres ve konum"><PlaceForm e={e} done={done} /></Sheet>
      <Sheet open={sheet === 'program'} onClose={() => setSheet(null)} title="Akışı düzenle">
        <ProgramForm duty={e.duty_id} start={e.default_start || '20:30'} items={e.program} deadline={e.has_rsvp ? (e.rsvp_deadline || null) : undefined} done={done} />
      </Sheet>
      <Sheet open={sheet === 'log'} onClose={() => setSheet(null)} title="Ders sonu kaydı">
        {sheet === 'log' && <LogForm target={{ slot_id: e.id }} when={`${longDate(e.date)} · ${e.host}`} members={e.member_list || []} preset={e.attendee_ids || []} log={e.log} reading={e.reading} done={done} />}
      </Sheet>
      <Sheet open={sheet === 'cancel'} onClose={() => setSheet(null)} title="Bu dersi yapamıyorum"><CancelForm e={e} done={done} /></Sheet>
      <Sheet open={sheet === 'start'} onClose={() => setSheet(null)} title="Bu dersin saati"><StartForm e={e} done={done} /></Sheet>
    </div>
  );
}

function Rsvp({ e, done }: { e: any; done: () => void }) {
  const toast = useToast();
  const mine = e.rsvp.mine;
  const [edit, setEdit] = useState(!mine);
  const [st, setSt] = useState<'geliyor' | 'gelmiyor' | ''>(mine?.status || '');
  const [g, setG] = useState<number>(mine?.guests || 0);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!st) return;
    setBusy(true);
    try { await db.dutyRsvp(e.id, st, st === 'geliyor' ? g : 0); toast({ text: st === 'geliyor' ? 'Bekleriz inşallah. Ev sahibine sayı iletildi.' : 'Bildirdin; Allah razı olsun.' }); setEdit(false); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  if (!edit && mine) {
    return (
      <section className="card row-between">
        <span><b>{mine.status === 'geliyor' ? 'Geliyorsun' : 'Gelemeyeceğini bildirdin'}</b>{mine.status === 'geliyor' && <span className="muted small">{mine.guests ? ` · yanında ${mine.guests} kişi` : ' · tek başına'}</span>}</span>
        {!e.rsvp_closed && <button className="btn btn-ghost sm" onClick={() => setEdit(true)}>Değiştir</button>}
      </section>
    );
  }
  return (
    <section className="card stack">
      <div><h2 className="h2">Katılacak mısın?</h2>{e.rsvp_deadline && <span className="muted small">Son bildirim: ders günü {e.rsvp_deadline}</span>}</div>
      <div className="grid2">
        <button className={'choice' + (st === 'geliyor' ? ' on' : '')} aria-pressed={st === 'geliyor'} onClick={() => setSt('geliyor')}><LuCheck size={16} /> Geliyorum</button>
        <button className={'choice' + (st === 'gelmiyor' ? ' on no' : '')} aria-pressed={st === 'gelmiyor'} onClick={() => setSt('gelmiyor')}><LuX size={16} /> Gelemeyeceğim</button>
      </div>
      {st === 'geliyor' && (<>
        <span className="lbl">Yanında kaç kişi gelecek?</span>
        <Stepper value={g} set={setG} min={0} max={10} unit={g === 0 ? 'kişi (tek geliyorum)' : 'kişi'} />
      </>)}
      <button className="btn btn-lg" disabled={!st || busy} onClick={save}>Bildir</button>
    </section>
  );
}

function PlaceForm({ e, done }: { e: any; done: () => void }) {
  const toast = useToast();
  const init = e.place || e.last_place || {};
  const [addr, setAddr] = useState<string>(init.address || '');
  const [det, setDet] = useState<string>(init.detail || '');
  const [note, setNote] = useState<string>(init.note || '');
  const [lat, setLat] = useState<number | null>(init.lat ?? null);
  const [lng, setLng] = useState<number | null>(init.lng ?? null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState<boolean>(!!e.show_phone);
  const [locating, setLocating] = useState(false);
  const locate = () => {
    if (!navigator.geolocation) return toast({ text: 'Bu cihaz konum vermiyor.' });
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLat(Math.round(pos.coords.latitude * 1e6) / 1e6); setLng(Math.round(pos.coords.longitude * 1e6) / 1e6); setLocating(false); toast({ text: 'Konum eklendi' }); },
      (err) => { setLocating(false); toast({ text: err.code === 1 ? 'Konum izni verilmedi. Tarayıcı ayarlarından izin verebilirsin.' : 'Konum alınamadı; biraz sonra tekrar dene.' }); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };
  const save = async () => {
    setBusy(true);
    try { await db.evAdresKaydet(e.id, addr.trim() || null, det.trim() || null, note.trim() || null, lat, lng, phone); toast({ text: 'Kaydedildi; kardeşler yol tarifini buradan alacak.' }); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      {!e.place && e.last_place && <div className="okbox small"><span>Geçen sefer girdiğin bilgiler dolduruldu. Değiştiyse düzelt.</span></div>}
      <span className="lbl">Evin konumu</span>
      {lat != null ? (
        <div className="row-between"><span className="ok-t small"><LuLocateFixed size={14} /> Konum eklendi</span>
          <div className="row-gap"><a className="link" href={navLink({ lat, lng })} target="_blank" rel="noreferrer">Haritada gör</a><button className="link muted" onClick={() => { setLat(null); setLng(null); }}>Kaldır</button></div></div>
      ) : (
        <>
          <button className="btn" disabled={locating} onClick={locate}><LuLocateFixed size={15} /> {locating ? 'Konum alınıyor…' : 'Şu an evdeyim, konumumu paylaş'}</button>
          <span className="muted small">Evdeyken konum eklersen yol tarifi kapıya kadar doğru olur; yazılı adres haritada bazen yanlış yere düşer.</span>
        </>
      )}
      <label className="lbl" htmlFor="paddr">Açık adres</label>
      <textarea id="paddr" className="inp" rows={2} maxLength={200} placeholder="Mahalle, sokak, bina no, ilçe" value={addr} onChange={(ev) => setAddr(ev.target.value)} />
      <label className="lbl" htmlFor="pdet">Kat ve daire</label>
      <input id="pdet" className="inp" maxLength={120} placeholder="Örnek: 3. kat, daire 7 · zilde Demir yazıyor" value={det} onChange={(ev) => setDet(ev.target.value)} />
      <label className="lbl" htmlFor="pnot">Not <span className="muted small">(isteğe bağlı)</span></label>
      <textarea id="pnot" className="inp" rows={2} maxLength={300} placeholder="Örnek: Kapı şifresi 1234 · asansör yok, merdivenden çıkın" value={note} onChange={(ev) => setNote(ev.target.value)} />
      <span className="muted small">Adres ve not yalnızca {e.group ? `${e.group} kardeşlerine` : 'derse katılacak kardeşlere'} görünür, ders ertesi gün gizlenir. Not WhatsApp paylaşımına eklenmez.</span>
      <label className="check"><input type="checkbox" checked={phone} onChange={(ev) => setPhone(ev.target.checked)} /> Telefonum görünsün (yolu bulamayan arayabilsin)</label>
      <button className="btn btn-lg" disabled={busy || (!addr.trim() && lat == null)} onClick={save}>Kaydet</button>
    </div>
  );
}

function CancelForm({ e, done }: { e: any; done: () => void }) {
  if (e.is_group) return <GrupMazeret e={e} done={done} />;
  return <EskiCancelForm e={e} done={done} />;
}

function GrupMazeret({ e, done }: { e: any; done: () => void }) {
  const toast = useToast();
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await db.dutyHostCancel(e.id, why.trim(), 'bildir'); toast({ text: 'Mazeretin sorumluya iletildi; yeni ev sahibini o belirleyecek.' }); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="muted small">Mazeretin olabilir; sıkıntı etme. Ev dersi sırası kardeşler arasında değiştirilmez: mazeretini sorumluya bildir, yeni ev sahibini o belirlesin.</span>
      <label className="lbl" htmlFor="cwhy">Mazeret (isteğe bağlı)</label>
      <input id="cwhy" className="inp" maxLength={200} placeholder="Örnek: evde hasta var" value={why} onChange={(ev) => setWhy(ev.target.value)} />
      <button className="btn btn-lg" disabled={busy} onClick={save}>Sorumluya bildir</button>
    </div>
  );
}

function EskiCancelForm({ e, done }: { e: any; done: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<'sira' | 'dershane'>('sira');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const next = (e.queue || []).find((x: any) => x.date > e.date && !x.mine);
  const save = async () => {
    setBusy(true);
    try { await db.dutyHostCancel(e.id, why.trim(), mode); toast({ text: mode === 'sira' ? 'İsteğin sorumluya ve sıradaki kardeşe iletildi.' : 'Ders bu kez dershanede; gelecek kardeşlere haber verildi.' }); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="muted small">Mazeretin olabilir; sıkıntı etme. Ders aksamasın diye iki yol var:</span>
      <button className={'opt' + (mode === 'sira' ? ' on' : '')} aria-pressed={mode === 'sira'} onClick={() => setMode('sira')}>
        <b>Sıradaki kardeşle yer değiştir</b>
        <span className="muted small">{next ? `${next.name} (${fmtDate(next.date, { day: 'numeric', month: 'long' })}) bu kez dersi alır, sen onun tarihinde yaparsın. Sorumlu onaylar.` : 'Sırada başka kardeş görünmüyor.'}</span>
      </button>
      <button className={'opt' + (mode === 'dershane' ? ' on' : '')} aria-pressed={mode === 'dershane'} onClick={() => setMode('dershane')}>
        <b>Bu kez dershanede yapılsın</b>
        <span className="muted small">Saat aynı kalır; katılacağını bildirenlere yer değişikliği bildirilir.</span>
      </button>
      <label className="lbl" htmlFor="cwhy">Mazeret (isteğe bağlı)</label>
      <input id="cwhy" className="inp" maxLength={200} placeholder="Örnek: evde hasta var" value={why} onChange={(ev) => setWhy(ev.target.value)} />
      <button className="btn btn-lg" disabled={busy || (mode === 'sira' && !next)} onClick={save}>Bildir</button>
    </div>
  );
}

// Akış düzenleyici: ev dersi, medrese dersi, ders istisnası ve etkinlik günleri kullanır.
// Her bölüm: saat (hesaplanır) · ad · süre; yukarı/aşağı taşı, altına bölüm ekle, sil. Etkinlikte sınır daha geniş (max, maxLen, maxMin).
let kSay = 0;
const yeniK = () => 'k' + Date.now().toString(36) + (kSay++).toString(36);
export function ProgramEditor({ start, list, setList, max = 12, maxLen = 40, maxMin = 300, allowEmpty = false }:
  { start: string; list: Item[]; setList: (l: Item[]) => void; max?: number; maxLen?: number; maxMin?: number; allowEmpty?: boolean }) {
  // Satırların kalıcı anahtarı (taşıma ve silmede odak ve yazı karışmasın); kaydederken cleanProgram atar
  const keyed = list.every((x) => x.k);
  useEffect(() => { if (!keyed) setList(list.map((x) => (x.k ? x : { ...x, k: yeniK() }))); }, [keyed]);
  const odak = (k: string, sel: string) => requestAnimationFrame(() => (document.querySelector(`[data-k="${k}"] ${sel}`) as HTMLElement | null)?.focus());
  const set = (i: number, patch: Partial<Item>) => setList(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const tasi = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= list.length) return;
    const l = list.slice(); [l[i], l[j]] = [l[j], l[i]]; setList(l);
    const k = list[i].k; if (k) odak(k, d < 0 ? (j === 0 ? '.pa-asagi' : '.pa-yukari') : (j === l.length - 1 ? '.pa-yukari' : '.pa-asagi'));
  };
  const ekle = (i: number) => { // i'nin altına; i = -1 → sona
    if (list.length >= max) return;
    const it = { t: '', m: 15, k: yeniK() }, l = list.slice();
    l.splice(i < 0 ? l.length : i + 1, 0, it); setList(l); odak(it.k, '.pa-ad');
  };
  const sil = (i: number) => { const l = list.filter((_, j) => j !== i); setList(l); const n = l[Math.min(i, l.length - 1)]; if (n?.k) odak(n.k, '.pa-sil'); };
  const okStart = /^\d{1,2}:\d{2}$/.test(start);
  const total = list.reduce((a, y) => a + (Number(y.m) || 0), 0);
  const dolu = list.length >= max;
  return (
    <div className="stack-s">
      {list.map((x, i) => {
        const at = okStart ? addMin(start, list.slice(0, i).reduce((a, y) => a + (Number(y.m) || 0), 0)) : '';
        const no = `${i + 1}. bölüm${x.t.trim() ? ` (${x.t.trim()})` : ''}`;
        return (
          <div key={x.k || i} data-k={x.k} className="prog-row">
            <b className="tl-t">{at}</b>
            <input className="inp pa-ad" aria-label={`${i + 1}. bölümün adı`} maxLength={maxLen} placeholder="Örnek: İkram" value={x.t} onChange={(ev) => set(i, { t: ev.target.value })} />
            <div className="pa-alt">
              <input className="inp min" aria-label={`${no} süresi (dakika)`} type="number" inputMode="numeric" min={1} max={maxMin}
                value={(x.m as any) === '' ? '' : x.m} onChange={(ev) => set(i, { m: ev.target.value === '' ? ('' as any) : Math.min(maxMin, Math.max(0, Number(ev.target.value))) })} />
              <span className="muted small">dk</span>
              <span className="pa-bos" />
              <button className="icon-btn sm pa-yukari" aria-label={`${no} yukarı taşı`} disabled={i === 0} onClick={() => tasi(i, -1)}><LuArrowUp size={15} /></button>
              <button className="icon-btn sm pa-asagi" aria-label={`${no} aşağı taşı`} disabled={i === list.length - 1} onClick={() => tasi(i, 1)}><LuArrowDown size={15} /></button>
              <button className="icon-btn sm" aria-label={`${no} altına bölüm ekle`} disabled={dolu} onClick={() => ekle(i)}><LuListPlus size={15} /></button>
              <button className="icon-btn sm pa-sil" aria-label={`${no} sil`} disabled={!allowEmpty && list.length === 1} onClick={() => sil(i)}><LuTrash2 size={15} /></button>
            </div>
          </div>
        );
      })}
      {!dolu ? <button className="add-slot" onClick={() => ekle(-1)}><LuPlus size={14} /> Akışa bölüm ekle</button>
        : <span className="muted small">En çok {max} bölüm eklenebilir.</span>}
      <span className="muted small">{list.length} bölüm{list.length >= max - 5 && !dolu ? ` · en çok ${max}` : ''}{okStart && list.length > 0 ? <> · Bitiş: <b>{addMin(start, total)}</b></> : null}</span>
    </div>
  );
}
export const programOk = (start: string, list: Item[]) => /^\d{1,2}:\d{2}$/.test(start) && list.length > 0 && list.every((x) => x.t.trim() && x.m >= 1 && x.m <= 300);
export const cleanProgram = (list: Item[]) => list.map((x) => ({ t: x.t.trim(), m: Math.max(1, Math.round(Number(x.m) || 0)) }));

export function ProgramForm({ duty, start, items, deadline, done }: { duty: string; start: string; items: Item[]; deadline?: string | null; done: () => void }) {
  const toast = useToast();
  const [st, setSt] = useState<string>(start || '20:30');
  const [list, setList] = useState<Item[]>(items?.length ? items.map((x) => ({ t: x.t, m: Number(x.m) })) : [{ t: 'Ders', m: 40 }, { t: 'İkram', m: 20 }]);
  const [dl, setDl] = useState<string>(deadline || '');
  const [busy, setBusy] = useState(false);
  const ok = programOk(st, list);
  const save = async () => {
    setBusy(true);
    try {
      await db.dutySetProgram(duty, { start: st, items: cleanProgram(list) });
      if (deadline !== undefined && (dl || null) !== (deadline || null)) await db.dutySetDeadline(duty, dl || null);
      toast({ text: 'Akış kaydedildi; bütün ev derslerinde görünür.' }); done();
    } catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <label className="lbl" htmlFor="pst">Başlama saati</label>
      <input id="pst" type="time" className="inp" value={st} onChange={(ev) => setSt(ev.target.value)} />
      <span className="lbl">Akış</span>
      <ProgramEditor start={st} list={list} setList={setList} />
      {deadline !== undefined && (<>
        <label className="lbl" htmlFor="pdl">Katılım bildirimi son saati (ders günü)</label>
        <input id="pdl" type="time" className="inp" value={dl} onChange={(ev) => setDl(ev.target.value)} />
        <span className="muted small">Boş bırakırsan ders başlayana kadar bildirilebilir. Ev sahibi hazırlığını bu saatteki sayıya göre yapar.</span>
      </>)}
      <button className="btn btn-lg" disabled={!ok || busy} onClick={save}>Kaydet</button>
    </div>
  );
}

function StartForm({ e, done }: { e: any; done: () => void }) {
  const toast = useToast();
  const [st, setSt] = useState<string>(e.start || e.default_start || '20:30');
  const save = async (v: string | null) => {
    try { await db.dutySetStart(e.id, v); toast({ text: v ? `Bu ders ${v}'da başlayacak.` : 'Her zamanki saate dönüldü.' }); done(); }
    catch (err: any) { toast({ text: err.message }); }
  };
  return (
    <div className="stack">
      <span className="muted small">Yalnızca {longDate(e.date)} dersi için geçerli. Her zamanki saat: {e.default_start || 'belirlenmedi'}.</span>
      <input type="time" className="inp" aria-label="Başlama saati" value={st} onChange={(ev) => setSt(ev.target.value)} />
      <button className="btn btn-lg" disabled={!/^\d{1,2}:\d{2}$/.test(st)} onClick={() => save(st)}>Kaydet</button>
      {e.start_override && <button className="btn btn-ghost" onClick={() => save(null)}>Her zamanki saate dön</button>}
    </div>
  );
}

// ---------- Grup ev dersi: sorumlunun ekranı (/evsira/:duty) ----------
const GUN: [number, string, string][] = [[1, 'Pzt', 'Pazartesi'], [2, 'Sal', 'Salı'], [3, 'Çar', 'Çarşamba'], [4, 'Per', 'Perşembe'], [5, 'Cum', 'Cuma'], [6, 'Cmt', 'Cumartesi'], [7, 'Paz', 'Pazar']];
const SIKLIK: Record<number, string> = { 1: 'Her hafta', 2: 'İki haftada bir', 4: 'Dört haftada bir' };
const gunAdi = (n: number) => GUN.find((g) => g[0] === n)?.[2] || '';
const ilkGun = (from: string, gun: number) => addDays(from, (gun - isoDow(from) + 7) % 7);
const kisaT = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short' });
type SiraSheet = null | { k: 'zaman' } | { k: 'ev' } | { k: 'olustur'; mode: 'yeni' | 'uzat' | 'bastan' } | { k: 'satir'; s: any };

export function EvSira({ id }: { id: string }) {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.evDersiYonet(id), [id, bump]);
  const [sheet, setSheet] = useState<SiraSheet>(null);
  const o = q.data;
  if (q.loading && !o) return <Loading />;
  if (!o) return <div className="page"><Header title="Ev dersi" onBack={() => back('/vazife')} /><Empty title="Ev dersi bulunamadı" text={q.error || 'Kapatılmış olabilir.'} /></div>;
  const done = () => { setSheet(null); q.reload(); refresh(); };
  const sira: any[] = o.sira, hosts: any[] = o.hosts;
  const next = sira[0];
  const mazeret = sira.filter((s) => s.status === 'degisim');
  const zamanOk = !!o.gun && okT(o.start) && okT(o.end);
  const evOk = hosts.length > 0;
  return (
    <div className="page">
      <Header title="Ev dersi" sub={o.group || o.name} onBack={() => back('/vazife')} />

      <section className="hero col">
        {next ? (<>
          <span className="small">Sıradaki ders · {whenText(next.date, o.today)}</span>
          <b className="hero-num ev-host">{next.host} kardeşimizin evinde</b>
          <span className="small">{longDate(next.date)}{next.start ? ` · ${next.start}` : ''} · {next.place ? 'adres paylaşıldı' : 'adres bekleniyor'}</span>
        </>) : (<>
          <span className="small">{o.group}</span>
          <b className="hero-num ev-host">Sıra henüz oluşturulmadı</b>
          <span className="small">Üç adım: dersin günü ve saati, ev açacak kardeşler, sıra.</span>
        </>)}
      </section>

      {mazeret.map((s) => (
        <button key={s.id} className="band gold" onClick={() => setSheet({ k: 'satir', s })}>
          <span><b>{s.host}</b>, {fmtDate(s.date, { day: 'numeric', month: 'long' })} dersini yapamayacağını bildirdi{s.mazeret ? `: “${s.mazeret}”` : ''}. Yeni ev sahibini seç.</span><LuChevronRight size={16} />
        </button>
      ))}

      {!sira.length && (
        <ol className="ev-adim">
          <li className={zamanOk ? 'ok' : ''}><span className="ev-no">{zamanOk ? <LuCheck size={13} /> : 1}</span>Dersin günü ve saati</li>
          <li className={evOk ? 'ok' : ''}><span className="ev-no">{evOk ? <LuCheck size={13} /> : 2}</span>Ev açacak kardeşler</li>
          <li><span className="ev-no">3</span>Sırayı oluştur</li>
        </ol>
      )}

      <section className="card stack-s">
        <div className="row-between"><h2 className="h2"><LuClock size={15} /> Dersin zamanı</h2>
          {zamanOk && <button className="link" onClick={() => setSheet({ k: 'zaman' })}><LuPencil size={14} /> Düzenle</button>}</div>
        {zamanOk ? (<>
          <b>{SIKLIK[o.siklik] || 'Her hafta'} {gunAdi(o.gun)} · {o.start}–{o.end}</b>
          <span className="muted small">{dakika(o.start, o.end)} dakika{o.items.length ? ' · ' + o.items.map((x: Item) => `${x.t} ${x.m} dk`).join(' · ') : ''}{o.deadline ? ` · katılım bildirimi en geç ${o.deadline}` : ''}</span>
        </>) : <button className="btn btn-gold" onClick={() => setSheet({ k: 'zaman' })}><LuClock size={16} /> Günü ve saati belirle</button>}
      </section>

      <section className="card stack-s">
        <div className="row-between"><h2 className="h2"><LuHouse size={15} /> Ev açacak kardeşler</h2>
          {evOk && <button className="link" onClick={() => setSheet({ k: 'ev' })}><LuPencil size={14} /> Düzenle</button>}</div>
        <span className="muted small">Gruptaki {o.members.length} kardeşin hepsi derse katılır; ders yalnızca seçtiklerinin evinde, bu sırayla yapılır.</span>
        {evOk ? (
          <ol className="ev-list">{hosts.map((h, i) => <li key={h.id}><span className="ev-no">{i + 1}</span><span>{h.name}</span></li>)}</ol>
        ) : <button className="btn btn-gold" onClick={() => setSheet({ k: 'ev' })}><LuUsers size={16} /> Kardeşleri seç</button>}
      </section>

      <section className="card stack-s">
        <div className="row-between"><h2 className="h2"><LuCalendarDays size={15} /> Sıra</h2>
          {sira.length > 0 && <span className="muted small">{sira.length} ders · son {kisaT(sira[sira.length - 1].date)}</span>}</div>
        {sira.length > 0 && (
          <div className="ev-sira">{sira.map((s) => (
            <button key={s.id} className={'ev-satir' + (s.status === 'degisim' ? ' uyari' : '')} onClick={() => setSheet({ k: 'satir', s })}>
              <span className="ev-tarih"><b>{fmtDate(s.date, { day: 'numeric' })}</b><small>{fmtDate(s.date, { month: 'short' })}</small></span>
              <span className="ev-st"><b>{s.host}</b>
                <span className="muted small">{s.status === 'degisim' ? `Mazeret bildirdi${s.mazeret ? ': ' + s.mazeret : ''}` : [fmtDate(s.date, { weekday: 'long' }), s.start, s.place ? 'adres var' : 'adres bekleniyor', s.heads ? `${s.heads} kişi geliyor` : null].filter(Boolean).join(' · ')}</span></span>
              <LuChevronRight size={16} />
            </button>
          ))}</div>
        )}
        {sira.length === 0
          ? (<>
            <button className="btn btn-lg" disabled={!zamanOk || !evOk} onClick={() => setSheet({ k: 'olustur', mode: 'yeni' })}><LuListChecks size={16} /> Sırayı oluştur</button>
            {(!zamanOk || !evOk) && <span className="muted small">Önce {!zamanOk ? 'dersin gününü ve saatini belirle' : 'ev açacak kardeşleri seç'}.</span>}
          </>)
          : (
            <div className="grid2 duo">
              <button className="btn" disabled={!evOk} onClick={() => setSheet({ k: 'olustur', mode: 'uzat' })}><LuPlus size={15} /> Sırayı uzat</button>
              <button className="btn btn-ghost" disabled={!evOk} onClick={() => setSheet({ k: 'olustur', mode: 'bastan' })}><LuRefreshCw size={15} /> Baştan oluştur</button>
            </div>
          )}
        {o.gecmis.length > 0 && <span className="muted small">Geçen dersler: {o.gecmis.map((g: any) => `${kisaT(g.date)} ${first(g.host)}`).join(' · ')}</span>}
      </section>

      <div className="infobox"><span>Kardeşler sırayı kendi aralarında değiştiremez. Mazereti olan ev sahibi ders sayfasından “Bu dersi yapamıyorum” der; bildirim sana gelir, yeni ev sahibini sen seçersin.</span></div>
      <p className="muted small center">Sorumlu: {o.managers.length ? o.managers.map((m: any) => m.name).join(', ') : 'atanmadı (grup yöneticisi düzenler)'}{o.is_baskan ? ' · Gruplar sayfasından değiştirilir' : ''}</p>

      <Sheet open={sheet?.k === 'zaman'} onClose={() => setSheet(null)} title="Dersin zamanı">{sheet?.k === 'zaman' && <ZamanForm o={o} done={done} />}</Sheet>
      <Sheet open={sheet?.k === 'ev'} onClose={() => setSheet(null)} title="Ev açacak kardeşler">{sheet?.k === 'ev' && <EvSahipForm o={o} done={done} />}</Sheet>
      <Sheet open={sheet?.k === 'olustur'} onClose={() => setSheet(null)} title={sheet?.k === 'olustur' ? (sheet.mode === 'uzat' ? 'Sırayı uzat' : sheet.mode === 'bastan' ? 'Sırayı baştan oluştur' : 'Sırayı oluştur') : ''}>
        {sheet?.k === 'olustur' && <OlusturForm o={o} mode={sheet.mode} done={done} />}
      </Sheet>
      <Sheet open={sheet?.k === 'satir'} onClose={() => setSheet(null)} title={sheet?.k === 'satir' ? longDate(sheet.s.date) : ''}>
        {sheet?.k === 'satir' && <SatirForm o={o} s={sheet.s} done={done} />}
      </Sheet>
    </div>
  );
}

const evKaydet = (o: any, patch: any) => db.evDersiKaydet(o.id, {
  start: o.start || '20:30', end: o.end || '21:30', gun: o.gun, siklik: o.siklik || 1, deadline: o.deadline || null,
  items: o.items || [], hosts: (o.hosts || []).map((h: any) => h.id), ...patch });

function ZamanForm({ o, done }: { o: any; done: () => void }) {
  const toast = useToast();
  const [gun, setGun] = useState<number | null>(o.gun ?? null);
  const [sik, setSik] = useState<string>(String(o.siklik || 1));
  const [st, setSt] = useState<string>(o.start || '20:30');
  const [en, setEn] = useState<string>(o.end || '21:30');
  const [akis, setAkis] = useState<boolean>((o.items || []).length > 0);
  const [list, setList] = useState<Item[]>(o.items?.length ? o.items.map((x: Item) => ({ t: x.t, m: Number(x.m) })) : [{ t: 'Ders', m: 45 }, { t: 'İkram', m: 15 }]);
  const [dl, setDl] = useState<string>(o.deadline || '');
  const [busy, setBusy] = useState(false);
  const top = list.reduce((a, y) => a + (Number(y.m) || 0), 0);
  // Akış yazılınca bitiş akıştan hesaplanır (3 Aralık, grup yöneticisi istedi): başlama + bölümlerin toplam süresi
  const oto = akis && top > 0 && okT(st);
  const bitis = oto ? addMin(st, top) : en;
  const sure = okT(st) && okT(bitis) ? dakika(st, bitis) : 0;
  const ok = !!gun && sure > 0 && (!akis || programOk(st, list));
  const akisDegis = (v: boolean) => { if (!v && oto) setEn(bitis); setAkis(v); };
  const save = async () => {
    setBusy(true);
    try { await evKaydet(o, { start: st, end: bitis, gun, siklik: Number(sik), deadline: dl || null, items: akis ? cleanProgram(list) : [] }); toast({ text: 'Dersin zamanı kaydedildi.' }); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="lbl">Hangi gün?</span>
      <div className="chips gunler" role="group" aria-label="Ders günü">
        {GUN.map(([n, k, l]) => <button key={n} className={'chip' + (gun === n ? ' on' : '')} aria-pressed={gun === n} aria-label={l} onClick={() => setGun(n)}>{k}</button>)}
      </div>
      <Seg label="Ne sıklıkla?" items={[['1', 'Her hafta'], ['2', '2 haftada bir'], ['4', '4 haftada bir']]} value={sik} set={setSik} />
      <div className="grid2">
        <div className="stack-s"><label className="lbl" htmlFor="est">Başlama</label><input id="est" type="time" className="inp" value={st} onChange={(ev) => setSt(ev.target.value)} /></div>
        {oto
          ? <div className="stack-s"><span className="lbl" id="een-l">Bitiş <small className="muted">· akışa göre</small></span><output className="inp inp-oto" aria-labelledby="een-l">{bitis}</output></div>
          : <div className="stack-s"><label className="lbl" htmlFor="een">Bitiş</label><input id="een" type="time" className="inp" value={en} onChange={(ev) => setEn(ev.target.value)} /></div>}
      </div>
      {sure > 0 ? <span className="muted small">Ders {sure} dakika sürer.{oto ? ' Bitiş, akıştaki sürelerin toplamından hesaplanır.' : ''}</span> : <span className="warn-t small">Bitiş saati başlamadan sonra olmalı.</span>}
      <label className="check"><input type="checkbox" checked={akis} onChange={(ev) => akisDegis(ev.target.checked)} /> Akışı da yaz (ders, ikram, sohbet…)</label>
      {akis && <ProgramEditor start={st} list={list} setList={setList} />}
      <label className="lbl" htmlFor="edl">Katılım bildirimi son saati (ders günü, isteğe bağlı)</label>
      <input id="edl" type="time" className="inp" value={dl} onChange={(ev) => setDl(ev.target.value)} />
      <button className="btn btn-lg" disabled={!ok || busy} onClick={save}>Kaydet</button>
    </div>
  );
}

function EvSahipForm({ o, done }: { o: any; done: () => void }) {
  const toast = useToast();
  const [sec, setSec] = useState<string[]>(o.hosts.map((h: any) => h.id));
  const [busy, setBusy] = useState(false);
  const ad: Record<string, string> = Object.fromEntries([...o.members, ...o.hosts].map((m: any) => [m.id, m.name]));
  const move = (i: number, d: number) => { const a = [...sec], j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setSec(a); };
  const rest = o.members.filter((m: any) => !sec.includes(m.id));
  const save = async () => {
    setBusy(true);
    try { await evKaydet(o, { hosts: sec }); toast({ text: sec.length ? `${sec.length} kardeşin evi sıraya alındı.` : 'Liste boşaltıldı.' }); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <span className="muted small">Gruptaki herkes derse katılır. Burada yalnızca evinde ders yapılacak kardeşleri seç; ders bu sırayla onların evinde olur. Sırayı oklarla değiştirebilirsin.</span>
      {sec.length > 0 && (
        <ol className="ev-sec">{sec.map((uid, i) => (
          <li key={uid}>
            <span className="ev-no">{i + 1}</span><span className="ev-sec-n">{ad[uid] || 'Gruptan ayrılmış kardeş'}</span>
            <button className="icon-btn sm" aria-label={`${ad[uid]} yukarı`} disabled={i === 0} onClick={() => move(i, -1)}><LuChevronUp size={16} /></button>
            <button className="icon-btn sm" aria-label={`${ad[uid]} aşağı`} disabled={i === sec.length - 1} onClick={() => move(i, 1)}><LuChevronDown size={16} /></button>
            <button className="icon-btn sm" aria-label={`${ad[uid]} listeden çıkar`} onClick={() => setSec(sec.filter((x) => x !== uid))}><LuX size={16} /></button>
          </li>
        ))}</ol>
      )}
      {rest.length > 0 && (<>
        <span className="lbl">{sec.length ? 'Evinde ders olmayacak kardeşler' : 'Gruptaki kardeşler'}</span>
        <div className="pick" role="group" aria-label="Eklenebilecek kardeşler">
          {rest.map((m: any) => (
            <button key={m.id} className="pick-row" onClick={() => setSec([...sec, m.id])}>
              <span className="pick-box"><LuPlus size={13} /></span><span className="pick-n">{m.name}</span><span className="muted small">derse katılır</span>
            </button>
          ))}
        </div>
      </>)}
      {o.members.length === 0 && <p className="muted small">Bu grupta henüz kardeş yok. Kardeşleri gruba Talebe detayından yerleştir.</p>}
      <button className="btn btn-lg" disabled={busy} onClick={save}>Kaydet{sec.length ? ` (${sec.length} ev)` : ''}</button>
    </div>
  );
}

function OlusturForm({ o, mode, done }: { o: any; mode: 'yeni' | 'uzat' | 'bastan'; done: () => void }) {
  const toast = useToast();
  const hosts: any[] = o.hosts, n = hosts.length, step = 7 * (o.siklik || 1);
  const sira: any[] = o.sira, last = sira[sira.length - 1];
  const after = (uid: string | undefined) => { const i = hosts.findIndex((h) => h.id === uid); return hosts[i < 0 ? 0 : (i + 1) % n]?.id; };
  const defFrom = mode === 'uzat' && last ? addDays(last.date, step) : ilkGun(o.today, o.gun);
  const defFirst = mode === 'uzat' && last ? after(last.host_id) : mode === 'bastan' && o.gecmis[0] ? after(o.gecmis[0].host_id) : hosts[0]?.id;
  const [from, setFrom] = useState<string>(defFrom);
  const [count, setCount] = useState<number>(Math.min(52, Math.max(n, 4)));
  const [firstH, setFirstH] = useState<string>(defFirst || '');
  const [busy, setBusy] = useState(false);
  const start = ilkGun(from < o.today ? o.today : from, o.gun);
  const fi = Math.max(0, hosts.findIndex((h) => h.id === firstH));
  const plan = Array.from({ length: count }, (_, i) => ({ date: addDays(start, i * step), host: hosts[(fi + i) % n] }));
  const silinecek = mode === 'bastan' ? sira.filter((s) => s.date >= from && !s.logged).length : 0;
  const save = async () => {
    setBusy(true);
    try { const r = await db.evSiraOlustur(o.id, from, count, firstH || null); toast({ text: `${r?.created ?? count} ders sıraya yazıldı; ev sahiplerine tarihleri bildirildi.`, ms: 5000 }); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      {mode === 'uzat' ? <span className="muted small">Sıra, son dersten ({kisaT(last.date)}) sonra kaldığı yerden devam eder.</span> : (<>
        <label className="lbl" htmlFor="efr">Başlangıç</label>
        <input id="efr" type="date" className="inp" min={o.today} value={from} onChange={(ev) => setFrom(ev.target.value || o.today)} />
      </>)}
      <span className="lbl">Kaç ders?</span>
      <Stepper value={count} set={setCount} min={1} max={52} unit="ders" />
      <label className="lbl" htmlFor="eilk">İlk ev sahibi</label>
      <select id="eilk" className="inp" value={firstH} onChange={(ev) => setFirstH(ev.target.value)}>
        {hosts.map((h, i) => <option key={h.id} value={h.id}>{i + 1}. {h.name}</option>)}
      </select>
      <div className="card-sub stack-s">
        <b className="small">Önizleme</b>
        {plan.slice(0, 8).map((x) => <div key={x.date} className="row-between small"><span>{fmtDate(x.date, { day: 'numeric', month: 'long', weekday: 'short' })}</span><b>{x.host?.name}</b></div>)}
        {plan.length > 8 && <span className="muted small">… ve {plan.length - 8} ders daha (son: {kisaT(plan[plan.length - 1].date)})</span>}
      </div>
      {silinecek > 0 && <div className="warnbox"><span>{fmtDate(from, { day: 'numeric', month: 'long' })} ve sonrasındaki {silinecek} ders silinip yeniden yazılır; o derslere girilen adres ve katılım bildirimleri de silinir.</span></div>}
      <span className="muted small">Ev sahiplerine tarihleri bildirim olarak gider.</span>
      <button className="btn btn-lg" disabled={busy || !n || !o.gun} onClick={save}><LuListChecks size={16} /> Sırayı oluştur ({count} ders)</button>
    </div>
  );
}

function SatirForm({ o, s, done }: { o: any; s: any; done: () => void }) {
  const toast = useToast();
  const [host, setHost] = useState<string>(s.host_id);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const hostIds = new Set(o.hosts.map((h: any) => h.id));
  const diger = o.members.filter((m: any) => !hostIds.has(m.id));
  const known = hostIds.has(s.host_id) || diger.some((m: any) => m.id === s.host_id);
  const others = o.sira.filter((x: any) => x.id !== s.id && x.host_id !== s.host_id);
  const run = async (f: () => Promise<any>, msg: string) => { setBusy(true); try { await f(); toast({ text: msg }); done(); } catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); } };
  return (
    <div className="stack">
      <span className="muted small">{s.start ? `${s.start} · ` : ''}{s.place ? 'adres paylaşıldı' : 'adres henüz paylaşılmadı'}{s.heads ? ` · ${s.heads} kişi geliyor` : ''}</span>
      {s.status === 'degisim' && <div className="warnbox"><span><b>{s.host}</b> bu dersi yapamayacağını bildirdi{s.mazeret ? `: “${s.mazeret}”` : '.'} Yeni ev sahibini seç ya da ders onda kalsın.</span></div>}
      <label className="lbl" htmlFor="evh">Ev sahibi</label>
      <select id="evh" className="inp" value={host} onChange={(ev) => setHost(ev.target.value)}>
        {!known && <option value={s.host_id}>{s.host}</option>}
        <optgroup label="Ev açan kardeşler">{o.hosts.map((h: any) => <option key={h.id} value={h.id}>{h.name}</option>)}</optgroup>
        {diger.length > 0 && <optgroup label="Gruptaki diğer kardeşler">{diger.map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>}
      </select>
      <button className="btn" disabled={busy || (host === s.host_id && s.status !== 'degisim')}
        onClick={() => run(() => db.evSiraDegistir(s.id, host), host === s.host_id ? 'Ders onda kaldı.' : 'Ev sahibi değişti; ikisine de bildirim gitti.')}>
        {host === s.host_id ? (s.status === 'degisim' ? 'Ders onda kalsın' : 'Ev sahibi aynı') : 'Ev sahibini değiştir'}
      </button>
      {others.length > 0 && (<>
        <label className="lbl" htmlFor="evt">Başka bir tarihle yer değiştir</label>
        <select id="evt" className="inp" value={other} onChange={(ev) => setOther(ev.target.value)}>
          <option value="">Tarih seç</option>
          {others.map((x: any) => <option key={x.id} value={x.id}>{fmtDate(x.date, { day: 'numeric', month: 'long', weekday: 'short' })} · {x.host}</option>)}
        </select>
        <button className="btn btn-ghost" disabled={!other || busy} onClick={() => run(() => db.evSiraTakas(s.id, other), 'Tarihler yer değiştirdi; iki ev sahibine de bildirim gitti.')}><LuArrowLeftRight size={15} /> Yer değiştir</button>
      </>)}
      <div className="grid2 duo">
        <button className="btn btn-ghost" onClick={() => go(`/ev/${s.id}`)}><LuHouse size={15} /> Ders sayfası</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => confirm(`${longDate(s.date)} dersi sıradan kaldırılsın mı? ${s.host} kardeşe bildirim gider.`) && run(() => db.dutyUnassign(s.id), 'Bu tarihte ders yok; ev sahibine bildirildi.')}><LuCalendarX size={15} /> Ders olmasın</button>
      </div>
      <span className="muted small">Ev sahibi değişince eski adres silinir; yeni ev sahibi kendi bilgilerini paylaşır.</span>
    </div>
  );
}
