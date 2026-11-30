// Ev dersi: ev sahibi adres/konum girer, sorumlu akışı belirler, cemaat katılımını ve yanında kaç kişi geleceğini bildirir.
import { useState } from 'react';
import { LuNavigation, LuCopy, LuMapPin, LuPencil, LuShare2, LuMegaphone, LuClock, LuUsers, LuCheck, LuX, LuPlus, LuTrash2, LuMessageCircle, LuLocateFixed, LuHouse } from 'react-icons/lu';
import { db, navLink, mapShareLink, addMin, shareText, waLink, fmtDate, Place } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Stepper, useAsync, Loading, Empty, useToast, back } from './ui';
import { longDate, whenText } from './pages-vazife';

type Item = { t: string; m: number };
const first = (n: string) => (n || '').trim().split(/\s+/)[0] || '';

export function Timeline({ start, items }: { start: string | null; items: Item[] }) {
  if (!items?.length) return <p className="muted small">Akış henüz belirlenmedi.</p>;
  let t = start || '';
  return (
    <ol className="tl">
      {items.map((it, i) => { const at = t; if (t) t = addMin(t, Number(it.m) || 0); return (
        <li key={i}><b className="tl-t">{at || '—'}</b><span className="tl-n">{it.t}</span><span className="muted small">{it.m} dk</span></li>
      ); })}
      {start && <li className="end"><b className="tl-t">{t}</b><span className="tl-n muted">Bitiş</span></li>}
    </ol>
  );
}

