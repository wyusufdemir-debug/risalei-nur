// Canlı bağlantı: Supabase Realtime (Phoenix JSON protokolü, vsn 1.0.0), supabase-js olmadan.
// "mesaj" tablosunu (yeni mesaj, tepki, silme) ve "sohbet_durt"u (biri okudu / bildirim düştü → tikler) dinler;
// satırı veritabanındaki okuma kuralı (sohbet_gorur) süzer.
// Gelen olay bir "dürtme"dir: ekran ilgili RPC'yi yeniden çağırır. Bağlantı kurulamazsa ekranlar zaten aralıklı yeniler.
import { SB_URL, SB_KEY, freshToken } from './lib';

type Cb = (row: any, type: string) => void;
type Sub = { filter: string | null; table: string; cbs: Set<Cb>; ref: string | null };

let ws: WebSocket | null = null;
let seq = 0;
let hb: any = null, tok: any = null, again: any = null;
let tries = 0;
let acik = false;
const subs = new Map<string, Sub>();
const durumDinle = new Set<(a: boolean) => void>();

const next = () => String(++seq);
function send(m: any) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
function setAcik(v: boolean) { if (acik !== v) { acik = v; durumDinle.forEach((f) => f(v)); } }

async function join(topic: string) {
  const s = subs.get(topic); if (!s) return;
  const token = await freshToken();
  const ref = next(); s.ref = ref;
  send({
    topic: 'realtime:' + topic, event: 'phx_join', ref, join_ref: ref,
    payload: {
      config: { broadcast: { ack: false, self: false }, presence: { key: '' }, private: false,
        postgres_changes: [{ event: '*', schema: 'public', table: s.table, ...(s.filter ? { filter: s.filter } : {}) }] },
      ...(token ? { access_token: token } : {}),
    },
  });
}

function connect() {
  if (ws || subs.size === 0 || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  try { ws = new WebSocket(SB_URL.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(SB_KEY) + '&vsn=1.0.0'); }
  catch { ws = null; return; }
  ws.onopen = () => {
    tries = 0;
    subs.forEach((_, t) => { join(t); });
    clearInterval(hb); hb = setInterval(() => send({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: next() }), 25000);
    // Erişim anahtarı saatte bir yenilenir; kanallara tazesini bildir
    clearInterval(tok); tok = setInterval(async () => { const t = await freshToken(); if (t) subs.forEach((_, topic) => send({ topic: 'realtime:' + topic, event: 'access_token', payload: { access_token: t }, ref: next() })); }, 10 * 60 * 1000);
  };
  ws.onmessage = (e) => {
    let m: any; try { m = JSON.parse(e.data); } catch { return; }
    const topic = typeof m.topic === 'string' ? m.topic.replace(/^realtime:/, '') : '';
    if (m.event === 'phx_reply' && m.payload?.status === 'ok' && subs.get(topic)?.ref === m.ref) setAcik(true);
    if (m.event === 'postgres_changes') {
      const d = m.payload?.data || {};
      subs.get(topic)?.cbs.forEach((cb) => { try { cb(d.record || d.old_record || null, d.type || ''); } catch {} });
    } else if (m.event === 'phx_error' || m.event === 'phx_close' || (m.event === 'system' && m.payload?.status === 'error')) {
      // Anahtarın süresi dolduysa ya da kanal düştüyse kısa süre sonra yeniden katıl
      if (subs.has(topic)) setTimeout(() => join(topic), 2000);
    }
  };
  ws.onclose = () => {
    clearInterval(hb); clearInterval(tok); ws = null; setAcik(false);
    if (subs.size === 0) return;
    clearTimeout(again); again = setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(tries++, 5)));
  };
  ws.onerror = () => { try { ws?.close(); } catch {} };
}

/** topic: bu dinleyicinin adı; filter: örn. "sohbet_id=eq.<uuid>" ya da null (görülebilen bütün satırlar); table: mesaj (varsayılan) ya da sohbet_durt. Dönen işlev aboneliği bırakır. */
export function canli(topic: string, filter: string | null, cb: Cb, table = 'mesaj'): () => void {
  let s = subs.get(topic);
  if (!s) { s = { filter, table, cbs: new Set(), ref: null }; subs.set(topic, s); if (ws && ws.readyState === 1) join(topic); }
  s.cbs.add(cb);
  connect();
  return () => {
    const x = subs.get(topic); if (!x) return;
    x.cbs.delete(cb);
    if (x.cbs.size === 0) {
      subs.delete(topic);
      send({ topic: 'realtime:' + topic, event: 'phx_leave', payload: {}, ref: next() });
      if (subs.size === 0) { clearTimeout(again); try { ws?.close(); } catch {} ws = null; setAcik(false); }
    }
  };
}

export const canliAcik = () => acik;
export function canliDurum(f: (a: boolean) => void) { durumDinle.add(f); return () => { durumDinle.delete(f); }; }

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { if (!ws && subs.size) connect(); });
}
