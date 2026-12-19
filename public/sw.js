/* Only public, versioned assets are cached. Never financial HTML, API data, or RSC payloads. */
const CACHE_NAME = 'kaasu-public-v5';
const OFFLINE_URL = '/offline';
const PUBLIC_ASSETS = [OFFLINE_URL, '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PUBLIC_ASSETS);
    const offline = await cache.match(OFFLINE_URL);
    const html = await offline.text();
    const assets = [...html.matchAll(/(?:src|href)="([^" ]+)"/g)].map(match => match[1].replaceAll('&amp;', '&')).filter(path => path.startsWith('/_next/static/'));
    await cache.addAll([...new Set(assets)]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('kaasu-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || new Response('You are offline. Reconnect to use Kaasu.', { status: 503 })));
    return;
  }
  // RSC responses contain private data, so only this explicit public asset allowlist is cached.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/splash/') || url.pathname === '/manifest.json') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
      return response;
    })());
  }
});
