import {
  createUpstashClient,
  type RedisCommandClient,
} from "../cache/pgcb-store.ts";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetEpochSec: number;
  retryAfterSec: number;
}

export const DEFAULT_RATE_LIMIT_REQUESTS = 60;
export const DEFAULT_RATE_LIMIT_WINDOW_SEC = 60;

// Fallback sliding-window buckets for local/unconfigured Redis environments
const memoryBuckets = new Map<string, number[]>();

export function buildRateLimitHeaders(
  result: RateLimitResult,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(Math.max(0, result.remaining)),
    "X-RateLimit-Reset": String(result.resetEpochSec),
  };
  if (!result.allowed) {
    headers["Retry-After"] = String(Math.max(1, result.retryAfterSec));
  }
  return headers;
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

function checkMemorySlidingWindow(
  key: string,
  limit: number,
  windowSec: number,
  nowMs: number,
): RateLimitResult {
  const windowMs = windowSec * 1000;
  const cutoff = nowMs - windowMs;
  const existing = (memoryBuckets.get(key) ?? []).filter((ts) => ts > cutoff);
  const resetEpochSec = Math.ceil((nowMs + windowMs) / 1000);

  if (existing.length >= limit) {
    const oldest = existing[0] ?? nowMs;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + windowMs - nowMs) / 1000),
    );
    memoryBuckets.set(key, existing);
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetEpochSec,
      retryAfterSec,
    };
  }

  existing.push(nowMs);
  memoryBuckets.set(key, existing);
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.length),
    resetEpochSec,
    retryAfterSec: 0,
  };
}

/**
 * Sliding-window rate limiter (60 req/min per IP by default).
 * Uses Upstash Redis sorted sets when configured, falling back safely
 * to an in-memory sliding window when Redis is unavailable.
 */
export async function checkSlidingWindowRateLimit(
  identifier: string,
  options?: {
    limit?: number;
    windowSec?: number;
    redis?: RedisCommandClient;
    nowMs?: number;
  },
): Promise<RateLimitResult> {
  const limit = options?.limit ?? DEFAULT_RATE_LIMIT_REQUESTS;
  const windowSec = options?.windowSec ?? DEFAULT_RATE_LIMIT_WINDOW_SEC;
  const nowMs = options?.nowMs ?? Date.now();
  const key = `gridwatch:ratelimit:v1:${identifier}`;
  const redis = options?.redis ?? createUpstashClient();

  if (!redis.configured) {
    return checkMemorySlidingWindow(key, limit, windowSec, nowMs);
  }

  const windowMs = windowSec * 1000;
  const cutoff = nowMs - windowMs;
  const resetEpochSec = Math.ceil((nowMs + windowMs) / 1000);
  const member = `${nowMs}:${Math.random().toString(36).slice(2, 10)}`;

  try {
    await redis.command(["ZREMRANGEBYSCORE", key, 0, cutoff]);
    const currentCount = Number(await redis.command<number>(["ZCARD", key]));

    if (currentCount >= limit) {
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetEpochSec,
        retryAfterSec: windowSec,
      };
    }

    await redis.command(["ZADD", key, nowMs, member]);
    await redis.command(["EXPIRE", key, windowSec + 5]);

    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - (currentCount + 1)),
      resetEpochSec,
      retryAfterSec: 0,
    };
  } catch {
    return checkMemorySlidingWindow(key, limit, windowSec, nowMs);
  }
}

export function resetMemoryRateLimits(): void {
  memoryBuckets.clear();
}
