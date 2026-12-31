import type {
  GridGenerationSnapshot,
  LoadSheddingSnapshot,
  PgcbDataQualityWarning,
} from "../pgcb/schemas.ts";

export const REDIS_KEY_LATEST = "gridwatch:pgcb:latest";
export const REDIS_KEY_HISTORY = "gridwatch:pgcb:history";
export const REDIS_KEY_META = "gridwatch:pgcb:meta";
export const REDIS_KEY_INGEST_LOCK = "gridwatch:pgcb:ingest:lock";

export const INGEST_LOCK_TTL_SECONDS = 120;
export const HISTORY_WINDOW_HOURS = 48;
export const FRESH_THRESHOLD_MINUTES = 30;
export const REDIS_SNAPSHOT_TTL_SECONDS = 72 * 3600; // 72h retention for stale fallback

export const PUBLIC_GRID_CACHE_HEADERS = {
  "Vercel-CDN-Cache-Control":
    "public, s-maxage=180, stale-while-revalidate=600",
  "Cache-Control": "public, max-age=60, must-revalidate",
} as const;

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

export interface StoredLatestSnapshot {
  updatedAtIso: string;
  generation: GridGenerationSnapshot | null;
  loadShedding: LoadSheddingSnapshot | null;
  warnings: PgcbDataQualityWarning[];
}

export interface StoredHistorySnapshot {
  updatedAtIso: string;
  generation: GridGenerationSnapshot[];
  loadShedding: LoadSheddingSnapshot[];
}

export interface StoredIngestMeta {
  lastSuccessIso: string | null;
  lastAttemptIso: string;
  lastError: string | null;
  lastDurationMs: number;
  generationCount: number;
  loadSheddingCount: number;
}

export interface RedisCommandClient {
  readonly configured: boolean;
  command<T = unknown>(args: Array<string | number>): Promise<T>;
  ping(): Promise<{ connected: boolean; latencyMs: number | null }>;
}

interface UpstashConfig {
  url: string;
  token: string;
}

function readUpstashConfig(): UpstashConfig | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ""
  ).trim();
  if (!url || !token) return null;
  return { url, token };
}

let sharedFallbackMemoryClient: RedisCommandClient | null = null;

/**
 * Lightweight Upstash Redis REST client with AbortController timeout.
 * Works on both Node.js and Edge runtimes without extra dependencies.
 */
export function createUpstashClient(
  config: UpstashConfig | null = readUpstashConfig(),
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4_000,
): RedisCommandClient {
  if (!config) {
    if (!sharedFallbackMemoryClient) {
      sharedFallbackMemoryClient = createMemoryRedisClient(false);
    }
    return sharedFallbackMemoryClient;
  }

  async function command<T = unknown>(
    args: Array<string | number>,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(config!.url, {
        method: "POST",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${config!.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
      });
      if (!response.ok) {
        throw new Error(`Upstash Redis HTTP ${response.status}`);
      }
      const payload = (await response.json()) as {
        result?: T;
        error?: string;
      };
      if (payload.error) {
        throw new Error(`Upstash Redis error: ${payload.error}`);
      }
      return payload.result as T;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    configured: true,
    command,
    async ping() {
      const start = Date.now();
      try {
        const res = await command<string>(["PING"]);
        return {
          connected: String(res).toUpperCase() === "PONG",
          latencyMs: Date.now() - start,
        };
      } catch {
        return { connected: false, latencyMs: null };
      }
    },
  };
}

interface MemEntry {
  value: string;
  expiresAt: number | null;
}

const globalMemStore = globalThis as unknown as {
  __gwPgcbMemStore?: Map<string, MemEntry>;
};

function getGlobalMemMap(): Map<string, MemEntry> {
  if (!globalMemStore.__gwPgcbMemStore) {
    globalMemStore.__gwPgcbMemStore = new Map<string, MemEntry>();
  }
  return globalMemStore.__gwPgcbMemStore;
}

/**
 * In-memory Redis-compatible fallback used in local dev/unit tests when
 * UPSTASH_REDIS_REST_URL is not configured.
 */
export function createMemoryRedisClient(
  configured = false,
  backingMap: Map<string, MemEntry> = getGlobalMemMap(),
): RedisCommandClient {
  const getValid = (key: string): string | null => {
    const entry = backingMap.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
      backingMap.delete(key);
      return null;
    }
    return entry.value;
  };

  return {
    configured,
    async command<T = unknown>(args: Array<string | number>): Promise<T> {
      const cmd = String(args[0]).toUpperCase();
      if (cmd === "PING") return "PONG" as T;
      if (cmd === "GET") {
        return getValid(String(args[1])) as T;
      }
      if (cmd === "DEL") {
        const deleted = backingMap.delete(String(args[1])) ? 1 : 0;
        return deleted as T;
      }
      if (cmd === "SET") {
        const key = String(args[1]);
        const value = String(args[2]);
        const opts = args.slice(3).map((v) => String(v).toUpperCase());
        const nx = opts.includes("NX");
        const exIdx = opts.indexOf("EX");
        const ttlSec = exIdx !== -1 ? Number(args[3 + exIdx + 1]) : null;
        if (nx && getValid(key) !== null) {
          return null as T;
        }
        backingMap.set(key, {
          value,
          expiresAt:
            ttlSec && Number.isFinite(ttlSec)
              ? Date.now() + ttlSec * 1000
              : null,
        });
        return "OK" as T;
      }
      if (cmd === "EVAL") {
        // Supports compare-and-delete lock release script.
        const key = String(args[3]);
        const expected = String(args[4]);
        if (getValid(key) === expected) {
          backingMap.delete(key);
          return 1 as T;
        }
        return 0 as T;
      }
      throw new Error(`Unsupported in-memory Redis command: ${cmd}`);
    },
    async ping() {
      return { connected: configured, latencyMs: configured ? 0 : null };
    },
  };
}

