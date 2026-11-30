# Nur Takip — çalışma notları (Claude için)

Risale-i Nur vakıfları için okuma takip uygulaması. Arayüz Türkçe; kullanıcı vakıf başkanı, teknik değil.

- Arayüz: React 19 + TypeScript, `src/`. Supabase istemcisi elle yazıldı (`src/lib.ts`), supabase-js yok.
- Veritabanı: Supabase projesi `pgkoackeueinxkfyoikd` (RLS + SECURITY DEFINER RPC'ler). Şema değişikliği Supabase bağlayıcısıyla migration olarak yapılır; `supabase/README.sql` özet.
- Derleme: `node build.mjs` → `dist/`. esbuild `/opt/npm-tools/node_modules/esbuild`, React/react-icons `/home/claude/.npm-global/lib/node_modules` (npm çoğu zaman kapalı). Hedef `es2020`.
- Yollar göreli: site alt klasörde (GitHub Pages `/risalei-nur/`) ve kökte (Netlify) aynı derlemeyle çalışır. Mutlak `/` yol ekleme.
- Yayın: `bash tools/yayinla.sh "Ne değişti"` → main'e gönderir (Netlify main'deki `dist/`'i otomatik yayınlar), ayrıca `dist/` içeriğini `gh-pages` dalına yazar.
- Kalıcı adres: https://nur-takip.netlify.app (Supabase Site URL bu). Yedek: https://wyusufdemir-debug.github.io/risalei-nur/ (redirect listesinde duruyor).
- Google ile giriş açık: Google Cloud projesi `nur-takip` (Auth Platform, External, üretimde), OAuth istemcisi "Nur Takip Supabase", yönlendirme https://pgkoackeueinxkfyoikd.supabase.co/auth/v1/callback. Gizlilik sayfası `public/gizlilik.html`.
- Netlify ücretsiz planı sayfalara "Powered by Netlify" rozeti ekliyor (sağ alt); gizlemek ücretli plan ister.
- Görsel deneme: `tools/test.mjs` (Playwright, sahte veriyle) → `shots/`.
- Tasarım kararları ve yapım durumu claude.ai projesindeki `claude/tasarim-kararlari.md` ve `claude/yapim-durumu.md` belgelerinde.
