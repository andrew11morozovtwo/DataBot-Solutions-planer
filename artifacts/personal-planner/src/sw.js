const CACHE_PREFIX = 'databot-planner-';
const CACHE_NAME = `${CACHE_PREFIX}offline-shell-v1`;
const manifestEntries = self.__WB_MANIFEST;
const appShellUrl = new URL('index.html', self.registration.scope).href;
const scopePath = new URL(self.registration.scope).pathname;
const precacheUrls = [...new Set([
  appShellUrl,
  ...manifestEntries.map((entry) => new URL(typeof entry === 'string' ? entry : entry.url, self.registration.scope).href),
])];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(precacheUrls);
    const cachedRequests = await cache.keys();
    await Promise.all(cachedRequests
      .filter((request) => !precacheUrls.includes(request.url))
      .map((request) => cache.delete(request)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  const appPath = url.pathname.startsWith(scopePath)
    ? url.pathname.slice(scopePath.length)
    : url.pathname.slice(1);
  if (
    appPath.startsWith('@')
    || appPath.startsWith('src/')
    || appPath.startsWith('node_modules/')
  ) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        return (await caches.match(appShellUrl)) ?? Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return Response.error();
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const targetUrl = new URL(event.notification.data?.url ?? self.registration.scope, self.registration.scope).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(targetUrl) && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    return undefined;
  })());
});
