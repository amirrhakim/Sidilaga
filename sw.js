const CACHE_NAME = 'sidilaga-v4-static-1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/styles.css',
  '/assets/logo-sumut.png',
  '/assets/logo-disdik.png',
  '/js/api.js',
  '/js/utils.js',
  '/js/auth.js',
  '/js/input.js',
  '/js/data.js',
  '/js/rekap.js',
  '/js/dashboard.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(STATIC_ASSETS).catch(function () { /* abaikan aset opsional */ });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Hanya cache aset same-origin; jangan ganggu panggilan GAS API atau CDN eksternal
  if (url.origin !== self.location.origin) return;

  // Network-first untuk HTML/JS/CSS agar update selalu cepat, fallback ke cache saat offline
  event.respondWith(
    fetch(event.request)
      .then(function (resp) {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, clone); });
        }
        return resp;
      })
      .catch(function () {
        return caches.match(event.request);
      })
  );
});
