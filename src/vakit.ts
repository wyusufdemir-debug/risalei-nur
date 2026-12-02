// Namaz vakitleri, hicrî tarih, dinî günler ve kıble: hepsi telefonda hesaplanır (internetsiz çalışır).
// Vakit yöntemi SQL'deki vakit_utc ile aynı (Diyanet: imsak 18°, yatsı 17°, ikindi asr-ı evvel;
// temkin güneş −7, öğle +5, ikindi +4, akşam +7 dk; dakika yukarı yuvarlanır).

export const KINDS = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'] as const;
export type Kind = typeof KINDS[number];
export const KNAME: Record<Kind, string> = { imsak: 'İmsak', gunes: 'Güneş', ogle: 'Öğle', ikindi: 'İkindi', aksam: 'Akşam', yatsi: 'Yatsı' };
const rad = Math.PI / 180, deg = 180 / Math.PI;

// O günün (UTC tarih) vaktinin UT saati (ondalık saat), temkin dahil
function utHours(lat: number, lng: number, y: number, m: number, d: number, k: Kind) {
  const jd0 = Date.UTC(y, m, d) / 864e5 + 2440587.5, phi = lat * rad;
  let t = ({ imsak: 3, gunes: 4.5, ogle: 10, ikindi: 12.5, aksam: 15, yatsi: 16.5 } as const)[k] - lng / 15 + 2;
  for (let i = 0; i < 3; i++) {
    const dd = jd0 + t / 24 - 2451545.0;
    const g = (357.529 + 0.98560028 * dd) * rad, q = 280.459 + 0.98564736 * dd;
    const lam = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * dd) * rad;
    const ra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam)) * deg / 15;
    let eqt = q / 15 - ra; eqt -= 24 * Math.round(eqt / 24);
    const decl = Math.asin(Math.sin(e) * Math.sin(lam)), noon = 12 - eqt - lng / 15;
    if (k === 'ogle') { t = noon; continue; }
    const alt = k === 'imsak' ? -18 : k === 'yatsi' ? -17 : k === 'ikindi' ? Math.atan(1 / (1 + Math.tan(Math.abs(phi - decl)))) * deg : -0.833;
    const ch = (Math.sin(alt * rad) - Math.sin(decl) * Math.sin(phi)) / (Math.cos(decl) * Math.cos(phi));
    const h = Math.acos(Math.max(-1, Math.min(1, ch))) * deg / 15;
    t = k === 'imsak' || k === 'gunes' ? noon - h : noon + h;
  }
  return t + ({ imsak: 0, gunes: -7, ogle: 5, ikindi: 4, aksam: 7, yatsi: 0 } as const)[k] / 60;
}

// Türkiye saati (UTC+3, yaz saati yok). Gün, "yyyy-mm-dd" ya da {y,m,d}.
export const TZ = 3;
export type Day = { y: number; m: number; d: number };
export const dayOf = (dt = new Date()): Day => { const x = new Date(dt.getTime() + TZ * 3600e3); return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() }; };
export const addDay = (a: Day, n: number): Day => { const x = new Date(Date.UTC(a.y, a.m, a.d + n)); return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() }; };
export const dayKey = (a: Day) => `${a.y}-${String(a.m + 1).padStart(2, '0')}-${String(a.d).padStart(2, '0')}`;
// Vaktin an'ı (Date), dakikaya yukarı yuvarlanmış
export function at(lat: number, lng: number, day: Day, k: Kind): Date {
  const mins = Math.ceil(utHours(lat, lng, day.y, day.m, day.d, k) * 60);
  return new Date(Date.UTC(day.y, day.m, day.d) + mins * 60e3);
}
export type Times = Record<Kind, Date>;
export const times = (lat: number, lng: number, day: Day): Times => Object.fromEntries(KINDS.map((k) => [k, at(lat, lng, day, k)])) as Times;
export const hm = (t: Date) => { const x = new Date(t.getTime() + TZ * 3600e3); return `${String(x.getUTCHours()).padStart(2, '0')}:${String(x.getUTCMinutes()).padStart(2, '0')}`; };

