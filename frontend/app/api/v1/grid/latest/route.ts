import { NextResponse } from "next/server";
import { getGridLatest } from "../../../../../src/lib/cache/ingest";
import {
  NO_STORE_HEADERS,
  PUBLIC_GRID_CACHE_HEADERS,
} from "../../../../../src/lib/cache/pgcb-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const payload = await getGridLatest();
  const headers =
    payload.status === "unavailable"
      ? NO_STORE_HEADERS
      : PUBLIC_GRID_CACHE_HEADERS;
  return NextResponse.json(payload, { status: 200, headers });
}
