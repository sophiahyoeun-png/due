// Small service worker: lets Due be installed and open fast.
// Firestore data is not cached here (Firebase keeps its own offline cache).
const CACHE = 'due-v8';
const ROOT = new URL('./', self.location).pathname;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Pages: network first, fall back to the saved copy when offline.
  if (req.mode === 'navigate' && url.pathname === ROOT) {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(ROOT, copy));
        return res;
      }).catch(() => caches.match(ROOT)),
    );
    return;
  }
  // Built files have unique names, so cache-first is safe.
  if (url.pathname.includes('/assets/') || url.pathname.endsWith('.png')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })),
    );
  }
});
