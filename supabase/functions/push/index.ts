// Nur Takip · telefona bildirim (Web Push, VAPID). Yalnizca veritabanindan (x-hook gizli degeriyle) cagrilir.
// Supabase'e "push" adiyla, verify_jwt=false olarak yuklu. Bu dosya basvuru kopyasidir.
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
}

let cfg: any = null;
let server: webpush.ApplicationServer | null = null;
async function config(fresh = false) {
  if (cfg && !fresh) return cfg;
  const rows = await rest("push_keys?id=eq.1&select=public_key,vapid,hook_secret");
  cfg = rows?.[0] || null;
  return cfg;
}
async function appServer() {
  if (server) return server;
  const c = await config();
  const keys = await webpush.importVapidKeys(c.vapid, { extractable: false });
  server = await webpush.ApplicationServer.new({ contactInformation: "mailto:w.yusufdemir@gmail.com", vapidKeys: keys });
  return server;
}

// Istanbul saatiyle sessiz saat (22:30-07:00)
function quietNow() {
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  const [h, m] = hm.split(":").map(Number);
  const t = h * 60 + m;
  return t >= 22 * 60 + 30 || t < 7 * 60;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  let body: any = {};
  try { body = await req.json(); } catch { /* bos */ }
  const c = await config(body.action === "init");
  if (!c || req.headers.get("x-hook") !== c.hook_secret) return new Response("forbidden", { status: 403 });

  if (body.action === "init") {
    if (c.public_key) return Response.json({ ok: true, existing: true });
    const keys = await webpush.generateVapidKeys({ extractable: true });
    const vapid = await webpush.exportVapidKeys(keys);
    const pub = await webpush.exportApplicationServerKey(keys);
    await rest("push_keys?id=eq.1", { method: "PATCH", body: JSON.stringify({ public_key: pub, vapid }), headers: { Prefer: "return=minimal" } });
    cfg = null; server = null;
    return Response.json({ ok: true, created: true });
  }

  if (body.action !== "send") return Response.json({ ok: false, error: "unknown action" }, { status: 400 });
  const users: string[] = (Array.isArray(body.users) ? body.users : []).filter((u: unknown) => typeof u === "string" && /^[0-9a-f-]{36}$/.test(u as string));
  if (!users.length || !c.public_key) return Response.json({ ok: true, sent: 0 });

  const list = users.join(",");
  let subs: any[] = await rest(`push_subs?user_id=in.(${list})&select=id,user_id,endpoint,p256dh,auth`);
  // loud: kişinin bilerek istediği vakit bildirimi; gece sessiz saatinden etkilenmez
  if (quietNow() && body.loud !== true) {
    const profs: any[] = await rest(`profiles?id=in.(${list})&select=id,prefs`);
    const loud = new Set(profs.filter((p) => p.prefs?.push_quiet === false).map((p) => p.id));
    subs = subs.filter((s) => loud.has(s.user_id));
  }
  if (!subs.length) return Response.json({ ok: true, sent: 0 });

  const s = await appServer();
  // Bildirim etiketi (aynı sohbetin bildirimleri üst üste binsin). "sohbet-<uuid>" 43 harf; Web Push "Topic" başlığı en çok 32 harf.
  const tag = typeof body.tag === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(body.tag) ? body.tag : undefined;
  const topic = tag ? (tag.length <= 32 ? tag : tag.replace(/[^A-Za-z0-9]/g, "").slice(-32)) : undefined;
  // silent: sessiz yenilenen bildirim (durum çubuğunda sıradaki vakit); badge: 'vakit' ise telefonda cami simgesi
  const payload = JSON.stringify({ title: body.title || "Nur Takip", body: body.body || "", link: body.link || "/", tag,
    ...(body.silent === true ? { silent: true } : {}), ...(body.badge === "vakit" ? { badge: "vakit" } : {}),
    // durum: { ad, saat, at } — telefonda kalan süre gösterilirken hesaplansın diye (sıradaki vakit bildirimi)
    ...(body.durum && typeof body.durum.ad === "string" && /^\d\d:\d\d$/.test(String(body.durum.saat)) && !isNaN(Date.parse(body.durum.at))
      ? { durum: { ad: body.durum.ad.slice(0, 12), saat: body.durum.saat, at: new Date(body.durum.at).toISOString() } } : {}) });
  const ttl = Number.isFinite(body.ttl) ? Math.max(60, Math.min(86400, Math.round(body.ttl))) : 86400;
  const opts: any = { ttl };
  if (body.urgency === "high") opts.urgency = (webpush as any).Urgency?.High ?? "high";
  if (topic) opts.topic = topic;
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(subs.map(async (x) => {
    try {
      await s.subscribe({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }).pushTextMessage(payload, opts);
      sent++;
    } catch (e) {
      if (e instanceof webpush.PushMessageError) {
        const st = e.response?.status;
        if (e.isGone() || st === 404 || st === 410) gone.push(x.id);
        else console.error("push", st, e.toString());
      } else console.error("push", String(e));
    }
  }));
  if (gone.length) await rest(`push_subs?id=in.(${gone.join(",")})`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  return Response.json({ ok: true, sent, gone: gone.length });
});
