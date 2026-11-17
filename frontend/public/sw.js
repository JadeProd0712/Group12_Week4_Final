/*
 * ClearTrack service worker (installable app + offline page).
 *
 * Updates reach users WITHOUT clearing site data:
 * - The cache name includes the BUILD id (stamped by vite.config.js), so each deploy uses a new
 *   cache and the old ones are deleted on activate.
 * - Pages (index.html) are ALWAYS fetched from the network, skipping the browser's HTTP cache
 *   ("no-store"); the offline page is used only when there is no connection.
 * - Built JS/CSS files have a hash in their name (a new deploy = new names), so cache-first is safe.
 * - API calls (/api/...) are NEVER cached: request status must always be live and private.
 * - skipWaiting + clients.claim: the new worker takes over at once; the app then shows
 *   "New version available · Refresh".
 */
const VERSION = 'cleartrack-__BUILD_ID__'
const PRECACHE = ['/offline.html', '/favicon.svg', '/icons/icon-192.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api')) return

  if (request.mode === 'navigate') {
    // always the newest page from the server; offline page only without a connection
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => caches.match('/offline.html')))
    return
  }
  if (url.pathname.startsWith('/assets/')) {
    // hashed build files: safe to keep
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone()
              caches.open(VERSION).then((cache) => cache.put(request, copy))
            }
            return response
          }),
      ),
    )
  }
  // everything else (images, sw.js, manifest): normal browser behaviour, nothing cached here
})
