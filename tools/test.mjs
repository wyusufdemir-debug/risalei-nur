// Arayüz denemesi: Supabase istekleri sahte cevaplarla karşılanır (sandbox Supabase'e erişemiyor).
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const DIST = path.resolve('dist');
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(DIST, p);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[path.extname(f)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type }); fs.createReadStream(f).pipe(res);
}).listen(4173);

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
const ws = (() => { const d = new Date(today + 'T12:00:00Z'); const i = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - i); return d.toISOString().slice(0, 10); })();
const memTalebe = { duty_manager: false, has_duties: true, status: 'active', role: 'talebe', full_name: 'Ahmet Demir', vakif_id: 'v1', vakif_name: 'Merkez Medrese', city: 'İstanbul', group_id: null, group_name: null, is_lead: false, daily_target: 25, is_minor: false, invite_code: null, backfill_days: 3, prefs: {}, has_groups: false };
const memBaskan = { ...memTalebe, role: 'baskan', full_name: 'Yusuf Demir', invite_code: '482915' };
const memSorumlu = { ...memTalebe, duty_manager: true };
const addD = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const nextDow = (dow) => { for (let i = 0; i < 7; i++) { const x = addD(today, i); const g = new Date(x + 'T12:00:00Z').getUTCDay(); if ((g === 0 ? 7 : g) === dow) return x; } };
const thu = nextDow(4), sat = nextDow(6), tue = nextDow(2);
const people = [['u1', 'Ahmet Demir', '05551230001'], ['u2', 'Hasan Kaya', '05551230002'], ['u3', 'Ömer Taş', null], ['u4', 'Bekir Tunç', '05551230004'], ['u5', 'Yunus Arslan', null], ['u0', 'Yusuf Demir', '05551230000']];
const nm = Object.fromEntries(people.map(([i, n]) => [i, n]));
const rawSlots = [
  ['s1', 'd1', thu, 'u1', 'atandi'], ['s2', 'd1', thu, 'u2', 'degisim'], ['s3', 'd2', sat, 'u3', 'kabul'],
  ['s4', 'd1', addD(thu, 7), 'u4', 'kabul'], ['s5', 'd1', addD(thu, 7), 'u5', 'atandi'], ['s6', 'd2', addD(sat, 7), 'u1', 'kabul'],
  ['s7', 'd1', addD(thu, 14), 'u3', 'atandi'], ['s8', 'd2', addD(sat, 14), 'u2', 'atandi'],
  ['s9', 'd3', tue, 'u1', 'atandi'], ['s10', 'd3', addD(tue, 7), 'u4', 'kabul']];
