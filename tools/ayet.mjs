// Risale metnindeki Arapça ibareleri Kur'an âyetleriyle eşler ve meal dosyalarını hazırlar.
// Kaynak: Kur'an metni ve Diyanet İşleri Başkanlığı meali, github.com/fawazahmed0/quran-api `editions/`
//   (ara-quransimple = Tanzil Projesi metni, tanzil.net, CC BY 3.0, değiştirilmeden; tur-diyanetisleri = Diyanet meali, izinle).
// Kullanım (tools/kulliyat.mjs'ten SONRA): node tools/ayet.mjs <editions klasörü>
//   → public/kulliyat/kuran/<sure>.json  [[âyet, Arapça, meal], ...]
//   → her bölüm dosyasına r: { "blok": [[sure, âyet], ...], "blok.k": ..., "nHâşiye.k": ... } eklenir
import fs from 'fs';
import path from 'path';

const ed = process.argv[2];
if (!ed || !fs.existsSync(ed)) { console.error('Kullanım: node tools/ayet.mjs <quran-api editions klasörü>'); process.exit(1); }
const ar = JSON.parse(fs.readFileSync(path.join(ed, 'ara-quransimple.min.json'), 'utf8')).quran;
// Bu baskıda her surenin 1. âyetinin başına besmele eklenmiş; Fâtiha dışında çıkarılır
for (const x of ar) if (x.chapter !== 1 && x.verse === 1) { const w = x.text.split(' '); if (w.length > 4 && /^بِسْمِ/.test(w[0])) x.text = w.slice(4).join(' '); }
const tr = JSON.parse(fs.readFileSync(path.join(ed, 'tur-diyanetisleri.min.json'), 'utf8')).quran;

// Arapça sadeleştirme: harekeler ve işaretler atılır, harf biçimleri birleştirilir
const norm = (s) => s.normalize('NFC')
  .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ࣓-ࣿ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/[ىی]/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '').replace(/ک/g, 'ك')
  .replace(/[^ء-ي\s]/g, ' ').replace(/\s+/g, ' ').trim();

// Kur'an: âyet listesi ve 3 kelimelik parça dizini
const ayahs = ar.map((x, i) => ({ s: x.chapter, a: x.verse, w: norm(x.text).split(' ').filter(Boolean), i }));
const shingle = new Map();
for (const y of ayahs) for (let p = 0; p + 2 < y.w.length; p++) {
  const k = y.w[p] + ' ' + y.w[p + 1] + ' ' + y.w[p + 2];
  let l = shingle.get(k); if (!l) shingle.set(k, (l = [])); if (l[l.length - 1] !== y.i) l.push(y.i);
}
const full = new Map(); for (const y of ayahs) { const k = y.w.join(' '); if (!full.has(k)) full.set(k, y.i); }

function match(text) {
  const w = norm(text).split(' ').filter(Boolean);
  if (w.length < 3) { const f = full.get(w.join(' ')); return f != null && w.length >= 2 ? [[ayahs[f].s, ayahs[f].a]] : null; }
  const exact = full.get(w.join(' ')); if (exact != null) return [[ayahs[exact].s, ayahs[exact].a]];
  const n = w.length - 2;
  const pos = new Map(); // âyet → eşleşen parça konumları
  for (let p = 0; p < n; p++) {
    const l = shingle.get(w[p] + ' ' + w[p + 1] + ' ' + w[p + 2]); if (!l || l.length > 40) continue;
    for (const i of l) { let s = pos.get(i); if (!s) pos.set(i, (s = new Set())); s.add(p); }
  }
  const left = new Set(Array.from({ length: n }, (_, i) => i)), picked = [];
  while (picked.length < 8) {
    let best = -1, bs = 0, bcv = 0;
    for (const [i, s] of pos) {
      let c = 0; for (const p of s) if (left.has(p)) c++;
      const cv = c / Math.max(1, ayahs[i].w.length - 2); // âyetin ne kadarı alıntıda: tam geçen âyet öne çıkar
      if (c > bs || (c === bs && c > 0 && cv > bcv)) { best = i; bs = c; bcv = cv; }
    }
    const need = picked.length ? 2 : (n === 1 ? 1 : 2);
    if (best < 0 || bs < need) break;
    if (n === 1 && (shingle.get(w.join(' ')) || []).length > 1) break; // 3 kelimelik ve birden çok yerde geçen: belirsiz
    for (const p of pos.get(best)) left.delete(p);
    picked.push(best); pos.delete(best);
  }
  if (!picked.length || (n - left.size) / n < 0.6) return null;
  return picked.sort((x, y) => x - y).map((i) => [ayahs[i].s, ayahs[i].a]);
}

// Meal dosyaları (sure sure)
const kdir = 'public/kulliyat/kuran';
fs.mkdirSync(kdir, { recursive: true });
const bySura = new Map();
ar.forEach((x, i) => { let l = bySura.get(x.chapter); if (!l) bySura.set(x.chapter, (l = [])); l.push([x.verse, x.text, tr[i].text]); });
for (const [s, l] of bySura) fs.writeFileSync(path.join(kdir, `${s}.json`), JSON.stringify(l));
fs.writeFileSync(path.join(kdir, 'KAYNAK.txt'), "Kur'an metni: Tanzil Projesi (tanzil.net), Creative Commons Attribution 3.0, değiştirilmeden.\nMeal: Diyanet İşleri Başkanlığı meali (izinle).\n");

// Bölümlere âyet bağlantıları
const idx = JSON.parse(fs.readFileSync('public/kulliyat/index.json', 'utf8'));
let segs = 0, hit = 0; const sample = [];
for (const b of idx.books) for (const s of b.sections) {
  const f = `public/kulliyat/${b.n}/${s.n}.json`, sec = JSON.parse(fs.readFileSync(f, 'utf8'));
  const r = {};
  const inl = (key, t) => { let k = 0; for (const m of t.matchAll(/⁅([^⁆]*)⁆/g)) { segs++; const x = match(m[1]); if (x) { r[`${key}.${k}`] = x; hit++; if (sample.length < 12 && Math.random() < 0.01) sample.push([m[1], x]); } k++; } };
  sec.b.forEach(([kind, t], i) => {
    if (kind === 'ar') { segs++; const x = match(t); if (x) { r[String(i)] = x; hit++; } }
    else inl(String(i), t);
  });
  sec.n.forEach(([, t], i) => inl('n' + i, t));
  if (Object.keys(r).length) sec.r = r; else delete sec.r;
  fs.writeFileSync(f, JSON.stringify(sec));
}
console.log(`Arapça ibare: ${segs}, âyetle eşlenen: ${hit} (%${Math.round((hit / segs) * 100)})`);
for (const [t, x] of sample) console.log(' ', x.map((y) => y.join(':')).join(' '), '←', t.slice(0, 70));
