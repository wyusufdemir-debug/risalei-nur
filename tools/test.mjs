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
const memTalebe = { hedef_belirlendi: true, hedef_zorunlu: false, duty_manager: false, has_duties: true, status: 'active', role: 'talebe', full_name: 'Ahmet Demir', vakif_id: 'v1', vakif_name: 'Merkez Medrese', city: 'İstanbul', group_id: null, group_name: null, is_lead: false, daily_target: 25, is_minor: false, invite_code: null, backfill_days: 3, prefs: {}, has_groups: false };
const memLead = { ...memTalebe, is_lead: true, full_name: 'Ömer Taş', group_id: 'g1', group_name: 'Merkez', has_groups: true };
const memBaskan = { ...memTalebe, role: 'baskan', full_name: 'Yusuf Demir', invite_code: '482915' };
const memTakipsiz = { ...memTalebe, full_name: 'Yunus Arslan', okuma_takibi: false };
const memBekleyen = { ...memTalebe, status: 'pending', full_name: 'Numan Öztekin' };
const memSorumlu = { ...memTalebe, duty_manager: true };
const addD = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const nextDow = (dow) => { for (let i = 0; i < 7; i++) { const x = addD(today, i); const g = new Date(x + 'T12:00:00Z').getUTCDay(); if ((g === 0 ? 7 : g) === dow) return x; } };
const thu = nextDow(4), sat = nextDow(6), tue = nextDow(2), fri = nextDow(5);
const people = [['u1', 'Ahmet Demir', '05551230001'], ['u2', 'Hasan Kaya', '05551230002'], ['u3', 'Ömer Taş', null], ['u4', 'Bekir Tunç', '05551230004'], ['u5', 'Yunus Arslan', null], ['u0', 'Yusuf Demir', '05551230000']];
const nm = Object.fromEntries(people.map(([i, n]) => [i, n]));
const rawSlots = [
  ['s1', 'd1', thu, 'u1', 'atandi'], ['s2', 'd1', thu, 'u2', 'degisim'], ['s3', 'd2', sat, 'u3', 'kabul'],
  ['s4', 'd1', addD(thu, 7), 'u4', 'kabul'], ['s5', 'd1', addD(thu, 7), 'u5', 'atandi'], ['s6', 'd2', addD(sat, 7), 'u1', 'kabul'],
  ['s7', 'd1', addD(thu, 14), 'u3', 'atandi'], ['s8', 'd2', addD(sat, 14), 'u2', 'atandi'],
  ['s9', 'd3', tue, 'u1', 'atandi'], ['s10', 'd3', addD(tue, 7), 'u4', 'kabul'],
  ['s11', 'd4', fri, 'u2', 'kabul'], ['s12', 'd4', addD(fri, 7), 'u1', 'atandi'], ['s14', 'd2', today, 'u1', 'kabul']];
const evProgram = { start: '20:30', items: [{ t: 'Ders', m: 40 }, { t: 'İkram', m: 20 }, { t: 'Sohbet ve dua', m: 15 }] };
function evEvent(id, mem) {
  const host = id === 's12' ? 'u1' : 'u2'; const mgr = mem.role === 'baskan' || mem.duty_manager;
  const list = id === 's11' ? [{ name: 'Bekir Tunç', status: 'geliyor', guests: 2 }, { name: 'Ömer Taş', status: 'geliyor', guests: 0 }, { name: 'Yusuf Demir', status: 'geliyor', guests: 1 }, { name: 'Yunus Arslan', status: 'gelmiyor', guests: 0 }] : [{ name: 'Hasan Kaya', status: 'geliyor', guests: 0 }];
  const coming = list.filter((x) => x.status === 'geliyor');
  return { id, date: id === 's12' ? addD(fri, 7) : fri, today, duty_id: 'd4', duty: 'Ev dersi · Merkez', note: null, has_place: true, has_rsvp: true, active: true,
    group_id: 'g1', group: 'Merkez', is_group: true, mazeret: globalThis.__mazeret ? 'Evde hasta var' : null, vazifeler: [{ duty: 'Lahika okuma', names: id === 's12' ? 'Ahmet Demir' : 'Bekir Tunç' }],
    host_id: host, host: nm[host], host_phone: mgr ? '05551230002' : null, status: globalThis.__mazeret ? 'degisim' : 'kabul', is_host: host === 'u1', can_manage: mgr, can_place: host === 'u1' || mgr,
    start: id === 's11' ? '20:30' : '21:00', end: id === 's11' ? '21:45' : null, start_override: id === 's12', default_start: '20:30', default_end: '21:45', program: evProgram.items,
    place: id === 's11' ? { address: 'Yunus Emre Mah. Gül Sk. No: 5, Odunpazarı/Eskişehir', detail: '3. kat, daire 7 · zilde "Kaya" yazıyor', note: 'Kapı şifresi 2580 · asansör yok, merdivenden çıkın', lat: 39.7667, lng: 30.5256 } : null,
    place_hidden: false, last_place: id === 's12' ? { address: 'Vişnelik Mah. Lale Sk. No: 12, Odunpazarı/Eskişehir', detail: '1. kat, daire 2', note: 'Bahçe kapısı açık', lat: null, lng: null } : null,
    announced_at: id === 's11' ? new Date().toISOString() : null,
    rsvp_deadline: '17:00', rsvp_closed: false, show_phone: true, reading: { text: 'Sözler · Yirmi Üçüncü Söz · sayfa 348', finished: false, book_id: 'b1' },
    queue: [{ id: 's11', date: fri, name: 'Hasan Kaya', mine: false }, { id: 's12', date: addD(fri, 7), name: 'Ahmet Demir', mine: true }, { id: 's13', date: addD(fri, 14), name: 'Bekir Tunç', mine: false }],
    can_record: (mgr || host === 'u1') && id === 's11' && false, log: null, attendee_ids: mgr ? ['u4', 'u3', 'u0'] : null, member_list: mgr ? people.map(([i, n]) => ({ id: i, name: n })) : null,
    rsvp: { mine: null, coming: coming.length, guests: coming.reduce((a, x) => a + x.guests, 0), not_coming: list.length - coming.length, silent: 2, list } };
}
const reads = { s10: 'Kastamonu Lâhikası · 13. Mektup' };
function evYonet() {
  const bos = !!globalThis.__evBos, mz = !!globalThis.__mazeret;
  const hosts = bos ? [] : [['u2', 'Hasan Kaya'], ['u1', 'Ahmet Demir'], ['u4', 'Bekir Tunç'], ['u3', 'Ömer Taş']].map(([id, name]) => ({ id, name }));
  const sira = bos ? [] : Array.from({ length: 6 }, (_, i) => { const h = hosts[i % 4]; return { id: i === 0 ? 's11' : i === 1 ? 's12' : 'sx' + i, date: addD(fri, 7 * i), host_id: h.id, host: h.name,
    status: mz && i === 0 ? 'degisim' : 'atandi', mazeret: mz && i === 0 ? 'Evde hasta var' : null, place: i === 0, start: '20:30', logged: false, heads: i === 0 ? 6 : i === 1 ? 1 : 0 }; });
  return { id: 'd4', name: 'Ev dersi · Merkez', group_id: 'g1', group: 'Merkez', today, is_baskan: true,
    start: bos ? '20:30' : '20:30', end: bos ? '21:30' : '21:45', items: bos ? [] : [{ t: 'Ders', m: 45 }, { t: 'İkram', m: 20 }, { t: 'Dua', m: 10 }], deadline: bos ? null : '17:00',
    gun: bos ? null : 5, siklik: 1, hosts,
    members: [['u1', 'Ahmet Demir'], ['u2', 'Hasan Kaya'], ['u3', 'Ömer Taş'], ['u4', 'Bekir Tunç'], ['u5', 'Yunus Arslan'], ['u6', 'Kerem Aydın'], ['u7', 'Osman Kılıç']].map(([id, name]) => ({ id, name })),
    managers: [{ id: 'u1', name: 'Ahmet Demir' }], sira, gecmis: bos ? [] : [{ id: 'sg1', date: addD(fri, -7), host_id: 'u3', host: 'Ömer Taş' }, { id: 'sg2', date: addD(fri, -14), host_id: 'u4', host: 'Bekir Tunç' }] };
}
function dutyOverview(mem) {
  const mgr = mem.role === 'baskan' || mem.duty_manager;
  const slots = rawSlots.map(([id, duty_id, date, user_id, status]) => ({ id, duty_id, date, user_id, name: nm[user_id], status, swap_to: null, swap_to_name: null, swap_note: status === 'degisim' ? 'O gün şehir dışındayım' : null, mine: user_id === 'u1' }))
    .map((x) => ({ ...x, read: reads[x.id] || null, start: x.duty_id === 'd4' ? (x.id === 's12' ? '21:00' : '20:30') : null, place: x.id === 's11', heads: x.id === 's11' ? 6 : x.id === 's12' ? 1 : 0 })).sort((a, b) => a.date.localeCompare(b.date));
  return { today, from: today, to: addD(today, 27), is_baskan: mem.role === 'baskan', is_manager: mgr,
    duties: [
      { id: 'd1', name: 'Çay ve ikram', note: 'Ders bitiminde çay demlenir, bardaklar yıkanır.', per_day: 2, i_manage: mgr, managers: [{ id: 'u1', name: 'Ahmet Demir' }], lesson_id: 'l1', ev_duty_ids: [] },
      { id: 'd2', name: 'Temizlik', note: null, per_day: 1, i_manage: mem.role === 'baskan', managers: [{ id: 'u3', name: 'Ömer Taş' }] },
      { id: 'd4', name: 'Ev dersi · Merkez', note: null, per_day: 1, has_place: true, has_rsvp: true, program: evProgram, group_id: 'g1', group: 'Merkez', i_manage: mgr, managers: [{ id: 'u1', name: 'Ahmet Demir' }] },
      { id: 'd3', name: 'Lahika okuma', note: 'Derse Lahika okunarak başlanır.', per_day: 1, ask_reading: true, i_manage: mgr, managers: [{ id: 'u1', name: 'Ahmet Demir' }], lesson_id: 'l1', ev_duty_ids: ['d4'],
        recent: [{ date: addD(today, -2), name: 'Hasan Kaya', text: 'Kastamonu Lâhikası · 12. Mektup', book_id: 'b11', section_id: null }, { date: addD(today, -9), name: 'Bekir Tunç', text: 'Kastamonu Lâhikası · 11. Mektup', book_id: 'b11', section_id: null }] }],
    slots,
    mine: slots.filter((x) => x.mine).map((x) => ({ id: x.id, duty_id: x.duty_id, duty: { d1: 'Çay ve ikram', d2: 'Temizlik', d3: 'Lahika okuma', d4: 'Ev dersi · Merkez' }[x.duty_id], date: x.date, status: x.status, is_group: x.duty_id === 'd4', swap_to_name: null, swap_note: null, ask_reading: x.duty_id === 'd3', has_place: x.duty_id === 'd4', has_rsvp: x.duty_id === 'd4', place: x.place, start: x.start, read: x.read, note: x.duty_id === 'd2' ? 'Ders sonrası salon süpürülür.' : null })).concat([{ id: 's15', duty_id: 'd1', duty: 'Çay ve ikram', date: addD(today, -3), status: 'tamam', thanked: true }]),
    swaps: mgr ? [{ id: 's2', duty_id: 'd1', duty: 'Çay ve ikram', date: thu, user_id: 'u2', name: 'Hasan Kaya', swap_to: null, swap_to_name: null, swap_note: 'O gün şehir dışındayım' }].concat(globalThis.__mazeret ? [{ id: 's11', duty_id: 'd4', duty: 'Ev dersi · Merkez', date: fri, user_id: 'u2', name: 'Hasan Kaya', is_group: true, swap_to: null, swap_to_name: null, swap_note: 'Evde hasta var' }] : []) : [],
    lessons: mem.role === 'baskan' ? [{ id: 'l1', name: 'Medrese dersi' }, { id: 'l2', name: 'Cumartesi sohbeti' }] : null,
    members: people.map(([id, name, phone]) => mgr ? { id, name, phone, minor: id === 'u5' } : { id, name }) };
}
// Vazife çizelgesi: perşembe Medrese dersi (Çay 2 kişi + Lahika), cuma Merkez grubunun ev dersi (Lahika)
function cizelgeMock(mem) {
  const mgr = mem.role === 'baskan' || mem.duty_manager;
  const sl = (id, duty_id, user_id, extra = {}) => ({ id, duty_id, user_id, name: nm[user_id], status: 'atandi', mine: user_id === 'u1', cakisma: null, ...extra });
  const ders = (d, slots) => ({ date: d, kind: 'ders', ref: 'l1', title: 'Medrese dersi', start: '20:00', slots });
  const ev = (d, host, slots) => ({ date: d, kind: 'ev', ref: 'd4', slot: 'h' + d, title: 'Ev dersi · Merkez', group: 'Merkez', group_id: 'g1', host_id: host, host: nm[host], start: '20:30', slots });
  return { today, from: today, to: addD(today, 34), is_baskan: mem.role === 'baskan', is_manager: mgr,
    duties: [
      { id: 'd1', name: 'Çay ve ikram', per_day: 2, lesson_id: 'l1', lesson: 'Medrese dersi', ev: [], i_manage: mgr },
      { id: 'd3', name: 'Lahika okuma', per_day: 1, lesson_id: 'l1', lesson: 'Medrese dersi', ev: [{ id: 'd4', name: 'Ev dersi · Merkez', group: 'Merkez', group_id: 'g1' }], i_manage: mgr }],
    members: mgr ? people.map(([id, name]) => ({ id, name, group_id: ['u1', 'u2', 'u3', 'u4'].includes(id) ? 'g1' : null, minor: id === 'u5' })) : null,
    events: [
      ders(thu, [sl('c1', 'd1', 'u1'), sl('c2', 'd1', 'u3'), sl('c3', 'd3', 'u2')]),
      ev(fri, 'u2', [sl('c4', 'd3', 'u4')]),
      ders(addD(thu, 7), [sl('c5', 'd1', 'u4'), sl('c6', 'd1', 'u5'), sl('c7', 'd3', 'u0')]),
      ev(addD(fri, 7), 'u3', [sl('c8', 'd3', 'u1')]),
      ders(addD(thu, 14), [sl('c9', 'd1', 'u2'), sl('c10', 'd3', 'u3', { cakisma: 'Temizlik' })]),
      ev(addD(fri, 14), 'u4', []),
      ders(addD(thu, 21), []),
    ].sort((a, b) => a.date.localeCompare(b.date)) };
}
const summary = { son_gunler: [{ d: addD(today, -1), sayfa: 25, hedef: 25 }, { d: addD(today, -2), sayfa: 10, hedef: 25 }, { d: addD(today, -3), sayfa: 0, hedef: 25 }], today, week_start: ws, days_elapsed: 1, daily_target: 25, week: [18, 0, 0, 0, 0, 0, 0], today_pages: 18, quran_today: 0, streak: 12, longest: 31, total_pages: 1284,
  current: { book_id: 'b1', book: 'Sözler', section_id: 's23', section: 'Yirmi Üçüncü Söz' },
  dershane: { scope: 'vakif', name: 'Merkez Medrese', days: [412, 0, 0, 0, 0, 0, 0], pages: 412, target: 9100, daily_target: 1300, contributors: 17, members: 52 },
  quote: { text: 'Yaratan Rabbinin adıyla oku.', source: 'Alak, 1' }, unread: 2, pending: 3, duty_pending: 1 };
summary.next_duty = { id: 's1', duty: 'Çay ve ikram', date: thu, status: 'atandi' };
summary.next_event = { id: 's11', duty: 'Ev dersi', date: fri, start: '20:30', host: 'Hasan Kaya', is_host: false, mine: null, total: 6 };
const books = [{ id: 'b1', name: 'Sözler', ord: 1, sections: Array.from({ length: 6 }, (_, i) => ({ id: 's' + i, title: ['Birinci Söz', 'İkinci Söz', 'Üçüncü Söz', 'Dördüncü Söz', 'Beşinci Söz', 'Altıncı Söz'][i], ord: i + 1, pages: 8 })) },
  { id: 'b2', name: 'Mektubat', ord: 2, sections: [] }, { id: 'b3', name: "Lem'alar", ord: 3, sections: [] },
  { id: 'b10', name: 'Barla Lâhikası', ord: 10, sections: [] }, { id: 'b11', name: 'Kastamonu Lâhikası', ord: 11, sections: [] }, { id: 'b12', name: 'Emirdağ Lâhikası', ord: 12, sections: [] }];
