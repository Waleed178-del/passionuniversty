/*
 * Offline support.
 *
 * Rules that must not drift:
 *  - Only GET is ever served from the cache. Anything that changes data
 *    (create, update, delete) is refused while offline instead of being
 *    queued, so nobody can believe a submission went through.
 *  - Each release uses a new cache name and the old ones are deleted on
 *    activation, so a stale page can never outlive an update.
 */
const CACHE_VERSION = "piu-offline-v1";
const APP_SHELL = ["/"];
/** Reads worth keeping for offline: the app shell, its assets, and data reads. */
const CACHEABLE_DESTINATIONS = new Set(["document", "script", "style", "font", "image"]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

function offlineWriteResponse() {
  return new Response(
    JSON.stringify({
      ok: false,
      error: { code: "OFFLINE", message: "This change needs an internet connection." },
    }),
    { status: 503, headers: { "content-type": "application/json" } },
  );
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type !== "opaque") {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const shell = await cache.match("/");
      if (shell) return shell;
    }
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    // Never queue a write: refuse it plainly when there is no connection.
    event.respondWith(
      fetch(request).catch(() => offlineWriteResponse()),
    );
    return;
  }

  const url = new URL(request.url);
  // Personal academic data (grades, admission decisions, profile, alerts) is
  // never written to the cache: on a shared phone a cached copy would outlive
  // the session. Only the shell and its static assets are kept.
  if (!CACHEABLE_DESTINATIONS.has(request.destination)) return;
  // Never cache authentication traffic.
  if (url.pathname.startsWith("/auth/v1/")) return;
  if (url.pathname.startsWith("/rest/v1/")) return;

  event.respondWith(networkFirst(request));

});
