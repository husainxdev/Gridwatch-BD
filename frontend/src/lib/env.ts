import { z } from "zod";

if (typeof window !== "undefined") {
  throw new Error(
    "src/lib/env.ts is server-only and must never be imported into client bundles.",
  );
}

const ServerEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  VERCEL: z.string().optional(),
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  GRIDWATCH_API_TARGET: z.string().url().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  KV_REST_API_URL: z.string().url().optional(),
  KV_REST_API_TOKEN: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

function emptyToUndefined(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseServerEnv(
  raw: Record<string, string | undefined> = process.env,
): ServerEnv {
  return ServerEnvSchema.parse({
    NODE_ENV: emptyToUndefined(raw.NODE_ENV),
    VERCEL: emptyToUndefined(raw.VERCEL),
    VERCEL_ENV: emptyToUndefined(raw.VERCEL_ENV),
    GRIDWATCH_API_TARGET: emptyToUndefined(raw.GRIDWATCH_API_TARGET),
    CRON_SECRET: emptyToUndefined(raw.CRON_SECRET),
    UPSTASH_REDIS_REST_URL: emptyToUndefined(raw.UPSTASH_REDIS_REST_URL),
    UPSTASH_REDIS_REST_TOKEN: emptyToUndefined(raw.UPSTASH_REDIS_REST_TOKEN),
    KV_REST_API_URL: emptyToUndefined(raw.KV_REST_API_URL),
    KV_REST_API_TOKEN: emptyToUndefined(raw.KV_REST_API_TOKEN),
  });
}

export function getServerEnv(): ServerEnv {
  return parseServerEnv(process.env);
}
