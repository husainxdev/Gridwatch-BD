import { randomUUID, timingSafeEqual } from "node:crypto";
import {
  PGCB_GENERATION_URL,
  PGCB_LOADSHED_BN_URL,
  fetchGenerationSnapshots,
  fetchLoadSheddingSnapshots,
  type PgcbParseResult,
} from "../pgcb/adapters.ts";
import type {
  GridGenerationSnapshot,
  LoadSheddingSnapshot,
  PgcbDataQualityWarning,
} from "../pgcb/schemas.ts";
import {
  FRESH_THRESHOLD_MINUTES,
  HISTORY_WINDOW_HOURS,
  REDIS_KEY_HISTORY,
  REDIS_KEY_LATEST,
  REDIS_KEY_META,
  acquireIngestLock,
  computeStaleMinutes,
  createUpstashClient,
  mergeRollingHistory,
  readJsonKey,
  releaseIngestLock,
  writeJsonKey,
  type RedisCommandClient,
  type StoredHistorySnapshot,
  type StoredIngestMeta,
  type StoredLatestSnapshot,
} from "./pgcb-store.ts";

export interface IngestDependencies {
  redis?: RedisCommandClient;
  fetchGeneration?: () => Promise<PgcbParseResult<GridGenerationSnapshot>>;
  fetchLoadShedding?: () => Promise<PgcbParseResult<LoadSheddingSnapshot>>;
  now?: () => number;
}

export interface IngestRunOutcome {
  status: "ok" | "partial" | "skipped" | "failed";
  reason?: string;
  updatedAtIso: string;
  durationMs: number;
  generationCount: number;
  loadSheddingCount: number;
  warningsCount: number;
  errors: string[];
}

export interface GridLatestPayload {
  status: "ok" | "stale" | "unavailable";
  lastUpdatedIso: string | null;
  staleMinutes: number | null;
  sourceUrls: {
    generation: string;
    loadShedding: string;
  };
  generation: GridGenerationSnapshot | null;
  loadShedding: LoadSheddingSnapshot | null;
  warnings: PgcbDataQualityWarning[];
  note?: string;
}

export interface GridHistoryPayload {
  status: "ok" | "stale" | "unavailable";
  lastUpdatedIso: string | null;
  staleMinutes: number | null;
  windowHours: number;
  generation: GridGenerationSnapshot[];
  loadShedding: LoadSheddingSnapshot[];
  note?: string;
}

export interface GridHealthPayload {
  status: "ok" | "degraded" | "unhealthy";
  checkedAtIso: string;
  redis: {
    configured: boolean;
    connected: boolean;
    latencyMs: number | null;
  };
  upstream: {
    freshness: "fresh" | "stale" | "empty";
    lastSuccessIso: string | null;
    lastAttemptIso: string | null;
    staleMinutes: number | null;
    lastError: string | null;
    generationCount: number;
    loadSheddingCount: number;
  };
}

/**
 * Constant-time Bearer token check against process.env.CRON_SECRET.
 */