// Şu anki ve sıradaki vakit
export function nextPrayer(lat: number, lng: number, now = new Date()) {
  const today = dayOf(now), t = times(lat, lng, today);
  for (const k of KINDS) if (t[k] > now) { const i = KINDS.indexOf(k); return { kind: k, at: t[k], cur: i > 0 ? KINDS[i - 1] : 'yatsi' as Kind, today: t }; }
  const tm = times(lat, lng, addDay(today, 1));
  return { kind: 'imsak' as Kind, at: tm.imsak, cur: 'yatsi' as Kind, today: t };
}
// Durum çubuğundaki sessiz vakit bildirimi (asama25): sıradaki vakit başlıkta, ardından gelen iki vakit ve konum altta.
// Sunucudaki vakit_push aynı metni üretir; değiştirirsen ikisini birlikte değiştir.
export function durumMetni(lat: number, lng: number, label: string, now = new Date()) {
  const d0 = dayOf(now), d1 = addDay(d0, 1);
  const l = [...KINDS.map((k) => [k, at(lat, lng, d0, k), false] as const), ...KINDS.map((k) => [k, at(lat, lng, d1, k), true] as const)]
    .filter(([, t]) => t.getTime() > now.getTime()).slice(0, 3);
  const [k, t, yarin] = l[0];
  return { title: `Sıradaki: ${KNAME[k]} ${hm(t)}${yarin ? ' (yarın)' : ''}`, body: [...l.slice(1).map(([k2, t2]) => `${KNAME[k2]} ${hm(t2)}`), label].filter(Boolean).join(' · '), at: t };
}
export const left = (ms: number) => { const m = Math.max(0, Math.ceil(ms / 60e3)); const h = Math.floor(m / 60); return { h, m: m % 60, text: h ? `${h} sa ${m % 60} dk` : `${m % 60} dk` }; };

// Kerahat, duha ve gecenin bölümleri (Diyanet: güneş doğduktan 45 dk sonrasına, akşamdan 45 dk öncesine, öğleden 10 dk öncesine kadar kerahat)
export function special(lat: number, lng: number, day: Day) {
  const t = times(lat, lng, day), next = times(lat, lng, addDay(day, 1));
  const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60e3);
  const night = next.imsak.getTime() - t.aksam.getTime(), part = (f: number) => new Date(t.aksam.getTime() + night * f);
  return {
    gunduz: [
      ['Sabah kerahati', t.gunes, plus(t.gunes, 45)], ['Duha (kuşluk)', plus(t.gunes, 45), plus(t.ogle, -10)],
      ['Öğle kerahati', plus(t.ogle, -10), t.ogle], ['Akşam kerahati', plus(t.aksam, -45), t.aksam],
    ] as [string, Date, Date | null][],
    gece: [
      ['Gecenin ilk üçte biri', part(1 / 3), null], ['Gece yarısı', part(1 / 2), null],
      ['Gecenin son üçte biri', part(2 / 3), null], ['Gecenin son altıda biri', part(5 / 6), next.imsak],
    ] as [string, Date, Date | null][],
  };
}