const reads = { s10: 'Kastamonu Lâhikası · 13. Mektup' };
function dutyOverview(mem) {
  const mgr = mem.role === 'baskan' || mem.duty_manager;
  const slots = rawSlots.map(([id, duty_id, date, user_id, status]) => ({ id, duty_id, date, user_id, name: nm[user_id], status, swap_to: null, swap_to_name: null, swap_note: status === 'degisim' ? 'O gün şehir dışındayım' : null, mine: user_id === 'u1' }))
    .map((x) => ({ ...x, read: reads[x.id] || null })).sort((a, b) => a.date.localeCompare(b.date));
  return { today, from: today, to: addD(today, 27), is_baskan: mem.role === 'baskan', is_manager: mgr,
    duties: [
      { id: 'd1', name: 'Çay ve ikram', note: 'Ders bitiminde çay demlenir, bardaklar yıkanır.', per_day: 2, i_manage: mgr, managers: [{ id: 'u1', name: 'Ahmet Demir' }] },
      { id: 'd2', name: 'Temizlik', note: null, per_day: 1, i_manage: mem.role === 'baskan', managers: [{ id: 'u3', name: 'Ömer Taş' }] },
      { id: 'd3', name: 'Lahika nöbeti', note: 'Derse Lahika okunarak başlanır.', per_day: 1, ask_reading: true, i_manage: mgr, managers: [{ id: 'u1', name: 'Ahmet Demir' }],
        recent: [{ date: addD(today, -2), name: 'Hasan Kaya', text: 'Kastamonu Lâhikası · 12. Mektup', book_id: 'b11', section_id: null }, { date: addD(today, -9), name: 'Bekir Tunç', text: 'Kastamonu Lâhikası · 11. Mektup', book_id: 'b11', section_id: null }] }],
    slots,
    mine: slots.filter((x) => x.mine).map((x) => ({ id: x.id, duty_id: x.duty_id, duty: { d1: 'Çay ve ikram', d2: 'Temizlik', d3: 'Lahika nöbeti' }[x.duty_id], date: x.date, status: x.status, swap_to_name: null, swap_note: null, ask_reading: x.duty_id === 'd3', read: x.read })),
    swaps: mgr ? [{ id: 's2', duty_id: 'd1', duty: 'Çay ve ikram', date: thu, user_id: 'u2', name: 'Hasan Kaya', swap_to: null, swap_to_name: null, swap_note: 'O gün şehir dışındayım' }] : [],
    members: people.map(([id, name, phone]) => mgr ? { id, name, phone, minor: id === 'u5' } : { id, name }) };
}
const summary = { today, week_start: ws, days_elapsed: 1, daily_target: 25, week: [18, 0, 0, 0, 0, 0, 0], today_pages: 18, quran_today: 0, streak: 12, longest: 31, total_pages: 1284,
  current: { book_id: 'b1', book: 'Sözler', section_id: 's23', section: 'Yirmi Üçüncü Söz' },
  dershane: { scope: 'vakif', name: 'Merkez Medrese', days: [412, 0, 0, 0, 0, 0, 0], pages: 412, target: 9100, daily_target: 1300, contributors: 17, members: 52 },
  quote: { text: 'Yaratan Rabbinin adıyla oku.', source: 'Alak, 1' }, unread: 2, pending: 3, duty_pending: 1 };
summary.next_duty = { id: 's1', duty: 'Çay ve ikram', date: thu, status: 'atandi' };
const books = [{ id: 'b1', name: 'Sözler', ord: 1, sections: Array.from({ length: 6 }, (_, i) => ({ id: 's' + i, title: ['Birinci Söz', 'İkinci Söz', 'Üçüncü Söz', 'Dördüncü Söz', 'Beşinci Söz', 'Altıncı Söz'][i], ord: i + 1, pages: 8 })) },
  { id: 'b2', name: 'Mektubat', ord: 2, sections: [] }, { id: 'b3', name: "Lem'alar", ord: 3, sections: [] },
  { id: 'b10', name: 'Barla Lâhikası', ord: 10, sections: [] }, { id: 'b11', name: 'Kastamonu Lâhikası', ord: 11, sections: [] }, { id: 'b12', name: 'Emirdağ Lâhikası', ord: 12, sections: [] }];
const members = [
  { id: 'u2', name: 'Hasan Kaya', group_id: null, group: null, role: 'talebe', daily_target: 20, today: 0, week: 0, pct: 0, last_pct: 49, last_read: null, streak: 0, idle: true },
  { id: 'u3', name: 'Ömer Taş', group_id: null, group: null, role: 'talebe', daily_target: 15, today: 10, week: 10, pct: 67, last_pct: 90, last_read: today, streak: 4, idle: false },
  { id: 'u1', name: 'Ahmet Demir', group_id: null, group: null, role: 'talebe', daily_target: 25, today: 18, week: 18, pct: 72, last_pct: 99, last_read: today, streak: 12, idle: false },
  { id: 'u0', name: 'Yusuf Demir', group_id: null, group: null, role: 'baskan', daily_target: 30, today: 35, week: 35, pct: 100, last_pct: 100, last_read: today, streak: 40, idle: false }];
