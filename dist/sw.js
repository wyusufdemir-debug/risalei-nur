// Nur Takip service worker: uygulama kabuğu internet yokken de açılsın.
const CACHE = 'nur-takip-b809f9a301';
const ASSETS = ["./","index.html","assets/app-AE2BIXE2.js","assets/p-P6ARF2OD.js","assets/p-6Y7PSJM2.js","assets/p-DIGXNM6Z.js","assets/p-JCQAUGWB.js","assets/p-FZAR5LNJ.js","assets/p-GB2ZVXPZ.js","assets/p-AJCUAZMT.js","assets/p-IS6XTTA4.js","assets/p-SF2Q7R2U.js","assets/p-KEB7OKEW.js","assets/p-7MKO2IXI.js","assets/p-FGNODSKX.js","assets/p-RZ5K57U6.js","assets/p-U33FKZW4.js","assets/p-W5DVZWP4.js","assets/styles-f4c00e8b20.css","manifest.webmanifest","icon-192.png","icon-512.png"];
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
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Nur Takip', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', lang: 'tr', data: { link: d.link || '/' },
    ...(d.tag ? { tag: d.tag, renotify: true, vibrate: [200, 100, 200] } : {}),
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