const members = [
  { id: 'u2', name: 'Hasan Kaya', phone: '05551230002', group_id: 'g1', group: 'Merkez', role: 'talebe', daily_target: 20, today: 0, week: 0, pct: 0, last_pct: 49, last_read: addD(today, -5), streak: 0, idle: true, gun: 5 },
  { id: 'u8', name: 'Bekir Tunç', phone: '05551230008', group_id: 'g1', group: 'Merkez', role: 'talebe', daily_target: 10, today: 0, week: 0, pct: 0, last_pct: 0, last_read: null, streak: 0, idle: true, gun: 4 },
  { id: 'u3', name: 'Ömer Taş', group_id: 'g1', group: 'Merkez', role: 'talebe', daily_target: 15, today: 10, week: 10, pct: 67, last_pct: 90, last_read: today, streak: 4, idle: false },
  { id: 'u1', name: 'Ahmet Demir', phone: '05551230001', group_id: 'g1', group: 'Merkez', role: 'talebe', daily_target: 25, today: 18, week: 18, pct: 72, last_pct: 99, last_read: today, streak: 12, idle: false, gun: 0 },
  { id: 'u0', name: 'Yusuf Demir', group_id: null, group: null, role: 'baskan', daily_target: 30, today: 35, week: 35, pct: 100, last_pct: 100, last_read: today, streak: 40, idle: false },
  { id: 'u5', name: 'Yunus Arslan', group_id: 'g2', group: 'Üniversite', role: 'talebe', daily_target: 10, today: 0, week: 0, pct: 0, last_pct: 0, last_read: null, streak: 0, idle: false, okuma: false },
  { id: 'u7', name: 'Osman Kılıç', group_id: 'g2', group: 'Üniversite', role: 'talebe', daily_target: 10, today: 0, week: 0, pct: 0, last_pct: 0, last_read: null, streak: 0, idle: false, okuma: false }];
const gecen = Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(ws + 'T12:00:00Z')) / 864e5) + 1;
const overview = { week_start: ws, days_elapsed: gecen, today, is_baskan: true, members, count: 5, takipsiz: 2, pct: 60, last_pct: 85, on_track: 1, entered: 3, pages: 303, pending: 3,
  groups: [{ id: 'g1', name: 'Merkez', members: 4, pct: 35, pages: 28 }, { id: null, name: null, members: 1, pct: 100, pages: 35 }],
  gunler: Array.from({ length: 7 }, (_, i) => { const d = addD(ws, i); return { d, sayfa: d <= today ? [40, 85, 20, 63, 30, 55, 10][i] : 0, kisi: d <= today ? [2, 4, 1, 3, 2, 3, 1][i] : 0 }; }),
  kayit_eksik: [{ id: 'l1', name: 'Medrese dersi', d: addD(today, -1) }] };
// Uygulamasız kardeşlerin haftalık okuma girişi (asama26)
const okumaGirisi = () => {
  const ws = addD(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const g = (arr) => Object.fromEntries(arr.map((v, i) => [addD(ws, i), v]).filter(([d, v]) => v && d <= today));
  return { from: ws, today, is_baskan: true, groups: [{ id: 'g1', name: 'Merkez' }, { id: 'g2', name: 'Üniversite' }],
    kisiler: globalThis.__hsBos ? [] : [
      { id: 'u9', ad: 'Mehmet Kaya', phone: '05551230009', group_id: 'g1', grup: 'Merkez', takip: true, hedef: 10, gunler: g([10, 12, 5, 0, 10, 0, 0]) },
      { id: 'u7', ad: 'Ali Çelik', phone: null, group_id: 'g2', grup: 'Üniversite', takip: true, hedef: 5, gunler: g([5, 0, 8, 5, 0, 0, 0]) },
      { id: 'u5', ad: 'Yunus Arslan', phone: null, group_id: 'g2', grup: 'Üniversite', takip: false, hedef: 10, gunler: g([0, 3, 0, 0, 0, 0, 0]) }] };
};
const pending = [
  { id: 'r1', type: 'join', payload: {}, created_at: new Date().toISOString(), user_id: 'u9', full_name: 'Bekir Tunç', phone: '05551112233', is_minor: false, parent_phone: null, daily_target: 10 },
  { id: 'r2', type: 'join', payload: {}, created_at: new Date().toISOString(), user_id: 'u8', full_name: 'Yunus Arslan', phone: null, is_minor: true, parent_phone: '05559998877', daily_target: 10 },
  { id: 'r3', type: 'target', payload: { from: 20, to: 15, reason: 'sınav dönemi', weeks: 2 }, created_at: new Date().toISOString(), user_id: 'u2', full_name: 'Hasan Kaya' }];

// Program ve dersler
const wed = nextDow(3);
const feed = (mem) => ({ today, counts: { duties_pending: 2, lessons: 2 }, items: [
  { date: today, time: '20:30', kind: 'ders', title: 'Ev dersi', sub: 'Ev sahibi: Hasan Kaya · Sözler · Yirmi Dördüncü Söz', tag: 'Katılıyorsun', tone: 'ok', href: '/ev/s11' },
  { date: addD(today, 1), time: 'Gün içi', kind: 'vazife', title: 'Temizlik', sub: 'Vazife · birlikte: Ömer Taş', tag: 'Kabul', tone: 'blue', href: '/vazife' },
  { date: tue, time: '20:00', kind: 'ders', title: 'Medrese dersi', sub: 'Merkez Medrese · Çay ve ikram sende · Mektubat · Yirmi Dokuzuncu Mektup', tag: 'Nöbet', tone: 'gold', href: '/ders/l1/' + tue },
  { date: thu, time: '20:00', kind: 'ders', title: 'Medrese dersi', sub: 'Bu tarihte ders yok · Kandil programı dershanede', tag: 'Ders yok', tone: 'none', href: '/ders/l1/' + thu, cancelled: true },
  { date: thu, time: 'Gün içi', kind: 'vazife', title: 'Çay ve ikram', sub: 'Vazife · birlikte: Hasan Kaya', tag: 'Yeni', tone: 'gold', href: '/vazife' },
  { date: addD(today, 4), time: '20:30', kind: 'ders', title: 'Ev dersi · MEZUNLAR GRUBU (Perşembe)', sub: 'Ev sahibi: Numan Öztekin', tag: 'Gelemiyorsun', tone: 'none', href: '/ev/s12' },
  { date: addD(today, 8), time: 'Gün boyu', kind: 'etkinlik', title: 'Sav Okuma Programı', sub: '11 Aralık Cuma – 13 Aralık Pazar · Aa', tag: 'Kaydın onaylı', tone: 'ok', href: '/etkinlik' },
  { date: addD(today, 16), time: '14:00', kind: 'ders', title: 'Gençlik sohbeti', sub: 'Üniversite Dershanesi', tag: '', tone: 'none', href: '/ders/l2/' + addD(today, 16) }] });
const lessonEvent = (mem, id, date) => { const mgr = mem.role === 'baskan'; return { id, name: 'Medrese dersi', kind: 'medrese', date, today, active: true, valid: true, weekdays: [2, 4], freq: 'hafta', default_start: '20:00',
  start: '20:00', end: '21:45', program: [{ t: "Kur'an-ı Kerim tilaveti", m: 15 }, { t: 'Risale-i Nur dersi', m: 45 }, { t: 'Çay ve ikram', m: 15 }, { t: 'Müzakere ve soru-cevap', m: 20 }, { t: 'Tesbihat ve dua', m: 10 }],
  exception: null, place: { address: 'Merkez Medrese, Yunus Emre Mah. Gül Sk. No: 5', detail: '2. kat salon', lat: 39.77, lng: 30.52 }, rsvp_on: true, rsvp_deadline: '17:00', rsvp_closed: false,
  is_member: true, can_manage: mgr, is_baskan: mgr, can_record: mgr && date <= today, recorder: 'Ömer Taş',
  reading: { text: 'Sözler · Üçüncü Söz · 2. sayfa', book_id: 'b1', section_id: 's2', page: 2 }, cizelge: true,
  duties: [{ duty: 'Çay ve ikram', names: 'Ahmet Demir, Hasan Kaya' }],
  rsvp: { mine: null, coming: 14, guests: 3, not_coming: 2, list: mgr ? [{ id: 'u2', name: 'Hasan Kaya', status: 'geliyor', guests: 1 }, { id: 'u3', name: 'Ömer Taş', status: 'geliyor', guests: 0 }, { id: 'u4', name: 'Bekir Tunç', status: 'gelmiyor', guests: 0 }] : null },
  members: mgr ? people.map(([id, name]) => ({ id, name })) : null, log: null,
  recent: mgr ? [{ date: addD(today, -2), logged: true }, { date: addD(today, -5), logged: false }] : null }; };
const progAdmin = { today, groups: [{ id: 'g1', name: 'Merkez' }, { id: 'g2', name: 'Üniversite' }], members: people.map(([id, name]) => ({ id, name })),
  duties: [{ id: 'd1', name: 'Çay ve ikram', lesson_id: 'l1' }, { id: 'd2', name: 'Temizlik', lesson_id: null }, { id: 'd3', name: 'Lahika nöbeti', lesson_id: 'l1' }],
  lessons: [
    { id: 'l1', name: 'Medrese dersi', kind: 'medrese', weekdays: [2, 4], freq: 'hafta', start: '20:00', end: '21:45', place_address: 'Merkez Medrese', place_detail: '2. kat', place_lat: 39.77, place_lng: 30.52, group_ids: null,
      program: { items: [{ t: "Kur'an-ı Kerim tilaveti", m: 15 }, { t: 'Risale-i Nur dersi', m: 45 }, { t: 'Çay ve ikram', m: 15 }, { t: 'Müzakere', m: 20 }, { t: 'Dua', m: 10 }] }, rsvp: true, rsvp_deadline: '17:00',
      recorder_id: 'u3', recorder: 'Ömer Taş', note: null, duties: ['Çay ve ikram', 'Lahika nöbeti'], duty_ids: ['d1', 'd3'], next: tue, upcoming: [tue, thu, addD(tue, 7), addD(thu, 7)] },
    { id: 'l2', name: 'Gençlik sohbeti', kind: 'sohbet', weekdays: [7], freq: 'iki', vakit: 'ikindi', vakit_offset: 30, when: 'ikindiden 30 dk sonra', start: '15:50', end: '15:20', place_address: 'Üniversite Dershanesi', place_detail: null, place_lat: null, place_lng: null, group_ids: ['g2'],
      program: { items: [{ t: 'Sohbet', m: 60 }, { t: 'Çay ve ikram', m: 15 }, { t: 'Dua', m: 5 }] }, rsvp: true, rsvp_deadline: null, recorder_id: null, recorder: null, note: null, duties: [], duty_ids: [], next: addD(today, 16), upcoming: [addD(today, 16)] }],
  exceptions: [{ lesson_id: 'l1', lesson: 'Medrese dersi', date: thu, kind: 'iptal', title: null, note: 'Kandil programı dershanede', start: null, place_address: null, program: null }],
  home: [{ id: 'd4', name: 'Ev dersi', program: evProgram, rsvp_deadline: '17:00', next: { id: 's11', date: fri, host: 'Hasan Kaya' }, hosts: 6 }] };

// Kur'an hatmi
const HID = 'a1b2c3d4-0000-4000-8000-000000000001';
const hatimEnd = addD(today, 21);
const doneSet = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 14, 16, 17, 18, 20], freeSet = [24, 27, 29, 30];
const hname = ['Hasan Kaya', 'Ömer Taş', 'Bekir Tunç', 'Yunus Arslan', 'Yusuf Demir'];
const hatimView = (mem) => { const mgr = mem.role === 'baskan'; const cells = Array.from({ length: 30 }, (_, i) => { const n = i + 1; const done = doneSet.includes(n), free = freeSet.includes(n), mine = n === 12;
    const pages = done ? 20 : mine ? 8 : free ? (n === 27 ? 4 : 0) : [12, 3, 1, 15, 6, 9][n % 6];
    return { n, pages, done, free, mine, user_id: free ? null : mine ? 'u1' : 'u' + (n % 5 + 2), name: free ? null : mine ? 'Ahmet Demir' : hname[n % 5], done_at: done ? addD(today, -n % 7) : null, behind: !done && !free && !mine && pages <= 1, swap: n === 25 || n === 12 }; });
  return { id: HID, title: 'Şehitlerimizin ruhuna', start: addD(today, -10), end: hatimEnd, today, days_left: 21, status: 'acik', max_per: 1, swap_ok: true, swap_open: true, show_names: true, remind: true,
    dua: '21 Aralık, yatsıdan sonra · Merkez Dershane', group_ids: null, groups: [], is_member: true, can_manage: mgr, elapsed: 32, done: 15, free: 4, reading: 11, behind: 2,
    mine: [{ n: 12, pages: 8, done: false }], cells,
    offers_in: [{ id: 'w1', from_n: 25, to_n: 12, name: 'Ömer Taş', at: new Date().toISOString() }], offers_out: [],
    members: mgr ? people.map(([id, name]) => ({ id, name, count: id === 'u1' ? 1 : 0 })) : null }; };
const hatimList = [{ id: HID, title: 'Şehitlerimizin ruhuna', start: addD(today, -10), end: hatimEnd, days_left: 21, status: 'acik', done: 15, free: 4, behind: 2, mine: [{ n: 12, pages: 8, done: false }], can_take: false }];

// Etkinlik ve anket
const EID = 'b1b2c3d4-0000-4000-8000-000000000002', PID = 'c1b2c3d4-0000-4000-8000-000000000003';
const evStart = addD(today, 19), evEnd = addD(today, 21);
const campDays = [{ start: '17:00', items: [{ t: 'Varış ve yerleşme', m: 60 }, { t: 'Akşam yemeği', m: 45 }, { t: 'Yatsı namazı ve tesbihat', m: 30 }, { t: 'Tanışma sohbeti', m: 45 }] },
  { start: '06:30', items: [{ t: 'Sabah namazı ve tesbihat', m: 45 }, { t: 'Kahvaltı', m: 45 }, { t: 'Risale-i Nur dersi I', m: 120 }, { t: 'Çay ve ikram', m: 20 }, { t: 'Bireysel okuma', m: 90 }] },
  { start: '06:30', items: [{ t: 'Sabah namazı', m: 30 }, { t: 'Kahvaltı', m: 45 }, { t: 'Müzakere', m: 90 }, { t: 'Dua ve dönüş', m: 30 }] }];
const regs = [['u2', 'Hasan Kaya', 'kayitli', 1, 'aracim', 3, null, 'odedi'], ['u3', 'Ömer Taş', 'kayitli', 0, 'lazim', 0, 'u2', 'bekliyor'], ['u4', 'Bekir Tunç', 'kayitli', 0, 'lazim', 0, null, 'vakif'],
  ['u5', 'Yunus Arslan', 'kayitli', 0, 'lazim', 0, null, 'bekliyor'], ['u0', 'Yusuf Demir', 'kayitli', 2, 'aracim', 4, null, 'odedi'], ['u9', 'Kemal Sarı', 'yedek', 0, 'kendim', 0, null, 'bekliyor'], ['u8', 'Musa Er', 'yedek', 0, 'kendim', 0, null, 'bekliyor']]
  .map(([id, name, status, guests, transport, seats, driver_id, paid]) => ({ id, name, status, guests, transport, seats, driver_id, paid, parent_ok: id === 'u5' ? false : true, minor: id === 'u5', parent_phone: id === 'u5' ? '05559998877' : null, health: id === 'u4' ? 'Fıstık alerjisi var' : null, emergency: id === 'u4' ? 'Babası · 0555 111 22 33' : null }));
const eventView = (mem, live) => ({ id: EID, kind: 'kamp', title: 'Kış okuma kampı', start: live ? addD(today, -1) : evStart, end: live ? addD(today, 1) : evEnd, today, status: 'acik',
  when: live ? 'dün – yarın' : '19 Aralık – 21 Aralık', phase: live ? 'simdi' : 'once', place: { address: 'Abant Kamp Tesisleri, Bolu', detail: '2 gece konaklamalı', lat: null, lng: null },
  groups: ['Merkez', 'Üniversite'], group_ids: [], capacity: 10, deadline: addD(today, 12), open: true, fee: 'Kişi başı 750 TL · yol, yemek, konaklama', pay_info: 'Elden Hasan Kaya’ya ya da vakıf hesabına (TR00 0000 …).',
  cars: true, depart: 'Merkez Medrese · Cuma 16:00', parent_ok: true, ask_health: true, goal_title: "Haşir Risalesi'ni birlikte bitirmek", goal_pages: 1500, program: { days: campDays }, note: null,
  is_member: true, is_minor: false, can_manage: mem.role === 'baskan' || !!mem.etkinlik_sorumlusu, heads: 10, counts: { kayitli: 5, yedek: 2, belki: 3, gelmiyor: 4, yanitsiz: 12 },
  mine: { status: 'kayitli', guests: 0, transport: 'lazim', seats: 0, paid: 'bekliyor', driver: 'Hasan Kaya', passengers: null, queue: null },
  goal_done: live ? 642 : 0, my_pages: live ? 38 : 0, my_duty: live ? 'Akşam yemeği servisi · 2. ekip' : null, feedback: null,
  admin: mem.role === 'baskan' || mem.etkinlik_sorumlusu ? { regs, silent: [{ id: 'x1', name: 'Talha Yıldız' }], feedback: { n: 0, notes: [] }, duties_today: 0, duties_done: 0 } : null });
const eventList = { today, events: [{ id: EID, kind: 'kamp', title: 'Kış okuma kampı', start: evStart, end: evEnd, when: '19 Aralık – 21 Aralık', status: 'acik', place: 'Abant, Bolu', capacity: 10, heads: 10, deadline: addD(today, 12), open: true, groups: ['Merkez', 'Üniversite'], yedek: 2, mine: 'kayitli', rated: false, paid_wait: 2 },
  { id: 'd1b2c3d4-0000-4000-8000-000000000004', kind: 'sehir', title: 'Kandil gecesi okuma programı', start: addD(today, 30), end: addD(today, 30), when: '30 Aralık', status: 'acik', place: 'Merkez Medrese', capacity: null, heads: 6, deadline: null, open: true, groups: [], yedek: 0, mine: null, rated: false },
  { id: 'e1b2c3d4-0000-4000-8000-000000000005', kind: 'kamp', title: 'Yaz okuma kampı', start: addD(today, -100), end: addD(today, -97), when: 'Ağustos', status: 'acik', place: null, capacity: 30, heads: 28, deadline: null, open: false, groups: [], yedek: 0, mine: 'kayitli', my_pages: 64, rated: false }],
  polls: [{ id: PID, title: 'Bahar gezisi ne zaman olsun?', deadline: addD(today, 8), status: 'acik', event_id: null, voted: false, votes: 31, members: 52 }] };