export function verifyCronAuthorization(
  authHeader: string | null | undefined,
  expectedSecret: string | undefined = process.env.CRON_SECRET,
): boolean {
  if (!expectedSecret || !expectedSecret.trim()) return false;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice("Bearer ".length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedSecret.trim(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Executes lock-protected PGCB ingestion (Adapter A + Adapter B in parallel),
 * merges 48-hour rolling history in Upstash Redis, and preserves last valid
 * snapshots on partial or complete upstream failure.
 */
export async function runPgcbIngestion(
  deps: IngestDependencies = {},
): Promise<IngestRunOutcome> {
  const redis = deps.redis ?? createUpstashClient();
  const nowFn = deps.now ?? Date.now;
  const startedMs = nowFn();
  const attemptIso = new Date(startedMs).toISOString();
  const lockToken = randomUUID();

  let lockAcquired = false;
  try {
    lockAcquired = await acquireIngestLock(redis, lockToken);
  } catch {
    // If Redis is unreachable, allow a single best-effort run without crashing.
    lockAcquired = true;
  }

  if (!lockAcquired) {
    return {
      status: "skipped",
      reason: "lock_held",
      updatedAtIso: attemptIso,
      durationMs: nowFn() - startedMs,
      generationCount: 0,
      loadSheddingCount: 0,
      warningsCount: 0,
      errors: [],
    };
  }

  try {
    const fetchGen = deps.fetchGeneration ?? (() => fetchGenerationSnapshots());
    const fetchLs =
      deps.fetchLoadShedding ?? (() => fetchLoadSheddingSnapshots());

    const [genResult, lsResult] = await Promise.allSettled([
      fetchGen(),
      fetchLs(),
    ]);

    const errors: string[] = [];
    const warnings: PgcbDataQualityWarning[] = [];
    let newGenRecords: GridGenerationSnapshot[] = [];
    let newLsRecords: LoadSheddingSnapshot[] = [];

    if (genResult.status === "fulfilled") {
      newGenRecords = genResult.value.records;
      warnings.push(...genResult.value.warnings);
    } else {
      errors.push(
        `generation: ${genResult.reason instanceof Error ? genResult.reason.message : String(genResult.reason)}`,
      );
    }

    if (lsResult.status === "fulfilled") {
      newLsRecords = lsResult.value.records;
      warnings.push(...lsResult.value.warnings);
    } else {
      errors.push(
        `loadShedding: ${lsResult.reason instanceof Error ? lsResult.reason.message : String(lsResult.reason)}`,
      );
    }

    const finishedMs = nowFn();
    const updatedAtIso = new Date(finishedMs).toISOString();
    const durationMs = finishedMs - startedMs;

    const existingLatest = await readJsonKey<StoredLatestSnapshot>(
      redis,
      REDIS_KEY_LATEST,
    );
    const existingHistory = await readJsonKey<StoredHistorySnapshot>(
      redis,
      REDIS_KEY_HISTORY,
    );
    const existingMeta = await readJsonKey<StoredIngestMeta>(
      redis,
      REDIS_KEY_META,
    );

    const anySucceeded = newGenRecords.length > 0 || newLsRecords.length > 0;

    if (anySucceeded) {
      const mergedGen = mergeRollingHistory(
        existingHistory?.generation ?? [],
        newGenRecords,
        finishedMs,
        HISTORY_WINDOW_HOURS,
      );
      const mergedLs = mergeRollingHistory(
        existingHistory?.loadShedding ?? [],
        newLsRecords,
        finishedMs,
        HISTORY_WINDOW_HOURS,
      );

      const latestSnapshot: StoredLatestSnapshot = {
        updatedAtIso,
        generation: mergedGen[0] ?? existingLatest?.generation ?? null,
        loadShedding: mergedLs[0] ?? existingLatest?.loadShedding ?? null,
        warnings,
      };
      const historySnapshot: StoredHistorySnapshot = {
        updatedAtIso,
        generation: mergedGen,
        loadShedding: mergedLs,
      };
      const meta: StoredIngestMeta = {
        lastSuccessIso: updatedAtIso,
        lastAttemptIso: updatedAtIso,
        lastError: errors.length > 0 ? errors.join(" | ") : null,
        lastDurationMs: durationMs,
        generationCount: mergedGen.length,
        loadSheddingCount: mergedLs.length,
      };

      await Promise.allSettled([
        writeJsonKey(redis, REDIS_KEY_LATEST, latestSnapshot),
        writeJsonKey(redis, REDIS_KEY_HISTORY, historySnapshot),
        writeJsonKey(redis, REDIS_KEY_META, meta),
      ]);

      return {
        status: errors.length > 0 ? "partial" : "ok",
        updatedAtIso,
        durationMs,
        generationCount: mergedGen.length,
        loadSheddingCount: mergedLs.length,
        warningsCount: warnings.length,
        errors,
      };
    }

    const failedMeta: StoredIngestMeta = {
      lastSuccessIso: existingMeta?.lastSuccessIso ?? null,
      lastAttemptIso: updatedAtIso,
      lastError: errors.join(" | ") || "No records returned by upstream PGCB",
      lastDurationMs: durationMs,
      generationCount: existingMeta?.generationCount ?? 0,
      loadSheddingCount: existingMeta?.loadSheddingCount ?? 0,
    };
    await writeJsonKey(redis, REDIS_KEY_META, failedMeta).catch(() => {});

    return {
      status: "failed",
      updatedAtIso,
      durationMs,
      generationCount: 0,
      loadSheddingCount: 0,
      warningsCount: warnings.length,
      errors,
    };
  } finally {
    await releaseIngestLock(redis, lockToken);
  }
}

/**
 * Reads latest validated grid snapshot from Redis first; falls back to live
 * ingestion ONLY on cold cache miss, and returns stale metadata if outdated.
 */
export async function getGridLatest(
  deps: IngestDependencies = {},
): Promise<GridLatestPayload> {
  const redis = deps.redis ?? createUpstashClient();
  const nowFn = deps.now ?? Date.now;

  let stored = await readJsonKey<StoredLatestSnapshot>(redis, REDIS_KEY_LATEST);
  let fallbackFailed = false;

  if (!stored || (!stored.generation && !stored.loadShedding)) {
    const outcome = await runPgcbIngestion({ ...deps, redis });
    if (outcome.status === "failed") {
      fallbackFailed = true;
    }
    stored = await readJsonKey<StoredLatestSnapshot>(redis, REDIS_KEY_LATEST);
  }

  const nowMs = nowFn();
  if (!stored || (!stored.generation && !stored.loadShedding)) {
    return {
      status: "unavailable",
      lastUpdatedIso: null,
      staleMinutes: null,
      sourceUrls: {
        generation: PGCB_GENERATION_URL,
        loadShedding: PGCB_LOADSHED_BN_URL,
      },
      generation: null,
      loadShedding: null,
      warnings: [],
      note: "PGCB upstream is temporarily unreachable and no cached snapshot is available.",
    };
  }

  const staleMinutes = computeStaleMinutes(stored.updatedAtIso, nowMs);
  const isStale =
    fallbackFailed ||
    (staleMinutes !== null && staleMinutes > FRESH_THRESHOLD_MINUTES);

  return {
    status: isStale ? "stale" : "ok",
    lastUpdatedIso: stored.updatedAtIso,
    staleMinutes,
    sourceUrls: {
      generation: PGCB_GENERATION_URL,
      loadShedding: PGCB_LOADSHED_BN_URL,
    },
    generation: stored.generation,
    loadShedding: stored.loadShedding,
    warnings: stored.warnings,
    ...(isStale
      ? {
          note: "Serving last known valid PGCB snapshot from cache while upstream refreshes.",
        }
      : {}),
  };
}

/**
 * Reads rolling 48h history from Redis first; falls back to live ingestion
 * ONLY on cold cache miss.
 */
export async function getGridHistory(
  hours = HISTORY_WINDOW_HOURS,
  deps: IngestDependencies = {},
): Promise<GridHistoryPayload> {
  const clampedHours = Math.min(
    HISTORY_WINDOW_HOURS,
    Math.max(1, Math.floor(hours)),
  );
  const redis = deps.redis ?? createUpstashClient();
  const nowFn = deps.now ?? Date.now;

  let stored = await readJsonKey<StoredHistorySnapshot>(
    redis,
    REDIS_KEY_HISTORY,
  );
  let fallbackFailed = false;

  if (
    !stored ||
    (stored.generation.length === 0 && stored.loadShedding.length === 0)
  ) {
    const outcome = await runPgcbIngestion({ ...deps, redis });
    if (outcome.status === "failed") {
      fallbackFailed = true;
    }
    stored = await readJsonKey<StoredHistorySnapshot>(redis, REDIS_KEY_HISTORY);
  }

  const nowMs = nowFn();
  if (
    !stored ||
    (stored.generation.length === 0 && stored.loadShedding.length === 0)
  ) {
    return {
      status: "unavailable",
      lastUpdatedIso: null,
      staleMinutes: null,
      windowHours: clampedHours,
      generation: [],
      loadShedding: [],
      note: "PGCB history cache is empty and upstream is currently unreachable.",
    };
  }

  const cutoffMs = nowMs - clampedHours * 3600_000;
  const generation = stored.generation.filter(
    (item) => Date.parse(item.timestamp) >= cutoffMs,
  );
  const loadShedding = stored.loadShedding.filter(
    (item) => Date.parse(item.timestamp) >= cutoffMs,
  );
  const staleMinutes = computeStaleMinutes(stored.updatedAtIso, nowMs);
  const isStale =
    fallbackFailed ||
    (staleMinutes !== null && staleMinutes > FRESH_THRESHOLD_MINUTES);

  return {
    status: isStale ? "stale" : "ok",
    lastUpdatedIso: stored.updatedAtIso,
    staleMinutes,
    windowHours: clampedHours,
    generation,
    loadShedding,
    ...(isStale
      ? {
          note: "Serving last known valid 48h PGCB history from cache.",
        }
      : {}),
  };
}

export async function getGridHealth(
  deps: Pick<IngestDependencies, "redis" | "now"> = {},
): Promise<GridHealthPayload> {
  const redis = deps.redis ?? createUpstashClient();
  const nowMs = (deps.now ?? Date.now)();
  const checkedAtIso = new Date(nowMs).toISOString();

  let [pingResult, meta, latest] = await Promise.all([
    redis.ping(),
    readJsonKey<StoredIngestMeta>(redis, REDIS_KEY_META),
    readJsonKey<StoredLatestSnapshot>(redis, REDIS_KEY_LATEST),
  ]);

  if (!redis.configured && !meta && !latest) {
    await runPgcbIngestion({ redis });
    [meta, latest] = await Promise.all([
      readJsonKey<StoredIngestMeta>(redis, REDIS_KEY_META),
      readJsonKey<StoredLatestSnapshot>(redis, REDIS_KEY_LATEST),
    ]);
  }

  const lastSuccessIso = meta?.lastSuccessIso ?? latest?.updatedAtIso ?? null;
  const staleMinutes = computeStaleMinutes(lastSuccessIso, nowMs);
  const freshness: "fresh" | "stale" | "empty" =
    lastSuccessIso === null
      ? "empty"
      : staleMinutes !== null && staleMinutes <= FRESH_THRESHOLD_MINUTES
        ? "fresh"
        : "stale";

  const status: "ok" | "degraded" | "unhealthy" =
    freshness === "fresh" && (!redis.configured || pingResult.connected)
      ? "ok"
      : freshness === "stale" || (redis.configured && !pingResult.connected)
        ? "degraded"
        : "unhealthy";

  return {
    status,
    checkedAtIso,
    redis: {
      configured: redis.configured,
      connected: pingResult.connected,
      latencyMs: pingResult.latencyMs,
    },
    upstream: {
      freshness,
      lastSuccessIso,
      lastAttemptIso: meta?.lastAttemptIso ?? null,
      staleMinutes,
      lastError: meta?.lastError ?? null,
      generationCount: meta?.generationCount ?? 0,
      loadSheddingCount: meta?.loadSheddingCount ?? 0,
    },
  };
}