// ---------- Hicrî tarih ----------
// Telefonun "islamic" takvimi Diyanet'ten zaman zaman bir gün önce başlatıyor; Diyanet'in yayımladığı ay başları düzeltme olarak eklenir.
export const HAY = ['Muharrem', 'Safer', 'Rebiülevvel', 'Rebiülahir', 'Cemaziyelevvel', 'Cemaziyelahir', 'Recep', 'Şaban', 'Ramazan', 'Şevval', 'Zilkade', 'Zilhicce'];
const DIYANET: [string, number, number][] = [ // [ayın ilk günü, hicrî yıl, ay (1-12)]
  ['2025-12-21', 1447, 7], ['2026-01-20', 1447, 8], ['2026-02-19', 1447, 9], ['2026-03-20', 1447, 10], ['2026-05-18', 1447, 12],
  ['2026-06-16', 1448, 1], ['2026-08-14', 1448, 3], ['2026-11-10', 1448, 6], ['2026-12-10', 1448, 7], ['2027-01-09', 1448, 8],
  ['2027-02-08', 1448, 9], ['2027-03-09', 1448, 10], ['2027-05-07', 1448, 12], ['2027-11-29', 1449, 7],
];
let icu: Intl.DateTimeFormat | null = null;
function icuHijri(day: Day) {
  try {
    icu ||= new Intl.DateTimeFormat('en-u-ca-islamic', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const p: any = Object.fromEntries(icu.formatToParts(new Date(Date.UTC(day.y, day.m, day.d, 12))).map((x) => [x.type, x.value]));
    return { y: Number(p.year || p.relatedYear), m: Number(p.month), d: Number(p.day) };
  } catch { return null; }
}
const ms = (k: string) => Date.parse(k + 'T00:00:00Z');
export function hijri(day: Day): { y: number; m: number; d: number } | null {
  const t = Date.UTC(day.y, day.m, day.d);
  // Diyanet ay başlarından en yakını (en çok 30 gün geride) varsa ona göre say
  let best: [string, number, number] | null = null;
  for (const r of DIYANET) if (ms(r[0]) <= t && (!best || ms(r[0]) > ms(best[0]))) best = r;
  const ic = icuHijri(day);
  if (best) {
    const n = Math.round((t - ms(best[0])) / 864e5);
    if (n < 29) return { y: best[1], m: best[2], d: n + 1 };
    // 30. gün: sonraki ayın Diyanet başlangıcı henüz gelmediyse ya da telefon takvimi de aynı ayı gösteriyorsa
    if (n === 29) {
      const nx = DIYANET.find((r) => ms(r[0]) > t);
      if ((nx && ms(nx[0]) - ms(best[0]) === 30 * 864e5) || (!nx && ic && ic.m === best[2])) return { y: best[1], m: best[2], d: 30 };
      if (nx && ms(nx[0]) - ms(best[0]) <= 31 * 864e5 && ms(nx[0]) - t === 864e5) return { y: best[1], m: best[2], d: 30 };
    }
  }
  return ic;
}
export const hijriText = (day: Day) => { const h = hijri(day); return h ? `${h.d} ${HAY[h.m - 1]} ${h.y}` : ''; };

// ---------- Dinî günler ----------
export type DiniGun = { name: string; start: Day; end?: Day; hijri: string; gece?: boolean };
export function diniGunler(year: number): DiniGun[] {
  const out: DiniGun[] = [];
  const days: { day: Day; h: { y: number; m: number; d: number } }[] = [];
  for (let d = { y: year, m: 0, d: 1 }; d.y === year; d = addDay(d, 1)) { const h = hijri(d); if (h) days.push({ day: d, h }); }
  const find = (m: number, dd: number) => days.find((x) => x.h.m === m && x.h.d === dd);
  const hs = (x: { h: { y: number; m: number; d: number } }) => `${x.h.d} ${HAY[x.h.m - 1]} ${x.h.y}`;
  const add = (name: string, x: any, opt: Partial<DiniGun> = {}) => { if (x) out.push({ name, start: x.day, hijri: hs(x), ...opt }); };
  // Regaib: Recep'in ilk cumasını cumaya bağlayan gece (perşembe)
  const regaib = days.find((x) => x.h.m === 7 && x.h.d <= 7 && new Date(Date.UTC(x.day.y, x.day.m, x.day.d)).getUTCDay() === 4);
  const ramEnd = days.find((x, i) => x.h.m === 9 && days[i + 1]?.h.m === 10);
  const range = (m: number, a: number, b: number) => { const s = find(m, a), e = find(m, b); return s ? { s, e } : null; };
  add('Üç Ayların Başlangıcı', find(7, 1));
  add('Regaib Kandili', regaib, { gece: true });
  add('Miraç Kandili', find(7, 26), { gece: true });
  add('Berat Kandili', find(8, 14), { gece: true });
  add('Ramazan Başlangıcı', find(9, 1));
  add('Kadir Gecesi', find(9, 26), { gece: true });
  add('Ramazan Bayramı Arefesi', ramEnd);
  const rb = range(10, 1, 3); if (rb) out.push({ name: 'Ramazan Bayramı', start: rb.s.day, end: rb.e?.day, hijri: `1-3 Şevval ${rb.s.h.y}` });
  add('Kurban Bayramı Arefesi', find(12, 9));
  const kb = range(12, 10, 13); if (kb) out.push({ name: 'Kurban Bayramı', start: kb.s.day, end: kb.e?.day, hijri: `10-13 Zilhicce ${kb.s.h.y}` });
  add('Hicrî Yılbaşı', find(1, 1));
  add('Aşure Günü', find(1, 10));
  add('Mevlid Kandili', find(3, 11), { gece: true });
  return out.sort((a, b) => dayKey(a.start).localeCompare(dayKey(b.start)));
}

// ---------- Kıble ----------
const KAABA = { lat: 21.4225, lng: 39.8262 };
export function qibla(lat: number, lng: number) {
  const p1 = lat * rad, p2 = KAABA.lat * rad, dl = (KAABA.lng - lng) * rad;
  const brg = (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * deg + 360) % 360;
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return { bearing: brg, km: 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) };
}
export const yon = (b: number) => ['Kuzey', 'Kuzeydoğu', 'Doğu', 'Güneydoğu', 'Güney', 'Güneybatı', 'Batı', 'Kuzeybatı'][Math.round(b / 45) % 8];
// Güneşin azimutu (derece, kuzeyden saat yönünde)
function sunAz(lat: number, lng: number, t: Date) {
  const dd = t.getTime() / 864e5 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * dd) * rad, q = 280.459 + 0.98564736 * dd;
  const lam = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * dd) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam)), decl = Math.asin(Math.sin(e) * Math.sin(lam));
  const gmst = (280.46061837 + 360.98564736629 * dd) % 360, ha = ((gmst + lng) * rad - ra), phi = lat * rad;
  const alt = Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(decl) * Math.cos(phi) - Math.sin(phi) * Math.cos(ha)) * deg;
  return { az: (az + 360) % 360, alt: alt * deg };
}
// Güneşin kıble yönünde olduğu an (gün içinde; o anda güneşe dönen kıbleye dönmüş olur)
export function sunInQibla(lat: number, lng: number, day: Day): Date | null {
  const { bearing } = qibla(lat, lng), t = times(lat, lng, day);
  let prev: number | null = null;
  for (let x = t.gunes.getTime(); x <= t.aksam.getTime(); x += 60e3) {
    const s = sunAz(lat, lng, new Date(x)); const d = ((s.az - bearing + 540) % 360) - 180;
    if (prev != null && prev < 0 && d >= 0 && s.alt > 0) return new Date(x);
    prev = d;
  }
  return null;
}

