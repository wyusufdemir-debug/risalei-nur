// Nur Takip · veri katmanı. Ekranlar Supabase'e yalnızca buradan erişir.
export const SB_URL = 'https://pgkoackeueinxkfyoikd.supabase.co';
export const SB_KEY = 'sb_publishable__NEA-_tQG411pD-k30qeig_XekmTPlj';
// Google girişi Supabase'te açılınca düğme kendiliğinden görünür (yeniden yayın gerekmez).
export async function googleEnabled(): Promise<boolean> {
  try {
    const r = await fetch(SB_URL + '/auth/v1/settings', { headers: { apikey: SB_KEY } });
    const j = await r.json(); return !!j?.external?.google;
  } catch { return false; }
}

const LS = {
  get(k: string) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(k: string, v: any) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k: string) { try { localStorage.removeItem(k); } catch {} },
};
export const store = LS;

// ---------- Oturum ----------
export type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string } };
let session: Session | null = LS.get('nt_session');
const listeners = new Set<() => void>();
export function onAuth(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); }
function setSession(s: Session | null) {
  session = s;
  if (s) LS.set('nt_session', s); else LS.del('nt_session');
  listeners.forEach((f) => f());
}
export function getSession() { return session; }
// Aynı telefonda kurulu uygulama ile tarayıcı aynı oturumu paylaşır (Android): biri giriş yapınca, yenileyince ya da çıkınca
// diğeri de görsün. Yoksa eski yenileme anahtarıyla deneyen taraf "zaten kullanılmış" hatası alıp kardeşi oturumdan atıyordu.
function syncFromStorage() {
  const s: Session | null = LS.get('nt_session');
  if (!s && !session) return;
  if (s && session && s.refresh_token === session.refresh_token) return;
  session = s;
  listeners.forEach((f) => f());
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === 'nt_session' || e.key === null) syncFromStorage(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncFromStorage(); });
}
// Canlı bağlantı (sohbet) için taze erişim anahtarı
export async function freshToken(): Promise<string | null> { try { await ensureFresh(); } catch {} return session?.access_token || null; }

export class ApiError extends Error { status: number; constructor(m: string, s: number) { super(m); this.status = s; } }

function trMessage(raw: string, status: number): string {
  const m = (raw || '').toLowerCase();
  if (m.includes('not authorized') || m.includes('not_authorized')) return 'Bu adrese şimdilik e-posta gönderilemiyor. Google ile giriş yap.';
  if (m.includes('email rate limit')) return 'Saatlik e-posta gönderim sınırı doldu. Yaklaşık 1 saat sonra tekrar dene; bu arada tekrar tekrar basma. Gelen son e-postadaki bağlantı hâlâ geçerliyse onu kullan.';
  const sec = m.match(/after (\d+) seconds?/);
  if (sec) return `Yeni e-posta için ${sec[1]} saniye bekle.`;
  if (m.includes('rate limit')) return 'Çok sık deneme yapıldı. Biraz bekleyip tekrar dene.';
  if ((m.includes('invalid') && m.includes('otp')) || m.includes('token has expired or is invalid') || m.includes('otp_expired'))
    return 'Bu kod geçersiz ya da kullanılmış. E-postadaki bağlantıya dokunduysan kod geçersiz olur; en son gelen e-postayı kullan ya da “Yeniden gönder”e bas.';
  if (m.includes('expired')) return 'Kodun süresi geçmiş; yeni kod iste.';
  if (m.includes('invalid login credentials')) return 'E-posta ya da şifre yanlış.';
  if (m.includes('database error saving new user')) return 'Bu e-posta adresiyle daha önce e-postayla kayıt başlatılmış. Google yerine e-postayla giriş yap; sorun sürerse grup yöneticine haber ver.';
  if (m.includes('provider is not enabled')) return 'Google girişi henüz açılmadı; e-postayla gir.';
  if (m.includes('row-level security')) return 'Bu işlem için yetkin yok ya da tarih sınırı geçti.';
  if (m.includes('failed to fetch') || status === 0) return 'İnternet bağlantısı yok.';
  return raw || 'Bir şeyler ters gitti.';
}

async function raw(path: string, opts: RequestInit & { auth?: boolean } = {}) {
  const headers: Record<string, string> = { apikey: SB_KEY, 'Content-Type': 'application/json', ...(opts.headers as any) };
  if (opts.auth !== false && session) headers.Authorization = `Bearer ${session.access_token}`;
  let res: Response;
  try { res = await fetch(SB_URL + path, { ...opts, headers }); }
  catch { throw new ApiError('İnternet bağlantısı yok.', 0); }
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    const msg = body?.message || body?.msg || body?.error_description || body?.error || res.statusText;
    throw new ApiError(trMessage(String(msg), res.status), res.status);
  }
  return body;
}

