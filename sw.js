/* Gioco anche senza rete. Prima la rete, poi la copia salvata: una versione vecchia non resta mai incastrata. */
const CACHE = 'punto-cieco';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname))
    return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok && r.type === 'basic') {
          const copy = r.clone();
          caches.open(CACHE).then(c => c.put(u.pathname, copy));
        }
        return r;
      })
      .catch(async () => (await (await caches.open(CACHE)).match(u.pathname)) || Response.error())
  );
});
