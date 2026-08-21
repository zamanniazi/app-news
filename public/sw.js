const CACHE_NAME = 'post-ustasi-v2';

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (e) => {
  // Let network requests pass through normally
  e.respondWith(fetch(e.request).catch(() => new Response('Offline')));
});
