// Eerst het netwerk, zodat een nieuwe versie meteen zichtbaar is; zonder internet de bewaarde kopie.
// 'no-cache' voorkomt dat de browser oude en nieuwe bestanden door elkaar gebruikt.
const CACHE = 'muziek-oefenen-v2';
const BESTANDEN = ['./', 'style.css', 'app.js', 'data.js', 'links.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BESTANDEN.map((b) => new Request(b, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const naam of await caches.keys()) {
      if (naam.startsWith('muziek-oefenen-') && naam !== CACHE) await caches.delete(naam);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const antwoord = await fetch(e.request, { cache: 'no-cache' });
      if (antwoord.ok) await cache.put(e.request, antwoord.clone());
      return antwoord;
    } catch (fout) {
      const bewaard = await cache.match(e.request, { ignoreSearch: true });
      if (bewaard) return bewaard;
      throw fout;
    }
  })());
});
