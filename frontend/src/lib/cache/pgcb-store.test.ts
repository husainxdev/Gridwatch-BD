import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  GridGenerationSnapshot,
  LoadSheddingSnapshot,
} from "../pgcb/schemas.ts";
import {
  getGridHealth,
  getGridHistory,
  getGridLatest,
  runPgcbIngestion,
  verifyCronAuthorization,
} from "./ingest.ts";
import {
  PUBLIC_GRID_CACHE_HEADERS,
  REDIS_KEY_HISTORY,
  REDIS_KEY_INGEST_LOCK,
  REDIS_KEY_LATEST,
  REDIS_KEY_META,
  createMemoryRedisClient,
  mergeRollingHistory,
  writeJsonKey,
} from "./pgcb-store.ts";

function makeGenSnapshot(
  timestamp: string,
  generationMw = 11714,
): GridGenerationSnapshot {
  const [date, rest] = timestamp.split("T");
  const timeBst = rest.slice(0, 8);
  return {
    date,
    timeBst,
    timestamp,
    generationMw,
    gasMw: 4508,
    liquidFuelMw: 177,
    coalMw: 4421,
    hydroMw: 46,
    solarMw: 0,
    windMw: 0,
    nuclearMw: 270,
    indiaImports: {
      bheramaraHvdc: 895,
      tripura: 118,
      adani: 1279,
      total: 2292,
    },
    nepalMw: 0,
    remarks: null,
    reconciliation: {
      domesticSumMw: 9422,
      importSumMw: 2292,
      computedTotalMw: 11714,
      reportedTotalMw: generationMw,
      discrepancyMw: Math.abs(generationMw - 11714),
      includesImports: true,
      warning: null,
    },
  };
}

function makeLoadShedSnapshot(
  timestamp: string,
  loadSheddingMw = 0,
): LoadSheddingSnapshot {
  const [date, rest] = timestamp.split("T");
  const timeBst = rest.slice(0, 8);
  return {
    date,
    timeBst,
    timestamp,
    demandMw: 11292,
    supplyMw: 11292 - loadSheddingMw,
    loadSheddingMw,
    remarks: null,
  };
}

test("verifyCronAuthorization enforces strict Bearer CRON_SECRET matching", () => {
  assert.equal(verifyCronAuthorization(null, "super-secret"), false);
  assert.equal(verifyCronAuthorization("Bearer wrong", "super-secret"), false);
  assert.equal(verifyCronAuthorization("Bearer super-secret", ""), false);
  assert.equal(verifyCronAuthorization("super-secret", "super-secret"), false);
  assert.equal(
    verifyCronAuthorization("Bearer super-secret", "super-secret"),
    true,
  );
});

test("runPgcbIngestion enforces Redis distributed lock (SET nx ex 120) against overlap", async () => {
  const redis = createMemoryRedisClient(true, new Map());
  await redis.command([
    "SET",
    REDIS_KEY_INGEST_LOCK,
    "other-worker",
    "NX",
    "EX",
    120,
  ]);

  let upstreamCalled = false;
  const outcome = await runPgcbIngestion({
    redis,
    fetchGeneration: async () => {
      upstreamCalled = true;
      throw new Error("should not be called");
    },
    fetchLoadShedding: async () => {
      upstreamCalled = true;
      throw new Error("should not be called");
    },
  });

  assert.equal(outcome.status, "skipped");
  assert.equal(outcome.reason, "lock_held");
  assert.equal(upstreamCalled, false);
});

test("mergeRollingHistory deduplicates by timestamp and prunes entries older than 48h", () => {
  const nowMs = Date.parse("2026-12-30T20:00:00+06:00");
  const oldRow = makeGenSnapshot("2026-12-28T19:00:00+06:00", 10000); // 49h old -> pruned
  const keptRow = makeGenSnapshot("2026-12-29T20:00:00+06:00", 11000); // 24h old -> kept
  const updatedRow = makeGenSnapshot("2026-12-30T20:00:00+06:00", 11714);

  const merged = mergeRollingHistory(
    [oldRow, keptRow],
    [updatedRow, makeGenSnapshot("2026-12-29T20:00:00+06:00", 11111)],
    nowMs,
    48,
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].timestamp, "2026-12-30T20:00:00+06:00");
  assert.equal(merged[1].generationMw, 11111); // incoming overwrote duplicate timestamp
});

