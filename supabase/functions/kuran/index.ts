// Nur Takip · Kur'ân-ı Kerîm. Kaynak: Açık Kuran API (https://api.acikkuran.com/v1, gizli değer ACIKKURAN_API_KEY);
// o yoksa Diyanet Açık Kaynak Kur'an API (DIB_KURAN_API_TOKEN, DIB_KURAN_API_BASE_URL).
// Supabase'e "kuran" adıyla, verify_jwt=false olarak yüklü (kimliği kuran_izin RPC'si kardeşin JWT'siyle denetler).
// Bu dosya başvuru kopyasıdır. Anahtarlar istemciye gitmez. Gelen veri kuran_onbellek tablosunda saklanır;
// aynı sayfa için kaynağa bir daha gidilmez (Açık Kuran sınırı: dakikada 60, günde 10.000 istek).
//   GET ?durum=1        → { kaynak: 'acikkuran' | 'diyanet' | null }
//   GET ?liste=1        → { kaynak, sureler: [{ id, ad, ar, ayet, sayfa, besmele }] }
//   GET ?mealler=1      → { kaynak, varsayilan, mealler: [{ id, ad, aciklama }] }   (yalnız Açık Kuran)
//   GET ?sayfa=N[&m=ID] → { sayfa, kaynak, meal: { id, ad }, ayetler: [[sure, ayet, arapça, meal, okunuş, dipnotlar[]]] }
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const AK = Deno.env.get("ACIKKURAN_API_KEY") || "";
const AK_BASE = "https://api.acikkuran.com/v1";
const DIB = Deno.env.get("DIB_KURAN_API_TOKEN") || "";
const DIB_BASE = (Deno.env.get("DIB_KURAN_API_BASE_URL") || "https://acikkaynakkuran-dev.diyanet.gov.tr").replace(/\/$/, "");
const KAYNAK = AK ? "acikkuran" : DIB ? "diyanet" : null;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (b: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });

