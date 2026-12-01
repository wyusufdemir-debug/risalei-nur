// Taslak lügati (tools/lugat-taslak.tsv) okuma ekranının kullandığı public/kulliyat/lugat.json'a çevirir.
// Kullanım: node tools/lugat.mjs   (kulliyat.mjs'ten sonra; korpusu tarayıp yanlış eşleşmeleri dışarıda bırakır)
// İsteğe bağlı 1. argüman: sık kullanılan güncel Türkçe kelimeler listesi (her satırda "kelime sayı"), dışlama için.
import fs from 'fs';

// Uygulamadaki (src/lugat.ts) ile aynı olmalı
const foldCh = (c) => { const l = c.toLocaleLowerCase('tr'); const d = l.normalize('NFD')[0] || c; return d === 'ı' ? 'i' : d; };
const fold = (s) => { let o = ''; for (const c of s) o += foldCh(c); return o; };
const SUF = /^(?:l[ae]r)?(?:[iu]?m[iu]z|[iu]?n[iu]z|[iu]?m|[iu]?n|s?[iu])?(?:y?[iu]|y?[ae]|n?[iu]n|n?d[ae]n?|n?t[ae]n?|n?[ae]|[iu]?yl[ae]|y?l[ae]|c[ae]|c[iu]|l[iu]k?|s[iu]z|[ae]n[ae]|y[ae]t|[iu]yy?e)?(?:d[iu]r|t[iu]r)?(?:k[iu])?$/;
function lookup(dict, ex, w, xp = XP) {
  const f = fold(w);
  if (dict[f]) return f;
  if (ex.has(f) || xp.some((p) => f.startsWith(p))) return null;
  for (let n = f.length - 1; n >= 3; n--) { const st = f.slice(0, n); if (dict[st] && SUF.test(f.slice(n))) return st; }
  return null;
}

const dict = {}, drop = [];
for (const line of fs.readFileSync('tools/lugat-taslak.tsv', 'utf8').split('\n')) {
  const [w, m] = line.split('\t').map((x) => (x || '').trim());
  if (!w || !m || /[\s-]/.test(w)) { if (w) drop.push(w); continue; }
  const k = fold(w);
  const mm = fold(m.split(/[,;]/)[0]).replace(/b$/, 'p').replace(/d$/, 't');
  if (mm === k.replace(/b$/, 'p').replace(/d$/, 't')) { drop.push(w); continue; } // anlamı kendisi olanlar (insan → insan)
  if (!dict[k]) dict[k] = [w, m];
}

// Korpusta ek atılarak eşleşen ama aslında güncel başka bir kelime olanları dışla (arzu ≠ arz+u)
const modern = new Map();
if (process.argv[2] && fs.existsSync(process.argv[2])) fs.readFileSync(process.argv[2], 'utf8').split('\n').slice(0, 30000).forEach((l, i) => { const [x] = l.split(' '); if (x) modern.set(fold(x), i); });
const MANUAL = (fs.existsSync('tools/lugat-dislama.txt') ? fs.readFileSync('tools/lugat-dislama.txt', 'utf8') : '').split('\n').filter((l) => !l.startsWith('#')).join(' ').split(/\s+/).filter(Boolean);
const ex = new Set(MANUAL.filter((x) => !x.endsWith('*')).map(fold));
var XP = MANUAL.filter((x) => x.endsWith('*')).map((x) => fold(x.slice(0, -1)));
const idx = JSON.parse(fs.readFileSync('public/kulliyat/index.json', 'utf8'));
const freq = new Map();
const tok = (t) => { for (const m of t.replace(/⁅[^⁆]*⁆/g, ' ').replace(/\[\^\w+\]/g, ' ').replace(/\*\*|⟪|⟫/g, '').matchAll(/[\p{L}]+/gu)) freq.set(m[0], (freq.get(m[0]) || 0) + 1); };
for (const b of idx.books) for (const s of b.sections) { const sec = JSON.parse(fs.readFileSync(`public/kulliyat/${b.n}/${s.n}.json`, 'utf8')); sec.b.forEach(([k, t]) => k !== 'ar' && tok(t)); sec.n.forEach(([, t]) => tok(t)); }
const auto = [];
const forms = new Map();
for (const [w, c] of freq) {
  const f = fold(w); if (forms.has(f)) { forms.set(f, forms.get(f) + c); continue; } forms.set(f, c);
}
let covered = 0, total = 0;
for (const [f, c] of forms) {
  total += c;
  const st = lookup(dict, ex, f); if (!st) continue;
  if (process.env.AUTO && st !== f && modern.has(f) && !modern.has(st) && modern.get(f) < 20000 && f.length - st.length <= 2) { ex.add(f); auto.push(`${f}(${st}) ${c}`); continue; }
  covered += c;
}
fs.writeFileSync('public/kulliyat/lugat.json', JSON.stringify({ v: 1, taslak: true, w: dict, x: [...ex].sort(), xp: XP }));
console.log(`lügat: ${Object.keys(dict).length} kelime, ${drop.length} atlandı, ${ex.size} dışlama (${auto.length} otomatik)`);
console.log(`metindeki kelimelerin %${((covered / total) * 100).toFixed(1)}'i lügatte bulunuyor`);
if (process.env.SHOW) console.log(auto.slice(0, 200).join('\n'));
if (process.env.REVIEW) { const rows = []; for (const [f, c] of forms) { const st = lookup(dict, ex, f); if (st && st !== f) rows.push([c, f, st]); } rows.sort((a, b) => b[0] - a[0]); console.log(rows.slice(0, +process.env.REVIEW).map(([c, f, st]) => `${f}<${st} ${c}`).join('  ')); }