export function EvDersi({ id }: { id: string }) {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.dutyEvent(id), [id, bump]);
  const toast = useToast();
  const [sheet, setSheet] = useState<null | 'place' | 'program' | 'start'>(null);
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
      <Header title={e.duty} sub={`${longDate(e.date)}${e.start ? ' · ' + e.start : ''}`} onBack={() => back('/vazife')} />

      <section className="hero col">
        <span className="small">{past ? 'Geçmiş ders' : whenText(e.date, e.today)}</span>
        <b className="hero-num ev-host">{e.is_host ? 'Ders senin evinde' : `${e.host} kardeşimizin evinde`}</b>
        {e.has_rsvp && <span className="small">{total > 0 ? `${total} kişi geliyor${r.guests ? ` (${r.guests} misafir dahil)` : ''}` : 'Henüz katılım bildiren yok'}</span>}
      </section>

      {e.has_place && (
        <section className="card stack">
          <div className="row-between"><h2 className="h2"><LuMapPin size={16} /> Adres</h2>
            {e.can_place && p && <button className="link" onClick={() => setSheet('place')}><LuPencil size={14} /> Düzenle</button>}</div>
          {e.place_hidden ? <p className="muted small">Ders geçtiği için adres gizlendi.</p> : p ? (<>
            {p.address && <p className="addr">{p.address}</p>}
            {p.detail && <p className="addr-d">{p.detail}</p>}
            {p.lat != null && <span className="ok-t small"><LuLocateFixed size={13} /> Haritada kesin konum eklendi</span>}
            <div className="grid2 duo">
              <a className="btn" href={navLink(p)} target="_blank" rel="noreferrer"><LuNavigation size={16} /> Yol tarifi</a>
              <button className="btn btn-ghost" onClick={async () => { const t = [p.address, p.detail].filter(Boolean).join(' · ') || mapShareLink(p); try { await navigator.clipboard.writeText(t); toast({ text: 'Adres kopyalandı' }); } catch { toast({ text: t }); } }}><LuCopy size={16} /> Kopyala</button>
            </div>
          </>) : e.can_place ? (
            <button className="btn btn-gold" onClick={() => setSheet('place')}><LuHouse size={18} /> Adresini ekle</button>
          ) : <p className="muted small">Ev sahibi adresi henüz eklemedi.</p>}
        </section>
      )}

      <section className="card stack">
        <div className="row-between"><h2 className="h2"><LuClock size={16} /> Akış</h2>
          {e.can_manage && <button className="link" onClick={() => setSheet('program')}><LuPencil size={14} /> Düzenle</button>}</div>
        <Timeline start={e.start} items={e.program} />
        {e.can_manage && !past && (
          <button className="link left" onClick={() => setSheet('start')}>{e.start_override ? `Bu derse özel saat: ${e.start} · değiştir` : 'Yalnızca bu dersin saatini değiştir'}</button>
        )}
      </section>

      {e.has_rsvp && !e.is_host && !past && <Rsvp e={e} done={done} />}

      {e.has_rsvp && (
        <section className="card stack">
          <h2 className="h2"><LuUsers size={16} /> Katılım</h2>
          <div className="stats3">
            <div><b>{total}</b><span>toplam kişi</span></div>
            <div><b>{r.coming}</b><span>kardeş</span></div>
            <div><b>{r.guests}</b><span>misafir</span></div>
          </div>
          <span className="muted small">{r.not_coming} gelemiyor · {r.silent} cevap vermedi</span>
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

      {(e.is_host || e.can_manage) && !past && (
        <section className="card stack">
          <h2 className="h2">Cemaate haber ver</h2>
          <div className="stack-s">
            <button className="btn" onClick={announce}><LuMegaphone size={16} /> Uygulamada cemaate duyur</button>
            <button className="btn btn-ghost" onClick={async () => { const res = await shareText(shareMsg()); if (res === 'copied') toast({ text: 'Mesaj kopyalandı; WhatsApp grubuna yapıştırabilirsin.' }); }}><LuShare2 size={16} /> WhatsApp'a paylaş</button>
          </div>
          {e.announced_at && <span className="muted small">Son duyuru: {fmtDate(e.announced_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
          {e.can_manage && !e.is_host && e.host_phone && (
            <a className="btn btn-ghost" href={waLink(e.host_phone, `Selamün aleyküm ${first(e.host)} kardeşim. ${longDate(e.date)} ev dersi sende; şu an ${total} kişi geliyor. Adresini uygulamaya eklersen kardeşler yol tarifini oradan alır. Allah razı olsun.`)} target="_blank" rel="noreferrer"><LuMessageCircle size={16} /> Ev sahibine yaz</a>
          )}
        </section>
      )}

      <Sheet open={sheet === 'place'} onClose={() => setSheet(null)} title="Adres ve konum"><PlaceForm e={e} done={done} /></Sheet>
      <Sheet open={sheet === 'program'} onClose={() => setSheet(null)} title="Akışı düzenle">
        <ProgramForm duty={e.duty_id} start={e.default_start || '20:30'} items={e.program} done={done} />
      </Sheet>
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
        <button className="btn btn-ghost sm" onClick={() => setEdit(true)}>Değiştir</button>
      </section>
    );
  }
  return (
    <section className="card stack">
      <h2 className="h2">Katılacak mısın?</h2>
      <div className="grid2">
        <button className={'choice' + (st === 'geliyor' ? ' on' : '')} aria-pressed={st === 'geliyor'} onClick={() => setSt('geliyor')}><LuCheck size={18} /> Geliyorum</button>
        <button className={'choice' + (st === 'gelmiyor' ? ' on no' : '')} aria-pressed={st === 'gelmiyor'} onClick={() => setSt('gelmiyor')}><LuX size={18} /> Gelemeyeceğim</button>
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
  const [lat, setLat] = useState<number | null>(init.lat ?? null);
  const [lng, setLng] = useState<number | null>(init.lng ?? null);
  const [busy, setBusy] = useState(false);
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
    try { await db.dutySetPlace(e.id, addr.trim() || null, det.trim() || null, lat, lng); toast({ text: 'Adres kaydedildi; kardeşler yol tarifini buradan alacak.' }); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      {!e.place && e.last_place && <div className="okbox small"><span>Geçen sefer girilen adres dolduruldu. Değiştiysen düzelt.</span></div>}
      <label className="lbl" htmlFor="paddr">Açık adres</label>
      <textarea id="paddr" className="inp" rows={3} maxLength={200} placeholder="Mahalle, sokak, bina no, ilçe/il" value={addr} onChange={(ev) => setAddr(ev.target.value)} />
      <label className="lbl" htmlFor="pdet">Kat, daire, zil</label>
      <input id="pdet" className="inp" maxLength={120} placeholder="Örnek: Kat 3, Daire 7 · zilde soyadı yazıyor" value={det} onChange={(ev) => setDet(ev.target.value)} />
      <span className="lbl">Haritada kesin konum</span>
      {lat != null ? (
        <div className="row-between"><span className="ok-t small"><LuLocateFixed size={14} /> Konum eklendi</span>
          <div className="row-gap"><a className="link" href={navLink({ lat, lng })} target="_blank" rel="noreferrer">Haritada gör</a><button className="link muted" onClick={() => { setLat(null); setLng(null); }}>Kaldır</button></div></div>
      ) : (
        <>
          <button className="btn btn-ghost" disabled={locating} onClick={locate}><LuLocateFixed size={16} /> {locating ? 'Konum alınıyor…' : 'Şu an evdeyim, konumumu ekle'}</button>
          <span className="muted small">Yazılı adres haritada bazen yanlış yere düşer; evdeyken konum eklersen yol tarifi kapıya kadar doğru olur.</span>
        </>
      )}
      <button className="btn btn-lg" disabled={busy || (!addr.trim() && lat == null)} onClick={save}>Kaydet</button>
    </div>
  );
}

export function ProgramForm({ duty, start, items, done }: { duty: string; start: string; items: Item[]; done: () => void }) {
  const toast = useToast();
  const [st, setSt] = useState<string>(start || '20:30');
  const [list, setList] = useState<Item[]>(items?.length ? items.map((x) => ({ t: x.t, m: Number(x.m) })) : [{ t: 'Ders', m: 40 }, { t: 'İkram', m: 20 }]);
  const [busy, setBusy] = useState(false);
  const set = (i: number, k: keyof Item, v: any) => setList(list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const ok = /^\d{1,2}:\d{2}$/.test(st) && list.length > 0 && list.every((x) => x.t.trim() && x.m >= 1 && x.m <= 300);
  const save = async () => {
    setBusy(true);
    try { await db.dutySetProgram(duty, { start: st, items: list.map((x) => ({ t: x.t.trim(), m: Math.round(x.m) })) }); toast({ text: 'Akış kaydedildi; bütün ev derslerinde görünür.' }); done(); }
    catch (err: any) { toast({ text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <label className="lbl" htmlFor="pst">Başlama saati</label>
      <input id="pst" type="time" className="inp" value={st} onChange={(ev) => setSt(ev.target.value)} />
      <span className="lbl">Adımlar</span>
      {list.map((x, i) => (
        <div key={i} className="prog-row">
          <b className="tl-t">{/^\d{1,2}:\d{2}$/.test(st) ? addMin(st, list.slice(0, i).reduce((a, y) => a + (Number(y.m) || 0), 0)) : ''}</b>
          <input className="inp" aria-label={`${i + 1}. adım`} maxLength={40} placeholder="Örnek: İkram" value={x.t} onChange={(ev) => set(i, 't', ev.target.value)} />
          <input className="inp min" aria-label={`${i + 1}. adım süresi (dakika)`} type="number" inputMode="numeric" min={1} max={300} value={x.m} onChange={(ev) => set(i, 'm', Number(ev.target.value))} />
          <span className="muted small">dk</span>
          <button className="icon-btn sm" aria-label="Adımı sil" disabled={list.length === 1} onClick={() => setList(list.filter((_, j) => j !== i))}><LuTrash2 size={16} /></button>
        </div>
      ))}
      {list.length < 12 && <button className="add-slot" onClick={() => setList([...list, { t: '', m: 15 }])}><LuPlus size={14} /> Adım ekle</button>}
      {ok && <div className="okbox small"><span>Bitiş: <b>{addMin(st, list.reduce((a, y) => a + (Number(y.m) || 0), 0))}</b></span></div>}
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