export async function acquireIngestLock(
  redis: RedisCommandClient,
  token: string,
  ttlSeconds = INGEST_LOCK_TTL_SECONDS,
): Promise<boolean> {
  const result = await redis.command<string | null>([
    "SET",
    REDIS_KEY_INGEST_LOCK,
    token,
    "NX",
    "EX",
    ttlSeconds,
  ]);
  return result === "OK";
}

const RELEASE_LOCK_LUA =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

export async function releaseIngestLock(
  redis: RedisCommandClient,
  token: string,
): Promise<void> {
  try {
    await redis.command<number>([
      "EVAL",
      RELEASE_LOCK_LUA,
      1,
      REDIS_KEY_INGEST_LOCK,
      token,
    ]);
  } catch {
    // Best-effort lock release; TTL (120s) guarantees cleanup.
  }
}

export async function readJsonKey<T>(
  redis: RedisCommandClient,
  key: string,
): Promise<T | null> {
  try {
    const raw = await redis.command<string | null>(["GET", key]);
    if (!raw || typeof raw !== "string") return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function writeJsonKey(
  redis: RedisCommandClient,
  key: string,
  value: unknown,
  ttlSeconds = REDIS_SNAPSHOT_TTL_SECONDS,
): Promise<void> {
  await redis.command<string>([
    "SET",
    key,
    JSON.stringify(value),
    "EX",
    ttlSeconds,
  ]);
}

/**
 * Merges incoming snapshots into existing history, deduplicating by ISO
 * timestamp, sorting newest-first, and retaining only the rolling 48h window.
 */
export function mergeRollingHistory<T extends { timestamp: string }>(
  existing: readonly T[],
  incoming: readonly T[],
  nowMs: number,
  windowHours = HISTORY_WINDOW_HOURS,
): T[] {
  const cutoffMs = nowMs - windowHours * 3600_000;
  const byTimestamp = new Map<string, T>();

  for (const item of existing) {
    const ts = Date.parse(item.timestamp);
    if (Number.isFinite(ts) && ts >= cutoffMs) {
      byTimestamp.set(item.timestamp, item);
    }
  }
  for (const item of incoming) {
    const ts = Date.parse(item.timestamp);
    if (Number.isFinite(ts) && ts >= cutoffMs) {
      byTimestamp.set(item.timestamp, item);
    }
  }

  return Array.from(byTimestamp.values()).sort(
    (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp),
  );
}

export function computeStaleMinutes(
  lastUpdatedIso: string | null,
  nowMs = Date.now(),
): number | null {
  if (!lastUpdatedIso) return null;
  const parsed = Date.parse(lastUpdatedIso);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.round((nowMs - parsed) / 60_000));
}
