// Nur Bahçesi (/bahce): kişinin hayat ağacı, bahçesi (kırk günlük ağaçlar, biten kitaplar) ve vakfın isimsiz bahçesi.
// Veri: bahce() RPC (supabase/asama11_bahce.sql). Ağaç çizimi src/agac.tsx.
import { useState } from 'react';
import { fmtNum, fmtDate, store } from './lib';
import { Header, Seg, Loading, Star, Orn, back, useLook } from './ui';
import { useBahce, bahceNow } from './core';
import { HayatAgaci, Simge, stageOf, lowerTr, STAGE_NAMES, STAGE_DAYS } from './agac';

type Tab = 'ben' | 'vakif';

export function Bahce() {
  const { d } = useBahce();
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('nt_bahce_tab') as Tab) || 'ben');
  const pick = (t: Tab) => { setTab(t); sessionStorage.setItem('nt_bahce_tab', t); };
  return (
    <div className="page">
      <Header title="Nur Bahçesi" sub="Okudukça yeşerir" onBack={() => back('/')} />
      <Seg label="Bahçe" items={[['ben', 'Bahçem'], ['vakif', 'Vakfın bahçesi']]} value={tab} set={pick} />
      {!d ? <Loading /> : tab === 'ben' ? <Bahcem d={d} /> : <VakifBahcesi d={d} />}
    </div>
  );
}

function Bahcem({ d }: { d: any }) {
  const tone = useLook().dark ? 'dark' : 'light';
  const sum = store.get('nt_cache_sum');
  const today = Math.max(d.today_pages || 0, sum?.today_pages || 0);
  const week = Math.max(d.week_pages || 0, sum?.week ? (sum.week as number[]).reduce((a, b) => a + b, 0) : 0);
  const n = bahceNow(d, today, d.target, week), s = n.st.stage, inC = n.st.inCycle;
  const cycles: string[] = [...(d.cycles || [])];
  if (n.met && s === 7 && n.grew) cycles.push(sum?.today || '');
  const books: { name: string; done_on: string }[] = d.books || [];
  const grow = d.growing as { name: string; frac: number } | null;
  const left = Math.max(0, d.target - today);
  return (
    <>
      <section className="bh-hero" aria-label={`Ağacın: ${STAGE_NAMES[s - 1]}, ${inC} / 40 gün`}>
        <span className="bh-k">{n.st.cycles > 0 ? `${n.st.cycles + 1}. hayat ağacın` : 'Hayat ağacın'}</span>
        <HayatAgaci stage={s} fruit={n.fruit} flowers={n.flowers} size={230} tone={tone} />
        <h2 className="bh-name">{STAGE_NAMES[s - 1]}</h2>
        <p className="bh-sub">{s === 7 ? 'Kırk gün tamam. Maşallah.' : `${inC} / 40 gün · ${lowerTr(STAGE_NAMES[s])} olmasına ${n.st.next} gün`}</p>
        <ol className="bh-steps" aria-label="Basamaklar">
          {STAGE_NAMES.map((nm, i) => (
            <li key={nm} className={i + 1 < s ? 'done' : i + 1 === s ? 'now' : ''} title={nm}>
              <Star size={i + 1 === s ? 22 : 16} fill={i + 1 <= s ? 'var(--gold)' : 'transparent'} stroke="var(--gold)" sw={i + 1 <= s ? 0 : 9} />
              <span>{STAGE_DAYS[i] === 0 ? '1' : i === 6 ? '40' : STAGE_DAYS[i]}</span>
            </li>
          ))}
        </ol>
        <p className="bh-today">{n.met ? (n.grew ? 'Bugün büyüdü. Elhamdülillah.' : 'Bugünkü adımın atıldı; ağacın yarını bekliyor.') : `Bugün ${left} sayfa daha okursan ağacın bir gün büyür.`}</p>
      </section>

      <section className="card bh-legend" aria-label="Ağacın dili">
        <div><Simge k="nar" /><span><b>Nar</b>Haftalık hedefini tuttuğun hafta dallarda nar olur.{n.fruit ? ' Bu hafta var.' : ''}</span></div>
        <div><Simge k="hatayi" /><span><b>Dipteki çiçekler</b>Hatimde okuduğun cüzler ({fmtNum(d.cuz_done || 0)}).</span></div>
        <div><Star size={22} /><span><b>Solmaz</b>Okuyamadığın gün ağaç kurumaz, sadece bekler. Kaldığın yerden devam edersin.</span></div>
      </section>

      <h2 className="h2">Bahçen</h2>
      {cycles.length === 0 && books.length === 0 && !grow && (
        <p className="muted bh-empty">Kırk hedef günün tamamlanınca hayat ağacın buraya dikilir ve yeni bir filiz başlar. Bir kitabı bitirdiğinde o kitabın ağacı da burada yeşerir.</p>
      )}
      {(cycles.length > 0 || books.length > 0 || grow) && (
        <div className="bh-garden">
          {cycles.map((c, i) => (
            <figure key={'c' + i}><HayatAgaci stage={7} fruit size={78} label={`${i + 1}. hayat ağacı`} tone={tone} /><figcaption><b>{i + 1}. kırk gün</b>{c ? fmtDate(c, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Bugün'}</figcaption></figure>
          ))}
          {books.map((b) => (
            <figure key={'b' + b.name}><HayatAgaci stage={6} flowers={1} size={78} label={b.name} tone={tone} /><figcaption><b>{b.name}</b>{b.done_on ? fmtDate(b.done_on, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Bitti'}</figcaption></figure>
          ))}
          {grow && (
            <figure className="growing"><HayatAgaci stage={Math.max(1, Math.min(6, 1 + Math.floor(grow.frac * 6)))} size={78} label={grow.name} tone={tone} /><figcaption><b>{grow.name}</b>%{Math.round(grow.frac * 100)} · yeşeriyor</figcaption></figure>
          )}
        </div>
      )}
      <p className="muted small bh-note">Kitap ağacı, kitabın fihristteki bütün bölümlerini okuduğunda dikilir.</p>
    </>
  );
}

function VakifBahcesi({ d }: { d: any }) {
  const v = d.vakif || { trees: [], month_pages: 0, cuz_done: 0 };
  const trees: [number, boolean, number][] = v.trees || [];
  const fruits = trees.filter((t) => t[1]).length;
  return (
    <>
      <section className="bh-vakif" aria-label="Vakfın bahçesi">
        <p className="bh-vk-t">Herkesin okumasıyla beraber büyür. İsim yok, sıra yok; ağaçların yeri her gün değişir.</p>
        <div className="bh-forest">
          {trees.map(([g, fr, cz], i) => <HayatAgaci key={i} stage={stageOf(g).stage} fruit={fr} flowers={cz} tone="dark" size={46} label="Bir kardeşin ağacı" />)}
        </div>
        <div className="bh-stats">
          <div><b>{fmtNum(v.month_pages)}</b><span>bu ay sayfa</span></div>
          <div><b>{fmtNum(fruits)}</b><span>bu hafta nar</span></div>
          <div><b>{fmtNum(v.cuz_done)}</b><span>hatim cüzü</span></div>
        </div>
      </section>
      <section className="quote">
        <Orn label="Beraber yürüyoruz" />
        <p>“Allah katında amellerin en sevimlisi, az da olsa devamlı olanıdır.”</p>
        <small>Hadis-i şerif · Buhârî, Rikâk 18</small>
      </section>
    </>
  );
}
