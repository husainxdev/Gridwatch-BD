import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const worker = readFileSync(
  new URL("../public/gridwatch-sw.js", import.meta.url),
  "utf8",
);
const origin = "https://example.test";
function setup(fetch: typeof globalThis.fetch, open: () => Promise<unknown>) {
  const handlers: Record<string, (e: unknown) => void> = {};
  runInNewContext(worker, {
    self: {
      location: { origin },
      addEventListener: (name: string, fn: (e: unknown) => void) =>
        (handlers[name] = fn),
    },
    fetch,
    caches: { open },
    Response,
    Request,
    URL,
    Headers,
  });
  return (path: string, nav = false) => {
    const request = new Request(origin + path);
    if (nav) Object.defineProperty(request, "mode", { value: "navigate" });
    let response: Promise<Response> | undefined;
    handlers.fetch({
      request,
      respondWith: (r: Promise<Response>) => {
        response = r;
      },
    });
    return response;
  };
}
test("storage denial does not block public navigation, assets or anonymous requests", async () => {
  const load = setup(
    async (req, init) => {
      if (req instanceof Request && req.mode === "navigate")
        assert.equal(init?.cache, "no-cache");
      if (req instanceof Request && req.url.endsWith("/api/notices"))
        assert.equal(req.credentials, "omit");
      return new Response("online");
    },
    async () => {
      throw Error("storage denied");
    },
  );
  for (const path of [
    "/",
    "/release-info/view",
    "/_next/static/test.js",
    "/api/notices",
  ])
    assert.equal(
      await (
        await load(path, !path.includes("static") && !path.includes("api"))
      )?.text(),
      "online",
    );
  assert.equal(load("/api/auth/me"), undefined);
});
test("offline area data keeps the time of storage and cannot cross area keys", async () => {
  const map = new Map<string, Response>();
  let online = true;
  const load = setup(
    async () => {
      if (!online) throw Error("offline");
      return Response.json({ sample: true });
    },
    async () => ({
      put: async (key: string, value: Response) => map.set(key, value),
      match: async (key: string) => map.get(key)?.clone(),
      keys: async () => [],
    }),
  );
  const path = "/api/area-overview?location_id=a";
  assert.equal((await load(path))?.status, 200);
  const saved = map.get(path)?.headers.get("X-GridWatch-Cached-At");
  assert.ok(saved);
  online = false;
  const cached = await load(path);
  assert.equal(cached?.headers.get("X-GridWatch-Offline-Cache"), "1");
  assert.equal(cached?.headers.get("X-GridWatch-Cached-At"), saved);
  assert.deepEqual(await cached?.json(), { sample: true });
  assert.equal((await load("/api/area-overview?location_id=b"))?.status, 503);
});
