import { useMemo, useState } from 'react';
import { LuChevronRight, LuShare2, LuMessageCircle, LuSearch, LuMegaphone, LuUsers, LuUserPlus, LuBookOpen, LuPlus, LuTrash2, LuRefreshCw, LuCheck, LuX, LuHandHeart, LuShuffle, LuSettings, LuHouse, LuCalendarDays, LuGraduationCap, LuTent, LuVote, LuChartColumn, LuLightbulb, LuPhone, LuBookOpenCheck } from 'react-icons/lu';
import { useSummary } from './pages-talebe';
import { SetupChecklist, ModeBtn, ModeHint } from './pages-kolay';
import { MesajBtn } from './core';
import { db, fmtNum, fmtDate, relDay, waLink, shareText, CITIES, telGoster } from './lib';
import { useApp } from './ctx';
import { Header, Progress, Empty, Stepper, Seg, useAsync, Loading, useToast, go, Sheet, LookBtn } from './ui';

const tone = (p: number) => (p >= 100 ? 'var(--green)' : p >= 60 ? 'var(--gold)' : 'var(--red)');
const inviteText = (mem: any) => `Selamün aleyküm. Nur Takip'te ${mem.vakif_name} vakfımıza katılmak için: ${location.origin}${location.pathname}?kod=${mem.invite_code} · Davet kodu: ${mem.invite_code}`;
const halText = (name: string) => `Selamün aleyküm ${name.split(' ')[0]} kardeşim, nasılsın? Seni özledik; dua ediyoruz. Okumalarında kolaylık dileriz.`;

export function Panel() {
  const { mem, isBaskan, bump } = useApp();
  const q = useAsync(() => db.overview(null), [bump]);
  const feed = useAsync(() => db.programFeed(1).catch(() => null), [bump]);
  const oneri = useAsync(() => (isBaskan ? db.oneriSayac().catch(() => 0) : Promise.resolve(0)), [bump, isBaskan]);
  const { sum } = useSummary();
  const toast = useToast();
  const o = q.data;
  if (!o) return <Loading error={q.error} retry={q.reload} />;
  const idle = o.members.filter((m: any) => m.idle);
  const dutyPending = sum?.duty_pending || 0;
  const waiting = (isBaskan ? o.pending : 0) + dutyPending;
  const todays = (feed.data?.items || []).filter((i: any) => i.date === feed.data.today && i.kind === 'ders' && !i.cancelled);
  const groups = [...o.groups].sort((a: any, b: any) => (a.name ? (b.name ? a.name.localeCompare(b.name, 'tr') : -1) : 1));
  return (
    <div className="page">
      <header className="hello">
        <div><span className="muted">{mem.vakif_name}</span><h1>{isBaskan ? 'Vakıf paneli' : 'Grup paneli'}</h1></div>
        <div className="row-gap hello-r">
          <ModeBtn />
          <MesajBtn />
          {isBaskan && <button className="icon-btn" aria-label="Vakıf ayarları" onClick={() => go('/y/ayarlar')}><LuSettings size={18} /></button>}
          <LookBtn />
        </div>
      </header>

      <ModeHint />
      {waiting > 0 && (
        <button className="band gold" onClick={() => go(isBaskan && o.pending ? '/y/onaylar' : '/vazife')}>
          <span>Kararını bekleyenler<small className="band-sub">{[isBaskan && o.pending ? `${o.pending} katılım ve hedef` : '', dutyPending ? `${dutyPending} vazife değişimi` : ''].filter(Boolean).join(' · ')}</small></span>
          <b className="count">{waiting}</b><LuChevronRight size={16} />
        </button>
      )}

      {todays.map((it: any, i: number) => (
        <button key={i} className="band" onClick={() => go(it.href)}><LuHouse size={16} /><span>Bugün {it.time} · <b>{it.title}</b>{it.sub ? ` · ${it.sub}` : ''}</span><LuChevronRight size={16} /></button>
      ))}

      {isBaskan && (oneri.data || 0) > 0 && (
        <button className="band" onClick={() => go('/y/oneriler')}><LuLightbulb size={16} /><span>Kardeşlerden {oneri.data} yeni öneri var</span><b className="count">{oneri.data}</b><LuChevronRight size={16} /></button>
      )}

      {isBaskan && <SetupChecklist />}

      <section className="hero col">
        <div className="row-between"><span>Bu hafta hedef tutturma</span><span className="small">geçen hafta %{o.last_pct}</span></div>
        <b className="hero-num">%{o.pct}</b>
        <div className="grid2 tight">
          <div><b>{o.on_track} / {o.count}</b><span>hedefinde gidiyor</span></div>
          <div><b>{o.entered} / {o.count}</b><span>bu hafta okuma girdi</span></div>
        </div>
        <span className="small">Bu hafta {fmtNum(o.pages)} sayfa okundu · süren hafta, bugüne kadarki hedefe göre hesaplanır.</span>
        {o.takipsiz > 0 && <span className="small">Okuma takibindeki {o.count} kardeş sayıldı; {o.takipsiz} kardeş takip dışında.</span>}
      </section>

      <button className="card row-card" onClick={() => go('/y/rapor')}>
        <span className="row-ic"><LuChartColumn size={18} /></span>
        <span className="row-t"><b>Okuma raporu</b><span className="muted small">Kim ne kadar, hangi gün tam, kısmi ya da hiç okumadı</span></span>
        <LuChevronRight size={18} />
      </button>

      {groups.length > 0 && (
        <section className="card stack">
          <div className="row-between"><h2 className="h2">Gruplara göre</h2>{isBaskan && <button className="link" onClick={() => go('/y/gruplar')}>Grupları yönet</button>}</div>
          {groups.map((g: any) => (
            <div key={g.id || 'none'} className="stack-s">
              <div className="row-between"><b>{g.name || 'Grubu olmayanlar'}</b><span className="muted small">%{g.pct}</span></div>
              <Progress pct={g.pct} tone={tone(g.pct)} />
              <span className="muted small">{g.members} talebe · bu hafta {fmtNum(g.pages)} sayfa</span>
            </div>
          ))}
        </section>
      )}

      <section className="card stack">
        <div><h2 className="h2">Hâl-hatır sorulacaklar</h2><span className="muted small">7 günden uzun süredir okuma girmeyenler</span></div>
        {idle.length === 0 ? <p className="muted">Herkes yolunda, elhamdülillah.</p> : idle.map((m: any) => (
          <div key={m.id} className="row-between">
            <button className="link-row" onClick={() => go(`/y/talebe/${m.id}`)}><b>{m.name}</b><span className="muted small">{m.last_read ? `son okuma ${relDay(m.last_read)}` : 'henüz okuma girmedi'}{m.group ? ' · ' + m.group : ''}</span></button>
            {m.phone ? <a className="btn btn-ghost sm" href={waLink(m.phone, halText(m.name))} target="_blank" rel="noreferrer"><LuMessageCircle size={15} /> Hâl-hatır sor</a> : <HalButton id={m.id} name={m.name} />}
          </div>
        ))}
      </section>

      {isBaskan && (
        <section className="card row-between">
          <div><span className="muted small">Davet kodu</span><b className="code">{mem.invite_code}</b></div>
          <button className="btn" onClick={async () => { const r = await shareText(inviteText(mem)); if (r === 'copied') toast({ text: 'Davet metni kopyalandı' }); }}><LuShare2 size={15} /> Davet et</button>
        </section>
      )}
    </div>
  );
}

