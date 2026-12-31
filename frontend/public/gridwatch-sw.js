const cacheName = "gridwatch-public-v2";
const publicPage = new Set([
  "/",
  "/notices",
  "/sources",
  "/help",
  "/tools",
  "/areas",
  "/weather",
  "/services",
  "/privacy",
]);
const publicApi = new Set([
  "/api/notices",
  "/api/home-summary",
  "/api/area-overview",
  "/api/locations",
  "/api/directory/summary",
  "/api/area-insights",
]);
const swrGridApiPrefix = "/api/v1/grid/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.add("/offline.html"))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) =>
                name.startsWith("gridwatch-public-") && name !== cacheName,
            )
            .map((name) => caches.delete(name)),
        ),
      )
      .then(async () => {
        // Retire cached pages with the previous UI while preserving public data.
        const cache = await caches.open(cacheName);
        await Promise.all(Array.from(publicPage, (path) => cache.delete(path)));
        await self.clients.claim();
      }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(navigate(request, url));
  } else if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.endsWith(".webp") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".svg")
  ) {
    event.respondWith(asset(request));
  } else if (url.pathname.startsWith(swrGridApiPrefix)) {
    event.respondWith(staleWhileRevalidateGrid(event, request, url));
  } else if (
    publicApi.has(url.pathname) ||
    /^\/api\/locations\/[a-f0-9-]{36}(?:\/(?:children|ancestors))?$/.test(
      url.pathname,
    )
  ) {
    event.respondWith(publicData(request, url));
  }
});

async function staleWhileRevalidateGrid(event, request, url) {
  const cache = await openCache();
  const key = url.pathname + url.search;
  const cached = await cache?.match(key).catch(() => null);

  const networkPromise = fetch(
    new Request(request, {
      credentials: "omit",
      headers: { Accept: "application/json" },
    }),
  )
    .then(async (response) => {
      if (
        cache &&
        response.status === 200 &&
        !response.redirected &&
        response.headers.get("content-type")?.includes("application/json")
      ) {
        const headers = new Headers(response.headers);
        headers.set("X-GridWatch-Cached-At", new Date().toISOString());
        const stamped = new Response(response.clone().body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
        await eventCache(cache, key, stamped, 90);
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(networkPromise);
    return cached;
  }

  const networkResponse = await networkPromise;
  if (networkResponse) return networkResponse;

  return new Response(
    JSON.stringify({
      status: "unavailable",
      detail: "Offline and no cached grid snapshot available yet.",
    }),
    { status: 503, headers: { "Content-Type": "application/json" } },
  );
}

// Storage can be denied even when the network works.
async function openCache() {
  try {
    return await caches.open(cacheName);
  } catch {
    return null;
  }
}

async function navigate(request, url) {
  const cache = await openCache();
  try {
    const response = await fetch(request, { cache: "no-cache" });
    // Only the public shell is cacheable. All account data is fetched separately.
    if (
      cache &&
      response.ok &&
      !response.redirected &&
      publicPage.has(url.pathname) &&
      !url.search
    ) {
      // The fixed allowlist already bounds pages. Do not evict assets or API data.
      await cache.put(url.pathname, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return (
      (publicPage.has(url.pathname) &&
        !url.searchParams.has("preview") &&
        (await cache?.match(url.pathname).catch(() => null))) ||
      (await cache?.match("/offline.html").catch(() => null)) ||
      Response.error()
    );
  }
}

async function asset(request) {
  const cache = await openCache();
  const cached = await cache?.match(request).catch(() => null);
  if (cached) return cached;
  const response = await fetch(request);
  if (cache && response.ok)
    await eventCache(cache, request, response.clone(), 90);
  return response;
}

async function publicData(request, url) {
  const cache = await openCache();
  const key = url.pathname + url.search;
  try {
    const response = await fetch(
      new Request(request, {
        credentials: "omit",
        headers: { Accept: "application/json" },
      }),
    );
    if (
      cache &&
      response.status === 200 &&
      !response.redirected &&
      response.headers.get("content-type")?.includes("application/json")
    ) {
      const headers = new Headers(response.headers);
      headers.set("X-GridWatch-Cached-At", new Date().toISOString());
      const stamped = new Response(response.clone().body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
      await eventCache(cache, key, stamped, 90);
    }
    return response;
  } catch {
    const cached = await cache?.match(key).catch(() => null);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set("X-GridWatch-Offline-Cache", "1");
      const body = await cached.blob();
      return new Response(body, {
        status: cached.status,
        statusText: cached.statusText,
        headers,
      });
    }
    return new Response(
      JSON.stringify({
        detail:
          self.navigator && self.navigator.onLine === false
            ? "অফলাইনে এই তথ্য আগে সংরক্ষিত হয়নি।"
            : "নোটিশ আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
      }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
}

async function eventCache(cache, key, response, limit) {
  try {
    await cache.put(key, response);
    // Keep independent budgets within the existing cache, preserving offline data.
    const isData = typeof key === "string";
    const keys = (await cache.keys()).filter((request) => {
      const path = new URL(request.url).pathname;
      return isData
        ? path.startsWith("/api/")
        : path.startsWith("/_next/static/") || path.endsWith(".webp");
    });
    if (keys.length > limit) {
      const excess = keys.slice(0, keys.length - limit);
      await Promise.all(excess.map((request) => cache.delete(request)));
    }
  } catch {
    // Storage may be unavailable. Online navigation continues.
  }
}
