const CACHE_VERSION = 'pdf-factory-v1';
const APP_SHELL_CACHE = `${CACHE_VERSION}-shell`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './browserconfig.xml',
  './icons/icon-32.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon-180.png',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_SHELL_CACHE);
    await cache.addAll(APP_SHELL_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => ![APP_SHELL_CACHE, RUNTIME_CACHE].includes(key))
      .map((key) => caches.delete(key)));

    await self.clients.claim();

    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((client) => client.postMessage({ type: 'OFFLINE_READY' }));
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);
  const isNavigation = request.mode === 'navigate';
  const isSameOrigin = requestUrl.origin === self.location.origin;
  const isCoreAsset = APP_SHELL_ASSETS.includes(request.url)
    || (isSameOrigin && APP_SHELL_ASSETS.includes(requestUrl.pathname))
    || (isSameOrigin && (requestUrl.pathname === '/' || requestUrl.pathname.endsWith('/index.html')));

  if (isNavigation) {
    event.respondWith((async () => {
      try {
        const networkResponse = await fetch(request);
        const cache = await caches.open(RUNTIME_CACHE);
        cache.put('./index.html', networkResponse.clone());
        return networkResponse;
      } catch (error) {
        const cachedResponse = await caches.match('./index.html');
        return cachedResponse || Response.error();
      }
    })());
    return;
  }

  if (isCoreAsset) {
    event.respondWith((async () => {
      const cachedResponse = await caches.match(request, { ignoreSearch: true });
      if (cachedResponse) return cachedResponse;

      const response = await fetch(request);
      const cache = await caches.open(APP_SHELL_CACHE);
      cache.put(request, response.clone());
      return response;
    })());
    return;
  }

  event.respondWith((async () => {
    try {
      const networkResponse = await fetch(request);
      if (requestUrl.protocol.startsWith('http')) {
        const cache = await caches.open(RUNTIME_CACHE);
        cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    } catch (error) {
      const cachedResponse = await caches.match(request, { ignoreSearch: true });
      return cachedResponse || Response.error();
    }
  })());
});
