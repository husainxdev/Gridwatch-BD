import { NextResponse } from "next/server";
import {
  runPgcbIngestion,
  verifyCronAuthorization,
} from "../../../../src/lib/cache/ingest";
import { NO_STORE_HEADERS } from "../../../../src/lib/cache/pgcb-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function handleIngest(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!verifyCronAuthorization(authHeader, process.env.CRON_SECRET)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const outcome = await runPgcbIngestion();
  const status = outcome.status === "failed" ? 502 : 200;
  return NextResponse.json(outcome, { status, headers: NO_STORE_HEADERS });
}

export async function GET(request: Request) {
  return handleIngest(request);
}

export async function POST(request: Request) {
  return handleIngest(request);
}
