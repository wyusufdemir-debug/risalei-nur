# Nur Takip — çalışma notları (Claude için)

Risale-i Nur vakıfları için okuma takip uygulaması. Arayüz Türkçe; kullanıcı vakfın yöneticisi, teknik değil.
- Terim: kodda rol adı `baskan` kalır ama arayüzde ve bildirim metinlerinde **"grup yöneticisi"** yazılır (1 Aralık 2026 kararı; "başkan" kullanma). Grup lideri rolü "grup rehberi" (rol kodu `is_lead`), vazife rolü "vazife sorumlusu".

- Arayüz: React 19 + TypeScript, `src/`. Supabase istemcisi elle yazıldı (`src/lib.ts`), supabase-js yok.
- Veritabanı: Supabase projesi `pgkoackeueinxkfyoikd` (RLS + SECURITY DEFINER RPC'ler). Şema değişikliği Supabase bağlayıcısıyla migration olarak yapılır; `supabase/README.sql` özet.
- Derleme: `node build.mjs` → `dist/` (kod bölme açık: ilk açılış çekirdeği `src/core.tsx` + talebe ekranları; yönetim, program, vazife, hatim, etkinlik, giriş ekranları `app.tsx` içinde `later()` ile ihtiyaç anında yüklenir; ana sayfanın kullandığı ortak parçaları ağır dosyalara değil `core.tsx`'e koy). esbuild `/opt/npm-tools/node_modules/esbuild`, React/react-icons `/home/claude/.npm-global/lib/node_modules` (npm çoğu zaman kapalı). Hedef `es2020`.
- Yollar göreli: site alt klasörde (GitHub Pages `/risalei-nur/`) ve kökte (Netlify) aynı derlemeyle çalışır. Mutlak `/` yol ekleme.
- Yayın: `bash tools/yayinla.sh "Ne değişti"` → `dist/` içeriğini `gh-pages` dalına yazar (asıl adres) ve main'e gönderir (Netlify de yayınlar ama `public/_redirects` ile her isteği GitHub Pages'e 301 yönlendirir).
- Kalıcı adres: https://wyusufdemir-debug.github.io/risalei-nur/ (1 Aralık 2026'dan beri; Supabase Site URL bu). Netlify (https://nur-takip.netlify.app) ücretsiz planda "Powered by Netlify" rozeti gösterdiği için yalnızca yönlendirme yapıyor.
- Google ile giriş açık: Google Cloud projesi `nur-takip` (Auth Platform, External, üretimde), OAuth istemcisi "Nur Takip Supabase", yönlendirme https://pgkoackeueinxkfyoikd.supabase.co/auth/v1/callback. Gizlilik sayfası `public/gizlilik.html`.
- Netlify ücretsiz planı sayfalara "Powered by Netlify" rozeti ekliyor ve ayar kilitli (ücretli plan ister); bu yüzden asıl adres GitHub Pages. Google OAuth marka sayfasındaki ana sayfa/gizlilik bağlantıları hâlâ netlify adresinde; yönlendirme sayesinde çalışıyor.
- Telefona bildirim: Supabase edge function `push` (verify_jwt kapalı; `x-hook` gizli değeriyle yalnızca veritabanından çağrılır, kaynak `supabase/functions/push/index.ts`). Gelen kutusuna (`inbox`) yazılan her mesaj otomatik olarak bildirimi açık kardeşin telefonuna da gider; ayrı bir şey yapma. Gece 22:30–07:00 sessiz (kişi kapatabilir).
- Görsel deneme: `tools/test.mjs` (Playwright, sahte veriyle) → `shots/`.
- Tasarım kararları ve yapım durumu claude.ai projesindeki `claude/tasarim-kararlari.md` ve `claude/yapim-durumu.md` belgelerinde.
- Görünüm: tema ve yazı boyutu `ui.tsx` (`applyLook`, `setLook`, `LookBtn`); `Header` her ekranın sağ üstüne koyu/açık düğmesini kendisi koyar.
- Namaz vaktine bağlı ders saati: `lessons.vakit` + `vakit_offset`; saat SQL'de `lesson_start(l, tarih)` ile hesaplanır, `l.start_time`'ı doğrudan okuma.
- Külliyat metinleri (uygulama içi okuma): Diyanet asıl nüsha · Hizmet Vakfı, grup yöneticisi izin aldığını bildirdi (1 Aralık 2026). `node tools/kulliyat.mjs <txt klasörü>` ile `public/kulliyat/` üretilir (kaynak: github.com/alitekdemir/risale-i-nur-diyanet `txt/`). Metni değiştirme, kaynağı her ekranda göster. Okuma ekranı `src/pages-oku.tsx` (/oku, /oku/:kitap, /oku/:kitap/:bölüm); vakfın fihristiyle eşleme `core.tsx` `textFor`. Arapça yazı tipi `public/fonts` (Scheherazade New, OFL). Metinler güncellenirse `sw.template.js` içindeki KCACHE numarasını artır.
