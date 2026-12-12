// Nur Takip · Kur'ân-ı Kerîm (Diyanet İşleri Başkanlığı Açık Kaynak Kur'an API'si üzerinden).
// Supabase'e "kuran" adıyla, verify_jwt=false olarak yüklü (kimliği kuran_izin RPC'si kardeşin JWT'siyle denetler). Bu dosya başvuru kopyasıdır.
// Yalnız giriş yapmış etkin kardeşlere (kuran_izin) verir. Anahtar gizli değer DIB_KURAN_API_TOKEN'dadır;
// istemciye gitmez. Gelen veri kuran_onbellek tablosunda saklanır, aynı sayfa için API'ye bir daha gidilmez.
//   GET ?durum=1   → { anahtar: boolean }            (anahtar eklenmiş mi; değeri asla dönmez)
//   GET ?liste=1   → { sureler: [...] }
//   GET ?sayfa=N   → { sayfa: N, ayetler: [[sure, ayet, arapça, meal], ...] }   (1-604)
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const TOKEN = Deno.env.get("DIB_KURAN_API_TOKEN") || "";
const BASE = (Deno.env.get("DIB_KURAN_API_BASE_URL") || "https://acikkaynakkuran-dev.diyanet.gov.tr").replace(/\/$/, "");
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (b: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });

async function izinli(auth: string) {
  const r = await fetch(`${SB}/rest/v1/rpc/kuran_izin`, { method: "POST", headers: { apikey: ANON, Authorization: auth, "Content-Type": "application/json" }, body: "{}" });
  return r.ok && (await r.json()) === true;
}
// Veritabanından (pg_net) gelen bakım çağrısı: push fonksiyonuyla aynı x-hook gizli değeri
async function bakim(h: string | null) {
  if (!h) return false;
  const r = await fetch(`${SB}/rest/v1/push_keys?id=eq.1&select=hook_secret`, { headers: H });
  const rows = r.ok ? await r.json() : [];
  return !!rows?.[0]?.hook_secret && rows[0].hook_secret === h;
}
async function onbellek(k: string) {
  const r = await fetch(`${SB}/rest/v1/kuran_onbellek?anahtar=eq.${encodeURIComponent(k)}&select=veri`, { headers: H });
  if (!r.ok) return null;
  const rows = await r.json();
  return rows?.[0]?.veri ?? null;
}
async function sakla(k: string, veri: unknown) {
  await fetch(`${SB}/rest/v1/kuran_onbellek`, {
    method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ anahtar: k, veri }),
  }).catch(() => {});
}
async function dib(path: string) {
  const r = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" } });
  const t = await r.text();
  if (!r.ok) throw new Error(`Diyanet ${r.status}: ${t.slice(0, 200)}`);
  return JSON.parse(t);
}
async function getir(k: string, path: string) {
  const c = await onbellek(k);
  if (c) return c;
  if (!TOKEN) throw new Error("anahtar_yok");
  const v = await dib(path);
  if (Array.isArray(v?.data) && v.data.length) await sakla(k, v);
  return v;
}

const sureler = (v: any) => (v?.data || []).map((s: any) => ({
  id: s.SureId, ad: s.SureNameTurkish, ar: s.SureNameArabic, ayet: s.AyetCount, cuz: s.Cuz, sayfa: s.FirstPage,
  besmele: s.BesmeleVisible !== false, inis: s.InisOrder,
}));
const ayetler = (v: any) => (v?.data || []).map((a: any) => [a.surah_id, a.verse_id_in_surah, a.arabic_script?.text || "", a.translation?.text || ""]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const u = new URL(req.url);
  const auth = req.headers.get("Authorization") || "";
  try {
    const yetkili = await bakim(req.headers.get("x-hook"));
    // Bakım: ?yol=/api/... → Diyanet'in ham cevabının durumu ve başı (keşif için)
    if (yetkili && u.searchParams.get("yol")) {
      const yol = u.searchParams.get("yol")!;
      if (!yol.startsWith("/")) return json({ error: "yol / ile başlamalı" }, 400);
      const r = await fetch(`${BASE}${yol}`, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" } });
      return json({ status: r.status, ct: r.headers.get("content-type"), body: (await r.text()).slice(0, 3000) });
    }
    // Bakım: ?isit=A-B → A..B sayfalarını (ve listeyi) önbelleğe alır, özet döner
    if (yetkili && u.searchParams.get("isit")) {
      const [a, b] = u.searchParams.get("isit")!.split("-").map(Number);
      const out: Record<string, string> = {};
      try { await getir("liste", "/api/v1/chapters"); out.liste = "ok"; } catch (e) { out.liste = String((e as Error).message); }
      for (let i = a; i <= Math.min(b, 604); i++) {
        try { await getir(`sayfa:${i}`, `/api/v1/verses/page/${i}`); out[i] = "ok"; } catch (e) { out[i] = String((e as Error).message).slice(0, 160); }
      }
      return json(out);
    }
    if (!yetkili && !(await izinli(auth))) return json({ error: "Kur'ân-ı Kerîm vakfa kayıtlı kardeşlere açık." }, 403);
    if (u.searchParams.get("durum")) return json({ anahtar: !!TOKEN });
    const ham = u.searchParams.get("ham") === "1";
    if (u.searchParams.get("liste")) {
      const v = await getir("liste", "/api/v1/chapters");
      return json(ham ? v : { sureler: sureler(v) }, 200, "private, max-age=86400");
    }
    const n = Number(u.searchParams.get("sayfa"));
    if (Number.isInteger(n) && n >= 1 && n <= 604) {
      const v = await getir(`sayfa:${n}`, `/api/v1/verses/page/${n}`);
      return json(ham ? v : { sayfa: n, ayetler: ayetler(v) }, 200, "private, max-age=604800");
    }
    return json({ error: "Geçersiz istek" }, 400);
  } catch (e) {
    const m = String((e as Error)?.message || e);
    if (m === "anahtar_yok") return json({ error: "Kur'an servisi henüz bağlanmadı." }, 503);
    console.error(m);
    return json({ error: "Kur'an sayfası şu an getirilemedi. Biraz sonra yeniden dene." }, 502);
  }
});
