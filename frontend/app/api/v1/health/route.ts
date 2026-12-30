import { NextResponse } from "next/server";
import { getGridHealth } from "../../../../src/lib/cache/ingest";
import { NO_STORE_HEADERS } from "../../../../src/lib/cache/pgcb-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const health = await getGridHealth();
  return NextResponse.json(health, { status: 200, headers: NO_STORE_HEADERS });
}
