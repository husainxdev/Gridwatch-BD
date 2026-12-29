import { test } from "node:test";
import assert from "node:assert/strict";
import { requestJson, RequestTimeout } from "./json-request.ts";

test("deadline covers stalled body after headers and never repeats a write", async (t) => {
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (_path: string, options: RequestInit) =>
      new Response(
        new ReadableStream({
          start(stream) {
            stream.enqueue(new TextEncoder().encode('{"partial":'));
            options.signal!.addEventListener("abort", () =>
              stream.error(options.signal!.reason),
            );
          },
        }),
      ),
  );
  await assert.rejects(
    requestJson("/local", { method: "POST" }, 10),
    RequestTimeout,
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("cancellation before or during a request is distinct from a timeout", async (t) => {
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    (_path: string, options: RequestInit) =>
      new Promise((_, reject) =>
        options.signal!.addEventListener("abort", () =>
          reject(options.signal!.reason),
        ),
      ),
  );
  const caller = new AbortController();
  const pending = requestJson("/local", { signal: caller.signal });
  caller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  await assert.rejects(requestJson("/local", { signal: caller.signal }), {
    name: "AbortError",
  });
  assert.equal(fetch.mock.callCount(), 1);
});

test("no-content, JSON details, proxy HTML and malformed success are distinct", async (t) => {
  const replies = [
    new Response(null, { status: 204 }),
    Response.json({ detail: "fixture" }, { status: 422 }),
    new Response("<html>", { status: 503 }),
    new Response("<html>"),
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift());
  assert.equal((await requestJson("/local", {})).data, undefined);
  assert.deepEqual((await requestJson("/local", {})).data, {
    detail: "fixture",
  });
  assert.equal((await requestJson("/local", {})).response.status, 503);
  await assert.rejects(requestJson("/local", {}), SyntaxError);
});
