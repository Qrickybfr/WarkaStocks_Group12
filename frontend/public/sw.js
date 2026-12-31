const STATIC_CACHE = "warka-stocks-static-v3";

// The last loaded stock, orders and reports, so they can be read offline. This is
// private business data: it is deleted at every sign-in, sign-out and role change,
// and is not shown once it is a day old.
const DATA_CACHE = "warka-stocks-data-v1";
const DATA_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const SAVED_AT_HEADER = "x-warka-saved-at";

const OFFLINE_PAGES =
  /^\/(dashboard|products|customers|stock|orders|purchases|reports)(\/|$)/;
const OFFLINE_API =
  /^\/api\/v1\/(auth\/me|dashboard|products|categories|customers|stock|orders|purchase-orders|suppliers|reports|locations|settings|restock)(\/|$)/;
const SESSION_CHANGE_API =
  /^\/api\/v1\/auth\/(login|logout|switch-role|change-password|change-temp-password)$/;

const PRECACHE_URLS = [
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
];

/** Saves the scripts and styles a page needs, so that it also works offline. */
async function saveAssets(html) {
  const paths = new Set(html.match(/\/_next\/static\/[\w./~-]+\.(?:js|css)/g) || []);
  const cache = await caches.open(STATIC_CACHE);
  await Promise.all(
    [...paths].map(async (path) => {
      if (await cache.match(path)) return;
      await cache.add(path).catch(() => {});
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then(async (cache) => {
        await cache.addAll(PRECACHE_URLS);
        const offline = await cache.match("/offline");
        if (offline) await saveAssets(await offline.text());
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== DATA_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isSafeToCache(request, response) {
  if (request.method !== "GET") return false;
  if (!response || response.status !== 200) return false;
  if (response.type !== "basic") return false;
  if (response.redirected) return false;
  if (response.headers.has("set-cookie")) return false;
  const cacheControl = (response.headers.get("cache-control") || "").toLowerCase();
  if (cacheControl.includes("no-store") || cacheControl.includes("private")) {
    return false;
  }
  return true;
}

// Goes up whenever saved data is deleted, so that a request still running for the
// previous user cannot save its answer afterwards.
let dataEpoch = 0;

function deleteSavedData() {
  dataEpoch += 1;
  return caches.delete(DATA_CACHE);
}

async function saveData(url, response, epoch) {
  if (response.status !== 200 || response.redirected) return;
  const body = await response.arrayBuffer();
  const headers = new Headers(response.headers);
  headers.set(SAVED_AT_HEADER, String(Date.now()));
  const cache = await caches.open(DATA_CACHE);
  if (epoch !== dataEpoch) return;
  await cache.put(url, new Response(body, { status: 200, headers }));
}

async function readSavedData(url) {
  const cache = await caches.open(DATA_CACHE);
  const saved = await cache.match(url);
  if (!saved) return undefined;
  const age = Date.now() - Number(saved.headers.get(SAVED_AT_HEADER));
  if (age <= DATA_MAX_AGE_MS) return saved;
  await cache.delete(url);
  return undefined;
}

/** Always asks the server first; the saved copy is used only without a connection. */
async function networkThenSaved(event, fallback) {
  const { request } = event;
  const epoch = dataEpoch;
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const saved = await readSavedData(request.url);
    if (saved) return saved;
    return fallback(error);
  }
  if (response.status === 401) {
    event.waitUntil(deleteSavedData());
  } else {
    event.waitUntil(saveData(request.url, response.clone(), epoch).catch(() => {}));
  }
  return response;
}

async function offlinePage() {
  return (
    (await caches.match("/offline")) ||
    new Response("Offline", {
      status: 503,
      headers: { "Content-Type": "text/plain" },
    })
  );
}

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "SAVE_PAGE") return;
  const url = new URL(event.data.url);
  if (url.origin !== self.location.origin || !OFFLINE_PAGES.test(url.pathname)) return;
  const epoch = dataEpoch;
  event.waitUntil(
    fetch(url.href, { credentials: "same-origin", headers: { Accept: "text/html" } })
      .then(async (response) => {
        const copy = response.clone();
        await saveData(url.href, response, epoch);
        if (copy.status === 200) await saveAssets(await copy.text());
      })
      .catch(() => {}),
  );
});

function isStaticAssetRequest(url) {
  return (
    url.pathname === "/manifest.webmanifest" ||
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/images/")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.method !== "GET") {
    if (SESSION_CHANGE_API.test(url.pathname)) event.waitUntil(deleteSavedData());
    return;
  }

  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    if (OFFLINE_API.test(url.pathname) && !url.pathname.endsWith(".csv")) {
      event.respondWith(
        networkThenSaved(event, (error) => {
          throw error;
        }),
      );
    }
    return;
  }

  // Never intercept or cache Next.js RSC payloads (may contain signed-in tenant data)
  if (
    url.searchParams.has("_rsc") ||
    request.headers.get("RSC") === "1" ||
    request.headers.get("Next-Router-State-Tree")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      OFFLINE_PAGES.test(url.pathname)
        ? networkThenSaved(event, offlinePage)
        : fetch(request).catch(offlinePage),
    );
    return;
  }

  // Static files only: cache-first
  if (isStaticAssetRequest(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (isSafeToCache(request, response)) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});
