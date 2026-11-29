/**
 * Service worker for Word Drop.
 *
 * Strategy:
 *   - Navigation requests (the HTML page): network-first so the player always
 *     gets updates when online; falls back to cache when offline.
 *   - Everything else (JS/CSS/fonts/word list/images): cache-first. Vite gives
 *     JS and CSS content-hashed names, so they are immutable once cached.
 *     New filenames picked up from the fresh HTML on the next online visit.
 *
 * Updating: bump CACHE_VERSION on every public deploy so old cached files
 * (with stale hashes) are deleted by the activate handler.
 */

const CACHE_VERSION = 1;
const CACHE_NAME    = `word-drop-v${CACHE_VERSION}`;

/**
 * Files to warm up on install.
 * The main JS bundle has a content hash in its filename (Vite default) and is
 * cached automatically the first time it is fetched — no need to list it here.
 */
const PRECACHE = [
  './',
  './manifest.json',
  './favicon.svg',
];

/**
 * Optional resources: cached if reachable, skipped silently if not.
 * The word list is large (≈ 1.4 MB) but crucial for offline play.
 */
const PRECACHE_OPTIONAL = [
  './words/enable.txt',
];

// ─── lifecycle ──────────────────────────────────────────────────────────────

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(PRECACHE);
      await Promise.all(
        PRECACHE_OPTIONAL.map((url) =>
          cache.add(url).catch((err) => {
            console.warn(`[SW] skipped optional cache for ${url}:`, err);
          })
        )
      );
    })
  );
  // Take control immediately rather than waiting for all old tabs to close.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Delete every cache whose name is not the current one (old deploys).
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => {
            console.log(`[SW] deleting old cache: ${k}`);
            return caches.delete(k);
          })
      )
    )
  );
  self.clients.claim();
});

// ─── fetch ──────────────────────────────────────────────────────────────────

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only intercept GET requests to our own origin.
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(self.location.origin)) return;

  if (request.mode === 'navigate') {
    // HTML page: network-first (picks up new deploys when online).
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            caches.open(CACHE_NAME).then((c) => c.put(request, response.clone()));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // All other resources: cache-first with network fallback and automatic caching.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request).then((response) => {
        if (response && response.status === 200 && response.type !== 'opaque') {
          caches.open(CACHE_NAME).then((c) => c.put(request, response.clone()));
        }
        return response;
      });
    })
  );
});
