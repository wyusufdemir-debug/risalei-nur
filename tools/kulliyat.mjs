// Risale-i Nur Külliyatı metinlerini uygulamaya hazırlar.
// Kaynak: Diyanet İşleri Başkanlığı asıl nüsha metni (Hizmet Vakfı, risaleinur.hizmetvakfi.org);
// github.com/alitekdemir/risale-i-nur-diyanet `obsidian-markdown/` klasörü (başlık, kalın yazı, Arapça ve hâşiye işaretleri korunur).
// Metin değiştirilmez; yalnızca biçim işaretleri uygulamanın okuyacağı sade bir yapıya çevrilir. Kaynaktaki hiçbir kod çalıştırılmaz.
// Kullanım: node tools/kulliyat.mjs <obsidian-markdown klasörü>
//   →  public/kulliyat/index.json  +  public/kulliyat/<kitap>/<bölüm>.json
// Bölüm dosyası: { t: başlık, b: [[tür, metin], ...], n: [[hâşiye no, metin], ...] }
//   tür: h1 h2 h3 (başlık) · p (paragraf) · ar (Arapça blok) · q (alıntı/kutu) · sep (ayraç)
//   metin içi işaretler: **kalın** · ⟪italik⟫ · ⁅Arapça⁆ · [^n] hâşiye
import fs from 'fs';
import path from 'path';

const src = process.argv[2];
if (!src || !fs.existsSync(src)) { console.error('Kaynak klasörü ver: node tools/kulliyat.mjs <obsidian-markdown klasörü>'); process.exit(1); }
const out = 'public/kulliyat';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// Uygulamadaki kitap sırası (kayıtlı "kaldığın yer" bilgileri bu numaralara bağlı; değiştirme)
const ORDER = ['Sözler', 'Mektubat', "Lem'alar", 'Şuâlar', 'Tarihçe-i Hayat', 'Mesnevî-i Nuriye', "İşaratü'l-i'caz", 'Sikke-i Tasdik-i Gaybî',
  'Barla Lâhikası', 'Kastamonu Lâhikası', 'Emirdağ Lâhikası 1', 'Emirdağ Lâhikası 2', 'Asâ-yı Musa', 'Küçük Kitaplar', 'Muhakemat'];
const CHARS_PER_PAGE = 2000; // yaklaşık; vakfın fihristinde sayfa sayısı varsa o kullanılır

