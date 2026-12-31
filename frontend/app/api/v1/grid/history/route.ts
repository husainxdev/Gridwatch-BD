import { NextResponse } from "next/server";
import { getGridHistory } from "../../../../../src/lib/cache/ingest";
import {
  NO_STORE_HEADERS,
  PUBLIC_GRID_CACHE_HEADERS,
} from "../../../../../src/lib/cache/pgcb-store";
import {
  buildRateLimitHeaders,
  checkSlidingWindowRateLimit,
  extractClientIp,
} from "../../../../../src/lib/security/rate-limit";
import {
  parseGridHistoryQuery,
  sanitizeApiError,
} from "../../../../../src/lib/security/query-validation";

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

  const { searchParams } = new URL(request.url);
  const validated = parseGridHistoryQuery(searchParams);
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error },
      { status: 400, headers: { ...NO_STORE_HEADERS, ...rlHeaders } },
    );
  }

  try {
    const payload = await getGridHistory(validated.data.hours);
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
        "Unable to load grid history at this time.",
      ),
      { status: 500, headers: { ...NO_STORE_HEADERS, ...rlHeaders } },
    );
  }
}