// ---------- Konum ----------
export const CITY: Record<string, [number, number]> = {
  Adana: [37.000, 35.321], Adıyaman: [37.764, 38.276], Afyonkarahisar: [38.757, 30.538], Ağrı: [39.720, 43.051], Aksaray: [38.369, 34.037], Amasya: [40.653, 35.833], Ankara: [39.925, 32.837],
  Antalya: [36.897, 30.713], Ardahan: [41.111, 42.702], Artvin: [41.183, 41.818], Aydın: [37.845, 27.845], Balıkesir: [39.648, 27.883], Bartın: [41.636, 32.338], Batman: [37.887, 41.132],
  Bayburt: [40.255, 40.225], Bilecik: [40.142, 29.979], Bingöl: [38.885, 40.498], Bitlis: [38.401, 42.108], Bolu: [40.735, 31.606], Burdur: [37.720, 30.290], Bursa: [40.183, 29.067],
  Çanakkale: [40.155, 26.414], Çankırı: [40.601, 33.613], Çorum: [40.550, 34.955], Denizli: [37.784, 29.096], Diyarbakır: [37.910, 40.240], Düzce: [40.844, 31.157], Edirne: [41.677, 26.556],
  Elazığ: [38.675, 39.222], Erzincan: [39.750, 39.493], Erzurum: [39.904, 41.268], Eskişehir: [39.776, 30.520], Gaziantep: [37.066, 37.383], Giresun: [40.913, 38.390], Gümüşhane: [40.460, 39.481],
  Hakkari: [37.574, 43.740], Hatay: [36.202, 36.160], Iğdır: [39.920, 44.045], Isparta: [37.765, 30.556], İstanbul: [41.008, 28.978], İzmir: [38.423, 27.143], Kahramanmaraş: [37.576, 36.937],
  Karabük: [41.200, 32.627], Karaman: [37.181, 33.215], Kars: [40.602, 43.097], Kastamonu: [41.376, 33.776], Kayseri: [38.734, 35.467], Kilis: [36.716, 37.115], Kırıkkale: [39.847, 33.515],
  Kırklareli: [41.735, 27.225], Kırşehir: [39.146, 34.161], Kocaeli: [40.766, 29.917], Konya: [37.874, 32.493], Kütahya: [39.420, 29.983], Malatya: [38.355, 38.309], Manisa: [38.619, 27.429],
  Mardin: [37.313, 40.735], Mersin: [36.812, 34.641], Muğla: [37.215, 28.364], Muş: [38.746, 41.506], Nevşehir: [38.625, 34.712], Niğde: [37.966, 34.682], Ordu: [40.984, 37.876],
  Osmaniye: [37.074, 36.247], Rize: [41.025, 40.517], Sakarya: [40.774, 30.394], Samsun: [41.287, 36.330], Siirt: [37.933, 41.945], Sinop: [42.026, 35.155], Sivas: [39.748, 37.017],
  Şanlıurfa: [37.159, 38.796], Şırnak: [37.518, 42.454], Tekirdağ: [40.978, 27.511], Tokat: [40.314, 36.554], Trabzon: [41.002, 39.717], Tunceli: [39.108, 39.548], Uşak: [38.682, 29.408],
  Van: [38.494, 43.380], Yalova: [40.655, 29.277], Yozgat: [39.820, 34.808], Zonguldak: [41.456, 31.799],
};

