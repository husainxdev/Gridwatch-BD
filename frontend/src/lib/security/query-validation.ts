import { z } from "zod";
import { HISTORY_WINDOW_HOURS } from "../cache/pgcb-store.ts";

export const GridHistoryQuerySchema = z.object({
  hours: z.coerce
    .number()
    .int()
    .min(1)
    .max(HISTORY_WINDOW_HOURS)
    .default(HISTORY_WINDOW_HOURS),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date format")
    .optional(),
  range: z.enum(["24h", "48h", "yesterday", "7d", "peak"]).optional(),
  q: z.string().trim().max(80).optional(),
  distributor: z
    .enum(["BPDB", "BREB", "DPDC", "DESCO", "WZPDCL", "NESCO"])
    .optional(),
});

export type GridHistoryQuery = z.infer<typeof GridHistoryQuerySchema>;

export function parseGridHistoryQuery(
  searchParams: URLSearchParams,
):
  | { ok: true; data: GridHistoryQuery }
  | { ok: false; error: { code: "INVALID_QUERY"; message: string } } {
  const raw: Record<string, string | undefined> = {
    hours: searchParams.get("hours") ?? undefined,
    date: searchParams.get("date") ?? undefined,
    range: searchParams.get("range") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    distributor: searchParams.get("distributor") ?? undefined,
  };
  const parsed = GridHistoryQuerySchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: {
        code: "INVALID_QUERY",
        message: firstIssue
          ? `${firstIssue.path.join(".") || "query"}: ${firstIssue.message}`
          : "Invalid query parameters",
      },
    };
  }
  return { ok: true, data: parsed.data };
}

export function sanitizeApiError(
  code: string,
  publicMessage: string,
): { error: { code: string; message: string } } {
  return {
    error: {
      code,
      message: publicMessage,
    },
  };
}
