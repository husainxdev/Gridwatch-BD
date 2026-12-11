const cacheName = "gridwatch-public-v2";
const publicPage = new Set(["/", "/notices", "/sources", "/help", "/tools"]);
const publicApi = new Set([
  "/api/notices",
  "/api/home-summary",
  "/api/area-overview",
  "/api/locations",
  "/api/directory/summary",
  "/api/area-insights",
]);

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
      .then(() => self.clients.claim()),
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
    url.pathname.endsWith(".webp")
  ) {
    event.respondWith(asset(request));
  } else if (
    publicApi.has(url.pathname) ||
    /^\/api\/locations\/[a-f0-9-]{36}(?:\/(?:children|ancestors))?$/.test(
      url.pathname,
    )
  ) {
    event.respondWith(publicData(request, url));
  }
});

async function navigate(request, url) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    // Only the public shell is cacheable. All account data is fetched separately.
    if (response.ok && publicPage.has(url.pathname) && !url.search) {
      await eventCache(cache, url.pathname, response.clone(), 35);
    }
    return response;
  } catch {
    return (
      (publicPage.has(url.pathname) && (await cache.match(url.pathname))) ||
      (await cache.match("/offline.html"))
    );
  }
}

async function asset(request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await eventCache(cache, request, response.clone(), 90);
  return response;
}

async function publicData(request, url) {
  const cache = await caches.open(cacheName);
  const key = url.pathname + url.search;
  try {
    const response = await fetch(
      new Request(request, {
        credentials: "omit",
        headers: { Accept: "application/json" },
      }),
    );
    if (response.ok) await eventCache(cache, key, response.clone(), 90);
    return response;
  } catch {
    return (
      (await cache.match(key)) ||
      new Response(
        JSON.stringify({ detail: "অফলাইনে এই তথ্য আগে সংরক্ষিত হয়নি।" }),
        {
          status: 503,
          headers: { "Content-Type": "application/json" },
        },
      )
    );
  }
}

async function eventCache(cache, key, response, limit) {
  try {
    await cache.put(key, response);
    const keys = await cache.keys();
    if (keys.length > limit) {
      const excess = keys
        .filter(
          (request) => !new URL(request.url).pathname.endsWith("/offline.html"),
        )
        .slice(0, keys.length - limit);
      await Promise.all(excess.map((request) => cache.delete(request)));
    }
  } catch {
    // Storage may be unavailable. Online navigation continues.
  }
}

self.addEventListener("notificationclick", (event) => {
  if (!event.notification.data?.gridwatchAlert) return;
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.navigate("/notifications");
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow("/notifications");
    })(),
  );
});

self.addEventListener("push", (event) => {
  let data;
  try {
    data = event.data?.json();
  } catch {
    return;
  }
  if (!data || typeof data.id !== "string" || !/^[a-f0-9-]{36}$/i.test(data.id))
    return;
  event.waitUntil(
    self.registration.showNotification("GridWatch BD", {
      body: "নতুন বিদ্যুৎ নোটিশ এসেছে। বিস্তারিত দেখুন।",
      tag: "gridwatch-" + data.id,
      data: { gridwatchAlert: true },
    }),
  );
});