async function izinli(auth: string) {
  if (!auth) return false;
  const r = await fetch(`${SB}/rest/v1/rpc/kuran_izin`, { method: "POST", headers: { apikey: ANON || KEY, Authorization: auth, "Content-Type": "application/json" }, body: "{}" });
  if (r.status === 401 && ANON) { // eski anon anahtarı kapalıysa servis anahtarıyla, kardeşin JWT'si rolü belirler
    const r2 = await fetch(`${SB}/rest/v1/rpc/kuran_izin`, { method: "POST", headers: { apikey: KEY, Authorization: auth, "Content-Type": "application/json" }, body: "{}" });
    return r2.ok && (await r2.json()) === true;
  }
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
  return (await r.json())?.[0]?.veri ?? null;
}
async function sakla(k: string, veri: unknown) {
  await fetch(`${SB}/rest/v1/kuran_onbellek`, {
    method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ anahtar: k, veri }),
  }).catch(() => {});
}
async function cek(url: string, token: string) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status}: ${t.slice(0, 200)}`);
  return JSON.parse(t);
}
// Önbellekte yoksa getir, dönüştür, sakla (boş sonuç saklanmaz)
async function getir(k: string, url: string, token: string, donustur: (v: any) => any | Promise<any>) {
  const c = await onbellek(k);
  if (c) return c;
  if (!token) throw new Error("anahtar_yok");
  const v = await donustur(await cek(url, token));
  const bos = (Array.isArray(v?.sureler) && !v.sureler.length) || (Array.isArray(v?.ayetler) && !v.ayetler.length) || (Array.isArray(v?.mealler) && !v.mealler.length);
  if (v && !bos) await sakla(k, v);
  return v;
}
const temiz = (t: string) => (t || "").replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();

// ---------- Açık Kuran ----------
const akMealler = () => getir("ak:mealler", `${AK_BASE}/authors`, AK, (v) => {
  const list = (v?.data || []).filter((a: any) => (a.language || "tr") === "tr").map((a: any) => ({ id: a.id, ad: a.name, aciklama: a.description || "" }));
  const d = list.find((a: any) => /diyanet i[şs]leri/i.test(a.ad + " " + a.aciklama)) || list.find((a: any) => /diyanet/i.test(a.ad + " " + a.aciklama));
  return { mealler: list, varsayilan: d?.id || 105 };
});
const akListe = () => getir("ak:liste2", `${AK_BASE}/surahs`, AK, (v) => ({
  sureler: (v?.data || []).map((s: any) => ({ id: s.id, ad: s.name, ar: s.name_original, ayet: s.verse_count, sayfa: Math.max(1, s.page_number), besmele: s.id !== 9 })),
}));
// Açık Kuran'ın sayfa numarası Türkiye mushafına göre: Fâtiha 0. sayfada, her cüz 20 sayfa (2. cüz 21'de, 30. cüz 581'de).
// Uygulamada 1-604: Fâtiha ile Bakara'nın ilk sayfası 1. sayfada birlikte gösterilir (sayfa API'si 0'ı vermiyor).
const akAyet = (sure: number) => (a: any) => [a.surah?.id ?? a.surah_id ?? sure, a.verse_number, a.verse || "", temiz(a.translation?.text), a.transcription || "",
  (a.translation?.footnotes || []).sort((x: any, y: any) => (x.number || 0) - (y.number || 0)).map((f: any) => `${f.number}. ${temiz(f.text)}`)];
const akSayfa = (n: number, m: number) => getir(`ak:sayfa:${n}${n === 1 ? "f" : ""}:m${m}`, `${AK_BASE}/pages/${n}?author=${m}`, AK, async (v) => {
  const list = (Array.isArray(v?.data) ? v.data : v?.data?.verses || []).filter((a: any) => a.page == null || +a.page === n);
  let ayetler = list.map(akAyet(0));
  if (n === 1) {
    const f = await cek(`${AK_BASE}/surahs/1?author=${m}`, AK);
    const fl = Array.isArray(f?.data) ? f.data : f?.data?.verses || [];
    ayetler = [...fl.map(akAyet(1)), ...ayetler];
  }
  const meal = list.find((a: any) => a.translation?.author)?.translation.author;
  return { sayfa: n, meal: meal ? { id: meal.id, ad: meal.name } : { id: m, ad: "" }, ayetler };
});

// ---------- Diyanet (yedek) ----------
const dibListe = () => getir("dib:liste", `${DIB_BASE}/api/v1/chapters`, DIB, (v) => ({
  sureler: (v?.data || []).map((s: any) => ({ id: s.SureId, ad: s.SureNameTurkish, ar: s.SureNameArabic, ayet: s.AyetCount, sayfa: s.FirstPage, besmele: s.BesmeleVisible !== false })),
}));
const dibSayfa = (n: number) => getir(`dib:sayfa:${n}`, `${DIB_BASE}/api/v1/verses/page/${n}`, DIB, (v) => ({
  sayfa: n, meal: { id: 0, ad: "Diyanet İşleri Başkanlığı" },
  ayetler: (v?.data || []).map((a: any) => [a.surah_id, a.verse_id_in_surah, a.arabic_script?.text || "", temiz(a.translation?.text), "", []]),
}));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const q = new URL(req.url).searchParams;
  try {
    const yetkili = await bakim(req.headers.get("x-hook"));
    // Bakım: ?isit=A-B → A..B sayfalarını (ve listeyi) varsayılan meal ile önbelleğe alır, özet döner
    if (yetkili && q.get("isit")) {
      const [a, b] = q.get("isit")!.split("-").map(Number);
      const out: Record<string, unknown> = { kaynak: KAYNAK };
      try { out.liste = (KAYNAK === "acikkuran" ? await akListe() : await dibListe()).sureler.length; } catch (e) { out.liste = String((e as Error).message); }
      let m = 105;
      if (KAYNAK === "acikkuran") { try { const x = await akMealler(); m = x.varsayilan; out.meal = x.mealler.find((y: any) => y.id === m); out.mealSayisi = x.mealler.length; } catch (e) { out.meal = String((e as Error).message); } }
      for (let i = a; i <= Math.min(b, 604); i++) {
        try { const s = KAYNAK === "acikkuran" ? await akSayfa(i, m) : await dibSayfa(i); out[i] = s.ayetler.length; }
        catch (e) { out[i] = String((e as Error).message).slice(0, 160); }
      }
      return json(out);
    }
    // Bakım: ?ornek=N → Açık Kuran'ın bir sayfa için ham cevabı (alan adlarını görmek için)
    if (yetkili && q.get("ornek")) return json(await cek(`${AK_BASE}/pages/${Number(q.get("ornek"))}`, AK));
    if (!yetkili && !(await izinli(req.headers.get("Authorization") || ""))) return json({ error: "Kur'ân-ı Kerîm vakfa kayıtlı kardeşlere açık." }, 403);
    if (q.get("durum")) return json({ kaynak: KAYNAK });
    if (!KAYNAK) return json({ error: "Kur'an servisi henüz bağlanmadı." }, 503);
    if (q.get("liste")) return json({ kaynak: KAYNAK, ...(KAYNAK === "acikkuran" ? await akListe() : await dibListe()) }, 200, "private, max-age=86400");
    if (q.get("mealler")) return json(KAYNAK === "acikkuran" ? { kaynak: KAYNAK, ...(await akMealler()) } : { kaynak: KAYNAK, varsayilan: 0, mealler: [] }, 200, "private, max-age=86400");
    const n = Number(q.get("sayfa"));
    if (Number.isInteger(n) && n >= 1 && n <= 604) {
      let s;
      if (KAYNAK === "acikkuran") {
        const ml = await akMealler();
        const m = Number(q.get("m")) || ml.varsayilan;
        if (!ml.mealler.some((x: any) => x.id === m)) return json({ error: "Bu meal bulunamadı." }, 400);
        s = await akSayfa(n, m);
      } else s = await dibSayfa(n);
      return json({ kaynak: KAYNAK, ...s }, 200, "private, max-age=604800");
    }
    return json({ error: "Geçersiz istek" }, 400);
  } catch (e) {
    const m = String((e as Error)?.message || e);
    if (m === "anahtar_yok") return json({ error: "Kur'an servisi henüz bağlanmadı." }, 503);
    console.error(m);
    if (m.startsWith("429")) return json({ error: "Kur'an servisi şu an yoğun. Bir dakika sonra yeniden dene." }, 503);
    return json({ error: "Kur'an sayfası şu an getirilemedi. Biraz sonra yeniden dene." }, 502);
  }
});
