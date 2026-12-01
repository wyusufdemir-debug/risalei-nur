// Öneri kutusu: herkes öneri, sorun ya da teşekkür yazar; grup yöneticisi okur, durum seçer, cevaplar (cevap bildirim olarak gider).
import { useState } from 'react';
import { LuLightbulb, LuBug, LuHeart, LuSend, LuChevronRight, LuCornerDownRight } from 'react-icons/lu';
import { db, fmtDate } from './lib';
import { useApp } from './ctx';
import { Header, Sheet, Seg, useAsync, Loading, Empty, useToast, back, go } from './ui';

type Tur = 'oneri' | 'sorun' | 'tesekkur';
const TUR: Record<Tur, { ad: string; I: any; ipucu: string }> = {
  oneri: { ad: 'Öneri', I: LuLightbulb, ipucu: 'Ne olsa daha faydalı olurdu? Örnek: Ders sayfasında kitabın kaldığımız sayfası da yazsın.' },
  sorun: { ad: 'Sorun', I: LuBug, ipucu: 'Ne oldu? Hangi ekranda, ne yaparken? Örnek: Okuma ekle deyince sayfa açılmıyor.' },
  tesekkur: { ad: 'Teşekkür', I: LuHeart, ipucu: 'Hoşuna giden ne oldu? Kısa bir cümle bile yeter.' },
};
const DURUM: Record<string, string> = { yeni: 'Yeni', okundu: 'Okundu', planlandi: 'Planlandı', yapildi: 'Yapıldı', olmayacak: 'Şimdilik yok' };
const ALANLAR = ['Genel', 'Ana sayfa ve okuma kaydı', 'Kütüphane ve okuma ekranı', 'Program ve dersler', 'Ev dersi', 'Vazifeler', 'Hatim', 'Etkinlik ve anket', 'Sohbet ve mesajlar', 'Namaz vakitleri', 'Nur Bahçesi', 'Görünüm ve yazı'];
const zaman = (iso: string) => fmtDate(iso.slice(0, 10), { day: 'numeric', month: 'short' });

function TurPill({ t }: { t: Tur }) { const { ad, I } = TUR[t] || TUR.oneri; return <span className={'pill on-' + t}><I size={12} /> {ad}</span>; }
function DurumPill({ d }: { d: string }) { return <span className={'pill dr-' + d}>{DURUM[d] || d}</span>; }

