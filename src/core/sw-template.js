
const CACHE_PREFIX = '1a-v1-';
const CACHE = CACHE_PREFIX + '__CACHE_VERSION__';
const ROOT = self.registration.scope;
const ASSETS = __PRECACHE__;
const FILES = Object.keys(ASSETS);

const ROOT_PATH = new URL(ROOT).pathname;
const INDEX_URL = new URL('index.html', ROOT);

// Atomic addAll + per-build integrity prevent an inconsistent deploy (e.g.
// new worker with old index.html) from replacing a working offline shell.
async function cacheShell() {
  const existed = await caches.has(CACHE);
  const cache = await caches.open(CACHE);
  try {
    await cache.addAll(FILES.map(file => new Request(new URL(file, ROOT), {
      cache: 'reload', integrity: ASSETS[file]
    })));
  } catch (error) {
    if (!existed) await caches.delete(CACHE);
    throw error;
  }
}
self.addEventListener('install', event => event.waitUntil(cacheShell()));

async function inventory() {
  const keys = await caches.has(CACHE) ? await (await caches.open(CACHE)).keys() : [];
  const urls = new Set(keys.map(req => req.url));
  const present = FILES.filter(file => urls.has(new URL(file, ROOT).href)).length;
  return {present, total: FILES.length};
}

// Smart Update Engine
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
  const port = event.ports[0];
  if (port && ['CHECK_SHELL','REPAIR_SHELL'].includes(event.data?.type)) {
    event.waitUntil((async () => {
      try {
        if (event.data.type === 'REPAIR_SHELL') await cacheShell();
        port.postMessage(await inventory());
      } catch {
        port.postMessage({error:true});
      }
    })());
  }
});

// Activation Engine
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (
        key.startsWith(CACHE_PREFIX) &&
        key !== CACHE &&
        await (await caches.open(key)).match(INDEX_URL)
      ) {
        await caches.delete(key);
      }
    }

    await self.clients.claim();
  })());
});

// Offline Engine
self.addEventListener('fetch', event => {
  const req = event.request;

  if (
    req.method !== 'GET' ||
    !req.url.startsWith(ROOT)
  ) return;

  const url = new URL(req.url);

  if (
    req.mode === 'navigate' &&
    (
      url.pathname === ROOT_PATH ||
      url.pathname === INDEX_URL.pathname
    )
  ) {
    event.respondWith(
      caches.open(CACHE)
        .then(cache => cache.match(INDEX_URL))
        .then(response => response || fetch(req))
    );

    return;
  }

  const relativePath =
    url.pathname.slice(ROOT_PATH.length);

  if (FILES.includes(relativePath)) {
    // Use the same URL-only key as install for these static build assets.
    // A module request may carry Origin while the precache request didn't
    // (Vary: Origin). Keep the full URL, including any query string.
    event.respondWith(
      caches.open(CACHE)
        .then(cache => cache.match(req.url))
        .then(response => response || fetch(req))
    );
  }
});
