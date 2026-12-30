import https from "node:https";
import tls from "node:tls";
import { PGCB_INTERMEDIATE_CA_PEM } from "./pgcb-ca.ts";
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
const MAX_REDIRECTS = 3;

const pgcbHttpsAgent = new https.Agent({
  ca: [...tls.rootCertificates, PGCB_INTERMEDIATE_CA_PEM],
  rejectUnauthorized: true,
  keepAlive: false,
});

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
 * Strict-TLS Node HTTPS fetcher that includes PGCB's public Sectigo
 * intermediate CA (omitted by erp.powergrid.gov.bd's server handshake) while
 * keeping full certificate verification (`rejectUnauthorized: true`) enabled.
 */
async function defaultPgcbHttpsFetch(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  let currentUrl = typeof input === "string" ? input : input.toString();
  const signal = init?.signal ?? undefined;
  const headersObj = (init?.headers ?? {}) as Record<string, string>;

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    assertAllowedPgcbUrl(currentUrl);
    const result = await new Promise<{
      status: number;
      location?: string;
      body: string;
    }>((resolve, reject) => {
      if (signal?.aborted) {
        const abortErr = new Error("The operation was aborted");
        abortErr.name = "AbortError";
        reject(abortErr);
        return;
      }

      const req = https.request(
        currentUrl,
        {
          method: "GET",
          agent: pgcbHttpsAgent,
          headers: headersObj,
          signal,
        },
        (res) => {
          const status = res.statusCode ?? 0;
          const location = res.headers.location;
          if (status >= 300 && status < 400 && location) {
            res.resume();
            resolve({ status, location, body: "" });
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;
          res.on("data", (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes > PGCB_MAX_RESPONSE_BYTES) {
              req.destroy(new Error("PGCB HTML response exceeded size limit"));
              return;
            }
            chunks.push(chunk);
          });
          res.on("end", () => {
            resolve({
              status,
              body: Buffer.concat(chunks).toString("utf8"),
            });
          });
          res.on("error", reject);
        },
      );

      req.on("error", reject);
      req.end();
    });

    if (result.status >= 300 && result.status < 400 && result.location) {
      currentUrl = new URL(result.location, currentUrl).href;
      assertAllowedPgcbUrl(currentUrl);
      continue;
    }

    const response = new Response(result.body, {
      status: result.status,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
    Object.defineProperty(response, "url", { value: currentUrl });
    return response;
  }

  throw new PgcbFetchError("Too many PGCB redirects", {
    url: currentUrl,
    attempts: 1,
  });
}

/**
 * Fetches official PGCB HTML with an 8s AbortController timeout, bounded
 * exponential backoff retries (max 2 retries), and strict host/size/TLS guards.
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
  const fetchImpl = options.fetchImpl ?? defaultPgcbHttpsFetch;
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
