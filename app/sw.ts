/// <reference lib="webworker" />
/// <reference lib="webworker.iterable" />
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist, NetworkOnly, NetworkFirst, CacheFirst, StaleWhileRevalidate } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

const CACHE_VERSION = "v1.1.0";
const PAGES_CACHE = `nobetci-pages-${CACHE_VERSION}`;
const ASSETS_CACHE = `nobetci-assets-${CACHE_VERSION}`;
const IMAGES_CACHE = `nobetci-images-${CACHE_VERSION}`;
const isApi = (url: URL) => url.origin === self.location.origin
  && (url.pathname === "/api" || url.pathname.startsWith("/api/"));

// Old NetworkFirst API responses cannot be treated as fresh by this worker.
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then(names =>
    Promise.all(names.filter(name => name.startsWith("nobetci-api-")).map(name => caches.delete(name)))
  ));
});

const serwist = new Serwist({
  precacheEntries: (self.__SW_MANIFEST || []).filter(entry =>
    !isApi(new URL(typeof entry === "string" ? entry : entry.url, self.location.href))
  ),
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      // Match API navigations before the document rule, including auth/admin.
      // Query-scoped offline pharmacy fallback belongs to usePharmacies only.
      matcher: ({ url }) => isApi(url),
      handler: new NetworkOnly({ fetchOptions: { cache: "no-store" } }),
    },
    {
      matcher: ({ request }) => request.destination === "document",
      handler: new NetworkFirst({
        cacheName: PAGES_CACHE,
        plugins: [{
          handlerDidError: async () => (await caches.match("/offline.html")) || Response.error(),
        }],
      }),
    },
    {
      matcher: ({ request }) =>
        request.destination === "style" || request.destination === "script" || request.destination === "worker",
      handler: new StaleWhileRevalidate({ cacheName: ASSETS_CACHE }),
    },
    {
      matcher: ({ request }) => request.destination === "image",
      handler: new CacheFirst({ cacheName: IMAGES_CACHE }),
    },
  ],
});
serwist.addEventListeners();
