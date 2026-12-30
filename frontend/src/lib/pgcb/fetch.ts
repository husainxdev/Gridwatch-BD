import { PgcbFetchError } from "./schemas.ts";

export const PGCB_ALLOWED_HOST = "erp.powergrid.gov.bd";
export const PGCB_DEFAULT_TIMEOUT_MS = 8_000;
export const PGCB_DEFAULT_MAX_RETRIES = 2;
export const PGCB_DEFAULT_BASE_BACKOFF_MS = 350;
export const PGCB_MAX_RESPONSE_BYTES = 2_000_000;

export interface PgcbFetchOptions {
  timeoutMs?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertAllowedPgcbUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" || parsed.hostname !== PGCB_ALLOWED_HOST) {
    throw new PgcbFetchError(
      `Refused non-official PGCB URL: ${parsed.origin}`,
      { url: rawUrl, attempts: 0 },
    );
  }
  return parsed;
}

/**
 * Fetches official PGCB HTML with an 8s AbortController timeout, bounded
 * exponential backoff retries (max 2 retries), and strict host/size guards.
 */
export async function fetchPgcbHtml(
  url: string,
  options: PgcbFetchOptions = {},
): Promise<string> {
  assertAllowedPgcbUrl(url);

  const timeoutMs = options.timeoutMs ?? PGCB_DEFAULT_TIMEOUT_MS;
  const maxRetries = Math.max(
    0,
    options.maxRetries ?? PGCB_DEFAULT_MAX_RETRIES,
  );
  const baseBackoffMs = options.baseBackoffMs ?? PGCB_DEFAULT_BASE_BACKOFF_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;

  let lastError: unknown;
  let lastStatus: number | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: "GET",
        cache: "no-store",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
          "User-Agent": "GridWatch-BD/1.0 (+https://gridwatch-bd.vercel.app)",
        },
      });

      if (response.url) {
        assertAllowedPgcbUrl(response.url);
      }

      if (!response.ok) {
        lastStatus = response.status;
        const retryable = RETRYABLE_HTTP_STATUSES.has(response.status);
        if (!retryable || attempt === maxRetries) {
          throw new PgcbFetchError(`PGCB returned HTTP ${response.status}`, {
            url,
            attempts: attempt + 1,
            statusCode: response.status,
          });
        }
        lastError = new Error(`HTTP ${response.status}`);
      } else {
        const text = await response.text();
        if (Buffer.byteLength(text, "utf8") > PGCB_MAX_RESPONSE_BYTES) {
          throw new PgcbFetchError("PGCB HTML response exceeded size limit", {
            url,
            attempts: attempt + 1,
            statusCode: response.status,
          });
        }
        return text;
      }
    } catch (error) {
      if (error instanceof PgcbFetchError) {
        throw error;
      }
      lastError = error;
      if (attempt === maxRetries) {
        const isAbort =
          error instanceof Error &&
          (error.name === "AbortError" ||
            /aborted|timeout/i.test(error.message));
        throw new PgcbFetchError(
          isAbort
            ? `PGCB request timed out after ${timeoutMs}ms`
            : `PGCB request failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            url,
            attempts: attempt + 1,
            statusCode: lastStatus,
            cause: error,
          },
        );
      }
    } finally {
      clearTimeout(timer);
    }

    const backoffMs = baseBackoffMs * 2 ** attempt;
    await sleep(backoffMs);
  }

  throw new PgcbFetchError("PGCB request exhausted retries", {
    url,
    attempts: maxRetries + 1,
    statusCode: lastStatus,
    cause: lastError,
  });
}
