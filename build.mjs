// Derleme: node build.mjs  →  dist/ (Netlify veya GitHub Pages bu klasörü olduğu gibi yayınlar)
// Tüm yollar görelidir: site alt klasörde (ör. /risalei-nur/) de çalışır.
import { createRequire } from 'module';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const esbuild = require('/opt/npm-tools/node_modules/esbuild');
const GLOBAL = '/home/claude/.npm-global/lib/node_modules';
const out = 'dist';

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'assets'), { recursive: true });

// Kod bölme: ana sayfa için gereken çekirdek tek dosyada, ağır ekranlar ayrı parçalarda (ihtiyaç anında yüklenir)
const r = await esbuild.build({
  entryPoints: { app: 'src/app.tsx' }, bundle: true, minify: true, format: 'esm', target: ['es2020'], splitting: true,
  outdir: path.join(out, 'assets'), entryNames: '[name]-[hash]', chunkNames: 'p-[hash]',
  jsx: 'automatic', nodePaths: [GLOBAL], write: false, define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none',
});
const rel = (f) => path.relative(out, f.path).split(path.sep).join('/');
for (const f of r.outputFiles) fs.writeFileSync(f.path, f.contents);
const entry = r.outputFiles.find((f) => /assets\/app-[^/]+\.js$/.test(rel(f)));
const chunks = r.outputFiles.filter((f) => f !== entry).map(rel);
const js = Buffer.concat(r.outputFiles.map((f) => Buffer.from(f.contents)));
const css = fs.readFileSync('src/styles.css');
const h = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);
const jsName = rel(entry), cssName = `assets/styles-${h(css)}.css`;
fs.writeFileSync(path.join(out, cssName), css);
fs.cpSync('public', out, { recursive: true }); // kulliyat/ alt klasörü dahil

const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#F3F5F1">
<meta name="description" content="Risale-i Nur okumanı takip et, kardeşlerinle hayırda ortak ol.">
<title>Nur Takip</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Nur Takip">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${cssName}">
</head>
<body>
<div id="root"></div>
<noscript>Nur Takip için JavaScript gerekli.</noscript>
<script type="module" src="${jsName}"></script>
</body>
</html>
`;
fs.writeFileSync(path.join(out, 'index.html'), html);

const version = h(Buffer.concat([Buffer.from(js), css]));
// Supabase adresi ve herkese açık anahtar lib.ts'ten (service worker "bildirim ulaştı" için)
const libSabit = (ad) => { const m = new RegExp(`export const ${ad} = '([^']+)'`).exec(fs.readFileSync('src/lib.ts', 'utf8')); if (!m) throw new Error(ad + ' bulunamadı'); return m[1]; };
const sw = fs.readFileSync('sw.template.js', 'utf8')
  .replace('__VERSION__', version)
  .replace('__ASSETS__', JSON.stringify(['./', 'index.html', jsName, ...chunks, cssName, 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'badge-96.png', 'badge-vakit-96.png']))
  .replace('__SB_URL__', libSabit('SB_URL')).replace('__SB_KEY__', libSabit('SB_KEY'));
fs.writeFileSync(path.join(out, 'sw.js'), sw);
console.log('dist hazır:', jsName, (entry.contents.length / 1024).toFixed(0) + ' KB ilk açılış,', chunks.length, 'parça', (js.length / 1024).toFixed(0) + ' KB toplam ·', cssName, 'sürüm', version);