const overview = { week_start: ws, days_elapsed: 1, today, is_baskan: true, members, groups: [], count: 4, pct: 60, last_pct: 85, on_track: 1, entered: 3, pages: 63, pending: 3 };
const pending = [
  { id: 'r1', type: 'join', payload: {}, created_at: new Date().toISOString(), user_id: 'u9', full_name: 'Bekir Tunç', phone: '05551112233', is_minor: false, parent_phone: null, daily_target: 10 },
  { id: 'r2', type: 'join', payload: {}, created_at: new Date().toISOString(), user_id: 'u8', full_name: 'Yunus Arslan', phone: null, is_minor: true, parent_phone: '05559998877', daily_target: 10 },
  { id: 'r3', type: 'target', payload: { from: 20, to: 15, reason: 'sınav dönemi', weeks: 2 }, created_at: new Date().toISOString(), user_id: 'u2', full_name: 'Hasan Kaya' }];

let posts = [];
async function setup(page, mem) {
  await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await page.route('**/fonts.gstatic.com/**', (r) => r.abort());
  await page.route('https://pgkoackeueinxkfyoikd.supabase.co/**', async (route) => {
    const u = new URL(route.request().url()); const p = u.pathname; const m = route.request().method();
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (m !== 'GET') posts.push({ p, body: route.request().postData() });
    if (p.endsWith('/auth/v1/settings')) return json({ external: { google: true } });
    if (p.endsWith('/rpc/my_membership')) return json(mem);
    if (p.endsWith('/rpc/my_summary')) return json(summary);
    if (p.endsWith('/rpc/admin_overview')) return json(overview);
    if (p.endsWith('/rpc/duty_overview')) return json(dutyOverview(mem));
    if (p.includes('/rpc/duty_')) return json({ created: 6, short: 0, dates: 3, people: 6 });
    if (p.endsWith('/rpc/pending_requests')) return json(pending);
    if (p.endsWith('/rpc/lookup_invite')) return json({ vakif_name: 'Merkez Medrese' });
    if (p.endsWith('/rest/v1/books')) return json(books);
    if (p.endsWith('/rest/v1/groups')) return json([]);
    if (p.endsWith('/rest/v1/inbox')) return json([{ id: 'i1', kind: 'hosgeldin', title: 'Hoş geldin kardeşim', body: 'Katılımın onaylandı.', read: false, created_at: new Date().toISOString() }]);
    if (p.endsWith('/rest/v1/reading_logs')) return m === 'GET' ? json([{ section_id: 's0', pages: 8 }, { section_id: 's1', pages: 3 }]) : route.fulfill({ status: 201, body: '' });
    if (p.endsWith('/rest/v1/requests')) return json([]);
    if (p.endsWith('/rest/v1/daily_quotes')) return json([{ id: 'q1', text: 'Yaratan Rabbinin adıyla oku.', source: 'Alak, 1', ord: 1 }]);
    return json(null);
  });
}
const session = { access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1' } };
const errors = [];
const browser = await chromium.launch();
async function shot(name, mem, hash, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.w || 390, height: opts.h || 844 }, deviceScaleFactor: 2, colorScheme: opts.dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  page.on('console', (msg) => { if (msg.type() === 'error' && !msg.text().includes('ERR_FAILED')) errors.push(name + ' console: ' + msg.text()); });
  await setup(page, mem);
  await page.addInitScript(([s, mode]) => { if (s) localStorage.setItem('nt_session', JSON.stringify(s)); if (mode) localStorage.setItem('nt_mode', JSON.stringify(mode)); }, [mem ? session : null, opts.mode || null]);
  await page.goto('http://localhost:4173/' + (hash || ''));
  await page.waitForTimeout(700);
  if (opts.act) await opts.act(page);
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (over) errors.push(name + ': yatay taşma');
  await page.screenshot({ path: `shots/${name}.png`, fullPage: !!opts.full });
  await ctx.close();
}
fs.mkdirSync('shots', { recursive: true });
await shot('01-giris', null, '');
await shot('02-katil', { ...memTalebe, status: 'none', full_name: 'ahmet' }, '', { act: async (p) => { await p.fill('#kod', '482915'); await p.click('text=Devam'); await p.waitForTimeout(300); } });
await shot('03-kurulum', { ...memTalebe, status: 'none' }, '#/kurulum');
await shot('04-ana', memTalebe, '#/', { full: true });
await shot('05-okuma-ekle', memTalebe, '#/', { act: async (p) => { await p.click('.fab'); await p.waitForTimeout(300); } });
await shot('06-kaydet', memTalebe, '#/', { act: async (p) => { await p.click('.fab'); await p.waitForTimeout(200); await p.click('text=+10'); await p.click('button:has-text("Kaydet")'); await p.waitForTimeout(500); } });
await shot('07-kulliyat', memTalebe, '#/kulliyat');
await shot('08-fihrist', memTalebe, '#/kulliyat/b1');
await shot('09-dershane', memTalebe, '#/dershane');
await shot('10-profil', memTalebe, '#/profil', { full: true });
await shot('11-panel', memBaskan, '#/y', { mode: 'yonetim', full: true });
await shot('12-onaylar', memBaskan, '#/y/onaylar', { mode: 'yonetim', full: true });
await shot('13-talebeler', memBaskan, '#/y/talebeler', { mode: 'yonetim' });
await shot('14-ana-koyu', memTalebe, '#/', { dark: true });
await shot('15-ana-360', memTalebe, '#/', { w: 360, h: 760 });
await shot('16-gelen', memTalebe, '#/gelen');
await shot('18-vazife-sorumlu', memSorumlu, '#/vazife', { full: true });
await shot('19-vazife-talebe', memTalebe, '#/vazife', { full: true });
await shot('20-sirayla-dagit', memSorumlu, '#/vazife', { h: 1100, act: async (p) => { await p.click('text=Sırayla dağıt'); await p.waitForTimeout(200); await p.click('.wk-pick >> text=Per'); await p.click('text=Tümünü seç'); await p.waitForTimeout(200); } });
await shot('21-degisim-iste', memTalebe, '#/vazife', { act: async (p) => { await p.click('button:has-text("Değişim iste")'); await p.waitForTimeout(300); } });
await shot('22-vazife-tanim', memBaskan, '#/y/vazifeler', { mode: 'yonetim' });
await shot('23-vazife-duzenle', memBaskan, '#/y/vazifeler', { mode: 'yonetim', h: 1000, act: async (p) => { await p.click('text=Çay ve ikram'); await p.waitForTimeout(300); } });
await shot('24-vazife-koyu', memSorumlu, '#/vazife', { dark: true });
await shot('25-vazife-360', memSorumlu, '#/vazife', { w: 360, h: 760 });
await shot('26-kabul', memTalebe, '#/vazife', { act: async (p) => { await p.click('button:has-text("Kabul ettim")'); await p.waitForTimeout(400); } });
await shot('27-takvim', memSorumlu, '#/vazife', { act: async (p) => { await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Takvim'); window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 70); }); await p.waitForTimeout(200); } });
await shot('28-lahika-bildir', memTalebe, '#/vazife', { act: async (p) => { await p.click('text=Okuyacağın bölümü bildir'); await p.waitForTimeout(500); await p.fill('#rnote', '13. Mektup'); } });
await shot('17-olustur', memBaskan, '#/y', { mode: 'yonetim', act: async (p) => { await p.click('.fab'); await p.waitForTimeout(300); } });
await browser.close(); server.close();
console.log('POST/PATCH istekleri:', posts.map((x) => x.p + ' ' + (x.body || '').slice(0, 160)).join('\n'));
console.log(errors.length ? 'HATALAR:\n' + errors.join('\n') : 'Hata yok');