function HalButton({ id, name }: { id: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <button className="btn btn-ghost sm" disabled={busy} onClick={async () => {
      setBusy(true);
      try { const d = await db.memberDetail(id); if (!d.phone) toast({ text: 'Telefonu kayıtlı değil' }); else window.open(waLink(d.phone, halText(name)), '_blank'); } catch (e: any) { toast({ text: e.message }); }
      setBusy(false);
    }}><LuMessageCircle size={15} /> Hâl-hatır</button>
  );
}

export function Members() {
  const { mem, isBaskan, bump } = useApp();
  const [group, setGroup] = useState<string>('');
  const [qtext, setQ] = useState('');
  const q = useAsync(() => db.uyeListesi(), [bump]);
  const groups = useAsync(() => db.groups(), [bump]);
  const toast = useToast();
  const all: any[] = q.data || [];
  const list = useMemo(() => all
    .filter((m: any) => !group || (group === '-' ? !m.group_id : m.group_id === group))
    .filter((m: any) => m.name.toLocaleLowerCase('tr').includes(qtext.toLocaleLowerCase('tr')))
    .sort((a: any, b: any) => a.name.localeCompare(b.name, 'tr')), [all, group, qtext]);
  const grupsuz = all.filter((m: any) => !m.group_id).length;
  return (
    <div className="page">
      <Header title="Talebeler" sub={q.data ? `${all.length} kardeş` : ''}
        right={isBaskan ? <button className="btn sm" onClick={async () => { const r = await shareText(inviteText(mem)); if (r === 'copied') toast({ text: 'Davet metni kopyalandı' }); }}><LuUserPlus size={15} /> Davet et</button> : undefined} />
      <button className="band" onClick={() => go('/y/rapor')}><LuChartColumn size={16} /><span>Kim ne kadar okudu? Okuma raporu</span><LuChevronRight size={16} /></button>
      <div className="search"><LuSearch size={16} /><input aria-label="Ara" placeholder="İsimle ara" value={qtext} onChange={(e) => setQ(e.target.value)} /></div>
      {(groups.data || []).length > 0 && (
        <div className="chips scroll">
          <button className={'chip' + (!group ? ' on' : '')} onClick={() => setGroup('')}>Tümü</button>
          {groups.data!.map((g: any) => <button key={g.id} className={'chip' + (group === g.id ? ' on' : '')} onClick={() => setGroup(g.id)}>{g.name}</button>)}
          {isBaskan && grupsuz > 0 && <button className={'chip' + (group === '-' ? ' on' : '')} onClick={() => setGroup('-')}>Grubu yok ({grupsuz})</button>}
        </div>
      )}
      {!q.data ? <Loading error={q.error} retry={q.reload} /> : list.length === 0 ? (
        <Empty title={all.length ? 'Bu aramada kimse yok' : 'Henüz talebe yok'} text={all.length ? '' : 'Davet kodunu paylaş; katılım istekleri Onaylar ekranına düşer.'} />
      ) : (
        <div className="list">
          {list.map((m: any) => (
            <button key={m.id} className="card member" onClick={() => go(`/y/talebe/${m.id}`)}>
              <span className="row-t">
                <b>{m.name}</b>
                <span className="muted small">{m.group || 'Grubu yok'}{m.is_minor ? ' · 18 yaş altı' : ''}{m.okuma === false ? ' · okuma takibi yok' : ''}</span>
                <Gorevler m={m} />
              </span>
              <LuChevronRight size={18} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Gorevler({ m }: { m: any }) {
  const g: string[] = [];
  if (m.role === 'baskan') g.push('Grup yöneticisi');
  if (m.rehber) g.push('Rehber · ' + m.rehber);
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
  const m = d.data;
  if (!m) return <Loading error={d.error} retry={d.reload} />;
  const target = t ?? m.daily_target;
  const targetReq = (pend.data || []).find((r: any) => r.type === 'target' && r.user_id === id);
  const run = async (f: () => Promise<any>, ok: string) => { try { await f(); toast({ text: ok }); refresh(); } catch (e: any) { toast({ text: e.message }); } };
  return (
    <div className="page">
      <Header title={m.name} sub={`${m.group || 'Grubu yok'}${m.is_minor ? ' · 18 yaş altı' : ''}`} onBack={() => go('/y/talebeler')} />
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
        <GorevYetki id={id} />
        {id !== uid && <button className="btn btn-danger" onClick={() => confirm(`${m.name} vakıftan çıkarılsın mı? Okuma kayıtları silinmez.`) && run(async () => { await db.removeMember(id); go('/y/talebeler'); }, 'Vakıftan çıkarıldı')}>Vakıftan çıkar</button>}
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
  const [g, setG] = useState('');
  const [t, setT] = useState(10);
  const [parentOk, setParentOk] = useState(false);
  const [busy, setBusy] = useState(false);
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
      <span className="lbl">Günlük hedef</span>
      <Stepper value={t} set={setT} unit="sayfa" />
      {groups.length > 0 && (
        <select className="inp" aria-label="Grup" value={g} onChange={(e) => setG(e.target.value)}>
          <option value="">Grup seçme (grupsuz katılır)</option>{groups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      <div className="row-gap">
        <button className="btn" disabled={busy || (r.is_minor && !parentOk)} onClick={() => go2(true)}><LuCheck size={15} /> Onayla</button>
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
  const toast = useToast();
  const [sec, setSec] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!people.data || !cur.data) return <Loading error={people.error || cur.error} />;
  const ilk: string[] = (cur.data as any[]).map((x) => x.id);
  const secili = sec ?? ilk;
  const uyeler = (people.data.members || []).slice().sort((a: any, b: any) => a.name.localeCompare(b.name, 'tr'));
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
              <option value="">Rehber yok</option>{members.map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}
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
                  {edit.id && inGroup(edit.id).length > 0 && <optgroup label="Bu gruptan">{inGroup(edit.id).map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>}
                  <optgroup label={edit.id ? 'Diğer kardeşler' : 'Kardeşler'}>{members.filter((m: any) => !edit.id || m.group_id !== edit.id).map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>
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
