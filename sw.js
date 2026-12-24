
const CACHE_PREFIX = '1a-v1-';
const CACHE = CACHE_PREFIX + '2db4b9e486f09a8d';
const ROOT = self.registration.scope;
const ASSETS = {"assets/icons/apple-touch-icon.png":"sha256-gjxB+XkPnqSLY7Yt5FucyVE6Zd+QlpAdFxxMdSxVMBI=","assets/icons/favicon.svg":"sha256-VS5+VV39ZBzVUX5Lcg3Vc/TWJ8adfWaYaAob/pJ5Ues=","assets/icons/icon-192.png":"sha256-sOJwCRCeqZYlKfA+rqtSSm86BEmbXmAS/0s+v1lha80=","assets/icons/icon-512.png":"sha256-VMLPNuzmOYQqBzAZ1530XDs1O+CU1MWDGsCoTwj+61U=","assets/icons/maskable-512.png":"sha256-mrpMhxOxziEQavz8lhf9DT/zDkBYAj1D7IyPG/qZGhY=","assets/index-DxCnEZIU.js":"sha256-YQ3vrxxIk+StTjFdcnsFjJg1fpqoIfBnNpxNixrXEKY=","assets/index-DxMfQ-z0.css":"sha256-CYpYGPml5lxnnAR7Q1cSBmSW9q473D8PHFo2fWE/+JU=","index.html":"sha256-q0hhMG8XmGa/aSB3jMiAV1hK7tUNOgPDu56s1MvLcdY=","manifest.webmanifest":"sha256-l5vSDmySx1YtB1PHPKBF/pzcu4mQ3U+Ahjjew5UQ4M4=","sonic/eclipse-59cda01d86ce.wav":"sha256-1W1vrjZBW5ny711GVYqZ0wgGVT2PKuzB8P29Xc3uKrY=","sonic/requiem-14844e6233a0.wav":"sha256-32vmFB6g5dyFCVjBF+lCGBrVVwo7y5QrUau7cBL3uvw=","sonic/transcendence-97419ecf0d87.wav":"sha256-K9I9n7KG+JJnLfiLVFH0qgRRFQ30RSnOjnxlcYRhiAk="};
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
