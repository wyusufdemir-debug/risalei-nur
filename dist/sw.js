// Nur Takip service worker: uygulama kabuğu internet yokken de açılsın.
const CACHE = 'nur-takip-0c7053f03b';
const ASSETS = ["./","index.html","assets/app-5FZFHXGC.js","assets/p-YTERDFPZ.js","assets/p-ARDGPPNP.js","assets/p-W2ZNYJEU.js","assets/p-7BH5WCQ6.js","assets/p-VQXTGKQW.js","assets/p-BKA66S7M.js","assets/p-EN2MJZVL.js","assets/p-U7PMGETK.js","assets/p-LPECIRER.js","assets/p-ROD56PTK.js","assets/p-J35FOZPQ.js","assets/p-X4NFT2Y2.js","assets/styles-da128c7333.css","manifest.webmanifest","icon-192.png","icon-512.png"];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('index.html', copy)); return r; }).catch(() => caches.match('index.html')));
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
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Nur Takip', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', lang: 'tr', data: { link: d.link || '/' },
  }));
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
