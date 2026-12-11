const cacheName = "gridwatch-public-v3";
const snapshotKey = "/offline-schedule-snapshot.json";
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
  if (url.pathname === snapshotKey) {
    event.respondWith(Promise.resolve(new Response(null, { status: 404 })));
  } else if (request.mode === "navigate") {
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
      (url.pathname === "/offline.html" && (await cache.match("/offline.html"))) ||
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
    if (response.ok) {
      await eventCache(cache, key, response.clone(), 90);
      if (
        url.pathname === "/api/area-overview" &&
        (url.searchParams.get("page") || "1") === "1"
      ) {
        await saveSchedule(cache, response.clone());
      }
    }
    return response;
  } catch {
    const stored = await cache.match(key);
    if (stored) {
      const headers = new Headers(stored.headers);
      headers.set("X-GridWatch-Offline", "1");
      return new Response(await stored.blob(), {
        status: stored.status,
        headers,
      });
    }
    return (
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
          (request) => !["/offline.html", snapshotKey].includes(new URL(request.url).pathname),
        )
        .slice(0, keys.length - limit);
      await Promise.all(excess.map((request) => cache.delete(request)));
    }
  } catch {
    // Storage may be unavailable. Online navigation continues.
  }
}

async function saveSchedule(cache, response) {
  try {
    const data = await response.json();
    if (
      data.available !== true ||
      data.instance_mode !== "pilot" ||
      typeof data.area?.name_bn !== "string" ||
      !Array.isArray(data.schedules?.items)
    ) return;
    const safeUrl = (value) => {
      try {
        const url = new URL(value);
        return ["https:", "http:"].includes(url.protocol) ? url.href : null;
      } catch {
        return null;
      }
    };
    const items = data.schedules.items
      .filter((row) =>
        row.lifecycle === "published" &&
        !row.is_demo &&
        row.notice?.verification_status === "verified" &&
        !row.notice.is_demo &&
        Number.isFinite(Date.parse(row.starts_at)) &&
        Number.isFinite(Date.parse(row.ends_at)),
      )
      .slice(0, 20)
      .map((row) => ({
        title: String(row.notice.title || "").slice(0, 300),
        starts_at: row.starts_at,
        ends_at: row.ends_at,
        status: row.status,
        coverage: String(row.coverage_label || "").slice(0, 200),
        location: String(row.location_name || "").slice(0, 200),
        source: safeUrl(row.notice.source_url),
      }));
    const snapshot = {
      area: data.area.name_bn.slice(0, 200),
      saved_at: new Date().toISOString(),
      retrieved_at: data.retrieved_at,
      items,
      total: data.schedules.total,
    };
    await cache.put(snapshotKey, new Response(JSON.stringify(snapshot), {
      headers: { "Content-Type": "application/json" },
    }));
  } catch {
    // Private browsing or quota restrictions must not interrupt online use.
  }
}