// ---------- Kişinin vakit ayarı (telefonda) ----------
export type Yer = { mode: 'sehir' | 'gps'; city: string; lat: number; lng: number; label: string; acc?: number; home: boolean };
export function getYer(memCity?: string | null): Yer {
  let s: any = null; try { s = JSON.parse(localStorage.getItem('nt_vakit') || 'null'); } catch { /* yok */ }
  if (s && typeof s.lat === 'number') return { home: true, ...s };
  const city = memCity && CITY[memCity] ? memCity : 'İstanbul';
  return { mode: 'sehir', city, lat: CITY[city][0], lng: CITY[city][1], label: city, home: true };
}
export function setYer(y: Yer) { try { localStorage.setItem('nt_vakit', JSON.stringify(y)); } catch { /* yok */ } window.dispatchEvent(new Event('nt-vakit')); }
export function nearestCity(lat: number, lng: number) {
  let best = 'İstanbul', bd = 1e9;
  for (const [n, [a, b]] of Object.entries(CITY)) { const d = (a - lat) ** 2 + ((b - lng) * Math.cos(lat * rad)) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}
// Namaz hakkında âyetler (Diyanet meali, olduğu gibi)
export const AYET_NAMAZ: [string, string][] = [
  ['Namaz şüphesiz, inananlara belirli vakitlerde farz kılınmıştır', 'Nisâ, 103'],
  ['Bana kulluk et; Beni anmak için namaz kıl', 'Tâhâ, 14'],
  ["Muhakkak ki namaz hayasızlıktan ve fenalıktan alıkor; Allah'ı anmak en büyük şeydir!", 'Ankebût, 45'],
];

export const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const GUN_UZUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const dow = (d: Day) => new Date(Date.UTC(d.y, d.m, d.d)).getUTCDay();
export const dText = (d: Day, wd = false) => `${d.d} ${AYLAR[d.m]} ${d.y}${wd ? ' ' + GUN_UZUN[dow(d)] : ''}`;
