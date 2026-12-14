
const CACHE_PREFIX = '1a-v1-';
const CACHE = CACHE_PREFIX + '41cf2a5ba2da5a4c';
const ROOT = self.registration.scope;
const FILES = ["assets/almighty-B1M8B7aE.webp","assets/icons/apple-touch-icon.png","assets/icons/favicon.svg","assets/icons/icon-192.png","assets/icons/icon-512.png","assets/icons/maskable-512.png","assets/index-D9TUlAoD.js","assets/index-_YfY5dms.css","assets/requiem-4VR4QwxQ.webp","assets/requiem-mobile-BfhZmn1K.webp","assets/transcendence-BhplG8N8.webp","index.html","manifest.webmanifest"];

const ROOT_PATH = new URL(ROOT).pathname;
const INDEX_URL = new URL('index.html', ROOT);

// Install Engine
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);

    try {
      await cache.addAll(
        FILES.map(file =>
          new Request(new URL(file, ROOT), {
            cache: 'reload'
          })
        )
      );
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

// Smart Update Engine
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

// Activation Engine
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (
        key.startsWith(CACHE_PREFIX) &&
        key !== CACHE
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
    event.respondWith(
      caches.open(CACHE)
        .then(cache => cache.match(req))
        .then(response => response || fetch(req))
    );
  }
});
