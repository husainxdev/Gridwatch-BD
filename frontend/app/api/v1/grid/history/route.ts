import { NextResponse } from "next/server";
import { getGridHistory } from "../../../../../src/lib/cache/ingest";
import {
  HISTORY_WINDOW_HOURS,
  NO_STORE_HEADERS,
  PUBLIC_GRID_CACHE_HEADERS,
} from "../../../../../src/lib/cache/pgcb-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawHours = searchParams.get("hours");
  const parsed = rawHours
    ? Number.parseInt(rawHours, 10)
    : HISTORY_WINDOW_HOURS;
  const hours = Number.isFinite(parsed) ? parsed : HISTORY_WINDOW_HOURS;

  const payload = await getGridHistory(hours);
  const headers =
    payload.status === "unavailable"
      ? NO_STORE_HEADERS
      : PUBLIC_GRID_CACHE_HEADERS;
  return NextResponse.json(payload, { status: 200, headers });
}
