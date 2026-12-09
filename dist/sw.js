// Nur Takip service worker: uygulama kabuğu internet yokken de açılsın.
const CACHE = 'nur-takip-d06c20f81c';
const ASSETS = ["./","index.html","assets/app-GXNRL7UQ.js","assets/p-HLYCCBID.js","assets/p-S4URDP2U.js","assets/p-YSXORXTT.js","assets/p-TKF27WVE.js","assets/p-AVOFTNUX.js","assets/p-A7M3JR3S.js","assets/p-BLPVTTXG.js","assets/p-TTHEE7W4.js","assets/p-7FFVZKKU.js","assets/p-L675R336.js","assets/p-QVEQWUF3.js","assets/p-4KFPUZ5Y.js","assets/p-5WQVAHKE.js","assets/p-VUTK6VRC.js","assets/p-O34JDHTH.js","assets/p-SCSP7UYN.js","assets/p-RADLW5RL.js","assets/p-KVGA6LNA.js","assets/p-ZOLK4AVF.js","assets/p-6JBEP7AG.js","assets/styles-6cb430f5fe.css","manifest.webmanifest","icon-192.png","icon-512.png","badge-96.png","badge-vakit-96.png"];
const KCACHE = 'nur-takip-kulliyat-4'; // metinler güncellenirse numarayı artır
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== KCACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('index.html', copy)); return r; }).catch(() => caches.match('index.html')));
    return;
  }
  if (url.origin === location.origin && (url.pathname.includes('/kulliyat/') || url.pathname.includes('/fonts/'))) {
    // içindekiler: önce internet; bölüm metinleri: önce telefondaki kopya
    const netFirst = url.pathname.endsWith('index.json') || url.pathname.endsWith('lugat.json');
    e.respondWith(caches.open(KCACHE).then((c) => (netFirst
      ? fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => c.match(req))
      : c.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })))));
    return;
  }
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
    return;
  }
  if (url.host.includes('fonts.g')) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => { c.put(req, r.clone()); return r; }))));
  }
});

// Telefona bildirim
// Durum çubuğundaki sıradaki vakit: kalan süre bildirim gösterilirken hesaplanır ("Yatsı 19:05 · 23 dk kaldı"; vakit.ts durumMetni ile aynı biçim)
function durumBaslik(x) {
  const ms = new Date(x.at).getTime() - Date.now();
  if (!(ms > 0)) return x.ad + ' vakti girdi';
  const m = Math.ceil(ms / 60000), h = Math.floor(m / 60);
  return x.ad + ' ' + x.saat + ' · ' + (h ? h + ' sa ' + (m % 60) + ' dk' : (m % 60) + ' dk') + ' kaldı';
}
const SB_URL = 'https://pgkoackeueinxkfyoikd.supabase.co', SB_KEY = 'sb_publishable__NEA-_tQG411pD-k30qeig_XekmTPlj';
// Sohbet bildirimi telefona düştü: gönderen çift tik ("ulaştı") görsün (asama22 bildirim_ulasti; kimlik = abonelik adresi)
function ulasti(link) {
  const m = /^\/sohbet\/([0-9a-f-]{36})$/.exec(link || '');
  if (!m) return Promise.resolve();
  return self.registration.pushManager.getSubscription().then((s) => s && fetch(SB_URL + '/rest/v1/rpc/bildirim_ulasti', {
    method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_endpoint: s.endpoint, p_sohbet: m[1] }),
  })).catch(() => {});
}
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(Promise.all([
    // Durum çubuğu simgesi tek renkli olmalı: vakit bildirimleri cami, diğerleri yıldız (asama25).
    // silent: durum çubuğundaki "sıradaki vakit" bildirimi sessizce yenilenir (ses, titreşim yok).
    self.registration.showNotification((d.durum && d.durum.at ? durumBaslik(d.durum) : d.title) || 'Nur Takip', {
      body: d.durum ? '' : d.body || '', ...(d.durum ? {} : { icon: 'icon-192.png' }), badge: d.badge === 'vakit' ? 'badge-vakit-96.png' : 'badge-96.png', lang: 'tr', data: { link: d.link || '/' },
      ...(d.silent ? { silent: true, ...(d.tag ? { tag: d.tag } : {}) } : d.tag ? { tag: d.tag, renotify: true, vibrate: [200, 100, 200] } : {}),
    }),
    ulasti(d.link),
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || '/';
  const url = self.registration.scope + '#' + link;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if (c.url.startsWith(self.registration.scope)) { return c.navigate(url).then((w) => (w || c).focus()).catch(() => c.focus()); } }
    return self.clients.openWindow(url);
  }));
});
