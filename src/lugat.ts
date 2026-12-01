// Okuma ekranı için lügat (eski kelimelerin anlamı) ve âyet meali.
// Lügat: tools/lugat.mjs → kulliyat/lugat.json (taslak) + vakfın grup yöneticisinin düzeltmeleri (lugat_duzeltme).
// Meal: tools/ayet.mjs → kulliyat/kuran/<sure>.json [[âyet, Arapça, Diyanet meali]]; bölüm dosyasındaki r eşlemesi.
import { db, store } from './lib';

// tools/lugat.mjs ile aynı olmalı
const foldCh = (c: string) => { const l = c.toLocaleLowerCase('tr'); const d = l.normalize('NFD')[0] || c; return d === 'ı' ? 'i' : d; };
export const lfold = (s: string) => { let o = ''; for (const c of s) o += foldCh(c); return o; };
const SUF = /^(?:l[ae]r)?(?:[iu]?m[iu]z|[iu]?n[iu]z|[iu]?m|[iu]?n|s?[iu])?(?:y?[iu]|y?[ae]|n?[iu]n|n?d[ae]n?|n?t[ae]n?|n?[ae]|[iu]?yl[ae]|y?l[ae]|c[ae]|c[iu]|l[iu]k?|s[iu]z|[ae]n[ae]|y[ae]t|[iu]yy?e)?(?:d[iu]r|t[iu]r)?(?:k[iu])?$/;

type Lugat = { taslak: boolean; w: Record<string, [string, string]>; x: string[]; xp: string[] };
let L: Lugat | null = null, X: Set<string> = new Set(), loading: Promise<Lugat | null> | null = null;
export function loadLugat() {
  if (L) return Promise.resolve(L);
  return (loading ||= fetch('kulliyat/lugat.json').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) { L = j; X = new Set(j.x); } return L; }).catch(() => null));
}
// Vakfın düzeltmeleri (kelime → anlam); telefonda saklanır, okuma ekranı açılınca tazelenir
export const fixes = (): Record<string, string> => store.get('nt_lugat_d') || {};
export async function refreshFixes() { try { const d = await db.lugatList(); if (d && typeof d === 'object') store.set('nt_lugat_d', d); } catch { /* internetsiz: eldeki kalır */ } return fixes(); }
export async function saveFix(kelime: string, anlam: string) { const d = await db.lugatSave(kelime, anlam); store.set('nt_lugat_d', d || {}); return d; }

export type Word = { key: string; word: string; mean: string; draft: boolean; fixed: boolean; tapped: string };
// Dokunulan kelimeyi lügatte bul: önce aynen, sonra Türkçe ekleri atarak en uzun kök
export function lookupWord(tapped: string): Word | null {
  if (!L) return null;
  const f = lfold(tapped), fx = fixes();
  const hit = (k: string): Word | null => {
    if (fx[k]) return { key: k, word: L!.w[k]?.[0] || k, mean: fx[k], draft: false, fixed: true, tapped };
    if (L!.w[k]) return { key: k, word: L!.w[k][0], mean: L!.w[k][1], draft: L!.taslak, fixed: false, tapped };
    return null;
  };
  const exact = hit(f); if (exact) return exact;
  if (X.has(f) || L.xp.some((p) => f.startsWith(p))) return null;
  for (let n = f.length - 1; n >= 3; n--) { const st = f.slice(0, n); if ((L.w[st] || fx[st]) && SUF.test(f.slice(n))) return hit(st); }
  return null;
}

