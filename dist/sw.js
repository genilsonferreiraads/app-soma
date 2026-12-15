const cachePrefix = "app-soma:";
// Bump the version when changing a cached file.
const cacheName = cachePrefix + "v17";
const shell = [
  "./index.html",
  "./app.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable.png",
];
const scope = new URL(self.registration.scope);
const entryPoint = new URL("./index.html", scope);
const assets = shell.map((path) => new URL(path, scope));
const assetPaths = new Set(assets.map((url) => url.pathname));

self.addEventListener("install", (event) => {
  const requests = assets.map((url) => new Request(url, { cache: "reload" }));
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const obsolete = keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName);
    await Promise.all(obsolete.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  const opensApp = request.mode === "navigate" && url.pathname === scope.pathname;
  if (!opensApp && !assetPaths.has(url.pathname)) return;

  event.respondWith((async () => {
    const cached = await caches.match(opensApp ? entryPoint.href : request, {
      cacheName,
      ignoreSearch: true,
    }).catch(() => undefined);

    return cached ?? fetch(request);
  })());
});