test("getGridLatest & getGridHistory read Redis first and serve stale fallback when upstream fails", async () => {
  const redis = createMemoryRedisClient(true, new Map());
  const snapshotTime = Date.parse("2026-12-30T19:00:00+06:00");
  const gen = makeGenSnapshot("2026-12-30T19:00:00+06:00", 11714);
  const ls = makeLoadShedSnapshot("2026-12-30T19:00:00+06:00", 0);

  // 1. Cold cache miss triggers ingestion once
  let fetchCalls = 0;
  const coldLatest = await getGridLatest({
    redis,
    now: () => snapshotTime,
    fetchGeneration: async () => {
      fetchCalls += 1;
      return {
        sourceUrl:
          "https://erp.powergrid.gov.bd/w/generations/view_generations",
        records: [gen],
        warnings: [],
        observedHeaders: [],
      };
    },
    fetchLoadShedding: async () => ({
      sourceUrl:
        "https://erp.powergrid.gov.bd/web/generations/view_demand_supply_loadshed_bn",
      records: [ls],
      warnings: [],
      observedHeaders: [],
    }),
  });
  assert.equal(coldLatest.status, "ok");
  assert.equal(coldLatest.staleMinutes, 0);
  assert.equal(fetchCalls, 1);

  // 2. Warm read serves directly from Redis without hitting upstream
  const warmLatest = await getGridLatest({
    redis,
    now: () => snapshotTime + 10 * 60_000, // +10 min (still fresh <= 30 min)
    fetchGeneration: async () => {
      throw new Error("upstream must not be called on warm cache");
    },
    fetchLoadShedding: async () => {
      throw new Error("upstream must not be called on warm cache");
    },
  });
  assert.equal(warmLatest.status, "ok");
  assert.equal(warmLatest.staleMinutes, 10);

  // 3. Stale cache (> 30 min old) returns status: "stale" with exact staleMinutes
  const staleLatest = await getGridLatest({
    redis,
    now: () => snapshotTime + 45 * 60_000, // +45 min -> stale
    fetchGeneration: async () => {
      throw new Error("upstream timeout");
    },
    fetchLoadShedding: async () => {
      throw new Error("upstream timeout");
    },
  });
  assert.equal(staleLatest.status, "stale");
  assert.equal(staleLatest.staleMinutes, 45);
  assert.equal(
    staleLatest.lastUpdatedIso,
    new Date(snapshotTime).toISOString(),
  );
  assert.equal(staleLatest.generation?.generationMw, 11714);

  // 4. History reads from Redis and respects hours window
  const history = await getGridHistory(24, {
    redis,
    now: () => snapshotTime + 10 * 60_000,
  });
  assert.equal(history.status, "ok");
  assert.equal(history.windowHours, 24);
  assert.equal(history.generation.length, 1);
  assert.equal(history.loadShedding.length, 1);

  // 5. Health endpoint reports Redis connected, freshness, and lastSuccessIso
  const health = await getGridHealth({
    redis,
    now: () => snapshotTime + 10 * 60_000,
  });
  assert.equal(health.status, "ok");
  assert.equal(health.redis.connected, true);
  assert.equal(health.upstream.freshness, "fresh");
  assert.equal(
    health.upstream.lastSuccessIso,
    new Date(snapshotTime).toISOString(),
  );

  // 6. Exact CDN + browser cache headers
  assert.equal(
    PUBLIC_GRID_CACHE_HEADERS["Vercel-CDN-Cache-Control"],
    "public, s-maxage=180, stale-while-revalidate=600",
  );
  assert.equal(
    PUBLIC_GRID_CACHE_HEADERS["Cache-Control"],
    "public, max-age=60, must-revalidate",
  );

  // Ensure Redis keys exist cleanly
  assert.ok(await redis.command(["GET", REDIS_KEY_LATEST]));
  assert.ok(await redis.command(["GET", REDIS_KEY_HISTORY]));
  assert.ok(await redis.command(["GET", REDIS_KEY_META]));

  // Verify failed ingestion preserves last known valid snapshot
  const failedRun = await runPgcbIngestion({
    redis,
    now: () => snapshotTime + 60 * 60_000,
    fetchGeneration: async () => {
      throw new Error("PGCB 503");
    },
    fetchLoadShedding: async () => {
      throw new Error("PGCB 503");
    },
  });
  assert.equal(failedRun.status, "failed");
  assert.ok(await redis.command(["GET", REDIS_KEY_LATEST]));

  // Verify writeJsonKey helper still writes valid JSON
  await writeJsonKey(redis, "gridwatch:test:key", { ok: true }, 60);
  assert.equal(
    await redis.command(["GET", "gridwatch:test:key"]),
    '{"ok":true}',
  );
});
