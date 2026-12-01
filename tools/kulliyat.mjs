// Risale-i Nur Külliyatı metinlerini uygulamaya hazırlar.
// Kaynak: Diyanet İşleri Başkanlığı asıl nüsha metni (Hizmet Vakfı, risaleinur.hizmetvakfi.org), düz metin kopyası
// github.com/alitekdemir/risale-i-nur-diyanet `txt/` klasörü. Metin değiştirilmez; yalnızca satır sonları ve görünmez karakterler temizlenir.
// Kullanım: node tools/kulliyat.mjs <kaynak-txt-klasörü>   →   public/kulliyat/index.json + public/kulliyat/<kitap>/<bölüm>.txt
import fs from 'fs';
import path from 'path';

const src = process.argv[2];
if (!src || !fs.existsSync(src)) { console.error('Kaynak klasörü ver: node tools/kulliyat.mjs <txt klasörü>'); process.exit(1); }
const out = 'public/kulliyat';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const clean = (s) => s.normalize('NFC').replace(/i\u0307/g, 'i').replace(/I\u0307/g, 'İ').replace(/\uFEFF/g, '');
const CHARS_PER_PAGE = 2000; // Lâhikaların gerçek sayfa aralıklarıyla ayarlandı (yaklaşık); vakfın fihristinde sayfa sayısı varsa o kullanılır

const books = [];
const dirs = fs.readdirSync(src).filter((d) => fs.statSync(path.join(src, d)).isDirectory()).sort();
dirs.forEach((dir, bi) => {
  const name = clean(dir.replace(/^\d+\s+/, ''));
  const files = fs.readdirSync(path.join(src, dir)).filter((f) => f.endsWith('.txt')).sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
  const sections = [];
  for (const f of files) {
    let title = clean(f.replace(/\.txt$/, ''));
    const m = title.match(/^.+?-(\d+)-(.+)$/);
    if (m) title = m[2];
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ \d$/, '');
    title = title.replace(new RegExp('^' + esc + '( - [IV]+)?( - |\\s+(?=s\\.))'), '').trim() || title;
    title = title.replace(/^Hanimlar/, 'Hanımlar');
    if (/^[IV]+$/.test(title)) title = 'Giriş';
    title = title.replace(/^s\.(\d+)-(\d+)$/, 'Sayfa $1–$2').replace(/\s*\((Sözler|Asâ-yı Musa)\)$/, '');
    if (/^(Fihrist|İçindekiler)/i.test(title)) continue; // içindekiler sayfaları okunacak metin değil
    const text = clean(fs.readFileSync(path.join(src, dir, f), 'utf8')).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim() + '\n';
    const n = sections.length + 1;
    fs.mkdirSync(path.join(out, String(bi + 1)), { recursive: true });
    fs.writeFileSync(path.join(out, String(bi + 1), `${n}.txt`), text);
    const chars = text.length;
    sections.push({ n, title, chars, est: Math.max(1, Math.round(chars / CHARS_PER_PAGE)) });
  }
  books.push({ n: bi + 1, name, sections });
});
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({
  source: "Diyanet İşleri Başkanlığı asıl nüsha metni · Hizmet Vakfı (risaleinur.hizmetvakfi.org)",
  books,
}));
fs.writeFileSync(path.join(out, 'KAYNAK.txt'), "Risale-i Nur Külliyatı metinleri: Diyanet İşleri Başkanlığı asıl nüsha metni, Hizmet Vakfı (www.risaleinur.hizmetvakfi.org).\nMetinler değiştirilmeden, kaynağı belirtilerek ve izinle kullanılmaktadır.\n");
const total = books.reduce((a, b) => a + b.sections.length, 0);
console.log(books.map((b) => `${b.n}. ${b.name}: ${b.sections.length} bölüm, ~${b.sections.reduce((a, s) => a + s.est, 0)} sayfa`).join('\n'));
console.log('Toplam', total, 'bölüm');
