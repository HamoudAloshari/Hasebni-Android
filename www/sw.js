const CACHE_NAME = 'hasebni-v8-twa-launch-2026-12-17';
const OFFLINE_URL = '/index.html';
const ASSETS_TO_CACHE = ['/', '/index.html', '/manifest.json'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS_TO_CACHE)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.map(key => key !== CACHE_NAME ? caches.delete(key) : Promise.resolve()))));
  self.clients.claim();
});
self.addEventListener('fetch', event => {
  if (event.request.mode === 'navigate') {
    event.respondWith(Promise.race([
      fetch(event.request).then(res => { const clone = res.clone(); caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone)); return res; }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500))
    ]).catch(() => caches.match(event.request).then(m => m || caches.match(OFFLINE_URL))));
    return;
  }
  event.respondWith(caches.match(event.request).then(res => res || fetch(event.request)));
});