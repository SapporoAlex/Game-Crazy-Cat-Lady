// Crazy Cat Lady service worker: makes the game installable and lets it start offline.
// Network first (so updates show up straight away), falling back to the last copy it saw.
// Videos are left alone: they stream with range requests and are too big to keep.
const CACHE = 'crazycatlady-v2';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './app/icon-192.png'])).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || req.headers.has('range') || /\.(mp4|webm)$/i.test(url.pathname)) return;
  const mine = url.origin === location.origin, cdn = url.hostname === 'cdn.jsdelivr.net';
  if (!mine && !cdn) return;
  e.respondWith(
    // GitHub Pages lets browsers reuse files for 10 minutes; ask whether each one changed (a cheap 304 if not), so both co-op players run the same version
    (mine ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req)).then((res) => {
      if (res.ok && (res.type === 'basic' || res.type === 'cors')) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: mine }).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
