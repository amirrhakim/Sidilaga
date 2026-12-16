const CACHE_NAME = 'sidilaga-v4-static-5';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/styles.css?v=4.2.3',
  '/assets/logo-sumut.png',
  '/assets/logo-disdik.png',
  '/js/api.js?v=4.2.3',
  '/js/utils.js?v=4.2.3',
  '/js/auth.js?v=4.2.3',
  '/js/input.js?v=4.2.3',
  '/js/data.js?v=4.2.3',
  '/js/rekap.js?v=4.2.3',
  '/js/dashboard.js?v=4.2.3'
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

  // Network-first (bypass HTTP disk cache) untuk HTML/JS/CSS agar update selalu instan, fallback ke cache saat offline
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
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
