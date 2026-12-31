import { NextResponse } from "next/server";
import { getGridLatest } from "../../../../../src/lib/cache/ingest";
import {
  NO_STORE_HEADERS,
  PUBLIC_GRID_CACHE_HEADERS,
} from "../../../../../src/lib/cache/pgcb-store";
import {
  buildRateLimitHeaders,
  checkSlidingWindowRateLimit,
  extractClientIp,
} from "../../../../../src/lib/security/rate-limit";
import { sanitizeApiError } from "../../../../../src/lib/security/query-validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const ip = extractClientIp(request);
  const rl = await checkSlidingWindowRateLimit(ip);
  const rlHeaders = buildRateLimitHeaders(rl);

  if (!rl.allowed) {
    return NextResponse.json(
      sanitizeApiError(
        "RATE_LIMITED",
        "Too many requests. Please retry after the indicated window.",
      ),
      { status: 429, headers: { ...NO_STORE_HEADERS, ...rlHeaders } },
    );
  }

  try {
    const payload = await getGridLatest();
    const cacheHeaders =
      payload.status === "unavailable"
        ? NO_STORE_HEADERS
        : PUBLIC_GRID_CACHE_HEADERS;
    return NextResponse.json(payload, {
      status: 200,
      headers: { ...cacheHeaders, ...rlHeaders },
    });
  } catch {
    return NextResponse.json(
      sanitizeApiError(
        "INTERNAL_ERROR",
        "Unable to load grid telemetry at this time.",
      ),
      { status: 500, headers: { ...NO_STORE_HEADERS, ...rlHeaders } },
    );
  }
}