const clean = (s) => s.normalize('NFC').replace(/i̇/g, 'i').replace(/İ/g, 'İ').replace(/﻿/g, '');
const ent = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const trTitle = (s) => s.split(' ').map((w) => (/^[IVX]+$/.test(w) ? w : w.charAt(0) + w.slice(1).toLocaleLowerCase('tr'))).join(' ');
const sameKey = (s) => s.toLocaleLowerCase('tr').replace(/[’']/g, "'").replace(/[^a-zçğıöşüâîû0-9]/g, '');

// Satır içi biçimi sadeleştir: Arapça span → ⁅…⁆, viki bağlantı → yazı, kalan HTML etiketleri atılır
function inline(s) {
  s = s.replace(/<span class="arabic" dir="rtl">([\s\S]*?)<\/span>/g, (_, a) => '⁅' + a.replace(/<br\s*\/?>/g, ' ').trim() + '⁆');
  s = s.replace(/<br\s*\/?>/g, ' ');
  s = s.replace(/!\[\[[^\]]*\]\]/g, '');
  s = s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2').replace(/\[\[([^\]]*)\]\]/g, '$1');
  s = s.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  s = s.replace(/\\([*_\[\]#>`-])/g, '$1');
  s = s.replace(/\[\^([^\]]+)\]/g, (_, id) => `[^${(id.match(/\d+/) || [id])[0]}]`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '\u0001$1\u0002'); // kalını koru
  s = s.replace(/(^|[^*])\*([^*\s](?:[^*]*?[^*\s])?)\*(?!\*)/g, '$1⟪$2⟫'); // tek yıldız: italik
  s = s.replace(/\u0001/g, '**').replace(/\u0002/g, '**');
  return ent(s).replace(/[ \t]+/g, ' ').trim();
}

function convert(md, title) {
  let text = clean(md).replace(/\r\n?/g, '\n');
  if (text.startsWith('---\n')) { const e = text.indexOf('\n---', 4); if (e > 0) text = text.slice(e + 4); }
  const lines = text.split('\n');
  const blocks = [], notes = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    if (/^<p class="arabic"[^>]*>/.test(l)) { // çok satırlı Arapça blok
      let buf = l;
      while (!/<\/p>/.test(buf) && i + 1 < lines.length) buf += '\n' + lines[++i];
      const body = buf.replace(/^<p[^>]*>/, '').replace(/<\/p>[\s\S]*$/, '');
      const ar = ent(body.split(/<br\s*\/?>|\n/).map((x) => x.replace(/<[^>]+>/g, '').trim()).filter(Boolean).join('\n'));
      if (ar) blocks.push(['ar', ar]);
      continue;
    }
    const fn = l.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
    if (fn) { notes.push([(fn[1].match(/\d+/) || [fn[1]])[0], inline(fn[2].replace(/<br\s*\/?>/g, ' \u00b6 ')).replace(/ ?\u00b6 ?/g, '\n')]); continue; }
    if (/^(\*\s*){3,}$|^-{3,}$|^_{3,}$/.test(l)) { blocks.push(['sep', '']); continue; }
    if (/^\|/.test(l) || /^!\[\[/.test(l) || /^```/.test(l)) continue; // tablo, görsel
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const t = inline(h[2]);
      if (!t) continue;
      if (h[1].length === 1 && sameKey(t) === sameKey(title)) continue; // bölüm başlığı zaten üstte
      blocks.push([h[1].length <= 1 ? 'h1' : h[1].length === 2 ? 'h2' : 'h3', t]);
      continue;
    }
    const q = l.match(/^>\s?(.*)$/);
    if (q) {
      const t = inline(q[1].replace(/^\[![A-Z]+\]\s*/, ''));
      if (t) blocks.push(['q', t]);
      continue;
    }
    const t = inline(l);
    if (t) blocks.push(['p', t]);
  }
  return { blocks, notes };
}

const plainLen = (sec) => sec.b.reduce((a, [, t]) => a + t.replace(/\*\*|⁅|⁆|⟪|⟫|\[\^\w+\]/g, '').length, 0) + sec.n.reduce((a, [, t]) => a + t.length, 0);
const dirs = fs.readdirSync(src).filter((d) => /^\d+\s/.test(d) && fs.statSync(path.join(src, d)).isDirectory());
const books = [];
for (const [bi, name] of ORDER.entries()) {
  const dir = dirs.find((d) => sameKey(clean(d.replace(/^\d+\s+/, ''))) === sameKey(name));
  if (!dir) { console.error('Kitap bulunamadı:', name); process.exit(1); }
  const files = fs.readdirSync(path.join(src, dir)).filter((f) => f.endsWith('.md')).sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
  const sections = [];
  for (const f of files) {
    const raw = clean(fs.readFileSync(path.join(src, dir, f), 'utf8'));
    const head = raw.match(/^#\s+(.+)$/m);
    let title = (head ? head[1] : f.replace(/^\d+\s+/, '').replace(/\.md$/, '')).replace(/\[\[([^\]|]*)\|?([^\]]*)\]\]/g, (_, a, b) => b || a).trim();
    if (/^0+\s/.test(f) && title === title.toLocaleUpperCase('tr') && /\[\[/.test(raw)) continue; // kitap kapağı / içindekiler
    if (title === title.toLocaleUpperCase('tr') && /[A-ZÇĞİÖŞÜ]{3}/.test(title)) title = trTitle(title);
    title = title.replace(new RegExp('^' + name.replace(/ \d$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( - [IV]+)?( - |\\s+(?=s\\.))', 'i'), '').trim() || title;
    title = title.replace(/^s\.(\d+)-(\d+)$/, 'Sayfa $1–$2').replace(/\s*\((Sözler|Asâ-yı Musa)\)$/, '').replace(/’/g, "'");
    if (/^(Fihrist|İçindekiler)/i.test(title)) continue; // içindekiler sayfaları okunacak metin değil
    const { blocks, notes } = convert(raw, title);
    if (!blocks.length) continue;
    if (blocks.filter(([k, t]) => k === 'p' && /^\d+\.\s/.test(t)).length > blocks.length / 2) continue; // liste hâlinde içindekiler
    const n = sections.length + 1;
    const sec = { t: title, b: blocks, n: notes };
    fs.mkdirSync(path.join(out, String(bi + 1)), { recursive: true });
    fs.writeFileSync(path.join(out, String(bi + 1), `${n}.json`), JSON.stringify(sec));
    sections.push({ n, title, chars: plainLen(sec), est: Math.max(1, Math.round(plainLen(sec) / CHARS_PER_PAGE)) });
  }
  books.push({ n: bi + 1, name, sections });
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ v: 2, source: 'Diyanet İşleri Başkanlığı asıl nüsha metni · Hizmet Vakfı (risaleinur.hizmetvakfi.org)', books }));
fs.writeFileSync(path.join(out, 'KAYNAK.txt'), 'Risale-i Nur Külliyatı metinleri: Diyanet İşleri Başkanlığı asıl nüsha metni, Hizmet Vakfı (www.risaleinur.hizmetvakfi.org).\nMetinler değiştirilmeden, kaynağı belirtilerek ve izinle kullanılmaktadır.\n');
console.log(books.map((b) => `${b.n}. ${b.name}: ${b.sections.length} bölüm, ~${b.sections.reduce((a, s) => a + s.est, 0)} sayfa`).join('\n'));
console.log('Toplam', books.reduce((a, b) => a + b.sections.length, 0), 'bölüm');