// Dokunulan noktadaki kelime (harf dizisi; kesme işaretinden sonrası ek sayılır)
// root seçilemez (user-select: none) yapıldıysa, ölçüm anında kısa süre seçilebilir yapılır; yoksa tarayıcı yeri vermeyebilir
export function wordAt(x: number, y: number, root?: HTMLElement | null): string | null {
  const d: any = document;
  let node: Node | null = null, off = 0;
  const st: any = root?.style, keep = st ? [st.userSelect, st.webkitUserSelect] : null;
  if (st) { st.userSelect = 'text'; st.webkitUserSelect = 'text'; }
  try {
    if (d.caretPositionFromPoint) { const p = d.caretPositionFromPoint(x, y); if (p) { node = p.offsetNode; off = p.offset; } }
    else if (d.caretRangeFromPoint) { const r = d.caretRangeFromPoint(x, y); if (r) { node = r.startContainer; off = r.startOffset; } }
  } finally { if (st && keep) { st.userSelect = keep[0]; st.webkitUserSelect = keep[1]; } }
  if (!node || node.nodeType !== 3) return null;
  const t = node.textContent || '';
  const isL = (c: string) => /\p{L}/u.test(c);
  let a = off, b = off;
  while (a > 0 && isL(t[a - 1])) a--;
  while (b < t.length && isL(t[b])) b++;
  if (b - a < 3) return null;
  // Dokunuş gerçekten kelimenin üstünde mi (satır sonu boşluğu değil)
  const rg = document.createRange(); rg.setStart(node, a); rg.setEnd(node, b);
  const ok = [...rg.getClientRects()].some((r) => x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4);
  return ok ? t.slice(a, b) : null;
}

// ---------- Âyet meali ----------
export const SURE = ['Fâtiha', 'Bakara', 'Âl-i İmrân', 'Nisâ', 'Mâide', "En'âm", "A'râf", 'Enfâl', 'Tevbe', 'Yûnus', 'Hûd', 'Yûsuf', "Ra'd", 'İbrâhîm', 'Hicr', 'Nahl', 'İsrâ', 'Kehf', 'Meryem', 'Tâhâ',
  'Enbiyâ', 'Hac', "Mü'minûn", 'Nûr', 'Furkân', "Şuarâ", 'Neml', 'Kasas', 'Ankebût', 'Rûm', 'Lokmân', 'Secde', 'Ahzâb', 'Sebe', 'Fâtır', 'Yâsîn', 'Sâffât', 'Sâd', 'Zümer', "Mü'min",
  'Fussilet', 'Şûrâ', 'Zuhruf', 'Duhân', 'Câsiye', 'Ahkâf', 'Muhammed', 'Fetih', 'Hucurât', 'Kâf', 'Zâriyât', 'Tûr', 'Necm', 'Kamer', 'Rahmân', 'Vâkıa', 'Hadîd', 'Mücâdele', 'Haşr', 'Mümtehine',
  'Saf', "Cum'a", 'Münâfikûn', 'Tegâbün', 'Talâk', 'Tahrîm', 'Mülk', 'Kalem', 'Hâkka', 'Meâric', 'Nûh', 'Cin', 'Müzzemmil', 'Müddessir', 'Kıyâme', 'İnsân', 'Mürselât', 'Nebe', 'Nâziât', 'Abese',
  'Tekvîr', 'İnfitâr', 'Mutaffifîn', 'İnşikâk', 'Bürûc', 'Târık', "A'lâ", 'Gâşiye', 'Fecr', 'Beled', 'Şems', 'Leyl', 'Duhâ', 'İnşirâh', 'Tîn', 'Alak', 'Kadir', 'Beyyine', 'Zilzâl', 'Âdiyât',
  "Kâria", 'Tekâsür', 'Asr', 'Hümeze', 'Fîl', 'Kureyş', 'Mâûn', 'Kevser', 'Kâfirûn', 'Nasr', 'Tebbet', 'İhlâs', 'Felak', 'Nâs'];
const qCache = new Map<number, [number, string, string][]>();
async function sura(n: number) {
  if (qCache.has(n)) return qCache.get(n)!;
  const r = await fetch(`kulliyat/kuran/${n}.json`); if (!r.ok) throw new Error('Meal yüklenemedi');
  const j = await r.json(); qCache.set(n, j); return j as [number, string, string][];
}
export type Ayet = { s: number; a: number; name: string; ar: string; tr: string };
export async function ayetler(refs: [number, number][]): Promise<Ayet[]> {
  const out: Ayet[] = [];
  for (const [s, a] of refs) { const l = await sura(s); const v = l.find((x) => x[0] === a); if (v) out.push({ s, a, name: SURE[s - 1] || `${s}. sûre`, ar: v[1], tr: v[2] }); }
  return out;
}
export const MEAL_SOURCE = "Meal: Diyanet İşleri Başkanlığı · Kur'an metni: Tanzil (tanzil.net)";