async function ensureFresh() {
  if (!session) return;
  if (session.expires_at - 60 > Date.now() / 1000) return;
  await refresh();
}
let refreshing: Promise<void> | null = null;
// Başka pencere bizden yeni bir oturum yazdıysa onu kullan (yenilemeye gerek kalmaz)
function newerInStorage(): boolean {
  const s: Session | null = LS.get('nt_session');
  if (s && session && s.user?.id === session.user?.id && s.refresh_token !== session.refresh_token && s.expires_at - 60 > Date.now() / 1000) {
    session = s; listeners.forEach((f) => f()); return true;
  }
  return false;
}
async function refresh() {
  if (!session) return;
  if (!refreshing) {
    refreshing = (async () => {
      const run = async () => {
        if (newerInStorage() || !session) return;
        try {
          const r = await raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', auth: false, body: JSON.stringify({ refresh_token: session.refresh_token }) });
          setSession(toSession(r));
        } catch (e: any) {
          if (newerInStorage()) return; // başka pencere aynı anda yeniledi: oturum sürüyor
          if (e.status && e.status >= 400 && e.status < 500) setSession(null);
          throw e;
        }
      };
      try {
        const locks = (navigator as any).locks; // pencereler arası tek yenileme
        if (locks?.request) await locks.request('nt_oturum_yenile', run); else await run();
      } finally { refreshing = null; }
    })();
  }
  return refreshing;
}
function toSession(r: any): Session {
  return { access_token: r.access_token, refresh_token: r.refresh_token, expires_at: r.expires_at || Math.floor(Date.now() / 1000) + (r.expires_in || 3600), user: { id: r.user?.id, email: r.user?.email } };
}

async function api(path: string, opts: RequestInit = {}) {
  await ensureFresh().catch(() => {});
  try { return await raw(path, opts); }
  catch (e: any) {
    if (e.status === 401 && session) { await refresh(); return raw(path, opts); }
    throw e;
  }
}

export const auth = {
  async sendEmail(email: string) {
    const redirect = encodeURIComponent(location.origin + location.pathname);
    await raw(`/auth/v1/otp?redirect_to=${redirect}`, { method: 'POST', auth: false, body: JSON.stringify({ email, create_user: true }) });
  },
  async verifyCode(email: string, token: string) {
    let r: any;
    try { r = await raw('/auth/v1/verify', { method: 'POST', auth: false, body: JSON.stringify({ type: 'email', email, token }) }); }
    catch {
      try { r = await raw('/auth/v1/verify', { method: 'POST', auth: false, body: JSON.stringify({ type: 'magiclink', email, token }) }); }
      catch (e) { syncFromStorage(); if (session) return; throw e; } // bağlantıyla başka pencerede giriş yapılmışsa onu kullan
    }
    setSession(toSession(r));
  },
  // Şifreyle giriş: yalnız Google Play inceleme hesabı gibi şifresi panelden verilmiş hesaplar için
  async password(email: string, password: string) {
    const r = await raw('/auth/v1/token?grant_type=password', { method: 'POST', auth: false, body: JSON.stringify({ email, password }) });
    setSession(toSession(r));
  },
  google() {
    location.href = `${SB_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(location.origin + location.pathname)}`;
  },
  async fromUrl(): Promise<string | null> {
    const h = location.hash.startsWith('#') ? location.hash.slice(1) : '';
    if (!h.includes('access_token=') && !h.includes('error')) return null;
    const p = new URLSearchParams(h);
    history.replaceState(null, '', location.pathname + '#/');
    if (p.get('error')) return trMessage(p.get('error_description') || p.get('error') || '', 400);
    const s: any = { access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: Number(p.get('expires_in') || 3600) };
    const user = await raw('/auth/v1/user', { headers: { Authorization: `Bearer ${s.access_token}` } as any, auth: false });
    setSession(toSession({ ...s, user }));
    return null;
  },
  async signOut() {
    try { await raw('/auth/v1/logout', { method: 'POST' }); } catch {}
    ['nt_cache_mem', 'nt_cache_sum', 'nt_queue'].forEach(LS.del);
    setSession(null);
  },
};