export function Oneri() {
  const { bump, isBaskan } = useApp();
  const q = useAsync(() => db.oneriListem(), [bump]);
  const toast = useToast();
  const [tur, setTur] = useState<Tur>('oneri');
  const [alan, setAlan] = useState('Genel');
  const [metin, setMetin] = useState('');
  const [isimsiz, setIsimsiz] = useState(false);
  const [busy, setBusy] = useState(false);
  const gonder = async () => {
    setBusy(true);
    try {
      await db.oneriGonder(tur, alan === 'Genel' ? null : alan, metin.trim(), isimsiz);
      toast({ text: tur === 'tesekkur' ? 'Teşekkürün iletildi; Allah razı olsun.' : 'İletildi. Her öneri bu hizmetin bereketine bir katkıdır; Allah razı olsun.', ms: 5000 });
      setMetin(''); setIsimsiz(false); q.reload();
    } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  const list: any[] = q.data || [];
  return (
    <div className="page">
      <Header title="Öneri ve görüş" sub="Uygulamayı birlikte güzelleştirelim" onBack={() => back('/profil')}
        right={isBaskan ? <button className="btn sm btn-ghost" onClick={() => go('/y/oneriler')}>Gelenler</button> : undefined} />
      <section className="card stack">
        <div className="tur-sec" role="group" aria-label="Ne yazmak istiyorsun?">
          {(Object.keys(TUR) as Tur[]).map((k) => { const { ad, I } = TUR[k]; return (
            <button key={k} className={'choice' + (tur === k ? ' on' : '')} aria-pressed={tur === k} onClick={() => setTur(k)}><I size={16} /> {ad}</button>
          ); })}
        </div>
        <label className="lbl" htmlFor="oalan">Hangi bölümle ilgili?</label>
        <select id="oalan" className="inp" value={alan} onChange={(e) => setAlan(e.target.value)}>{ALANLAR.map((a) => <option key={a}>{a}</option>)}</select>
        <label className="lbl" htmlFor="ometin">{tur === 'sorun' ? 'Sorunu anlat' : tur === 'tesekkur' ? 'Teşekkürün' : 'Önerin'}</label>
        <textarea id="ometin" className="inp" rows={5} maxLength={1500} placeholder={TUR[tur].ipucu} value={metin} onChange={(e) => setMetin(e.target.value)} />
        <div className="row-between">
          <label className="check"><input type="checkbox" checked={isimsiz} onChange={(e) => setIsimsiz(e.target.checked)} /> Adım görünmesin</label>
          <span className="muted small">{metin.length}/1500</span>
        </div>
        <button className="btn btn-lg" disabled={busy || metin.trim().length < 5} onClick={gonder}><LuSend size={16} /> Gönder</button>
        <span className="muted small">Grup yöneticisine iletilir; cevap verilince sana bildirim gelir.</span>
      </section>

      <h2 className="h2">Gönderdiklerin</h2>
      {!q.data ? <Loading error={q.error} /> : list.length === 0 ? (
        <p className="muted small">Henüz bir şey göndermedin. Aklına gelen en küçük şey bile değerli.</p>
      ) : (
        <div className="list">{list.map((x) => (
          <article key={x.id} className="card stack-s oneri-k">
            <div className="row-between"><span className="row-gap"><TurPill t={x.tur} />{x.alan && <span className="muted small">{x.alan}</span>}</span><DurumPill d={x.durum} /></div>
            <p className="oneri-m">{x.metin}</p>
            <span className="muted small">{zaman(x.at)}{x.isimsiz ? ' · adın gösterilmedi' : ''}</span>
            {x.cevap && <div className="oneri-c"><LuCornerDownRight size={14} /><span><b>Grup yöneticisi:</b> {x.cevap}</span></div>}
          </article>
        ))}</div>
      )}
    </div>
  );
}

export function OneriYonetim() {
  const { bump, refresh } = useApp();
  const q = useAsync(() => db.oneriYonetim(), [bump]);
  const [f, setF] = useState<'yeni' | 'hepsi'>('yeni');
  const [sec, setSec] = useState<any>(null);
  const o = q.data;
  if (!o) return <Loading error={q.error} retry={q.reload} />;
  const list: any[] = f === 'yeni' ? o.list.filter((x: any) => x.durum === 'yeni') : o.list;
  const ac = (x: any) => {
    setSec(x);
    if (x.durum === 'yeni') db.oneriCevapla(x.id, 'okundu', x.cevap || null).then(() => { q.reload(); refresh(); }).catch(() => {});
  };
  return (
    <div className="page">
      <Header title="Öneriler" sub="Kardeşlerden gelenler" onBack={() => back('/y')} right={<button className="btn sm btn-ghost" onClick={() => go('/oneri')}>Sen de yaz</button>} />
      <Seg label="Göster" items={[['yeni', `Yeni (${o.yeni})`], ['hepsi', `Hepsi (${o.list.length})`]]} value={f} set={setF} />
      {list.length === 0 ? (
        <Empty title={f === 'yeni' ? 'Yeni öneri yok' : 'Henüz öneri yok'} text="Kardeşler Profil › Öneri ve görüş'ten yazar; gelince sana bildirim düşer." />
      ) : (
        <div className="list">{list.map((x: any) => (
          <button key={x.id} className={'card stack-s oneri-k tikla' + (x.durum === 'yeni' ? ' yeni' : '')} onClick={() => ac(x)}>
            <span className="row-between"><span className="row-gap"><TurPill t={x.tur} />{x.alan && <span className="muted small">{x.alan}</span>}</span><DurumPill d={x.durum} /></span>
            <span className="oneri-m clamp">{x.metin}</span>
            <span className="row-between"><span className="muted small">{x.kim || (x.silinmis ? 'Hesabı silinmiş kardeş' : 'İsimsiz')} · {zaman(x.at)}</span>{x.cevap ? <span className="ok-t small">Cevaplandı</span> : <LuChevronRight size={16} />}</span>
          </button>
        ))}</div>
      )}
      <div className="infobox"><span>Uygulamanın kendisiyle ilgili önerileri bir sonraki geliştirmede Claude'a “önerilere bak” diyerek değerlendirtebilirsin.</span></div>
      <Sheet open={!!sec} onClose={() => setSec(null)} title={sec ? TUR[sec.tur as Tur]?.ad || 'Öneri' : ''}>
        {sec && <Cevap x={sec} done={() => { setSec(null); q.reload(); refresh(); }} />}
      </Sheet>
    </div>
  );
}

function Cevap({ x, done }: { x: any; done: () => void }) {
  const toast = useToast();
  const [durum, setDurum] = useState<string>(x.durum === 'yeni' ? 'okundu' : x.durum);
  const [cevap, setCevap] = useState<string>(x.cevap || '');
  const [busy, setBusy] = useState(false);
  const kaydet = async () => {
    setBusy(true);
    try {
      await db.oneriCevapla(x.id, durum, cevap.trim() || null);
      const bildirildi = !x.mine && !x.silinmis && ((cevap.trim() || null) !== (x.cevap || null) || (durum !== x.durum && durum !== 'okundu'));
      toast({ text: bildirildi ? 'Kaydedildi; kardeşimize bildirim gitti.' : 'Kaydedildi.' }); done();
    } catch (e: any) { toast({ text: e.message }); }
    setBusy(false);
  };
  return (
    <div className="stack">
      <span className="row-gap"><TurPill t={x.tur} />{x.alan && <span className="muted small">{x.alan}</span>}</span>
      <p className="oneri-m">{x.metin}</p>
      <span className="muted small">{x.kim || (x.silinmis ? 'Hesabı silinmiş kardeş' : 'İsimsiz')} · {fmtDate(x.at.slice(0, 10), { day: 'numeric', month: 'long', weekday: 'long' })}</span>
      <span className="lbl">Durum</span>
      <div className="chips">{['okundu', 'planlandi', 'yapildi', 'olmayacak'].map((d) => (
        <button key={d} className={'chip' + (durum === d ? ' on' : '')} aria-pressed={durum === d} onClick={() => setDurum(d)}>{DURUM[d]}</button>
      ))}</div>
      <label className="lbl" htmlFor="ocev">Cevabın (isteğe bağlı)</label>
      <textarea id="ocev" className="inp" rows={3} maxLength={600} placeholder={x.tur === 'tesekkur' ? 'Örnek: Allah sizden de razı olsun.' : 'Örnek: Güzel fikir, önümüzdeki hafta ekliyoruz inşallah.'} value={cevap} onChange={(e) => setCevap(e.target.value)} />
      <button className="btn btn-lg" disabled={busy} onClick={kaydet}>Kaydet{!x.mine && !x.silinmis ? ' ve bildir' : ''}</button>
      {x.kim === null && !x.silinmis && <span className="muted small">Kardeş adını gizlemiş; cevabın yine de ona bildirim olarak ulaşır.</span>}
    </div>
  );
}
