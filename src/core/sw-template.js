const CACHE = '1a-v1-__CACHE_VERSION__';
const ROOT = self.registration.scope;
const FILES = __PRECACHE__;
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try { await cache.addAll(FILES.map(f => new Request(new URL(f, ROOT), {cache:'reload'}))); }
    catch (error) { await caches.delete(CACHE); throw error; }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('1a-v1-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(ROOT)) return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' && (url.pathname === new URL(ROOT).pathname || url.pathname === new URL('index.html', ROOT).pathname)) {
    event.respondWith(caches.open(CACHE).then(c => c.match(new URL('index.html', ROOT))).then(r => r || fetch(req)));
  } else if (FILES.includes(url.pathname.slice(new URL(ROOT).pathname.length))) {
    event.respondWith(caches.open(CACHE).then(c => c.match(req)).then(r => r || fetch(req)));
  }
});