const pollView = (mem) => ({ id: PID, title: 'Bahar gezisi ne zaman olsun?', deadline: addD(today, 8), today, status: 'acik', open: true, allow_text: true, event_id: null, is_member: true, can_manage: mem.role === 'baskan' || !!mem.etkinlik_sorumlusu, by: 'Yusuf Demir', mine: null,
  questions: [{ q: 'Hangi tarihler sana uygun?', multi: true, options: ['5–6 Nisan · Cumartesi–Pazar', '12–13 Nisan · Cumartesi–Pazar', '19–20 Nisan · Cumartesi–Pazar'] }, { q: 'Nasıl bir program olsun?', multi: false, options: ['Şehir dışı okuma gezisi', 'Medresede okuma kampı', 'Şehir içi tarihî mekân gezisi'] }],
  results: mem.role === 'baskan' || mem.etkinlik_sorumlusu ? { votes: 31, members: 52, counts: [[12, 9, 24], [17, 8, 6]], texts: ['Yayla olursa güzel olur', 'Tarihî çarşı gezilsin'] } : null });

let posts = [];
async function setup(page, mem) {
  await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
  await page.route('**/fonts.gstatic.com/**', (r) => r.abort());
  await page.route('https://pgkoackeueinxkfyoikd.supabase.co/**', async (route) => {
    const u = new URL(route.request().url()); const p = u.pathname; const m = route.request().method();
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (m !== 'GET') posts.push({ p, body: route.request().postData() });
    if (p.endsWith('/functions/v1/kuran')) {
      const q = u.searchParams; const kr = (n) => JSON.parse(fs.readFileSync(`public/kulliyat/kuran/${n}.json`, 'utf8'));
      if (q.get('mealler')) return json({ kaynak: 'acikkuran', varsayilan: 7, mealler: [{ id: 7, ad: 'Diyanet İşleri', aciklama: '' }, { id: 105, ad: 'Erhan Aktaş', aciklama: '' }] });
      if (q.get('liste')) return json({ kaynak: 'acikkuran', sureler: [[1, 'Fâtiha', 'الفاتحة', 7, 1, 1], [2, 'Bakara', 'البقرة', 286, 1, 2], [3, 'Âl-i İmrân', 'آل عمران', 200, 3, 50], [36, 'Yâsîn', 'يس', 83, 22, 440], [112, 'İhlâs', 'الإخلاص', 4, 30, 604], [113, 'Felak', 'الفلق', 5, 30, 604], [114, 'Nâs', 'الناس', 6, 30, 604]]
        .map(([id, ad, ar, ayet, cuz, sayfa]) => ({ id, ad, ar, ayet, cuz, sayfa, besmele: true, inis: id })) });
      const n = Number(q.get('sayfa'));
      const pick = n === 1 ? [[1, kr(1)]] : n === 604 ? [[112, kr(112)], [113, kr(113)], [114, kr(114)]] : [[2, kr(2).slice(0, 5)]];
      return json({ kaynak: 'acikkuran', meal: { id: 7, ad: 'Diyanet İşleri' }, sayfa: n, ayetler: pick.flatMap(([s, list]) => list.map(([a, ar, meal]) => [s, a, ar, meal, s === 112 ? ['Kul huvallahu ehad.', 'Allahus samed.', 'Lem yelid ve lem yuled.', 'Ve lem yekun lehu kufuven ehad.'][a - 1] : '', s === 112 && a === 1 ? ['1. Örnek dipnot metni.'] : []])) });
    }
    if (p.endsWith('/auth/v1/settings')) return json({ external: { google: true } });
    if (p.endsWith('/rpc/my_membership')) return json(mem);
    if (p.endsWith('/rpc/my_summary')) return json(summary);
    if (p.endsWith('/rpc/admin_overview')) return json(overview);
    if (p.endsWith('/rpc/duty_overview')) return json(dutyOverview(mem));
    if (p.endsWith('/rpc/vazife_cizelgesi')) return json(globalThis.__czBos ? { ...cizelgeMock(mem), duties: [], events: [] } : cizelgeMock(mem));
    if (p.endsWith('/rpc/vazife_cizelge_olustur')) { const b = JSON.parse(route.request().postData()); return json({ created: 4, short: 1, events: 5, dry: b.p_dry, plan: b.p_duty === 'd3'
      ? [{ date: addD(thu, 14), yer: 'Medrese dersi', name: 'Yunus Arslan' }, { date: addD(fri, 14), yer: 'Ev dersi · Merkez', name: 'Ahmet Demir' }, { date: addD(thu, 21), yer: 'Medrese dersi', name: 'Bekir Tunç' }, { date: addD(fri, 21), yer: 'Ev dersi · Merkez', eksik: 1 }]
      : [{ date: addD(thu, 14), yer: 'Medrese dersi', name: 'Ahmet Demir' }, { date: addD(thu, 21), yer: 'Medrese dersi', name: 'Ömer Taş' }, { date: addD(thu, 21), yer: 'Medrese dersi', name: 'Hasan Kaya' }, { date: addD(thu, 28), yer: 'Medrese dersi', name: 'Yusuf Demir' }] }); }
    if (p.endsWith('/rpc/vazife_ata') || p.endsWith('/rpc/vazife_bagla')) return json(null);
    if (p.endsWith('/rpc/duty_event')) return json(evEvent(JSON.parse(route.request().postData()).p_slot, mem));
    if (p.endsWith('/rpc/event_list')) return json(eventList);
    if (p.endsWith('/rpc/event_view')) return json(eventView(mem, globalThis.__live));
    if (p.endsWith('/rpc/poll_view')) return json(pollView(mem));
    if (p.endsWith('/rpc/event_register')) return json('yedek');
    if (p.includes('/rpc/event_') || p.includes('/rpc/poll_')) return json(1);
    if (p.endsWith('/rpc/hatim_list')) return json(hatimList);
    if (p.endsWith('/rpc/hatim_view')) return json(hatimView(mem));
    if (p.endsWith('/rpc/hatim_pages')) return json(13);
    if (p.includes('/rpc/hatim_')) return json(HID);
    if (p.endsWith('/rpc/push_prefs')) return json({ daily: true, quiet: true, devices: 0 });
    if (p.endsWith('/rpc/setup_status')) return json({ members: 1, pending: 0, groups: 0, lessons: 0, duties: 2, sections: 0, empty_books: [{ id: 'b1', name: 'Sözler' }, { id: 'b2', name: 'Mektubat' }, { id: 'b3', name: "Lem'alar" }] });
    if (p.endsWith('/rpc/program_feed')) return json(feed(mem));
    if (p.endsWith('/rpc/program_admin')) return json(progAdmin);
    if (p.includes('/rpc/sohbet_') || p.includes('/rpc/mesaj_') || p.endsWith('/rpc/sikayet_kapat')) {
      const body = JSON.parse(route.request().postData() || '{}'); const fn = p.split('/rpc/')[1];
      const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
      const G = 'aaaaaaaa-0000-4000-8000-000000000001', V = 'aaaaaaaa-0000-4000-8000-000000000002', D = 'aaaaaaaa-0000-4000-8000-000000000003', H = 'aaaaaaaa-0000-4000-8000-000000000004', O = 'aaaaaaaa-0000-4000-8000-000000000005', E = 'aaaaaaaa-0000-4000-8000-000000000006', DR = 'aaaaaaaa-0000-4000-8000-000000000007';
      const me = mem?.id || 'u1', baskan = mem?.role === 'baskan', kucuk = !!globalThis.__kucuk;
      if (fn === 'sohbet_sayac') return json({ sohbet: 4, gelen: 2 });
      if (fn === 'sohbet_okudum' || fn === 'sohbet_bildirim' || fn === 'sohbet_tepki' || fn === 'mesaj_sil' || fn === 'mesaj_sabitle' || fn === 'mesaj_bildir' || fn === 'sikayet_kapat' || fn === 'sohbet_ayar_kaydet') return json(null);
      if (fn === 'sohbet_yaz') return json('bbbbbbbb-0000-4000-8000-00000000000' + Math.floor(Math.random() * 9));
      if (fn === 'sohbet_ac') return json(body.p_tur === 'ders' ? DR : body.p_tur === 'etkinlik' ? E : body.p_tur === 'ozel' ? H : G);
      if (fn === 'sohbet_kisiler') return json(kucuk ? { mod: 'rehber', neden: '18 yaşından küçük kardeşler için özel mesaj kapalı; grup sohbetinde yazışabilirsin.', kisiler: [] } : { mod: 'rehber', neden: null, kisiler: [{ id: 'u0', ad: 'Yusuf Demir', rol: 'grup yöneticisi', grup: null }, { id: 'u3', ad: 'Ömer Taş', rol: 'grup rehberi', grup: 'Merkez' }] });
      if (fn === 'sohbet_listem') return json({ ben: { id: me, kucuk, baskan }, ayar: { vakif_acik: true, grup_acik: true, yorum_acik: true, ozel: 'rehber' }, odalar: [
        { id: D, tur: 'duyuru', baslik: 'Vakıf duyuruları', alt: 'Yalnızca grup yöneticileri yazar', son_at: ago(150), son_metin: 'Cuma kandil programı dershanede', son_kim: 'Yusuf', son_ben: false, okunmamis: 0, bildirim: 'varsayilan', uye: true },
        { id: G, tur: 'grup', baslik: 'Merkez grubu', alt: '14 kardeş · rehber Ömer Taş', son_at: ago(25), son_metin: '@Ahmet Demir kitabın bende kalmış, yarın getiriyorum.', son_kim: 'Bekir', son_ben: false, okunmamis: 3, bildirim: 'varsayilan', uye: true },
        { id: V, tur: 'vakif', baslik: 'Merkez Medrese · herkes', alt: '52 kardeş', son_at: ago(260), son_metin: 'Kampa araç ayarlandı mı?', son_kim: 'Hasan', son_ben: false, okunmamis: 0, bildirim: 'kapali', uye: true },
        ...(baskan ? [{ id: 'aaaaaaaa-0000-4000-8000-000000000008', tur: 'grup', baslik: 'Üniversite', alt: '9 kardeş · rehber Mustafa Er', son_at: ago(600), son_metin: 'Selamün aleyküm', son_kim: 'Mustafa', son_ben: false, okunmamis: 0, bildirim: 'varsayilan', uye: false }] : []),
        { id: DR, tur: 'ders', baslik: 'Haftalık Sözler dersi', alt: 'Ders yorumları', ref_date: today, son_at: ago(70), son_metin: 'Bu hafta gelemiyorum, dualarınızı bekliyorum.', son_kim: 'Mustafa', son_ben: false, okunmamis: 1, bildirim: 'varsayilan', uye: true },
        { id: E, tur: 'etkinlik', baslik: 'Kış okuma kampı', alt: 'Soru-cevap', son_at: ago(1500), son_metin: 'Cuma akşamı geç katılabilir miyim?', son_kim: 'Kerem', son_ben: false, okunmamis: 0, bildirim: 'varsayilan', uye: true },
        ...(kucuk ? [] : [{ id: H, tur: 'ozel', baslik: 'Hasan Kaya', alt: 'Merkez', karsi: { id: 'u2', ad: 'Hasan Kaya', tel: '05551230002' }, son_at: ago(1300), son_metin: 'Geçmiş olsun, Rabbim şifa versin.', son_kim: 'Ahmet', son_ben: true, son_d: 'u', okunmamis: 0, bildirim: 'varsayilan', uye: true }]) ] });
      if (fn === 'sohbet_mesajlar') {
        const id = body.p_sohbet;
        const uy = [{ id: 'u3', ad: 'Ömer Taş' }, { id: 'u2', ad: 'Hasan Kaya' }, { id: 'u4', ad: 'Bekir Tunç' }, { id: 'u0', ad: 'Yusuf Demir' }];
        const M = (o) => ({ yanit: null, ek: null, soru: false, sabit: false, silindi: false, tepki: null, cevaplandi: null, rol: null, ...o });
        if (id === G) return json({ oda: { id: G, tur: 'grup', mod: baskan, yazamaz: null, ben: me, bildirim: 'varsayilan', group_id: 'g1', uyeler: uy, baslik: 'Merkez grubu', alt: '14 kardeş · rehber Ömer Taş' },
          sabit: [{ id: 'm0', metin: "Bu hafta İkinci Mebhas'tan devam ediyoruz" }], daha: true, mesajlar: [
          M({ id: 'm0', uid: 'u0', ad: 'Yusuf Demir', rol: 'grup yöneticisi', metin: "Bu hafta İkinci Mebhas'tan devam ediyoruz. Kitabınızı getirmeyi unutmayın.", sabit: true, at: ago(60 * 27), ek: { t: 'duyuru', onemli: false } }),
          M({ id: 'm1', uid: 'u3', ad: 'Ömer Taş', rol: 'grup rehberi', metin: 'Yarın dersten önce çay bende. Kurabiye getirebilecek olan var mı?', at: ago(95), tepki: [{ e: '👍', n: 3, ben: true, kim: 'Sen, Bekir, Mustafa' }, { e: '❤️', n: 1, ben: false, kim: 'Hasan' }] }),
          M({ id: 'm2', uid: 'u2', ad: 'Hasan Kaya', metin: 'Ben getiririm inşallah.', at: ago(92), yanit: { id: 'm1', ad: 'Ömer Taş', metin: 'Yarın dersten önce çay bende. Kurabiye getirebilecek olan var mı?' } }),
          M({ id: 'm3', uid: 'u0', ad: 'Yusuf Demir', rol: 'grup yöneticisi', metin: '', at: ago(80), ek: { t: 'program', tur: 'ev', baslik: 'Ev dersi · Hasan Kaya', alt: 'Cuma · 19:40 · Yenimahalle', href: '/ev/x' } }),
          M({ id: 'm4', uid: me, ad: 'Ahmet Demir', metin: 'Günün okumasından. Hayırlı akşamlar kardeşlerim.', at: ago(60), ek: { t: 'alinti', kitap: 'Sözler', bolum: 'Birinci Söz', metin: 'İşte rahmet seni ey insan! O Müstağni-i Ale’l-ıtlak’ın ve Sultan-ı Sermedî’nin huzuruna çıkarır ve ona dost yapar ve ona muhatap eder ve sevgili bir abd vaziyetini verir.', href: '/oku/1/1' }, tepki: [{ e: '🤲', n: 5, ben: false, kim: 'Ömer, Hasan, Bekir, Yusuf, Mustafa' }, { e: '🌹', n: 2, ben: false, kim: 'Kerem, Osman' }], d: { t: 13, u: 11, o: 5 } }),
          M({ id: 'm5', uid: 'u4', ad: 'Bekir Tunç', metin: '@Ahmet Demir kitabın bende kalmış, yarın getiriyorum.', at: ago(25) }),
          M({ id: 'm6', uid: 'u2', ad: 'Hasan Kaya', metin: 'Bu mesaj silindi', silindi: true, at: ago(20) }),
        ] });
        if (id === H) return json({ oda: { id: H, tur: 'ozel', mod: false, yazamaz: null, ben: me, bildirim: 'varsayilan', uyeler: null, baslik: 'Hasan Kaya', alt: 'Merkez', karsi: { id: 'u2', ad: 'Hasan Kaya', tel: '05551230002' } }, sabit: [], daha: false, mesajlar: [
          M({ id: 'p1', uid: me, ad: 'Ahmet Demir', metin: 'Selamün aleyküm Hasan kardeşim, nasılsın? Seni derste göremedik, inşallah iyisindir.', at: ago(1340), d: { t: 1, u: 1, o: 1 } }),
          M({ id: 'p2', uid: 'u2', ad: 'Hasan Kaya', metin: 'Aleyküm selam abi. Annem hastaydı, bu hafta biraz aksattım.', at: ago(1325) }),
          M({ id: 'p3', uid: 'u2', ad: 'Hasan Kaya', metin: 'Dua ederseniz sevinirim.', at: ago(1324), tepki: [{ e: '🤲', n: 1, ben: true, kim: 'Sen' }] }),
          M({ id: 'p4', uid: me, ad: 'Ahmet Demir', metin: 'Geçmiş olsun, Rabbim şifa versin. Cuma ev dersinde görüşürüz inşallah.', at: ago(1300), d: { t: 1, u: 1, o: 0 } }) ] });
        if (id === D) return json({ oda: { id: D, tur: 'duyuru', mod: baskan, yazamaz: baskan ? null : 'Duyurulara yalnızca grup yöneticileri yazar.', ben: me, bildirim: 'varsayilan', uyeler: null, baslik: 'Vakıf duyuruları', alt: 'Yalnızca grup yöneticileri yazar' }, sabit: [], daha: false, mesajlar: [
          M({ id: 'd1', uid: 'u0', ad: 'Yusuf Demir', rol: 'grup yöneticisi', metin: 'Cuma kandil programı dershanede, yatsıdan sonra. Herkesi bekleriz.', at: ago(150), ek: { t: 'duyuru', onemli: true }, tepki: [{ e: '🤲', n: 12, ben: false, kim: '…' }] }) ] });
        if (id === DR) return json({ oda: { id: DR, tur: 'ders', mod: baskan, yazamaz: null, ben: me, bildirim: 'varsayilan', ref_id: 'l1', ref_date: today, uyeler: uy, baslik: 'Haftalık Sözler dersi', alt: 'Ders yorumları', href: '/ders/l1/' + today }, sabit: [], daha: false, mesajlar: [
          M({ id: 'y1', uid: 'u0', ad: 'Yusuf Demir', rol: 'grup yöneticisi', metin: "Bu hafta İkinci Mebhas'tan devam ediyoruz. Kitabınızı getirmeyi unutmayın.", sabit: true, at: ago(140), tepki: [{ e: '👍', n: 6, ben: true, kim: 'Sen, …' }] }),
          M({ id: 'y2', uid: 'u2', ad: 'Hasan Kaya', metin: "Yenimahalle'den geçiyorum, arabada 3 kişilik yer var.", at: ago(110), tepki: [{ e: '❤️', n: 3, ben: false, kim: 'Bekir, Osman, Kerem' }] }),
          M({ id: 'y3', uid: 'u4', ad: 'Bekir Tunç', metin: 'Beni de alırsan sevinirim, durakta beklerim.', at: ago(100), yanit: { id: 'y2', ad: 'Hasan Kaya', metin: "Yenimahalle'den…" } }),
          M({ id: 'y4', uid: 'u9', ad: 'Mustafa Er', metin: 'Bu hafta gelemiyorum, dualarınızı bekliyorum.', at: ago(70), tepki: [{ e: '🤲', n: 5, ben: false, kim: '…' }] }) ] });
        if (id === E) return json({ oda: { id: E, tur: 'etkinlik', mod: baskan, yazamaz: null, ben: me, bildirim: 'varsayilan', ref_id: 'e1', org: 'u0', uyeler: uy, baslik: 'Kış okuma kampı', alt: 'Soru-cevap', href: '/etkinlik/e1' }, sabit: [], daha: false, mesajlar: [
          M({ id: 'q1', uid: 'u7', ad: 'Emre Şahin', metin: 'Uyku tulumu getirmek gerekiyor mu?', soru: true, cevaplandi: true, at: ago(1600) }),
          M({ id: 'q1c', uid: 'u0', ad: 'Yusuf Demir', rol: 'grup yöneticisi', metin: 'Gerek yok, yatak takımı veriliyor. Havlu ve terlik getirin yeter.', at: ago(1580), yanit: { id: 'q1', ad: 'Emre Şahin', metin: 'Uyku tulumu…' }, tepki: [{ e: '👍', n: 4, ben: false, kim: '…' }] }),
          M({ id: 'q2', uid: 'u8', ad: 'Kerem Aydın', metin: 'Cuma akşamı işten çıkıp geç katılabilir miyim?', soru: true, cevaplandi: false, at: ago(1500) }),
          M({ id: 'q3', uid: 'u6', ad: 'Osman Kılıç', metin: 'Geçen yılki kamptan aklımda en çok sabah namazından sonraki dersler kaldı. Bu yıl da inşallah.', at: ago(4300), tepki: [{ e: '🌹', n: 7, ben: false, kim: '…' }, { e: '🤲', n: 3, ben: true, kim: 'Sen, …' }] }) ] });
        return json({ oda: { id, tur: 'vakif', mod: false, yazamaz: null, ben: me, bildirim: 'kapali', uyeler: uy, baslik: 'Merkez Medrese · herkes', alt: '52 kardeş' }, sabit: [], daha: false, mesajlar: [] });
      }
      if (fn === 'mesaj_gorenler') {
        const ad = ['Ömer Taş', 'Hasan Kaya', 'Bekir Tunç', 'Yusuf Demir', 'Mustafa Er', 'Kerem Aydın', 'Osman Kılıç', 'Emre Şahin', 'İbrahim Çelik', 'Yunus Arslan', 'Mehmet Ali Yıldırımoğlu', 'Ali Rıza Koç', 'Selim Uçar'];
        const L = (o, u, n) => ad.slice(0, n).map((a, i) => ({ id: 'u' + (i + 2), ad: a, d: i < o ? 'o' : i < o + u ? 'u' : 'g' }));
        if (body.p_mesaj === 'p4' || body.p_mesaj === 'p1') return json({ liste: [{ id: 'u2', ad: 'Hasan Kaya', d: body.p_mesaj === 'p1' ? 'o' : 'u' }], duyuru: false });
        if (body.p_mesaj === 'd1') return json({ liste: L(8, 3, 14).filter((x) => x.ad !== 'Yusuf Demir'), duyuru: true });
        return json({ liste: L(5, 6, 13), duyuru: false });
      }
      if (fn === 'sohbet_ayar_get') return json({ ayar: { vakif_acik: true, grup_acik: true, yorum_acik: true, ozel: 'rehber' }, kucuk: 3, sikayetler: [{ id: 'k1', mesaj_id: 'm9', metin: 'Bu kardeşin dediği hiç doğru değil, saçmalıyor.', yazan: 'Kerem Aydın', bildiren: 'Osman Kılıç', neden: null, at: ago(300), sohbet: G, oda: 'Merkez grubu' }] });
      return json(null);
    }
    if (p.endsWith('/rpc/okuma_raporu')) { const b = JSON.parse(route.request().postData() || '{}'); const t = b.p_to > today ? today : b.p_to, f = b.p_from;
      const days = []; for (let d = f; d <= t; d = addD(d, 1)) days.push(d);
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const names = ['Ahmet Demir', 'Hasan Kaya', 'Ömer Taş', 'Bekir Tunç', 'Yunus Arslan', 'Yusuf Demir', 'Mehmet Ali Yıldırımoğlu', 'Osman Kılıç', 'Mustafa Er', 'İbrahim Çelik', 'Kerem Aydın', 'Emre Şahin'];
      const prof = [0.95, 0.8, 0.55, 0.35, 0.15, 0.9, 0.7, 0, 0.6, 0.85, 0.5, 0.75];
      const members = names.map((name, j) => { const tg = [25, 20, 15, 10, 20, 30, 15, 10, 20, 25, 15, 20][j]; const joined = j === 10 ? addD(today, -9) : '2026-06-01';
        const p = days.map((d) => { if (d < joined) return 0; const x = rnd(); if (x > prof[j] + 0.05) return 0; if (d === today && x > 0.5) return 0; return x < prof[j] * 0.75 ? tg + Math.round(rnd() * 8) : Math.max(1, Math.round(tg * rnd() * 0.8)); });
        return { id: 'u' + (j + 1), name, group: j % 3 === 0 ? 'Üniversite' : 'Merkez', role: j === 5 ? 'baskan' : 'talebe', phone: j % 2 ? null : '0555123000' + j, joined, target: tg,
          p, t: days.map((d) => (j === 1 && d < addD(today, -10) ? 15 : tg)), k: j % 4 === 0 ? 40 : 0, last: j === 7 ? addD(today, -40) : addD(today, -(j % 3)) }; });
      const takipte = members.filter((x) => x.name !== 'Yunus Arslan' && x.name !== 'Osman Kılıç');  // okuma takibi dışında iki kardeş
      if (mem?.is_lead && mem.role !== 'baskan') return json({ from: f, to: t, today, is_baskan: false, takipsiz: 2, members: takipte.filter((x) => x.group === 'Merkez'), groups: [{ id: 'g1', name: 'Merkez' }] });
      const secili = b.p_group === '00000000-0000-0000-0000-000000000000' ? takipte.slice(-2).map((x) => ({ ...x, group: null })) : b.p_group === 'g1' ? takipte.filter((x) => x.group === 'Merkez') : b.p_group === 'g2' ? takipte.filter((x) => x.group === 'Üniversite') : takipte;
      return json({ from: f, to: t, today, is_baskan: true, takipsiz: 2, grupsuz: 2, members: secili, groups: [{ id: 'g1', name: 'Merkez' }, { id: 'g2', name: 'Üniversite' }] }); }
    if (p.endsWith('/rpc/bahce')) { const g = globalThis.__bahceG ?? 13, rich = g >= 40;
      const tr = Array.from({ length: 23 }, (_, i) => [[0, 2, 5, 9, 15, 22, 33, 41, 7, 1, 12, 27][i % 12] + (i > 11 ? 3 : 0), i % 3 === 0, i % 5 === 0 ? 2 : i % 4 === 0 ? 1 : 0]);
      return json({ target: 25, goal_days_before: g, today_pages: 18, cycles: rich ? ['2026-10-02'] : [], week_pages: 18, weeks_met: 3, cuz_done: rich ? 3 : 1,
        books: rich ? [{ name: 'Sözler', done_on: '2026-09-14' }, { name: 'Lem\'alar', done_on: '2026-11-20' }] : [], growing: { name: 'Mektubat', frac: 0.42 },
        vakif: { trees: tr, month_pages: 9184, cuz_done: 46 } }); }
    if (p.endsWith('/rpc/vakit_bildirim_get')) return json({ prefs: { imsak: { on: true, before: 15 }, cuma: { on: true, before: 45 }, ...(globalThis.__durum ? { durum: { on: true, before: 0 } } : {}) } });
    if (p.endsWith('/rpc/vakit_bildirim_save')) { const b = JSON.parse(route.request().postData()); return json({ prefs: b.p_prefs }); }
    if (p.endsWith('/rpc/lugat_list')) return json(mem.role === 'baskan' ? { hikmet: 'gaye ve fayda gözetme; her şeyin bir maksatla yaratılması' } : {});
    if (p.endsWith('/rpc/lugat_save')) { const b = JSON.parse(route.request().postData()); return json({ [b.p_kelime]: b.p_anlam }); }
    if (p.endsWith('/rpc/my_data_export')) return json({ uygulama: 'Nur Takip', okumalar: [] });
    if (p.endsWith('/rpc/delete_my_account')) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Vakfın tek grup yöneticisi sensin. Önce Talebeler ekranından bir kardeşi grup yöneticisi yap, sonra hesabını sil.' }) });
    if (p.endsWith('/rpc/vakitler')) return json({ ok: true, own: true, city: 'Eskişehir', date: today, imsak: '06:24', gunes: '07:53', ogle: '12:52', ikindi: '15:20', aksam: '17:41', yatsi: '19:05' });
    if (p.endsWith('/rpc/lesson_event')) { const b = JSON.parse(route.request().postData()); return json(lessonEvent(mem, b.p_lesson, b.p_date)); }
    if (p.endsWith('/rpc/lesson_log_save')) return json({ id: 'x', logged: 3 });
    if (p.endsWith('/rpc/lesson_remind_rsvp')) return json(2);
    if (p.includes('/rpc/lesson_')) return json(null);
    if (p.endsWith('/rpc/oneri_listem')) return json(globalThis.__oneriBos ? [] : [
      { id: 'o1', tur: 'oneri', alan: 'Program ve dersler', metin: 'Ders sayfasında kitabın kaldığımız sayfası da yazsa hazırlanmak kolay olur.', isimsiz: false, durum: 'planlandi', cevap: 'Güzel fikir, önümüzdeki hafta ekliyoruz inşallah.', cevap_at: new Date().toISOString(), at: new Date(Date.now() - 86400000 * 2).toISOString() },
      { id: 'o2', tur: 'sorun', alan: 'Namaz vakitleri', metin: 'Kıble pusulası telefonumda biraz geç dönüyor.', isimsiz: true, durum: 'yeni', cevap: null, cevap_at: null, at: new Date().toISOString() }]);
    if (p.endsWith('/rpc/oneri_yonetim')) return json({ yeni: 2, list: [
      { id: 'o3', tur: 'oneri', alan: 'Ana sayfa ve okuma kaydı', metin: 'Haftalık özet bildirimi gelse, cuma akşamı kaç sayfa okuduğumuzu görsek güzel olur. Bir de bayram günlerinde hedef düşürülebilse.', durum: 'yeni', cevap: null, at: new Date().toISOString(), mine: false, kim: 'Hasan Kaya', silinmis: false },
      { id: 'o4', tur: 'sorun', alan: 'Namaz vakitleri', metin: 'Kıble pusulası telefonumda biraz geç dönüyor.', durum: 'yeni', cevap: null, at: new Date().toISOString(), mine: false, kim: null, silinmis: false },
      { id: 'o5', tur: 'tesekkur', alan: null, metin: 'Nur Bahçesi çok güzel olmuş, çocuklar da çok sevdi. Allah razı olsun.', durum: 'okundu', cevap: 'Allah sizden de razı olsun.', at: new Date(Date.now() - 86400000 * 3).toISOString(), mine: false, kim: 'Bekir Tunç', silinmis: false },
      { id: 'o6', tur: 'oneri', alan: 'Ev dersi', metin: 'Ev dersinde ikram sırası da tutulabilir mi?', durum: 'planlandi', cevap: 'İnşallah bakacağız.', at: new Date(Date.now() - 86400000 * 6).toISOString(), mine: false, kim: 'Ömer Taş', silinmis: false }] });
    if (p.endsWith('/rpc/oneri_sayac')) return json(2);
    if (p.endsWith('/rpc/etkinlik_sorumlulari')) return json([{ id: 'u3', name: 'Ömer Taş' }]);
    if (p.endsWith('/rpc/hedef_belirle')) return json(12);
    if (p.endsWith('/rpc/hesapsiz_idler')) return json(globalThis.__hs || []);
    if (p.endsWith('/rpc/okuma_girisi')) return json(okumaGirisi());
    if (p.endsWith('/rpc/okuma_girisi_kaydet')) return json(2);
    if (p.includes('/rpc/uygulamasiz_') || p.endsWith('/rpc/vazife_yerine') || p.endsWith('/rpc/hatim_yerine')) return json(p.endsWith('uygulamasiz_ekle') ? 'u9' : null);
    if (p.endsWith('/rpc/member_detail') && globalThis.__hs && (route.request().postData() || '').includes('u9')) return json({ id: 'u9', name: 'Mehmet Kaya', phone: '05551230009', role: 'talebe', group_id: 'g1', group: 'Merkez', daily_target: 10, is_minor: false, parent_approved: false, okuma_takibi: true, hesapsiz: true, ekleyen: 'Yusuf Demir',
      today: 0, weeks: [], kinds: {}, streak: 0, longest: 0, last_read: null, book: null, section: null, pending_target: null });
    if (p.endsWith('/rpc/uye_listesi') && globalThis.__hs) return json([
      { id: 'u1', name: 'Ahmet Demir', phone: '05551230001', group_id: 'g1', group: 'Merkez', role: 'talebe', is_minor: false, rehber: null, etkinlik: false, vazife: ['Lahika nöbeti'], ders: [] },
      { id: 'u9', name: 'Mehmet Kaya', phone: '05551230009', group_id: 'g1', group: 'Merkez', role: 'talebe', is_minor: false, hesapsiz: true, vazife: [], ders: [] },
      { id: 'u7', name: 'Ali Çelik', phone: null, group_id: 'g2', group: 'Üniversite', role: 'talebe', is_minor: false, hesapsiz: true, vazife: [], ders: [] },
      { id: 'u2', name: 'Hasan Kaya', phone: '05551230002', group_id: 'g1', group: 'Merkez', role: 'talebe', is_minor: false, rehber: null, etkinlik: true, vazife: [], ders: ['Medrese dersi'] },
      { id: 'u5', name: 'Yunus Arslan', phone: null, group_id: 'g2', group: 'Üniversite', role: 'talebe', is_minor: true, okuma: false, hesapsiz: true, vazife: [], ders: [] },
      { id: 'u0', name: 'Yusuf Demir', phone: '05551230000', group_id: 'g1', group: 'Merkez', role: 'baskan', is_minor: false, rehber: null, etkinlik: false, vazife: [], ders: [] }]);
    if (p.endsWith('/rpc/uye_listesi')) return json([
      { id: 'u1', name: 'Ahmet Demir', phone: '05551230001', group_id: 'g1', group: 'Merkez', role: 'talebe', is_minor: false, rehber: null, etkinlik: false, vazife: ['Ev dersi · Merkez', 'Lahika nöbeti'], ders: [] },
      { id: 'u4', name: 'Bekir Tunç', phone: '05551230004', group_id: 'g2', group: 'Üniversite', role: 'talebe', is_minor: false, rehber: null, etkinlik: false, vazife: [], ders: [] },
      { id: 'u2', name: 'Hasan Kaya', phone: '05551230002', group_id: 'g1', group: 'Merkez', role: 'talebe', is_minor: false, rehber: null, etkinlik: true, vazife: [], ders: ['Medrese dersi'] },
      { id: 'u5', name: 'Yunus Arslan', phone: null, group_id: null, group: null, role: 'talebe', is_minor: true, rehber: null, etkinlik: false, okuma: false, vazife: [], ders: [] },
      { id: 'u3', name: 'Ömer Taş', phone: null, group_id: 'g1', group: 'Merkez', role: 'talebe', is_minor: false, rehber: 'Merkez', etkinlik: false, vazife: [], ders: [] },
      { id: 'u0', name: 'Yusuf Demir', phone: '05551230000', group_id: 'g1', group: 'Merkez', role: 'baskan', is_minor: false, rehber: null, etkinlik: false, vazife: [], ders: [] }]);
    if (p.endsWith('/rpc/uye_yetkileri')) return json({ id: 'u2', name: 'Hasan Kaya', role: 'talebe', is_minor: false, ben: false, yonetici_sayisi: 2,
      group: { id: 'g1', name: 'Merkez', lead_id: 'u3', lead: 'Ömer Taş' }, rehber_diger: [], etkinlik: true,
      vazifeler: [{ id: 'd3', name: 'Lahika nöbeti', ev: false, on: false, diger: 'Ahmet Demir' }, { id: 'd1', name: 'Çay ve ikram', ev: false, on: false, diger: null }, { id: 'd4', name: 'Ev dersi · Merkez', ev: true, on: false, diger: 'Ahmet Demir' }],
      dersler: [{ id: 'l1', name: 'Medrese dersi', on: true, diger: null }, { id: 'l2', name: 'İhlas dersi', on: false, diger: 'Yusuf Demir' }] });
    if (p.endsWith('/rpc/uye_yetki_ver')) return json(null);
    if (p.endsWith('/rpc/okuma_takibi_kaydet')) return json(1);
    if (p.endsWith('/rpc/okuma_takibi_ayarla')) return json(null);
    if (p.endsWith('/rpc/member_detail') && (route.request().postData() || '').includes('u5')) return json({ id: 'u5', name: 'Yunus Arslan', phone: '05551230005', role: 'talebe', group_id: 'g1', group: 'Merkez', daily_target: 10, is_minor: false, parent_approved: true, okuma_takibi: false,
      today: 0, weeks: [], kinds: {}, streak: 0, longest: 0, last_read: null, book: null, section: null, pending_target: null });
    if (p.endsWith('/rpc/member_detail')) return json({ id: 'u2', name: 'Hasan Kaya', phone: '05551230002', role: 'talebe', group_id: 'g1', group: 'Merkez', daily_target: 20, is_minor: false, parent_approved: true, okuma_takibi: true,
      today: 0, weeks: [], kinds: {}, streak: 0, longest: 9, last_read: null, book: null, section: null, pending_target: null });
    if (p.endsWith('/rpc/etkinlik_sorumlularini_kaydet')) return json(1);
    if (p.includes('/rpc/oneri_')) return json(null);
    if (p.endsWith('/rpc/ev_dersi_yonet')) return json(evYonet());
    if (p.endsWith('/rpc/ev_dersi_ayarla')) return json('d4');
    if (p.endsWith('/rpc/ev_sira_olustur')) return json({ created: 6, last: addD(fri, 35) });
    if (p.includes('/rpc/ev_')) return json(null);
    if (p.includes('/rpc/duty_')) return json({ created: 6, short: 0, dates: 3, people: 6 });
    if (p.endsWith('/rpc/pending_requests')) return json(globalThis.__hs ? pending.map((r) => r.id === 'r1' ? { ...r, full_name: 'Mehmet Kaya', phone: '05551230009', esles: { id: 'u9', ad: 'Mehmet Kaya', phone: '05551230009', grup: 'Merkez', gun: 18, vazife: 3, cuz: 1 } } : r) : pending);
    if (p.endsWith('/rpc/lookup_invite')) return json({ vakif_name: 'Merkez Medrese' });
    if (p.endsWith('/rest/v1/books')) return json(books);
    if (p.endsWith('/rest/v1/groups')) return json(globalThis.__gruplar ? [{ id: 'g1', name: 'Merkez', lead_id: 'u3', is_minor_group: false, has_home_lesson: true }, { id: 'g2', name: 'Üniversite', lead_id: null, is_minor_group: false, has_home_lesson: false }] : []);
    if (p.endsWith('/rest/v1/duties')) return json([{ id: 'd4', group_id: 'g1' }]);
    if (p.endsWith('/rest/v1/duty_managers')) return json([{ duty_id: 'd4', user_id: 'u1' }]);
    if (p.endsWith('/rest/v1/inbox') && globalThis.__dersBitti) return json([{ id: 'i9', kind: 'program', title: 'Ders bitti: Medrese dersi', body: 'Nerede kaldınız, kimler geldi? Kaydı girince kaldığınız yer bir sonraki derste herkese görünür.', read: false, created_at: new Date().toISOString(), link: '/ders/l1/' + today }, { id: 'i8', kind: 'program', title: 'Medrese dersi: katılımını bildir', body: '3 Aralık Perşembe 20:00. Gelip gelmeyeceğini ve yanında misafir olup olmadığını bildirir misin?', read: true, created_at: new Date(Date.now() - 3600e3 * 5).toISOString(), link: '/ders/l1/' + today }]);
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
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  const ctx = await browser.newContext({ viewport: { width: opts.w || 390, height: opts.h || 844 }, deviceScaleFactor: opts.dsf || 2, colorScheme: opts.dark ? 'dark' : 'light', ...(opts.ua ? { userAgent: opts.ua } : {}), ...(opts.perm ? { permissions: opts.perm } : {}) });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  page.on('console', (msg) => { if (msg.type() === 'error' && !msg.text().includes('ERR_FAILED')) errors.push(name + ' console: ' + msg.text()); });
  globalThis.__live = !!opts.live;
  await setup(page, mem);
  await page.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 3; setTimeout(() => this.onclose && this.onclose({}), 30); } send() {} close() {} }; });
  await page.addInitScript(([s, mode, extra]) => { if (s) localStorage.setItem('nt_session', JSON.stringify(s)); if (mode) localStorage.setItem('nt_mode', JSON.stringify(mode)); for (const [k, v] of Object.entries(extra || {})) localStorage.setItem(k, JSON.stringify(v)); }, [mem ? session : null, opts.mode || null, opts.store || null]);
  if (opts.init) await page.addInitScript(opts.init);
  await page.goto('http://localhost:4173/' + (hash || ''));
  await page.waitForTimeout(700);
  if (opts.act) await opts.act(page);
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (over) { const w = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 4).map((e) => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right) + ' ' + (e.textContent || '').slice(0, 30))); errors.push(name + ': yatay taşma ' + JSON.stringify(w)); }
  await page.screenshot({ path: `shots/${name}.png`, fullPage: !!opts.full });
  await ctx.close();
}
fs.mkdirSync('shots', { recursive: true });
await shot('01-giris', null, '');
await shot('01b-giris-koyu', null, '', { dark: true });
await shot('01c-giris-uzun', null, '', { w: 412, h: 915 });
await shot('01d-giris-sifre', null, '', { act: async (p) => { await p.getByText('Şifreyle giriş').click(); await p.waitForTimeout(200); } });
await shot('02-katil', { ...memTalebe, status: 'none', full_name: 'ahmet' }, '', { act: async (p) => { await p.fill('#kod', '482915'); await p.click('text=Devam'); await p.waitForTimeout(300); } });
await shot('03-kurulum', { ...memTalebe, status: 'none' }, '#/kurulum');
await shot('04-ana', memTalebe, '#/', { full: true });
await shot('05-okuma-ekle', memTalebe, '#/', { act: async (p) => { await p.click('.fab'); await p.waitForTimeout(300); } });
// Son günlerin hedefi (9 Aralık): ana sayfada tek dokunuşla geçmiş günü tamamla; + ile pencere o günle açılır; pencerede "Nasıl" yok
await shot('05b-son-gunler-tamamla', memTalebe, '#/', { act: async (p) => {
  await p.locator('.hero .sg-ok').first().click(); await p.waitForTimeout(500);
  const t = await p.locator('.toast').first().textContent(); if (!/15 sayfa eklendi.*hedefin tamam/.test(t || '')) throw new Error('son gün: ' + t);
} });
await shot('05c-son-gunler-arti', memTalebe, '#/', { act: async (p) => {
  await p.locator('.hero .sg-ekle').nth(2).click(); await p.waitForTimeout(300);
  await p.fill('.hero .sg-inp', '12'); await p.click('.hero .sg-yaz button[type=submit]'); await p.waitForTimeout(500);
  const t = await p.locator('.toast').first().textContent(); if (!/12 sayfa eklendi/.test(t || '')) throw new Error('satırda sayı: ' + t);
} });
await shot('05d-pencere-satir', memTalebe, '#/', { act: async (p) => {
  await p.click('.fab'); await p.waitForTimeout(300);
  if (await p.locator('.sheet >> text=Dinledim').count()) throw new Error('Dinledim hâlâ var');
  if (await p.locator('.sheet >> text=Ne zaman').count()) throw new Error('Ne zaman hâlâ var');
  const ilk = await p.locator('.sheet .sg-r .sg-gun b').first().textContent(); if (ilk !== 'Bugün') throw new Error('ilk satır: ' + ilk);
  await p.locator('.sheet .sg-ekle').first().click(); await p.waitForTimeout(200);
} });
await shot('06-kaydet', memTalebe, '#/', { act: async (p) => { await p.click('.fab'); await p.waitForTimeout(200); await p.locator('.sheet .sg-ok').first().click(); await p.waitForTimeout(500); const t = await p.locator('.toast').first().textContent(); if (!/Bugün: 7 sayfa eklendi/.test(t || '')) throw new Error('bugün: ' + t); } });
await shot('07-kutuphane', memTalebe, '#/kulliyat', { full: true, store: { nt_oku_pos: { '1/1': 1, '1/2': 1, '1/3': 0.5, '9/2': 0.4 }, nt_oku_last: { b: 1, s: 3 } } });
await shot('07a-kutuphane-ilk', memTalebe, '#/kulliyat');
await shot('07b-raf-risale', memTalebe, '#/kulliyat', { store: { nt_oku_pos: { '1/1': 1, '1/2': 1, '1/3': 0.5, '9/2': 0.4 } }, act: async (p) => { await p.click('.kt-raf.risale'); await p.waitForTimeout(300); } });
await shot('07b2-raf-risale-alt', memTalebe, '#/kulliyat', { act: async (p) => { await p.click('.kt-raf.risale'); await p.waitForTimeout(300); await p.evaluate(() => { const s = document.querySelector('.sheet'); s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(200); } });
await shot('07c-kuran', memTalebe, '#/kuran', { full: true, store: { nt_kuran_son: { p: 2, at: 1 } } });
await shot('07c2-kuran-cuz', memTalebe, '#/kuran', { act: async (p) => { await p.click('.seg button >> nth=1'); await p.waitForTimeout(200); } });
await shot('07c3-kuran-sayfa', memTalebe, '#/kuran/2', { full: true });
await shot('07c4-kuran-fatiha', memTalebe, '#/kuran/1', { full: true });
await shot('07c5-kuran-meal', memTalebe, '#/kuran/604', { full: true, store: { nt_kuran_ayar: { gor: 'ikisi', boy: 1, okunus: true } } });
await shot('07c7-kuran-gorunum', memTalebe, '#/kuran/604', { act: async (p) => { await p.click('[aria-label="Görünüm"]'); await p.waitForTimeout(400); } });
await shot('07c6-kuran-koyu', memTalebe, '#/kuran/604', { store: { nt_theme: 'dark' } });
await shot('07d-raf-hadis', memTalebe, '#/kulliyat', { act: async (p) => { await p.click('.kt-raf.hadis'); await p.waitForTimeout(300); await p.click('.kt-kitap >> nth=1'); await p.waitForTimeout(300); } });
await shot('07e-kutuphane-koyu', memTalebe, '#/kulliyat', { full: true, store: { nt_theme: 'dark', nt_oku_last: { b: 1, s: 3 } } });
await shot('07f-kutuphane-360', memTalebe, '#/kulliyat', { w: 360, h: 760, full: true });
await shot('07g-raf-siyer-koyu', memTalebe, '#/kulliyat', { store: { nt_theme: 'dark' }, act: async (p) => { await p.click('.kt-raf.siyer'); await p.waitForTimeout(300); } });
await shot('07j-kutuphane-alt', memTalebe, '#/kulliyat', { store: { nt_oku_last: { b: 1, s: 3 } }, act: async (p) => { await p.evaluate(() => window.scrollTo(0, 99999)); await p.waitForTimeout(300); } });
await shot('07k-kutuphane-ust', memTalebe, '#/kulliyat', { store: { nt_oku_pos: { '1/1': 1, '1/2': 1, '1/3': 0.5 }, nt_oku_last: { b: 1, s: 3 } } });
await shot('07h-fihrist-liste', memTalebe, '#/fihrist');
await shot('07i-kutuphane-buyuk', memTalebe, '#/kulliyat', { w: 412, h: 900, full: true, store: { nt_font: 1.12 } });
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
await shot('20-sirayla-dagit', memBaskan, '#/vazife', { mode: 'yonetim', h: 1100, act: async (p) => { await p.click('text=Sırayla dağıt'); await p.waitForTimeout(200); await p.click('.wk-pick >> text=Per'); await p.click('text=Tümünü seç'); await p.waitForTimeout(200); } });
await shot('21-degisim-iste', memTalebe, '#/vazife', { act: async (p) => { await p.click('button:has-text("Değişim iste")'); await p.waitForTimeout(300); } });
await shot('22-vazife-tanim', memBaskan, '#/y/vazifeler', { mode: 'yonetim' });
await shot('23-vazife-duzenle', memBaskan, '#/y/vazifeler', { mode: 'yonetim', h: 1000, act: async (p) => { await p.click('text=Çay ve ikram'); await p.waitForTimeout(300); } });
await shot('24-vazife-koyu', memSorumlu, '#/vazife', { dark: true });
await shot('25-vazife-360', memSorumlu, '#/vazife', { w: 360, h: 760 });
await shot('26-kabul', memTalebe, '#/vazife', { act: async (p) => { await p.click('button:has-text("Kabul ettim")'); await p.waitForTimeout(400); } });
await shot('27-takvim', memSorumlu, '#/vazife', { act: async (p) => { await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Takvim'); window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 70); }); await p.waitForTimeout(200); } });
await shot('28-lahika-bildir', memTalebe, '#/vazife', { act: async (p) => { await p.click('text=Okuyacağın bölümü bildir'); await p.waitForTimeout(500); await p.fill('#rnote', '13. Mektup'); } });
await shot('29-ev-dersi', memTalebe, '#/ev/s11', { full: true });
await shot('30-ev-katilim', memTalebe, '#/ev/s11', { act: async (p) => { await p.click('text=Geliyorum'); await p.click('button[aria-label="Artır"]'); await p.click('button[aria-label="Artır"]'); await p.evaluate(() => document.querySelector('.choice')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); } });
await shot('31-ev-sahibi', memSorumlu, '#/ev/s12', { full: true });
await shot('32-adres-ekle', memSorumlu, '#/ev/s12', { h: 1000, act: async (p) => { await p.click('text=Konumunu ve adresini paylaş'); await p.waitForTimeout(300); } });
await shot('33-akis', memSorumlu, '#/ev/s11', { h: 1000, act: async (p) => { await p.click('.card >> text=Düzenle >> nth=1'); await p.waitForTimeout(300); } });
await shot('34-takvim-ev', memTalebe, '#/vazife', { act: async (p) => { await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Takvim'); window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 70); }); await p.waitForTimeout(200); } });
await shot('35-program', memTalebe, '#/program', { full: true });
await shot('36-ana-bu-hafta', memTalebe, '#/', { act: async (p) => { await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Senin için bu hafta'); window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 200); }); await p.waitForTimeout(200); } });
await shot('37-medrese-dersi', memTalebe, '#/ders/l1/' + tue, { full: true });
await shot('300-cizelge', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', full: true });
await shot('300b-cizelge-ust', memBaskan, '#/vazife/cizelge', { mode: 'yonetim' });
await shot('301-cizelge-olustur', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', act: async (p) => { await p.click('text=Çizelge oluştur'); await p.waitForTimeout(300); } });
await shot('302-cizelge-onizle', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', act: async (p) => { await p.click('text=Çizelge oluştur'); await p.waitForTimeout(300); await p.click('.sheet .chip >> nth=1'); await p.click('text=Önizle'); await p.waitForTimeout(400); await p.evaluate(() => { const s = document.querySelector('.sheet'); s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(200); } });
await shot('303-cizelge-ata', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', act: async (p) => { await p.click('.cz-gun2.ev .cz-bos2'); await p.waitForTimeout(400); } });
// Dolu güne birden fazla kardeş (kandil; 3 Aralık): "+" → çoklu seçim → "2 kardeşe ver"
await shot('303b-cizelge-coklu', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', act: async (p) => {
  await p.click('.cz-bos2.ekle >> nth=0'); await p.waitForTimeout(400);
  const acik = p.locator('.sheet .pick-row:not([disabled])');
  await acik.nth(0).click(); await acik.nth(1).click();
  const b = p.locator('.sheet .btn-lg'); const t = await b.textContent();
  if (!/2 kardeşe ver/.test(t || '')) throw new Error('coklu düğme: ' + t);
} });
await shot('303c-cizelge-coklu-verildi', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', act: async (p) => {
  await p.click('.cz-bos2.ekle >> nth=0'); await p.waitForTimeout(400);
  const acik = p.locator('.sheet .pick-row:not([disabled])');
  await acik.nth(0).click(); await acik.nth(1).click();
  await p.click('.sheet .btn-lg'); await p.waitForTimeout(600);
  const tx = await p.locator('.toast').first().textContent();
  if (!/2 kardeşe vazife verildi/.test(tx || '')) throw new Error('toast: ' + tx);
} });
await shot('304-cizelge-degistir', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', act: async (p) => { await p.click('.cz-ad2 >> nth=0'); await p.waitForTimeout(400); } });
await shot('305-cizelge-talebe', memTalebe, '#/vazife/cizelge', { full: true });
await shot('305b-cizelge-suzgec', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', act: async (p) => { await p.click('.cz-suz .chip >> nth=1'); await p.waitForTimeout(300); } });
globalThis.__hs = ['u2']; await shot('305c-cizelge-hs', memBaskan, '#/vazife/cizelge', { mode: 'yonetim' }); globalThis.__hs = null;
await shot('306-cizelge-koyu', memBaskan, '#/vazife/cizelge', { mode: 'yonetim', store: { nt_theme: 'dark' } });
await shot('307-vazife-tanim-bagla', memBaskan, '#/y/vazifeler', { mode: 'yonetim', act: async (p) => { await p.click('text=Lahika okuma'); await p.waitForTimeout(400); await p.evaluate(() => { const s = document.querySelector('.sheet'); s.scrollTop = 420; }); await p.waitForTimeout(200); } });
await shot('308-vazifeler-giris', memBaskan, '#/vazife', { mode: 'yonetim' });
await shot('309-ev-vazifeler', memTalebe, '#/ev/s11', { act: async (p) => { await p.evaluate(() => document.querySelector('.cz-gun, .h2 + .row-between')?.scrollIntoView({ block: 'center' })); await p.evaluate(() => { const h = [...document.querySelectorAll('.h2')].find((x) => x.textContent.includes('vazifeleri')); h?.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(200); } });
globalThis.__czBos = true;
await shot('310-cizelge-bos', memBaskan, '#/vazife/cizelge', { mode: 'yonetim' });
globalThis.__czBos = false;
await shot('37b-medrese-yonetici', memBaskan, '#/ders/l1/' + tue, { full: true, mode: 'yonetim' });
await shot('37c-ders-yonetici-ust', memBaskan, '#/ders/l1/' + thu, { mode: 'yonetim' });
await shot('37d-ders-akis', memBaskan, '#/ders/l1/' + thu, { mode: 'yonetim', act: async (p) => { await p.evaluate(() => document.querySelector('.tl')?.scrollIntoView({ block: 'start' })); await p.evaluate(() => window.scrollBy(0, -70)); await p.waitForTimeout(200); } });
await shot('37e-ders-bildirmeyen', memBaskan, '#/ders/l1/' + thu, { mode: 'yonetim', act: async (p) => { await p.evaluate(() => document.querySelector('.bekleyen')?.scrollIntoView({ block: 'center' })); await p.click('text=Bildirmeyenlere hatırlat'); await p.waitForTimeout(400); } });
await shot('37f-ders-bitti', memBaskan, '#/ders/l1/' + addD(today, -2), { mode: 'yonetim' });
await shot('37g-ders-bitti-form', memBaskan, '#/ders/l1/' + addD(today, -2), { mode: 'yonetim', act: async (p) => { await p.click('.band.gold'); await p.waitForTimeout(400); } });
globalThis.__dersBitti = true;
await shot('37h-gelen-ders-bitti', memBaskan, '#/gelen', { mode: 'yonetim' });
globalThis.__dersBitti = false;
await shot('37i-ders-talebe-ust', memTalebe, '#/ders/l1/' + thu, { act: async (p) => { await p.evaluate(() => document.querySelector('.tl')?.scrollIntoView({ block: 'start' })); await p.evaluate(() => window.scrollBy(0, -70)); await p.waitForTimeout(200); } });
await shot('37j-ders-okuma', memTalebe, '#/ders/l1/' + thu, { act: async (p) => { await p.click('.tl-oku'); await p.waitForTimeout(800); } });
await shot('38-medrese-katilim', memTalebe, '#/ders/l1/' + tue, { act: async (p) => { await p.click('text=Geliyorum'); await p.click('button[aria-label="Artır"]'); await p.evaluate(() => document.querySelector('.choice')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); } });
await shot('39-program-yonetim', memBaskan, '#/y/program', { mode: 'yonetim', full: true });
await shot('40-ders-duzenle', memBaskan, '#/y/program', { mode: 'yonetim', h: 1400, act: async (p) => { await p.click('.fi >> text=Medrese dersi'); await p.waitForTimeout(300); } });
await shot('41-istisna', memBaskan, '#/y/program/istisna', { mode: 'yonetim', h: 1000, act: async (p) => { await p.click('text=Özel program'); await p.waitForTimeout(200); } });
await shot('42-ders-sonu', memBaskan, '#/ders/l1/' + addD(today, -2), { h: 1400, act: async (p) => { await p.click('.band.gold'); await p.waitForTimeout(400); } });
await shot('43-panel-yeni', memBaskan, '#/y', { mode: 'yonetim', full: true });
await shot('44-ev-dersi-yeni', memSorumlu, '#/ev/s11', { full: true });
await shot('45-ev-yapamiyorum', memSorumlu, '#/ev/s12', { h: 900, act: async (p) => { await p.click('text=Bu dersi yapamıyorum'); await p.waitForTimeout(300); } });
await shot('46-vazifelerim', memTalebe, '#/vazife', { h: 1100 });
await shot('47-ders-ekle', memBaskan, '#/y/program/yeni', { mode: 'yonetim' });
await shot('48-program-koyu', memTalebe, '#/program', { dark: true });
await shot('49-hatim', memTalebe, '#/hatim/' + HID, { full: true });
await shot('131-hatim-harita', memTalebe, '#/hatim/' + HID, { act: async (p) => { await p.waitForTimeout(600); await p.locator('.cuz-grid').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); } });
await shot('50-hatim-takas', memTalebe, '#/hatim/' + HID, { h: 1100, act: async (p) => { await p.click('text=Takas et veya bırak'); await p.waitForTimeout(300); } });
await shot('51-hatim-sayfa', memTalebe, '#/hatim/' + HID, { act: async (p) => { await p.click('text=Sayfa gir'); await p.waitForTimeout(300); } });
await shot('52-hatim-takip', memBaskan, '#/y/hatim/' + HID, { mode: 'yonetim', full: true });
await shot('53-hatim-ac', memBaskan, '#/y/hatim/yeni', { mode: 'yonetim', full: true });
await shot('54-okuma-kuran', memTalebe, '#/', { act: async (p) => { await p.click('.fab'); await p.waitForTimeout(200); await p.click("text=Kur'an-ı Kerim"); await p.waitForTimeout(200); } });
await shot('55-program-hatim', memTalebe, '#/program');
await shot('56-etkinlikler', memTalebe, '#/etkinlik', { full: true });
await shot('57-etkinlik-detay', memTalebe, '#/etkinlik/' + EID, { full: true });
await shot('58-etkinlik-kayit', memTalebe, '#/etkinlik/' + EID, { h: 1300, act: async (p) => { await p.click('text=Kaydımı düzenle'); await p.waitForTimeout(300); } });
await shot('59-anket', memTalebe, '#/anket/' + PID, { full: true, act: async (p) => { await p.click('text=19–20 Nisan · Cumartesi–Pazar'); await p.click('text=Şehir dışı okuma gezisi'); } });
await shot('60-anket-sonuc', memBaskan, '#/anket/' + PID, { mode: 'yonetim', full: true });
await shot('61-etkinlik-olustur', memBaskan, '#/y/etkinlik/yeni', { mode: 'yonetim', full: true });
const akisDoldur = async (p, n) => { await p.click('text=Akış ekle'); for (let i = 0; i < n; i++) await p.click('text=Akışa bölüm ekle');
  const ad = p.locator('.prog-row .pa-ad'); const names = ['Sabah namazı', 'Tesbihat', 'Kahvaltı', 'Risale-i Nur dersi', 'Çay arası', 'Müzakere', 'Öğle namazı', 'Öğle yemeği', 'Dinlenme', 'İkindi namazı', 'Kur’an tilaveti', 'Okuma saati', 'Akşam namazı', 'Akşam yemeği', 'Yatsı namazı'];
  for (let i = 1; i <= n; i++) await ad.nth(i).fill(names[(i - 1) % names.length]); };
await shot('61b-etkinlik-akis-cok', memBaskan, '#/y/etkinlik/yeni', { mode: 'yonetim', act: async (p) => { await akisDoldur(p, 15); await p.evaluate(() => document.querySelectorAll('.prog-row')[10].scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); } });
await shot('61c-etkinlik-akis-tasi', memBaskan, '#/y/etkinlik/yeni', { mode: 'yonetim', act: async (p) => { await akisDoldur(p, 4); await p.locator('.prog-row').nth(3).locator('.pa-yukari').click(); await p.locator('.prog-row').nth(2).locator('.pa-yukari').click(); await p.waitForTimeout(200);
  const t = await p.locator('.prog-row .pa-ad').evaluateAll((l) => l.map((x) => x.value)); if (t[1] !== 'Kahvaltı') throw new Error('taşıma: ' + t.join(' | ')); 
  const f = await p.evaluate(() => document.activeElement?.closest('.prog-row')?.querySelector('.pa-ad')?.value); if (f !== 'Kahvaltı') throw new Error('odak: ' + f);
  await p.locator('.prog-row').nth(1).locator('[aria-label$="altına bölüm ekle"]').click(); await p.waitForTimeout(200);
  const od = await p.evaluate(() => document.activeElement?.getAttribute('aria-label')); if (od !== '3. bölümün adı') throw new Error('ekle odak: ' + od);
  await p.keyboard.type('Ara verilir'); await p.waitForTimeout(150);

  const t2 = await p.locator('.prog-row .pa-ad').evaluateAll((l) => l.map((x) => x.value)); if (t2[2] !== 'Ara verilir') throw new Error('araya ekle: ' + t2.join(' | '));
  await p.evaluate(() => document.querySelector('.prog-row').scrollIntoView({ block: 'start' })); await p.evaluate(() => window.scrollBy(0, -160)); await p.waitForTimeout(200); } });
await shot('61d-etkinlik-akis-kopya', memBaskan, '#/y/etkinlik/yeni', { mode: 'yonetim', act: async (p) => { await akisDoldur(p, 3); await p.click('.chip >> text=2. gün'); await p.waitForTimeout(150); await p.evaluate(() => document.querySelector('#eds').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); } });
await shot('61e-etkinlik-akis-kopyalandi', memBaskan, '#/y/etkinlik/yeni', { mode: 'yonetim', act: async (p) => { await akisDoldur(p, 3); await p.click('.chip >> text=2. gün'); await p.click('text=1. günün akışını kopyala'); await p.waitForTimeout(150);
  const n = await p.locator('.prog-row').count(); if (n !== 4) throw new Error('kopya: ' + n); await p.evaluate(() => document.querySelector('#eds').scrollIntoView({ block: 'start' })); await p.evaluate(() => window.scrollBy(0, -120)); await p.waitForTimeout(200); } });
await shot('61f-ders-akis-tasi', memBaskan, '#/y/program', { mode: 'yonetim', act: async (p) => { await p.click('.fi >> text=Medrese dersi'); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('.sheet .prog-row')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); } });
await shot('62-etkinlik-yonetim', memBaskan, '#/y/etkinlik/' + EID, { mode: 'yonetim', full: true });
await shot('63-arac', memBaskan, '#/y/etkinlik/' + EID + '/arac', { mode: 'yonetim', full: true });
await shot('64-odeme', memBaskan, '#/y/etkinlik/' + EID + '/odeme', { mode: 'yonetim', full: true });
await shot('65-anket-ac', memBaskan, '#/y/anket/yeni', { mode: 'yonetim', full: true });
await shot('66-program-yonetim2', memBaskan, '#/y/program', { mode: 'yonetim', full: true });
await shot('67-kamp-canli', memTalebe, '#/etkinlik/' + EID, { live: true });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
await shot('68-panel-ilk-adimlar', memBaskan, '#/y', { mode: 'yonetim', h: 1100 });
await shot('69-ana-hizli', memTalebe, '#/', { ua: IPHONE });
await shot('70-telefona-kur', memTalebe, '#/', { ua: IPHONE, act: async (p) => { await p.click('text=Nasıl?'); await p.waitForTimeout(300); } });
await shot('71-olustur-yeni', memBaskan, '#/y', { mode: 'yonetim', act: async (p) => { await p.click('.fab'); await p.waitForTimeout(300); } });
await shot('72-olustur-alt', memBaskan, '#/y', { mode: 'yonetim', act: async (p) => { await p.click('.fab'); await p.waitForTimeout(200); await p.click('text=Etkinlik · Anket · Hatim'); await p.waitForTimeout(200); } });
await shot('73-fihrist-hazir', memBaskan, '#/kulliyat/b2', { mode: 'yonetim' });
await shot('74-hizli-ekle', memTalebe, '#/', { act: async (p) => { await p.fill('#hd-adet', '12'); await p.click('.hd-ekle'); await p.waitForTimeout(400); } });
await shot('74b-hedef-tamam', memTalebe, '#/', { act: async (p) => { await p.click('.hd-tam'); await p.waitForTimeout(400); } });
await shot('74c-hedef-yazarken', memTalebe, '#/', { act: async (p) => { await p.fill('#hd-adet', '7'); await p.waitForTimeout(200); } });
await shot('74d-kulliyat-ekle', memTalebe, '#/kulliyat/b2', { act: async (p) => { await p.click('text=Bu kitaba okuma ekle'); await p.waitForTimeout(300); } });
await shot('75-bildirim-kart', memTalebe, '#/', { perm: ['notifications'] });
await shot('76-profil-bildirim', memTalebe, '#/profil', { perm: ['notifications'], act: async (p) => { await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Bildirimler'); h.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(200); } });
await shot('77-profil-bildirim-iphone', memTalebe, '#/profil', { ua: IPHONE, act: async (p) => { await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Bildirimler'); h.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(200); } });
await shot('78-ana-kisa', memTalebe, '#/', { full: true });
await shot('79-ana-yonetici', memBaskan, '#/', { mode: 'talebe' });
await shot('80-panel-anahtar', memBaskan, '#/y', { mode: 'yonetim' });
await shot('81-koyu-dugme', memTalebe, '#/', { act: async (p) => { await p.click('.look-btn'); await p.waitForTimeout(400); } });
await shot('82-kucuk-yazi', memTalebe, '#/', { store: { nt_font: 0.9 }, full: true });
await shot('83-profil-gorunum', memTalebe, '#/profil', { act: async (p) => { await p.click('text=Görünüm'); await p.waitForTimeout(300); await p.click('.sheet >> text=Küçük'); await p.waitForTimeout(300); } });
await shot('84-panel-koyu', memBaskan, '#/y', { mode: 'yonetim', act: async (p) => { await p.click('.look-btn'); await p.waitForTimeout(400); } });
await shot('85-talebeler-koyu', memBaskan, '#/y/talebeler', { mode: 'yonetim', store: { nt_theme: 'dark' } });
await shot('86-anahtar-gecis', memBaskan, '#/y', { mode: 'yonetim', act: async (p) => { await p.click('.mode-btn'); await p.waitForTimeout(500); } });
await shot('87-ders-vakit', memBaskan, '#/y/program', { mode: 'yonetim', h: 1300, act: async (p) => { await p.click('.fi >> text=Medrese dersi'); await p.waitForTimeout(300); await p.click('text=Namaz vaktine göre'); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.vk-grid')?.scrollIntoView({ block: 'start' })); await p.waitForTimeout(200); } });
await shot('88-program-yonetim-vakit', memBaskan, '#/y/program', { mode: 'yonetim' });
await shot('89-profil-hesap', memTalebe, '#/profil', { act: async (p) => { await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Hesabım ve verilerim'); h.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(200); } });
await shot('90-hesap-sil', memBaskan, '#/profil', { mode: 'talebe', h: 900, act: async (p) => { await p.click('text=Hesabımı sil'); await p.waitForTimeout(300); await p.fill('#silo', 'sil'); await p.click('text=Hesabımı kalıcı olarak sil'); await p.waitForTimeout(500); } });
await shot('91-profil-360', memTalebe, '#/profil', { w: 360, h: 760, act: async (p) => { await p.evaluate(() => { const h = [...document.querySelectorAll('.h2')].find((x) => x.textContent === 'Ayarlar'); h.scrollIntoView({ block: 'start' }); }); await p.waitForTimeout(200); } });
await shot('92-ders-vakit-360', memBaskan, '#/y/program', { mode: 'yonetim', w: 360, h: 760, act: async (p) => { await p.click('.fi >> text=Medrese dersi'); await p.waitForTimeout(300); await p.click('text=Namaz vaktine göre'); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.vk-grid')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); } });
await shot('95-oku-kitap', memTalebe, '#/oku/1', { full: false });
await shot('96-oku-bolum', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(600); } });
await shot('97-oku-koyu', memTalebe, '#/oku/1/10', { store: { nt_theme: 'dark' }, act: async (p) => { await p.waitForTimeout(500); } });
await shot('97b-oku-hasiye', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(500); const n = await p.locator('.fn-ref').count(); console.log('fn-ref', n); await p.locator('.fn-ref').first().click(); await p.waitForTimeout(900); console.log('scrollY', await p.evaluate(() => [window.scrollY, document.body.scrollHeight, document.querySelector('.rd')?.offsetHeight])); await p.evaluate(() => window.scrollBy(0, 10)); await p.waitForTimeout(800); } });
await shot('97c-oku-orta', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(500); await p.evaluate(() => window.scrollTo(0, 50000)); await p.waitForTimeout(900); } });
await shot('98-oku-kaydet', memTalebe, '#/oku/1/3', { act: async (p) => { await p.waitForTimeout(500); await p.mouse.wheel(0, 2500); await p.waitForTimeout(400); await p.mouse.wheel(0, -150); await p.waitForTimeout(500); await p.click('.rd-tools .save'); await p.waitForTimeout(400); } });
await shot('99-fihrist-oku', memTalebe, '#/kulliyat/b1', { act: async (p) => { await p.click('.sec >> nth=2'); await p.waitForTimeout(300); } });
await shot('100-oku-arapca', memTalebe, '#/oku/7/4', { act: async (p) => { await p.waitForTimeout(600); } });
await shot('101-kitaplik', memTalebe, '#/oku', { store: { nt_oku_recent: [1, 9, 2], nt_oku_pos: { '1/1': 1, '1/2': 1, '1/3': 0.5, '9/2': 0.4 }, nt_oku_last: { b: 1, s: 3 }, nt_isaretler: [{ id: 'm1', b: 1, s: 10, i: 40, name: 'Onuncu Söz · Dokuzuncu Suret', at: 1, ex: 'Şimdi gel! Bu dairelerin ve cemaatlerin' }] }, full: true });
await shot('102-oku-arac', memTalebe, '#/oku/2/1', { act: async (p) => { await p.waitForTimeout(500); await p.mouse.wheel(0, 900); await p.waitForTimeout(300); await p.mouse.wheel(0, -200); await p.waitForTimeout(500); } });
await shot('103-oku-ara', memTalebe, '#/oku/2/1', { act: async (p) => { await p.waitForTimeout(500); await p.click('.rd-tools >> text=Ara'); await p.fill('.rd-find input', 'cemal'); await p.waitForTimeout(500); await p.click('button[aria-label="Sonraki sonuç"]'); await p.waitForTimeout(400); } });
await shot('104-oku-fihrist', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(500); await p.click('.rd-tools >> text=Fihrist'); await p.waitForTimeout(400); } });
await shot('105-oku-sepya', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(500); await p.click('.rd-tools >> text=Görünüm'); await p.click('.zemin >> text=Sepya'); await p.waitForTimeout(300); } });
await shot('106-oku-sepya-metin', memTalebe, '#/oku/1/10', { store: { nt_oku_ayar: { zemin: 'sepya', size: 1.06, lh: 'normal', font: 'kitap' } }, act: async (p) => { await p.waitForTimeout(500); await p.mouse.wheel(0, 1400); await p.waitForTimeout(500); } });
await shot('107-kitapta-ara', memTalebe, '#/oku/1', { act: async (p) => { await p.click('text=Metinde ara'); await p.fill('.sheet input', 'kudret-i ezeliye'); await p.click('.sheet button:has-text("Ara")'); await p.waitForTimeout(2500); } });
await shot('108-isaretler', memTalebe, '#/oku/isaretler', { store: { nt_isaretler: [{ id: 'm1', b: 1, s: 10, i: 40, name: 'Onuncu Söz · Dokuzuncu Suret', at: 1, ex: 'Şimdi gel! Bu dairelerin ve cemaatlerin' }] } });
await shot('109-oku-gece', memTalebe, '#/oku/7/4', { store: { nt_oku_ayar: { zemin: 'gece', size: 1.06, lh: 'normal', font: 'kitap' } }, act: async (p) => { await p.waitForTimeout(600); } });
await shot('110-hasiye-kutu', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(500); await p.locator('.fn-ref').first().scrollIntoViewIfNeeded(); await p.locator('.fn-ref').first().click(); await p.waitForTimeout(400); console.log('scroll after', await p.evaluate(() => window.scrollY)); } });
// Lügat: metindeki bir kelimeye dokun (koordinatı DOM'dan bulunur)
const tapWord = (re) => async (p) => {
  await p.waitForTimeout(700);
  const pt = await p.evaluate((src) => {
    const re = new RegExp(src, 'u'); const w = document.createTreeWalker(document.querySelector('.rd'), NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const m = re.exec(n.textContent); if (!m || n.parentElement.closest('.rd-ari,.rd-ar,button')) continue;
      const r = document.createRange(); r.setStart(n, m.index + 1); r.setEnd(n, m.index + 2); n.parentElement.scrollIntoView({ block: 'center' }); const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: m[0] }; }
    return null; }, re.source);
  console.log('kelime', pt); await p.waitForTimeout(300); if (pt) await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(400);
};
const pressWord = (re) => async (p) => {
  await p.waitForTimeout(700);
  const pt = await p.evaluate((src) => {
    const re = new RegExp(src, 'u'); const w = document.createTreeWalker(document.querySelector('.rd'), NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const m = re.exec(n.textContent); if (!m || n.parentElement.closest('.rd-ari,.rd-ar,button')) continue;
      const r = document.createRange(); r.setStart(n, m.index + 1); r.setEnd(n, m.index + 2); n.parentElement.scrollIntoView({ block: 'center' }); const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: m[0] }; }
    return null; }, re.source);
  await p.waitForTimeout(300); if (!pt) return console.log('yok', re);
  await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up(); await p.waitForTimeout(400);
  console.log('basılı', pt.w, await p.evaluate(() => [document.querySelector('.tip-box b')?.textContent, String(getSelection())]));
};
await shot('118-basili-lugat', memTalebe, '#/oku/14/9', { act: pressWord(/şükür/) });
await shot('119-basili-yok', memBaskan, '#/oku/14/9', { act: pressWord(/Elhamdülillah/) });
await shot('120-elcevap', memTalebe, '#/oku/1/1', { act: async (p) => { await p.waitForTimeout(600); await p.evaluate(() => { const i = [...document.querySelectorAll('.rd i b')].find((x) => /Elcevap/.test(x.textContent)); i?.scrollIntoView({ block: 'center' }); console.log('elcevap-b', !!i); }); await p.waitForTimeout(300); } });
// Namaz vakitleri
await shot('121-vakit', memTalebe, '#/vakit', { store: { nt_vakit: { mode: 'sehir', city: 'Bursa', lat: 40.183, lng: 29.067, label: 'Bursa', home: true } }, full: true });
await shot('122-vakit-koyu', memTalebe, '#/vakit', { dark: true, store: { nt_vakit: { mode: 'sehir', city: 'Bursa', lat: 40.183, lng: 29.067, label: 'Bursa', home: true } } });
await shot('123-ozel', memTalebe, '#/vakit', { act: async (p) => { await p.getByText('Özel vakitler').click(); await p.waitForTimeout(500); } });
await shot('124-imsakiye', memTalebe, '#/vakit', { act: async (p) => { await p.getByText('İmsakiye').click(); await p.waitForTimeout(600); } });
await shot('125-dini', memTalebe, '#/vakit', { act: async (p) => { await p.getByText('Dinî günler').click(); await p.waitForTimeout(600); } });
await shot('126-ayar', memTalebe, '#/vakit', { act: async (p) => { await p.locator('.vk-gear').click(); await p.waitForTimeout(600); } });
// Durum çubuğunda sıradaki vakit (asama25): bildirim açık telefon taklidi
const pushAcik = () => { try { Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); } catch {}
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/deneme', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'a', auth: 'b' } }; } };
  const reg = { pushManager: { getSubscription: async () => sub }, showNotification: async () => {} };
  if (navigator.serviceWorker) navigator.serviceWorker.getRegistration = async () => reg; };
globalThis.__durum = true;
await shot('126b-durum-cubugu', memTalebe, '#/vakit', { init: pushAcik, store: { nt_vakit: { mode: 'sehir', city: 'Eskişehir', lat: 39.776, lng: 30.52, label: 'Eskişehir', home: true } },
  act: async (p) => { await p.locator('.vk-gear').click(); await p.waitForTimeout(700); await p.locator('.vb-durum').scrollIntoViewIfNeeded(); await p.waitForTimeout(200); } });
globalThis.__durum = false;
await shot('127-kible', memTalebe, '#/vakit/kible', { store: { nt_vakit: { mode: 'gps', city: 'Eskişehir', lat: 39.776, lng: 30.52, label: 'Eskişehir yakını', acc: 13, home: true } }, act: async (p) => { await p.waitForTimeout(3000); } });
await shot('128-ana-serit', memTalebe, '#/', { store: { nt_vakit_open: false } });
await shot('129-ana-acik', memTalebe, '#/', { store: { nt_vakit_open: false }, act: async (p) => { await p.locator('button.vkm-bas').click(); await p.waitForTimeout(300); } });
await shot('130-ana-kisayol', memTalebe, '#/', { store: { nt_vakit_open: true }, act: async (p) => { await p.locator('.vkm-link button >> nth=1').click(); await p.waitForTimeout(900); console.log('rota', await p.evaluate(() => location.hash)); } });
await shot('130b-ana-vakit-360', memTalebe, '#/', { w: 360, h: 760, store: { nt_vakit_open: true } });
await shot('130c-ana-vakit-koyu-buyuk', memTalebe, '#/', { dark: true, store: { nt_vakit_open: true, nt_font: 1.25 } });
await shot('130d-ana-vakit-412-buyuk', memTalebe, '#/', { w: 412, h: 900, store: { nt_vakit_open: false, nt_font: 1.12 } });
await shot('140-rapor', memBaskan, '#/y/rapor', { mode: 'yonetim', full: true });
await shot('141-rapor-tarih', memBaskan, '#/y/rapor', { mode: 'yonetim', h: 1000, act: async (p) => { await p.click('.rp-tarih'); await p.waitForTimeout(400); } });
await shot('142-rapor-3ay', memBaskan, '#/y/rapor', { mode: 'yonetim', act: async (p) => { await p.click('.rp-tarih'); await p.waitForTimeout(300); await p.click('.rp-hz >> text=Son 3 ay'); await p.waitForTimeout(600); await p.evaluate(() => window.scrollTo(0, 0)); } });
await shot('142b-rapor-grupsuz', memBaskan, '#/y/rapor', { mode: 'yonetim', act: async (p) => { await p.selectOption('.rp-grup select', '00000000-0000-0000-0000-000000000000'); await p.waitForTimeout(600); } });
await shot('142c-rapor-ozel-hata', memBaskan, '#/y/rapor', { mode: 'yonetim', h: 1000, act: async (p) => { await p.click('.rp-tarih'); await p.waitForTimeout(300); await p.fill('#rpf', '2026-01-01'); await p.waitForTimeout(200); } });
await shot('143-rapor-kisi', memBaskan, '#/y/rapor', { mode: 'yonetim', act: async (p) => { await p.locator('.rp-ic.eye').nth(1).click(); await p.waitForTimeout(600); } });
await shot('144-rapor-koyu', memBaskan, '#/y/rapor', { mode: 'yonetim', dark: true, full: true });
await shot('145-rapor-360', memBaskan, '#/y/rapor', { mode: 'yonetim', w: 360, h: 760, full: true });
await shot('146-panel-rapor', memBaskan, '#/y', { mode: 'yonetim' });
await shot('147-rehber-panel', memLead, '#/y', { mode: 'yonetim', full: true });
// Panel yeni düzen (3 Aralık gece): dar ekran, gün çubuğuna dokununca sayı, gruba dokununca rapor o grupla açılır
await shot('147b-panel-dar', memBaskan, '#/y', { mode: 'yonetim', full: true, w: 360 });
await shot('147c-panel-cubuk', memBaskan, '#/y', { mode: 'yonetim', act: async (p) => {
  await p.locator('.pn-c').nth(1).click(); await p.waitForTimeout(300);
  const t = await p.locator('.toast').first().textContent(); if (!/Salı .*85 sayfa · 4 kardeş/.test(t || '')) throw new Error('çubuk: ' + t);
  const n = await p.locator('.pn-is').count(); if (n < 4) throw new Error('yapılacaklar: ' + n);
} });
await shot('147d-panel-grup-rapor', memBaskan, '#/y', { mode: 'yonetim', act: async (p) => {
  await p.locator('.pn-grup').first().click(); await p.waitForTimeout(600);
  const g = await p.evaluate(() => JSON.parse(sessionStorage.getItem('nt_rapor') || '{}').group); if (g !== 'g1') throw new Error('rapor grubu: ' + g);
  if (!p.url().includes('/y/rapor')) throw new Error('rapora gitmedi');
} });
await shot('148-rehber-rapor', memLead, '#/y/rapor', { mode: 'yonetim', full: true });
await shot('149-rehber-talebeler', memLead, '#/y/talebeler', { mode: 'yonetim' });
await shot('150-mesajlar', memTalebe, '#/sohbet', { full: true });
await shot('151-grup', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000001');
await shot('152-menu', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000001', { act: async (p) => { await p.locator('.bl').nth(1).click({ button: 'right' }); await p.waitForTimeout(400); } });
await shot('153-ozel', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000004');
await shot('154-duyuru', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000003');
await shot('155-ders-yorum', memTalebe, '#/ders/l1/' + today, { full: true });
await shot('156-etkinlik-soru', memTalebe, '#/etkinlik/' + EID, { full: true });
await shot('157-sohbet-ayar', memBaskan, '#/y/sohbet', { mode: 'yonetim', full: true });
await shot('158-grup-koyu', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000001', { dark: true });
await shot('159-grup-360', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000001', { w: 360, h: 760 });
await shot('160-yeni-mesaj', memTalebe, '#/sohbet', { act: async (p) => { await p.getByRole('button', { name: 'Yeni özel mesaj' }).click(); await p.waitForTimeout(500); } });
await shot('161-anma', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000001', { act: async (p) => { await p.locator('textarea').fill('Selam @Ha'); await p.locator('textarea').press('End'); await p.waitForTimeout(300); } });
globalThis.__kucuk = true; await shot('162-kucuk', { ...memTalebe, is_minor: true }, '#/sohbet', { full: true }); globalThis.__kucuk = false;
await shot('163-ana-mesaj', memTalebe, '#/');
await shot('164-kimler-gordu', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000001', { act: async (p) => { await p.locator('.bl-sat.ben button.tik').first().click(); await p.waitForTimeout(500); } });
await shot('165-gorundu-mu', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000004', { act: async (p) => { await p.locator('.bl-sat.ben button.tik').last().click(); await p.waitForTimeout(500); } });
await shot('166-duyuru-gorenler', memBaskan, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000003', { act: async (p) => { await p.locator('.bl').first().click({ button: 'right' }); await p.waitForTimeout(300); await p.getByRole('button', { name: 'Kimler gördü' }).click(); await p.waitForTimeout(500); } });
await shot('167-ozel-koyu', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000004', { dark: true });
await shot('168-mesajlar-koyu', memTalebe, '#/sohbet', { dark: true });
// Alıntıya dokununca alıntılanan paragrafa gider (eski mesaj: paragraf sırası yok, metinle bulunur)
const hedefKontrol = async (p, bas) => {
  await p.waitForSelector('.rd-hedef', { timeout: 10000 });
  const r = await p.evaluate(() => { const e = document.querySelector('.rd-hedef'); return { t: (e?.textContent || '').slice(0, 40), i: e?.getAttribute('data-i'), y: Math.round(window.scrollY), top: Math.round(e?.getBoundingClientRect().top ?? -1) }; });
  if (!r.t.startsWith(bas) || r.y < 1000 || r.top < 0 || r.top > 300) throw new Error('Alıntı paragrafına gitmedi: ' + JSON.stringify(r));
  console.log('alıntı hedefi', JSON.stringify(r));
};
await shot('169-alinti-hedef', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000001', { act: async (p) => { await p.locator('.ek-alinti').first().click(); await p.waitForTimeout(600); await hedefKontrol(p, 'İşte rahmet seni ey insan'); } });
// Yeni mesaj: paragraf sırası (i) taşır
await shot('170-alinti-sira', memTalebe, '#/sohbet', { act: async (p) => { await p.evaluate(() => { sessionStorage.setItem('nt_oku_goto', JSON.stringify({ b: 1, s: 1, i: 72, t: '' })); location.hash = '#/oku/1/1'; }); await p.waitForTimeout(600); await hedefKontrol(p, 'İşte rahmet seni ey insan'); } });
await shot('132-ana-bahce', memTalebe, '#/', { act: async (p) => { await p.evaluate(() => window.scrollTo(0, 420)); await p.waitForTimeout(200); } });
summary.today_pages = 28; summary.week[0] = 28;
await shot('133c-ana-hedef-tamam', memTalebe, '#/');
await shot('133d-ana-hedef-tamam-koyu', memTalebe, '#/', { dark: true });
await shot('133-ana-bahce-buyudu', memTalebe, '#/', { act: async (p) => { await p.evaluate(() => window.scrollTo(0, 420)); await p.waitForTimeout(200); } });
await shot('133b-bahce-buyudu', memTalebe, '#/bahce');
summary.today_pages = 18; summary.week[0] = 18;
await shot('134-bahce', memTalebe, '#/bahce', { full: true });
await shot('135-bahce-vakif', memTalebe, '#/bahce', { full: true, act: async (p) => { await p.getByText('Vakfın bahçesi').click(); await p.waitForTimeout(400); } });
await shot('136-bahce-koyu', memTalebe, '#/bahce', { dark: true, full: true });
await shot('137-bahce-360', memTalebe, '#/bahce', { w: 360, h: 760, full: true });
for (const g of [0, 3, 7, 14, 21, 30, 39]) { globalThis.__bahceG = g; await shot('138-evre-' + g, memTalebe, '#/bahce'); }
globalThis.__bahceG = 52; await shot('139-bahce-dolu', memTalebe, '#/bahce', { full: true });
globalThis.__bahceG = undefined;
await shot('112-lugat-kelime', memTalebe, '#/oku/1/10', { act: tapWord(/kâinatın/) });
await shot('113-lugat-ekli', memTalebe, '#/oku/1/10', { act: tapWord(/hikmetiyle|hikmeti/) });
await shot('114-meal-blok', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(600); const el = p.locator('.rd-ar[data-i="3"]'); await el.scrollIntoViewIfNeeded(); await el.click(); await p.waitForTimeout(700); } });
await shot('115-meal-satirici', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(600); const k = await p.evaluate(() => { const s = window.__sec; return null; }); const el = p.locator('.rd p:not(.rd-ar) .rd-ari').first(); await el.scrollIntoViewIfNeeded(); await el.click(); await p.waitForTimeout(700); } });
await shot('116-lugat-yonetici', memBaskan, '#/oku/1/10', { act: async (p) => { await tapWord(/hikmet/)(p); await p.locator('.tip-box .link').click(); await p.waitForTimeout(400); } });
await shot('117-lugat-gece', memTalebe, '#/oku/1/10', { store: { nt_oku_ayar: { zemin: 'gece' } }, act: tapWord(/kudret/) });
await shot('111-hasiye-uzun', memTalebe, '#/oku/1/10', { act: async (p) => { await p.waitForTimeout(500); await p.locator('.fn-ref').nth(1).scrollIntoViewIfNeeded(); await p.locator('.fn-ref').nth(1).click(); await p.waitForTimeout(400); } });
await shot('17-olustur', memBaskan, '#/y', { mode: 'yonetim', act: async (p) => { await p.click('.fab'); await p.waitForTimeout(300); } });
// Grup ev dersi (1 Aralık akşam)
globalThis.__gruplar = true;
await shot('170-grup-ev-sorusu', memBaskan, '#/y/gruplar', { mode: 'yonetim', act: async (p) => { await p.locator('header button:has-text("Grup")').first().click(); await p.waitForTimeout(300); await p.getByRole('button', { name: 'Evet, var' }).click(); await p.waitForTimeout(200); } });
await shot('171-grup-duzenle', memBaskan, '#/y/gruplar', { mode: 'yonetim', act: async (p) => { await p.locator('.row-card').first().click(); await p.waitForTimeout(300); } });
globalThis.__gruplar = false;
globalThis.__evBos = true;
await shot('172-evsira-bos', memSorumlu, '#/evsira/d4', { full: true });
await shot('173-evsira-zaman', memSorumlu, '#/evsira/d4', { act: async (p) => { await p.getByText('Günü ve saati belirle').click(); await p.waitForTimeout(300); } });
await shot('173b-evsira-zaman-akis', memSorumlu, '#/evsira/d4', { h: 1300, act: async (p) => { await p.getByText('Günü ve saati belirle').click(); await p.waitForTimeout(300);
  const c = p.locator('.sheet input[type=checkbox]').first(); if (!(await c.isChecked())) await c.check(); await p.waitForTimeout(200);
  await p.locator('.prog-row input.min').first().fill('50'); await p.waitForTimeout(200);
  const t = await p.locator('.inp-oto').textContent(); if (!t || !/^\d\d:\d\d$/.test(t.trim())) errors.push('173b: bitiş akıştan hesaplanmadı: ' + t); } });
await shot('174-evsira-evler', memSorumlu, '#/evsira/d4', { act: async (p) => { await p.getByText('Kardeşleri seç').click(); await p.waitForTimeout(200); await p.locator('.sheet .pick-row').nth(1).click(); await p.locator('.sheet .pick-row').nth(0).click(); await p.locator('.sheet .pick-row').nth(1).click(); await p.waitForTimeout(200); } });
globalThis.__evBos = false;
await shot('175-evsira', memSorumlu, '#/evsira/d4', { full: true });
await shot('176-evsira-olustur', memSorumlu, '#/evsira/d4', { act: async (p) => { await p.getByText('Baştan oluştur').click(); await p.waitForTimeout(300); } });
await shot('177-evsira-satir', memSorumlu, '#/evsira/d4', { act: async (p) => { await p.locator('.ev-satir').nth(1).click(); await p.waitForTimeout(300); } });
globalThis.__mazeret = true;
await shot('178-evsira-mazeret', memSorumlu, '#/evsira/d4');
await shot('179-ev-mazeret-sorumlu', memSorumlu, '#/ev/s11');
await shot('180-vazife-mazeret', memSorumlu, '#/vazife');
globalThis.__mazeret = false;
await shot('181-ev-not', memTalebe, '#/ev/s11', { full: true });
await shot('182-ev-sahibi-adres', memTalebe, '#/ev/s12', { act: async (p) => { await p.getByText('Konumunu ve adresini paylaş').click(); await p.waitForTimeout(300); } });
await shot('183-ev-yapamiyorum', memTalebe, '#/ev/s12', { act: async (p) => { await p.getByText('Bu dersi yapamıyorum').click(); await p.waitForTimeout(300); } });
await shot('184-ev-koyu', memTalebe, '#/ev/s11', { dark: true });
await shot('185-evsira-koyu', memSorumlu, '#/evsira/d4', { dark: true });
// Zorunlu telefon, ad düzeltme, öneri kutusu (1 Aralık gece)
await shot('190-katil-adtel', { ...memTalebe, status: 'none', full_name: 'AHMET demir' }, '', { act: async (p) => { await p.fill('#kod', '482915'); await p.click('text=Devam'); await p.waitForTimeout(300); await p.fill('#ad', 'AHMET   demir'); await p.fill('#tel', '5551234567'); await p.click('#tel'); await p.click('.lbl >> nth=0'); await p.waitForTimeout(200); } });
await shot('191-katil-hata', { ...memTalebe, status: 'none', full_name: 'ahmet' }, '', { act: async (p) => { await p.fill('#kod', '482915'); await p.click('text=Devam'); await p.waitForTimeout(300); await p.fill('#ad', 'ahmet'); await p.fill('#tel', '12345'); await p.click('text=Katılım isteği gönder'); await p.waitForTimeout(200); } });
await shot('192-tamamla', { ...memTalebe, phone: null, full_name: 'TALHA' }, '#/');
await shot('193-kurulum-tel', { ...memTalebe, status: 'none' }, '#/kurulum');
await shot('194-profil-tel', { ...memTalebe, phone: '05551230001' }, '#/profil', { act: async (p) => { await p.click('text=Ad ve telefon'); await p.waitForTimeout(300); } });
await shot('195-oneri', memTalebe, '#/oneri', { full: true });
await shot('196-oneri-sorun', memTalebe, '#/oneri', { act: async (p) => { await p.getByRole('button', { name: 'Sorun' }).click(); await p.waitForTimeout(150); } });
await shot('197-oneri-yonetim', memBaskan, '#/y/oneriler', { mode: 'yonetim', full: true });
await shot('198-oneri-cevap', memBaskan, '#/y/oneriler', { mode: 'yonetim', act: async (p) => { await p.locator('.oneri-k').first().click(); await p.waitForTimeout(300); } });
await shot('199-panel-oneri', memBaskan, '#/y', { mode: 'yonetim' });
await shot('200-oneri-koyu', memTalebe, '#/oneri', { dark: true });
// Etkinlik sorumlusu (1 Aralık gece)
await shot('201-etkinlik-sorumlulari', memBaskan, '#/y/etkinlik-sorumlulari', { mode: 'yonetim', full: true });
await shot('202-ayarlar-etkinlik', memBaskan, '#/y/ayarlar', { mode: 'yonetim', full: true });
await shot('203-etkinlikler-sorumlu', { ...memTalebe, etkinlik_sorumlusu: true }, '#/etkinlik');
await shot('204-profil-sorumlu', { ...memTalebe, etkinlik_sorumlusu: true }, '#/profil');
await shot('205-etkinlik-yonetim-sorumlu', { ...memTalebe, etkinlik_sorumlusu: true }, '#/y/etkinlik/' + EID, { full: true });
await shot('206-etkinlik-form-sorumlu', { ...memTalebe, etkinlik_sorumlusu: true }, '#/y/etkinlik/yeni');
await shot('207-etkinlikler-talebe', memTalebe, '#/etkinlik');
// Talebeler sade + görev ve yetkiler (1 Aralık gece)
await shot('210-talebeler-sade', memBaskan, '#/y/talebeler', { mode: 'yonetim' });
await shot('211-talebe-detay', memBaskan, '#/y/talebe/u2', { mode: 'yonetim', full: true });
await shot('212-talebe-detay-koyu', memBaskan, '#/y/talebe/u2', { mode: 'yonetim', dark: true, act: async (p) => { await p.getByText('Görev ve yetkiler').scrollIntoViewIfNeeded(); await p.waitForTimeout(200); } });
await shot('213-talebe-detay-rehber', memLead, '#/y/talebe/u2', { mode: 'yonetim' });
// Okuma takibi listesi (asama23)
await shot('214-okuma-takibi', memBaskan, '#/y/okuma-takibi', { mode: 'yonetim', full: true });
await shot('215-okuma-takibi-degisti', memBaskan, '#/y/okuma-takibi', { mode: 'yonetim', act: async (p) => { await p.getByRole('button', { name: /Osman Kılıç/ }).click(); await p.waitForTimeout(200);
  const t = await p.locator('.btn-lg').textContent(); if (!/Kaydet/.test(t || '')) throw new Error('Kaydet açılmadı: ' + t); } });
await shot('216-talebe-detay-takipsiz', memBaskan, '#/y/talebe/u5', { mode: 'yonetim', full: true });
await shot('217-ana-takipsiz', memTakipsiz, '#/', { full: true, store: { nt_oku_last: { b: 1, s: 1 } } });
await shot('218-profil-takipsiz', memTakipsiz, '#/profil', { full: true });
await shot('219-ana-takipsiz-ilk', memTakipsiz, '#/', {});
// Onay bekleyen ekranı: onaylanınca bildirim al (asama24)
await shot('221-bildirim-ilk', memTalebe, '#/', { init: () => { try { sessionStorage.setItem('nt_twa', '1'); Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } catch {} } });
await shot('220-onay-bekleniyor', memBekleyen, '#/', { init: () => { try { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } catch {} } });
await shot('221-onay-bekleniyor-izinsiz', memBekleyen, '#/', {});
// Denetim: ana ekranların tam boy görüntüleri (talebe ve grup yöneticisi)
for (const [n, m, h, o] of [['ana', memTalebe, '#/', {}], ['program', memTalebe, '#/program', {}], ['profil', memTalebe, '#/profil', {}], ['vazife', memTalebe, '#/vazife', {}],
  ['etkinlik', memTalebe, '#/etkinlik', {}], ['gelen', memTalebe, '#/gelen', {}], ['y-panel', memBaskan, '#/y', { mode: 'yonetim' }], ['y-program', memBaskan, '#/y/program', { mode: 'yonetim' }],
  ['y-ayarlar', memBaskan, '#/y/ayarlar', { mode: 'yonetim' }], ['y-talebeler', memBaskan, '#/y/talebeler', { mode: 'yonetim' }], ['y-vazife', memBaskan, '#/vazife', { mode: 'yonetim' }], ['y-profil', memBaskan, '#/profil', { mode: 'yonetim' }],
  ['rehber-panel', memLead, '#/y', { mode: 'yonetim' }]]) await shot('denetim-' + n, m, h, { ...o, full: true });
// Android uygulaması (TWA) işareti: ?kaynak=android adresten silinir, sekmeye özel işaret kalır
await shot('230-twa', memTalebe, '?kaynak=android&kod=123456#/', { act: async (p) => { const r = await p.evaluate(() => [location.search, location.hash, sessionStorage.getItem('nt_twa')]); console.log('twa', JSON.stringify(r)); if (r[0] !== '?kod=123456' || r[2] !== '1') errors.push('230-twa: ' + JSON.stringify(r)); } });
// Günlük hedef ilk belirleme (asama28)
await shot('260-hedef-kart', { ...memTalebe, hedef_belirlendi: false }, '#/', { h: 1100 });
await shot('261-hedef-ilk', { ...memTalebe, hedef_belirlendi: false, hedef_zorunlu: true, daily_target: 10 }, '#/', { act: async (p) => { await p.click('.hb-n >> text=15'); await p.waitForTimeout(200); } });
await shot('262-hedef-kart-koyu-360', { ...memTalebe, hedef_belirlendi: false }, '#/', { w: 360, h: 900, dark: true, act: async (p) => { await p.click('.hb-n >> text=20'); await p.waitForTimeout(200); } });
// Uygulamasız kardeş (asama26)
globalThis.__hs = ['u5', 'u7', 'u9']; globalThis.__gruplar = true;
await shot('240-talebeler-hs', memBaskan, '#/y/talebeler', { mode: 'yonetim' });
await shot('241-hs-ekle', memBaskan, '#/y/talebeler', { mode: 'yonetim', h: 1000, act: async (p) => { await p.click('[aria-label="Uygulamasız kardeş ekle"]'); await p.waitForTimeout(300); await p.fill('#hs-ad', 'ali çelik'); await p.fill('#hs-tel', '05551230077'); await p.waitForTimeout(200); } });
// Talebeler yeni düzen (3 Aralık gece): dar ekran, grup menüsü, durum süzgeci, kişiden dönünce süzgeç korunur
await shot('240b-talebeler-dar', memBaskan, '#/y/talebeler', { mode: 'yonetim', w: 360 });
await shot('240c-talebeler-grup', memBaskan, '#/y/talebeler', { mode: 'yonetim', act: async (p) => { await p.selectOption('.tl-suz select', 'g2'); await p.waitForTimeout(200); const n = await p.locator('.tl-row').count(); if (n !== 2) throw new Error('grup süzgeci: ' + n); } });
await shot('240d-talebeler-tur', memBaskan, '#/y/talebeler', { mode: 'yonetim', act: async (p) => {
  await p.click('.tl-tur >> text=Telefonu yok'); await p.waitForTimeout(200);
  const n = await p.locator('.tl-row').count(); if (n !== 2) throw new Error('telefonu yok: ' + n);
  await p.locator('.tl-row').first().click(); await p.waitForTimeout(500); await p.goBack(); await p.waitForTimeout(700);
  const m = await p.locator('.tl-row').count(); if (m !== 2) throw new Error('dönüşte süzgeç kayboldu: ' + m);
} });
await shot('240e-talebeler-ara-tel', memBaskan, '#/y/talebeler', { mode: 'yonetim', act: async (p) => { await p.fill('.tl-suz input', '1230009'); await p.waitForTimeout(200); const t = await p.locator('.tl-row').first().textContent(); if (!/Mehmet Kaya/.test(t || '')) throw new Error('telefonla arama: ' + t); } });
await shot('242-okuma-girisi', memBaskan, '#/y/okuma-girisi', { mode: 'yonetim', full: true });
await shot('243-okuma-girisi-yaz', memBaskan, '#/y/okuma-girisi', { mode: 'yonetim', act: async (p) => { await p.locator('.og-kisi').nth(1).locator('input').nth(1).fill('7'); await p.locator('.og-kisi').nth(0).locator('input:not([disabled])').last().fill('15'); await p.waitForTimeout(200); } });
await shot('244-hs-detay', memBaskan, '#/y/talebe/u9', { mode: 'yonetim', full: true });
await shot('245-onay-esles', memBaskan, '#/y/onaylar', { mode: 'yonetim', full: true });
await shot('246-vazife-hs', memSorumlu, '#/vazife', { full: true });
await shot('247-hatim-hs', memBaskan, '#/y/hatim/' + HID, { mode: 'yonetim', full: true });
await shot('248-okuma-girisi-koyu-360', memBaskan, '#/y/okuma-girisi', { mode: 'yonetim', w: 360, h: 760, dark: true });
await shot('249-esle-sec', memBaskan, '#/y/onaylar', { mode: 'yonetim', act: async (p) => { await p.click('text=Uygulamasız biriyle eşleştir'); await p.waitForTimeout(400); } });
globalThis.__hsBos = true;
await shot('250-okuma-girisi-bos', memBaskan, '#/y/okuma-girisi', { mode: 'yonetim' });
globalThis.__hsBos = false; globalThis.__hs = null; globalThis.__gruplar = false;
// Google Play ekran görüntüleri: 360x640 × 3 = 1080x1920 (9:16), shots/play-*.png
const PV = { w: 360, h: 640, dsf: 3 };
const ESK = { nt_vakit: { mode: 'sehir', city: 'Eskişehir', lat: 39.776, lng: 30.52, label: 'Eskişehir', home: true } };
await shot('play-1-ana', memTalebe, '#/', { ...PV, store: { ...ESK } });
await shot('play-2-oku', memTalebe, '#/oku/1/10', { ...PV, store: { nt_oku_ayar: { zemin: 'sepya', size: 1, lh: 'normal', font: 'kitap' } }, act: async (p) => { await p.waitForTimeout(900); } });
await shot('play-3-kutuphane', memTalebe, '#/kulliyat', { ...PV, store: { nt_oku_pos: { '1/1': 1, '1/2': 1, '1/3': 0.5 }, nt_oku_last: { b: 1, s: 3 } } });
await shot('play-4-vakit', memTalebe, '#/vakit', { ...PV, store: { ...ESK } });
await shot('play-5-bahce', memTalebe, '#/bahce', { ...PV });
await shot('play-6-vazife', memTalebe, '#/vazife', { ...PV });
await shot('play-7-sohbet', memTalebe, '#/sohbet/aaaaaaaa-0000-4000-8000-000000000001', { ...PV });
await shot('play-8-ders', memTalebe, '#/ders/l1/' + tue, { ...PV });
await browser.close(); server.close();
console.log('POST/PATCH istekleri:', posts.map((x) => x.p + ' ' + (x.body || '').slice(0, 160)).join('\n'));
console.log(errors.length ? 'HATALAR:\n' + errors.join('\n') : 'Hata yok');
