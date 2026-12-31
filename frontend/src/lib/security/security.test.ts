import assert from "node:assert/strict";
import test from "node:test";
import { parseServerEnv } from "../env.ts";
import {
  formatBstTime,
  formatCsvNumber,
  formatGwh,
  formatMw,
} from "../format.ts";
import { parseGridHistoryQuery, sanitizeApiError } from "./query-validation.ts";
import {
  buildRateLimitHeaders,
  checkSlidingWindowRateLimit,
  resetMemoryRateLimits,
} from "./rate-limit.ts";

test("sliding-window rate limiter enforces per-IP quota and returns Retry-After on 429", async () => {
  resetMemoryRateLimits();
  const baseMs = Date.parse("2026-12-30T12:00:00Z");

  for (let i = 0; i < 3; i += 1) {
    const res = await checkSlidingWindowRateLimit("203.0.113.10", {
      limit: 3,
      windowSec: 60,
      nowMs: baseMs + i * 1000,
    });
    assert.equal(res.allowed, true);
  }

  const blocked = await checkSlidingWindowRateLimit("203.0.113.10", {
    limit: 3,
    windowSec: 60,
    nowMs: baseMs + 4000,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  const headers = buildRateLimitHeaders(blocked);
  assert.equal(headers["X-RateLimit-Limit"], "3");
  assert.equal(headers["X-RateLimit-Remaining"], "0");
  assert.ok(Number(headers["Retry-After"]) >= 1);
});

test("parseGridHistoryQuery validates bounds and rejects malformed inputs cleanly", () => {
  const valid = parseGridHistoryQuery(
    new URLSearchParams("hours=24&date=2026-12-30&distributor=DESCO"),
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.hours, 24);
    assert.equal(valid.data.distributor, "DESCO");
  }

  const invalid = parseGridHistoryQuery(
    new URLSearchParams("date=30-12-2026&hours=999"),
  );
  assert.equal(invalid.ok, false);

  const sanitized = sanitizeApiError("INVALID_QUERY", "Bad input");
  assert.deepEqual(sanitized, {
    error: { code: "INVALID_QUERY", message: "Bad input" },
  });
});

test("parseServerEnv validates server env vars and formatters lock to Asia/Dhaka", () => {
  const env = parseServerEnv({
    NODE_ENV: "production",
    CRON_SECRET: "1234567890abcdef1234567890abcdef",
  });
  assert.equal(env.NODE_ENV, "production");

  assert.equal(formatMw(11714, "en"), "11,714 MW");
  assert.ok(formatMw(11714, "bn").includes("মেগাওয়াট"));
  assert.equal(formatGwh(22.5, "en"), "22.5 GWh");
  assert.equal(formatCsvNumber(11714.567, 2), "11714.57");
  assert.equal(formatBstTime("2026-12-30T13:30:00Z", "en"), "19:30");
});
