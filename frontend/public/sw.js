/*
 * ClearTrack service worker (PWA basics).
 * - Pages: network first; if the phone is offline, show /offline.html.
 * - App files (JS, CSS, fonts, icons): cached after first use, so the app opens fast.
 * - API calls (/api/...) are NEVER cached: request status must always be live and private.
 */
const VERSION = 'cleartrack-v1'
const PRECACHE = ['/offline.html', '/favicon.svg', '/icons/icon-192.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api')) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')))
    return
  }
  if (/\.(js|css|woff2?|png|svg|jpg|webp)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) caches.open(VERSION).then((cache) => cache.put(request, response.clone()))
            return response
          }),
      ),
    )
  }
})
