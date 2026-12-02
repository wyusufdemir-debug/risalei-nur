// Nur Takip service worker: uygulama kabuğu internet yokken de açılsın.
const CACHE = 'nur-takip-030a04f2ad';
const ASSETS = ["./","index.html","assets/app-4SPWGBYP.js","assets/p-K2VUL6PA.js","assets/p-MWPNDSHN.js","assets/p-EK74ORHJ.js","assets/p-UUINCSQ5.js","assets/p-6B2CDJDL.js","assets/p-SARC6TES.js","assets/p-XMY25ING.js","assets/p-OZP2H7YF.js","assets/p-BACHCUPC.js","assets/p-EGZH4NDY.js","assets/p-T3L32636.js","assets/p-4IXIJ7YJ.js","assets/p-DP3TG3FO.js","assets/p-UC2HMNXI.js","assets/p-3VTD5HOF.js","assets/p-JARSLE3Z.js","assets/p-PPHPCHUB.js","assets/p-URMEZCST.js","assets/p-S4UWDIYK.js","assets/p-EMJM2AT7.js","assets/p-GO3NIC7T.js","assets/styles-00f6776041.css","manifest.webmanifest","icon-192.png","icon-512.png"];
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