// ---------- REST yardımcıları ----------
export const rpc = (fn: string, args: any = {}) => api(`/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
export const sel = (table: string, q: string) => api(`/rest/v1/${table}?${q}`, { method: 'GET' });
export const ins = (table: string, rows: any, prefer = 'return=representation') => api(`/rest/v1/${table}`, { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: prefer } as any });
export const upd = (table: string, q: string, patch: any) => api(`/rest/v1/${table}?${q}`, { method: 'PATCH', body: JSON.stringify(patch), headers: { Prefer: 'return=representation' } as any });
export const del = (table: string, q: string) => api(`/rest/v1/${table}?${q}`, { method: 'DELETE' });
const eq = (v: string) => `eq.${encodeURIComponent(v)}`;

// ---------- Tarih (Europe/Istanbul) ----------
export function trToday(offsetDays = 0): string {
  const d = new Date(Date.now() - offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) {
  if (!iso) return '';
  const d = iso.length === 10 ? new Date(iso + 'T12:00:00Z') : new Date(iso);
  return new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', ...opts }).format(d);
}
export const fmtNum = (n: number) => new Intl.NumberFormat('tr-TR').format(n || 0);
export const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export function dayIndex(iso: string) { const d = new Date(iso + 'T12:00:00Z').getUTCDay(); return (d + 6) % 7; }
export function relDay(iso: string) {
  if (!iso) return 'henüz yok';
  const diff = Math.round((new Date(trToday() + 'T12:00:00Z').getTime() - new Date(iso + 'T12:00:00Z').getTime()) / 86400000);
  if (diff <= 0) return 'bugün'; if (diff === 1) return 'dün'; return `${diff} gün önce`;
}

// ---------- Önbellek ve çevrimdışı kuyruk ----------
export type ReadingRow = { id: string; vakif_id: string; user_id: string; read_on: string; pages: number; kind: string; content: string; book_id: string | null; section_id: string | null };
export const queue = {
  all(): ReadingRow[] { return LS.get('nt_queue') || []; },
  push(r: ReadingRow) { const q = queue.all(); q.push(r); LS.set('nt_queue', q); },
  remove(id: string) { LS.set('nt_queue', queue.all().filter((r) => r.id !== id)); },
  async flush(): Promise<{ sent: number; dropped: number }> {
    const q = queue.all(); let sent = 0, dropped = 0;
    for (const r of q) {
      try { await ins('reading_logs?on_conflict=id', r, 'resolution=ignore-duplicates,return=minimal'); queue.remove(r.id); sent++; }
      catch (e: any) { if (e.status === 0) break; if (e.status >= 400 && e.status < 500 && e.status !== 401) { queue.remove(r.id); dropped++; } else break; }
    }
    return { sent, dropped };
  },
};
export function uuid() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });
}

// ---------- Uygulama çağrıları ----------
export const db = {
  membership: () => rpc('my_membership').then((m) => { if (m) LS.set('nt_cache_mem', m); return m; }),
  summary: () => rpc('my_summary', { p_week_start: null }).then((s) => { if (s) LS.set('nt_cache_sum', s); return s; }),
  createVakif: (name: string, city: string, fullName: string) => rpc('create_vakif', { p_name: name, p_city: city, p_full_name: fullName }),
  lookupInvite: (code: string) => rpc('lookup_invite', { p_code: code }),
  requestJoin: (code: string, fullName: string, phone: string, isMinor: boolean, parentPhone: string) =>
    rpc('request_join', { p_code: code, p_full_name: fullName, p_phone: phone, p_is_minor: isMinor, p_parent_phone: parentPhone || null }),
  cancelJoin: () => rpc('cancel_join'),

  books: () => sel('books', 'select=id,name,ord,sections(id,title,ord,pages)&order=ord&sections.order=ord'),
  addBook: (vakif: string, name: string, ord: number) => ins('books', { vakif_id: vakif, name, ord }),
  renameBook: (id: string, name: string) => upd('books', `id=${eq(id)}`, { name }),
  addSections: (rows: any[]) => ins('sections', rows),
  updateSection: (id: string, patch: any) => upd('sections', `id=${eq(id)}`, patch),
  deleteSection: (id: string) => del('sections', `id=${eq(id)}`),
  mySectionPages: (uid: string) => sel('reading_logs', `select=section_id,pages&user_id=${eq(uid)}&content=eq.risale&section_id=not.is.null`),

  addReading: async (r: ReadingRow): Promise<'sent' | 'queued'> => {
    if (!navigator.onLine) { queue.push(r); return 'queued'; }
    try { await ins('reading_logs?on_conflict=id', r, 'resolution=ignore-duplicates,return=minimal'); return 'sent'; }
    catch (e: any) { if (e.status === 0 || e.status >= 500) { queue.push(r); return 'queued'; } throw e; }
  },
  undoReading: async (id: string) => { queue.remove(id); try { await del('reading_logs', `id=${eq(id)}`); } catch {} },
  setCurrent: (uid: string, book: string | null, section: string | null) => upd('profiles', `id=${eq(uid)}`, { current_book_id: book, current_section_id: section }),
  updateProfile: (uid: string, patch: any) => upd('profiles', `id=${eq(uid)}`, patch),
  // Talebeler: sade liste ve görev/yetki verme
  uyeListesi: () => rpc('uye_listesi', {}),
  uyeYetkileri: (id: string) => rpc('uye_yetkileri', { p_user: id }),
  uyeYetkiVer: (id: string, tur: 'yonetici' | 'rehber' | 'etkinlik' | 'vazife' | 'ders', ref: string | null, on: boolean) => rpc('uye_yetki_ver', { p_user: id, p_tur: tur, p_ref: ref, p_on: on }),
  // Etkinlik sorumluları (sabit rol)
  etkinlikSorumlulari: () => rpc('etkinlik_sorumlulari', {}),
  etkinlikSorumlulariniKaydet: (users: string[]) => rpc('etkinlik_sorumlularini_kaydet', { p_users: users }),
  // Okuma takibi (asama23): liste kaydı (dizidekiler takipte) ve tek kişi
  okumaTakibiKaydet: (takipte: string[]) => rpc('okuma_takibi_kaydet', { p_takipte: takipte }),
  okumaTakibiAyarla: (user: string, on: boolean) => rpc('okuma_takibi_ayarla', { p_user: user, p_on: on }),
  // Günlük hedefi kardeş bir kez kendisi belirler (asama28)
  hedefBelirle: (n: number) => rpc('hedef_belirle', { p_hedef: n }),
  // Uygulamasız kardeş (asama26)
  hesapsizIdler: () => rpc('hesapsiz_idler') as Promise<string[]>,
  uygulamasizEkle: (o: { ad: string; tel: string; group: string | null; minor: boolean; hedef: number; takip: boolean }) =>
    rpc('uygulamasiz_ekle', { p_ad: o.ad, p_tel: o.tel, p_group: o.group, p_minor: o.minor, p_hedef: o.hedef, p_takip: o.takip }) as Promise<string>,
  uygulamasizDuzenle: (id: string, ad: string, tel: string, minor: boolean) => rpc('uygulamasiz_duzenle', { p_id: id, p_ad: ad, p_tel: tel, p_minor: minor }),
  uygulamasizSil: (id: string) => rpc('uygulamasiz_sil', { p_id: id }),
  okumaGirisi: (from: string | null) => rpc('okuma_girisi', { p_from: from }),
  okumaGirisiKaydet: (list: { u: string; d: string; s: number }[]) => rpc('okuma_girisi_kaydet', { p: list }) as Promise<number>,
  vazifeYerine: (slot: string, durum: 'atandi' | 'kabul' | 'tamam') => rpc('vazife_yerine', { p_slot: slot, p_durum: durum }),
  hatimYerine: (id: string, n: number) => rpc('hatim_yerine', { p_hatim: id, p_n: n }),
  uygulamasizEsle: (request: string, shadow: string, parentOk: boolean) => rpc('uygulamasiz_esle', { p_request: request, p_shadow: shadow, p_parent_ok: parentOk }),
  // Öneri kutusu
  oneriGonder: (tur: string, alan: string | null, metin: string, isimsiz: boolean) => rpc('oneri_gonder', { p_tur: tur, p_alan: alan, p_metin: metin, p_isimsiz: isimsiz }),
  oneriListem: () => rpc('oneri_listem', {}),
  oneriYonetim: () => rpc('oneri_yonetim', {}),
  oneriSayac: () => rpc('oneri_sayac', {}),
  oneriCevapla: (id: string, durum: string, cevap: string | null) => rpc('oneri_cevapla', { p_id: id, p_durum: durum, p_cevap: cevap }),

  inbox: () => sel('inbox', 'select=id,kind,title,body,link,read,created_at&order=created_at.desc&limit=100'),
  markRead: (uid: string, id?: string) => upd('inbox', id ? `id=${eq(id)}` : `user_id=${eq(uid)}&read=eq.false`, { read: true }),

  requestTarget: (t: number, reason: string, weeks: number | null) => rpc('request_target', { p_target: t, p_reason: reason, p_weeks: weeks }),
  myPendingTarget: (uid: string) => sel('requests', `select=id,payload,created_at&user_id=${eq(uid)}&type=eq.target&status=eq.pending&order=created_at.desc&limit=1`),

  overview: (group: string | null = null) => rpc('admin_overview', { p_week_start: null, p_group: group }),
  memberDetail: (id: string) => rpc('member_detail', { p_user: id }),
  pending: () => rpc('pending_requests'),
  decideJoin: (id: string, approve: boolean, group: string | null, target: number | null, parentOk: boolean) =>
    rpc('decide_join', { p_request: id, p_approve: approve, p_group: group, p_daily_target: target, p_parent_ok: parentOk }),
  decideTarget: (id: string, approve: boolean, target: number | null) => rpc('decide_target', { p_request: id, p_approve: approve, p_target: target }),
  setMember: (id: string, o: { target?: number | null; group?: string | null; clearGroup?: boolean; role?: string | null }) =>
    rpc('set_member', { p_user: id, p_daily_target: o.target ?? null, p_group: o.group ?? null, p_clear_group: !!o.clearGroup, p_role: o.role ?? null }),
  removeMember: (id: string) => rpc('remove_member', { p_user: id }),

  groups: () => sel('groups', 'select=id,name,lead_id,is_minor_group,has_home_lesson&order=name'),
  addGroup: (row: any) => ins('groups', row),
  updateGroup: (id: string, patch: any) => upd('groups', `id=${eq(id)}`, patch),
  deleteGroup: (id: string) => del('groups', `id=${eq(id)}`),

  announce: (vakif: string, uid: string, body: string, important: boolean, group: string | null) =>
    ins('announcements', { vakif_id: vakif, created_by: uid, body, important, group_id: group }, 'return=minimal'),

  regenerateInvite: () => rpc('regenerate_invite'),
  updateVakif: (name: string, city: string, backfill: number) => rpc('update_vakif', { p_name: name, p_city: city, p_backfill: backfill }),
  quotes: () => sel('daily_quotes', 'select=id,text,source,ord&order=ord'),
  addQuote: (vakif: string, text: string, source: string, ord: number) => ins('daily_quotes', { vakif_id: vakif, text, source, ord }),
  deleteQuote: (id: string) => del('daily_quotes', `id=${eq(id)}`),

  // Vazifeler
  duties: (days = 28, from: string | null = null) => rpc('duty_overview', { p_from: from, p_days: days }),
  dutySave: (id: string | null, name: string, note: string, perDay: number, managers: string[], o: { ask?: boolean; place?: boolean; rsvp?: boolean; program?: any }) =>
    rpc('duty_save', { p_id: id, p_name: name, p_note: note || null, p_per_day: perDay, p_managers: managers,
      p_ask_reading: !!o.ask, p_has_place: !!o.place, p_has_rsvp: !!o.rsvp, p_program: o.program || null }),
  dutyEvent: (slot: string) => rpc('duty_event', { p_slot: slot }),
  dutySetPlace: (slot: string, address: string | null, detail: string | null, lat: number | null, lng: number | null, showPhone: boolean | null = null) =>
    rpc('duty_set_place', { p_slot: slot, p_address: address, p_detail: detail, p_lat: lat, p_lng: lng, p_show_phone: showPhone }),
  dutyHostCancel: (slot: string, reason: string, mode: 'sira' | 'dershane' | 'bildir') => rpc('duty_host_cancel', { p_slot: slot, p_reason: reason, p_mode: mode }),
  // Grup ev dersi
  grupEvDersleri: () => sel('duties', 'select=id,group_id&group_id=not.is.null&active=is.true'),
  evSorumlulari: () => sel('duty_managers', 'select=duty_id,user_id'),
  evDersiAyarla: (group: string, on: boolean, sorumlu: string[]) => rpc('ev_dersi_ayarla', { p_group: group, p_on: on, p_sorumlu: sorumlu }),
  evDersiYonet: (duty: string) => rpc('ev_dersi_yonet', { p_duty: duty }),
  evDersiKaydet: (duty: string, p: any) => rpc('ev_dersi_kaydet', { p_duty: duty, p }),
  evSiraOlustur: (duty: string, from: string, count: number, first: string | null) => rpc('ev_sira_olustur', { p_duty: duty, p_from: from, p_count: count, p_first: first }),
  evSiraDegistir: (slot: string, user: string) => rpc('ev_sira_degistir', { p_slot: slot, p_user: user }),
  evSiraTakas: (a: string, b: string) => rpc('ev_sira_takas', { p_a: a, p_b: b }),
  evAdresKaydet: (slot: string, address: string | null, detail: string | null, note: string | null, lat: number | null, lng: number | null, showPhone: boolean | null) =>
    rpc('ev_adres_kaydet', { p_slot: slot, p_address: address, p_detail: detail, p_note: note, p_lat: lat, p_lng: lng, p_show_phone: showPhone }),
  dutyRemindRsvp: (slot: string) => rpc('duty_remind_rsvp', { p_slot: slot }),
  dutyDone: (slot: string) => rpc('duty_done', { p_slot: slot }),
  dutyThank: (slot: string) => rpc('duty_thank', { p_slot: slot }),
  dutyLinkLesson: (duty: string, lesson: string | null) => rpc('duty_link_lesson', { p_duty: duty, p_lesson: lesson }),
  dutySetDeadline: (duty: string, deadline: string | null) => rpc('duty_set_deadline', { p_duty: duty, p_deadline: deadline }),

  // Program ve dersler
  programFeed: (days = 21) => rpc('program_feed', { p_days: days }),
  setupStatus: () => rpc('setup_status'),
  pushPublicKey: () => rpc('push_public_key'),
  pushSubscribe: (endpoint: string, p256dh: string, auth: string) => rpc('push_subscribe', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_ua: navigator.userAgent.slice(0, 300) }),
  pushUnsubscribe: (endpoint: string) => rpc('push_unsubscribe', { p_endpoint: endpoint }),
  pushPrefs: (p: { daily?: boolean; quiet?: boolean } = {}) => rpc('push_prefs', { p }),
  programAdmin: () => rpc('program_admin'),
  lessonSave: (id: string | null, p: any) => rpc('lesson_save', { p_id: id, p }),
  myExport: () => rpc('my_data_export'),
  deleteAccount: (confirm: string) => rpc('delete_my_account', { p_confirm: confirm }),
  lugatList: () => rpc('lugat_list'),
  bahce: () => rpc('bahce'),
  // Sohbet ve yorumlar (supabase/asama13_sohbet.sql)
  sohbetListem: () => rpc('sohbet_listem'),
  sohbetSayac: () => rpc('sohbet_sayac'),
  sohbetMesajlar: (id: string, from: string | null = null, before: string | null = null) => rpc('sohbet_mesajlar', { p_sohbet: id, p_from: from, p_before: before }),
  sohbetYaz: (id: string, metin: string, o: { yanit?: string | null; ek?: any; soru?: boolean; anilan?: string[] | null } = {}) =>
    rpc('sohbet_yaz', { p_sohbet: id, p_metin: metin, p_yanit: o.yanit || null, p_ek: o.ek || null, p_soru: !!o.soru, p_anilan: o.anilan && o.anilan.length ? o.anilan : null }),
  sohbetAc: (tur: string, ref: string | null = null, date: string | null = null) => rpc('sohbet_ac', { p_tur: tur, p_ref: ref, p_date: date }),
  sohbetOkudum: (id: string) => rpc('sohbet_okudum', { p_sohbet: id }),
  mesajGorenler: (mesaj: string) => rpc('mesaj_gorenler', { p_mesaj: mesaj }),
  sohbetBildirim: (id: string, mod: string) => rpc('sohbet_bildirim', { p_sohbet: id, p_mod: mod }),
  sohbetTepki: (mesaj: string, emoji: string) => rpc('sohbet_tepki', { p_mesaj: mesaj, p_emoji: emoji }),
  mesajSil: (mesaj: string) => rpc('mesaj_sil', { p_mesaj: mesaj }),
  mesajSabitle: (mesaj: string, on: boolean) => rpc('mesaj_sabitle', { p_mesaj: mesaj, p_on: on }),
  mesajBildir: (mesaj: string, neden: string | null = null) => rpc('mesaj_bildir', { p_mesaj: mesaj, p_neden: neden }),
  sohbetKisiler: () => rpc('sohbet_kisiler'),
  sohbetAyarGet: () => rpc('sohbet_ayar_get'),
  sohbetAyarKaydet: (a: { vakif_acik: boolean; grup_acik: boolean; yorum_acik: boolean; ozel: string }) =>
    rpc('sohbet_ayar_kaydet', { p_vakif_acik: a.vakif_acik, p_grup_acik: a.grup_acik, p_yorum_acik: a.yorum_acik, p_ozel: a.ozel }),
  sikayetKapat: (id: string, sil: boolean) => rpc('sikayet_kapat', { p_id: id, p_sil: sil }),
  rapor: (from: string, to: string, group: string | null) => rpc('okuma_raporu', { p_from: from, p_to: to, p_group: group }),
  vakitBildirim: () => rpc('vakit_bildirim_get'),
  vakitBildirimSave: (prefs: any, lat: number, lng: number, label: string) => rpc('vakit_bildirim_save', { p_prefs: prefs, p_lat: lat, p_lng: lng, p_label: label }),
  lugatSave: (kelime: string, anlam: string) => rpc('lugat_save', { p_kelime: kelime, p_anlam: anlam }),
  vakitler: (lat?: number | null, lng?: number | null, date?: string | null) => rpc('vakitler', { p_date: date || null, p_lat: lat ?? null, p_lng: lng ?? null }),
  lessonRemove: (id: string) => rpc('lesson_remove', { p_id: id }),
  lessonEvent: (id: string, date: string) => rpc('lesson_event', { p_lesson: id, p_date: date }),
  lessonRemindRsvp: (id: string, date: string) => rpc('lesson_remind_rsvp', { p_lesson: id, p_date: date }),
  lessonRsvp: (id: string, date: string, status: 'geliyor' | 'gelmiyor', guests: number) => rpc('lesson_rsvp', { p_lesson: id, p_date: date, p_status: status, p_guests: guests }),
  lessonException: (id: string, date: string, p: any) => rpc('lesson_exception_save', { p_lesson: id, p_date: date, p }),
  lessonExceptionRemove: (id: string, date: string) => rpc('lesson_exception_remove', { p_lesson: id, p_date: date }),
  lessonLog: (p: any) => rpc('lesson_log_save', { p }),

  // Kur'an hatmi
  hatimList: () => rpc('hatim_list'),
  hatimView: (id: string) => rpc('hatim_view', { p_hatim: id }),
  hatimSave: (id: string | null, p: any) => rpc('hatim_save', { p_id: id, p }),
  hatimClose: (id: string) => rpc('hatim_close', { p_id: id }),
  hatimTake: (id: string, n: number) => rpc('hatim_take', { p_hatim: id, p_n: n }),
  hatimRelease: (id: string, n: number) => rpc('hatim_release', { p_hatim: id, p_n: n }),
  hatimPages: (id: string, n: number, add: number) => rpc('hatim_pages', { p_hatim: id, p_n: n, p_add: add }),
  hatimDone: (id: string, n: number) => rpc('hatim_done', { p_hatim: id, p_n: n }),
  hatimSwapFree: (id: string, mine: number, free: number) => rpc('hatim_swap_free', { p_hatim: id, p_mine: mine, p_free: free }),
  hatimOffer: (id: string, mine: number, their: number) => rpc('hatim_offer', { p_hatim: id, p_mine: mine, p_their: their }),
  hatimOfferAnswer: (swap: string, accept: boolean) => rpc('hatim_offer_answer', { p_swap: swap, p_accept: accept }),
  hatimOfferCancel: (swap: string) => rpc('hatim_offer_cancel', { p_swap: swap }),
  hatimAssign: (id: string, n: number, user: string | null) => rpc('hatim_assign', { p_hatim: id, p_n: n, p_user: user }),
  hatimRemind: (id: string, n: number) => rpc('hatim_remind', { p_hatim: id, p_n: n }),

  // Etkinlik ve anket
  eventList: () => rpc('event_list'),
  eventView: (id: string) => rpc('event_view', { p_id: id }),
  eventSave: (id: string | null, p: any) => rpc('event_save', { p_id: id, p }),
  eventCancel: (id: string, reason: string) => rpc('event_cancel', { p_id: id, p_reason: reason }),
  eventAnnounce: (id: string, text: string, all = false) => rpc('event_announce', { p_id: id, p_text: text, p_all: all }),
  eventRegister: (id: string, p: any) => rpc('event_register', { p_id: id, p }),
  eventFeedback: (id: string, p: any) => rpc('event_feedback_save', { p_id: id, p }),
  eventSetReg: (id: string, user: string, p: any) => rpc('event_set_reg', { p_id: id, p_user: user, p }),
  eventAutoCars: (id: string) => rpc('event_auto_cars', { p_id: id }),
  eventRemindPay: (id: string, user: string | null) => rpc('event_remind_pay', { p_id: id, p_user: user }),
  pollSave: (p: any) => rpc('poll_save', { p }),
  pollVote: (id: string, answers: number[][], text: string) => rpc('poll_vote', { p_id: id, p_answers: answers, p_text: text }),
  pollView: (id: string) => rpc('poll_view', { p_id: id }),
  pollClose: (id: string) => rpc('poll_close', { p_id: id }),
  pollRemind: (id: string) => rpc('poll_remind', { p_id: id }),
  dutySetStart: (slot: string, start: string | null) => rpc('duty_set_start', { p_slot: slot, p_start: start }),
  dutySetProgram: (duty: string, program: any) => rpc('duty_set_program', { p_duty: duty, p_program: program }),
  dutyRsvp: (slot: string, status: 'geliyor' | 'gelmiyor', guests: number) => rpc('duty_rsvp', { p_slot: slot, p_status: status, p_guests: guests }),
  dutyAnnounce: (slot: string) => rpc('duty_announce', { p_slot: slot }),
  dutyReport: (slot: string, book: string | null, section: string | null, note: string | null) =>
    rpc('duty_report_reading', { p_slot: slot, p_book: book, p_section: section, p_note: note }),
  dutyRemove: (id: string) => rpc('duty_remove', { p_id: id }),
  // Vazife çizelgesi (derse ve grup ev derslerine bağlı vazifeler; aynı gün tek vazife)
  cizelge: (from: string | null = null, days = 35) => rpc('vazife_cizelgesi', { p_from: from, p_days: days }),
  cizelgeOlustur: (duty: string, from: string, to: string, users: string[], dry: boolean) =>
    rpc('vazife_cizelge_olustur', { p_duty: duty, p_from: from, p_to: to, p_users: users, p_dry: dry }),
  vazifeAta: (duty: string, date: string, ev: string | null, user: string, slot: string | null = null) =>
    rpc('vazife_ata', { p_duty: duty, p_date: date, p_ev: ev, p_user: user, p_slot: slot }),
  vazifeBagla: (duty: string, lesson: string | null, ev: string[]) => rpc('vazife_bagla', { p_duty: duty, p_lesson: lesson, p_ev: ev }),
  dutyAssign: (duty: string, date: string, user: string) => rpc('duty_assign', { p_duty: duty, p_date: date, p_user: user }),
  dutyUnassign: (slot: string) => rpc('duty_unassign', { p_slot: slot }),
  dutyRotate: (duty: string, from: string, to: string, weekdays: number[], users: string[], perDay: number) =>
    rpc('duty_rotate', { p_duty: duty, p_from: from, p_to: to, p_weekdays: weekdays, p_users: users, p_per_day: perDay }),
  dutyRespond: (slot: string, action: 'kabul' | 'degisim' | 'vazgec', swapTo: string | null = null, note: string | null = null) =>
    rpc('duty_respond', { p_slot: slot, p_action: action, p_swap_to: swapTo, p_note: note }),
  dutyDecideSwap: (slot: string, approve: boolean, newUser: string | null = null) =>
    rpc('duty_decide_swap', { p_slot: slot, p_approve: approve, p_new_user: newUser }),
};

// ---------- Teşvik cümleleri ----------
const pools: Record<string, string[]> = {
  okuma: ['Allah kabul etsin.', 'Bugünkü nasibini aldın.', 'Beraber yürüyoruz.'],
  hedef: ['Bugünkü hedefin tamam, Allah kabul etsin.', 'Hedefini tamamladın; şirket-i maneviyeye bir katkı daha.', 'Bugünün hakkını verdin, Allah razı olsun.'],
};
export function cheer(kind: keyof typeof pools | string) {
  const p = pools[kind] || pools.okuma; const last = LS.get('nt_last_cheer_' + kind);
  let i = Math.floor(Math.random() * p.length); if (p.length > 1 && i === last) i = (i + 1) % p.length;
  LS.set('nt_last_cheer_' + kind, i); return p[i];
}
export const CITIES = 'Adana,Adıyaman,Afyonkarahisar,Ağrı,Aksaray,Amasya,Ankara,Antalya,Ardahan,Artvin,Aydın,Balıkesir,Bartın,Batman,Bayburt,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Düzce,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkari,Hatay,Iğdır,Isparta,İstanbul,İzmir,Kahramanmaraş,Karabük,Karaman,Kars,Kastamonu,Kayseri,Kilis,Kırıkkale,Kırklareli,Kırşehir,Kocaeli,Konya,Kütahya,Malatya,Manisa,Mardin,Mersin,Muğla,Muş,Nevşehir,Niğde,Ordu,Osmaniye,Rize,Sakarya,Samsun,Siirt,Sinop,Sivas,Şanlıurfa,Şırnak,Tekirdağ,Tokat,Trabzon,Tunceli,Uşak,Van,Yalova,Yozgat,Zonguldak'.split(',');
// Ad soyad: her kelimenin baş harfi büyük, kalanı küçük (Türkçe i/İ, ı/I); tire ile birleşik adlar da
export const adDuzelt = (s: string) => (s || '').trim().replace(/\s+/g, ' ').split(' ')
  .map((w) => w.split('-').map((h) => h ? h[0].toLocaleUpperCase('tr') + h.slice(1).toLocaleLowerCase('tr') : h).join('-')).join(' ');
export const adTamam = (s: string) => { const w = adDuzelt(s).split(' ').filter(Boolean); return w.length >= 2 && adDuzelt(s).length >= 4; };
// Telefon: 0 ile başlayan 11 hane (05551234567); +90 / 90 / başında 0 olmayan 10 hane düzeltilir
export const telDuzelt = (s: string | null | undefined) => {
  const d = (s || '').replace(/\D/g, '');
  if (!d) return '';
  if (/^90\d{10}$/.test(d)) return '0' + d.slice(2);
  if (/^[1-9]\d{9}$/.test(d)) return '0' + d;
  return d;
};
export const telGecerli = (s: string | null | undefined) => /^0[2-5]\d{9}$/.test(telDuzelt(s));
export const telGoster = (s: string | null | undefined) => { const d = telDuzelt(s); return /^0\d{10}$/.test(d) ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}` : (s || ''); };
export const profilEksik = (mem: any) => !!mem && mem.status === 'active' && 'phone' in mem && (!telGecerli(mem.phone) || !adTamam(mem.full_name || ''));

