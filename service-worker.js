const CACHE_NAME = 'flappy-bird-v1';
const APP_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './game.js',
  './game-core.mjs',
  './manifest.webmanifest',
  './assets/images/bgDay.png',
  './assets/images/bgNight.png',
  './assets/images/bird0.png',
  './assets/images/bird1.png',
  './assets/images/bird2.png',
  './assets/images/pipeTop.png',
  './assets/images/pipeBottom.png',
  './assets/images/base.png',
  './assets/images/trophy.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') {
    return;
  }
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
      return response;
    }))
  );
});
