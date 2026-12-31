/* Light Path: HTML siempre de la red (con copia para jugar sin conexión); los ficheros con huella en el nombre, de la caché. */
const V = 'light-path-__V__'; const FILES = __FILES__;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('light-path-') && n !== V).map((n) => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(() => caches.match('./', { ignoreVary: true }))); return; }
  if (u.pathname.includes('/assets/')) e.respondWith(caches.match(e.request, { ignoreVary: true }).then((r) => r || fetch(e.request)));
  else e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreVary: true })));
});