// Hâl-hatır mesajı (WhatsApp): Panel, kişi detayı ve okuma raporu aynı metni kullanır (3 Aralık, grup yöneticisinin metni)
export const halText = (_ad?: string) => 'Selamünaleyküm kardeşim; nasılsın, iyi misin inşallah?\nOkumalarında bu aralar aksamalar ve eksiklikler görüyorum, bir sıkıntın yoktur inşallah.\nGünlük okumaya vakit ayırmaya gayret edelim. Rabbim istifadeni artırsın.';
// Panel › Bu haftanın gayretlileri › Tebrik et (3 Aralık gece)
export const tebrikText = (seri: number) => `Selamünaleyküm kardeşim; ${seri >= 3 ? `${seri} gündür her gün okumaya devam ediyorsun` : 'bu haftaki okuma hedefini tutturdun'}, maşallah.\nRabbim gayretini daim etsin, istifadeni artırsın. Senin gayretin bize de şevk veriyor.`;
export const waLink = (phone: string | null | undefined, text: string) => {
  let p = (phone || '').replace(/\D/g, ''); if (p.startsWith('0')) p = '90' + p.slice(1); if (p.length === 10) p = '90' + p;
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
};
// Harita: tek dokunuşla yol tarifi (iPhone'da Apple Haritalar, diğerlerinde Google Haritalar)
export type Place = { address?: string | null; detail?: string | null; note?: string | null; lat?: number | null; lng?: number | null };
const dest = (p: Place) => (p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : p.address || '');
export function navLink(p: Place) {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios ? `https://maps.apple.com/?daddr=${encodeURIComponent(dest(p))}` : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest(p))}`;
}
export const mapShareLink = (p: Place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest(p))}`;
export function addMin(hhmm: string, m: number) {
  const [h, mi] = hhmm.split(':').map(Number); const t = (h * 60 + mi + m) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export async function shareText(text: string) {
  try { if ((navigator as any).share) { await (navigator as any).share({ text }); return 'shared'; } } catch { return 'cancel'; }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'fail'; }
}
