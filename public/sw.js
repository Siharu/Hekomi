/**
 * Hekomi Offline-First Service Worker (PWA v3)
 * - Lean precache (app shell + icons only; never blocks first load with large binaries)
 * - Network-first with cached SPA shell fallback for all page navigations
 * - Stale-while-revalidate for Hekomi catalog, calendar, and anime/manga APIs
 * - Cache-first for hashed /assets/*, /hekomi-chan/* sprites, and cover images
 */

const SHELL_CACHE = 'hekomi-shell-v6';
const API_CACHE = 'hekomi-api-v6';
const MEDIA_CACHE = 'hekomi-media-v6';
const VALID_CACHES = new Set([SHELL_CACHE, API_CACHE, MEDIA_CACHE]);

const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icon.svg',
  '/hekomi-dual-mark.svg',
  '/hekomi-chan/live2d/rig.json',
  '/hekomi-chan/idle.webp',
];

const OFFLINE_PACK_URLS = [
  '/',
  '/api/meta',
  '/api/home',
  '/api/calendar',
  '/api/catalog?type=anime&sort=popular&page=1&limit=24',
  '/api/catalog?type=anime&sort=score&page=1&limit=24',
  '/api/catalog?type=manga&sort=popular&page=1&limit=24',
  '/api/mood-pick?mood=cozy&commitment=any&minScore=75&finishedOnly=0&exclude=',
  '/hekomi-chan/live2d/rig.json',
  '/hekomi-chan/live2d/back-hair.webp',
  '/hekomi-chan/live2d/head-base.webp',
  '/hekomi-chan/live2d/bangs.webp',
  '/hekomi-chan/live2d/side-lock-l.webp',
  '/hekomi-chan/live2d/side-lock-r.webp',
  '/hekomi-chan/live2d/ahoge.webp',
  '/hekomi-chan/live2d/sclera-l.webp',
  '/hekomi-chan/live2d/sclera-r.webp',
  '/hekomi-chan/live2d/iris-l.webp',
  '/hekomi-chan/live2d/iris-r.webp',
  '/hekomi-chan/live2d/lashes-l.webp',
  '/hekomi-chan/live2d/lashes-r.webp',
  '/hekomi-chan/live2d/eyelid-happy.webp',
  '/hekomi-chan/live2d/eyelid-sleep.webp',
  '/hekomi-chan/live2d/brow-l.webp',
  '/hekomi-chan/live2d/brow-r.webp',
  '/hekomi-chan/live2d/mouth-smile.webp',
  '/hekomi-chan/live2d/mouth-open-a.webp',
  '/hekomi-chan/live2d/mouth-open-o.webp',
  '/hekomi-chan/live2d/mouth-pout.webp',
  ...['hoodie', 'school', 'date', 'cyber', 'pajama'].flatMap((oid) => [
    `/hekomi-chan/live2d/body-${oid}.webp`,
    `/hekomi-chan/live2d/body-${oid}-torso.webp`,
    `/hekomi-chan/live2d/body-${oid}-arm-l.webp`,
    `/hekomi-chan/live2d/body-${oid}-arm-r.webp`,
    `/hekomi-chan/live2d/body-${oid}-leg-l.webp`,
    `/hekomi-chan/live2d/body-${oid}-leg-r.webp`,
  ]),
  '/hekomi-chan/read.webp',
  '/hekomi-chan/sprites/sleep-pajama.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !VALID_CACHES.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && (res.ok || res.type === 'opaque')) {
    cache.put(request, res.clone()).catch(() => {});
  }
  return res;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((res) => {
      if (res && res.ok) {
        cache.put(request, res.clone()).catch(() => {});
      }
      return res;
    })
    .catch(() => null);

  if (cached) return cached;
  const live = await networkPromise;
  if (live) return live;
  return new Response(JSON.stringify({ error: 'Offline and not yet cached.', offline: true }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      cache.put(request, res.clone()).catch(() => {});
      if (new URL(request.url).pathname === '/') {
        cache.put('/', res.clone()).catch(() => {});
      }
    }
    return res;
  } catch {
    const exact = await cache.match(request);
    if (exact) return exact;
    const rootShell = await cache.match('/');
    if (rootShell) return rootShell;
    return new Response(
      '<!doctype html><html><body style="background:#0e0f16;color:#f4f2ec;font-family:system-ui;padding:40px"><h1>Hekomi Offline</h1><p>Open Hekomi once while online to cache the app shell and catalog.</p></body></html>',
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/mal/auth')) return;

  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html')) {
      event.respondWith(networkFirstNavigation(request));
      return;
    }

    if (
      url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/hekomi-chan/') ||
      /\.(png|jpg|jpeg|webp|svg|ico|woff2|css|js)$/i.test(url.pathname)
    ) {
      event.respondWith(cacheFirst(request, SHELL_CACHE));
      return;
    }

    if (url.pathname === '/api/img') {
      event.respondWith(cacheFirst(request, MEDIA_CACHE));
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      event.respondWith(staleWhileRevalidate(request, API_CACHE));
      return;
    }
    return;
  }

  if (
    url.hostname === 's4.anilist.co' ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(cacheFirst(request, MEDIA_CACHE));
  }
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (event.data?.type === 'SYNC_OFFLINE_PACK') {
    const port = event.ports?.[0];
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE);
      const apiCache = await caches.open(API_CACHE);
      const mediaCache = await caches.open(MEDIA_CACHE);

      let completed = 0;
      const total = OFFLINE_PACK_URLS.length;
      const extraCovers = new Set();

      for (const target of OFFLINE_PACK_URLS) {
        try {
          const res = await fetch(target);
          if (res.ok) {
            const isApi = target.startsWith('/api/');
            await (isApi ? apiCache : shellCache).put(target, res.clone());
            if (target === '/api/home') {
              const home = await res.clone().json().catch(() => null);
              const pool = [
                ...(home?.spotlight || []),
                ...(home?.trendingAnime || []),
                ...(home?.seasonalAnime || []),
                ...(home?.popularManga || []),
              ];
              pool.slice(0, 36).forEach((x) => {
                if (x?.cover && x.cover.startsWith('https://s4.anilist.co/')) {
                  extraCovers.add(x.cover);
                }
              });
            }
          }
        } catch {}
        completed += 1;
        port?.postMessage({ type: 'PROGRESS', completed, total });
      }

      await Promise.allSettled(
        [...extraCovers].slice(0, 28).map(async (imgUrl) => {
          try {
            const r = await fetch(imgUrl, { mode: 'no-cors' });
            await mediaCache.put(imgUrl, r);
          } catch {}
        }),
      );

      port?.postMessage({ type: 'DONE', syncedAt: Date.now(), count: completed + extraCovers.size });
    })();
  }
});
