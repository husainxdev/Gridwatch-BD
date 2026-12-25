import { documentLocale, translate } from "./locale";
import { displayDigits, apiErrorLabel } from "./bangla";

export type User = {
  id: string;
  email: string;
  display_name: string;
  role: "admin" | "user";
};
export type {
  Location,
  Notice,
  Page,
  Report,
  Schedule,
} from "./evidence-types";
export type Event = {
  version: number;
  id: string;
  location_id: string;
  started_at: string;
  restored_at: string | null;
  actual_started_at?: string;
  actual_restored_at?: string | null;
  scheduled_start_at?: null;
  scheduled_end_at?: null;
  start_evidence: string;
  restoration_evidence: string | null;
  verified_at: string;
};
const base = "";
let accessToken: string | null = null;
type Credentials = { access_token: string; user: User };
let credentials: Credentials | null = null;
let credentialsCsrf = "";
let refreshing: Promise<Credentials> | null = null;
const sessionChannel =
  typeof window === "undefined" || typeof BroadcastChannel === "undefined"
    ? null
    : new BroadcastChannel("gridwatch-session");
export function withSessionLock<T>(run: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? navigator.locks.request("gridwatch-session-cookie", run)
    : run();
}
export function acceptSession(result: Credentials, broadcast = true) {
  if (credentials && credentials.user.id !== result.user.id)
    setAccessToken(null);
  credentials = result;
  credentialsCsrf = csrf();
  accessToken = result.access_token;
  window.dispatchEvent(
    new CustomEvent("gridwatch-session-updated", { detail: result.user }),
  );
  if (broadcast)
    sessionChannel?.postMessage({
      type: "session",
      value: result,
      csrf: credentialsCsrf,
    });
}
export function announceSignOut() {
  setAccessToken(null);
  sessionChannel?.postMessage({ type: "logout" });
}
function freshAccess(value: Credentials): boolean {
  try {
    const part = value.access_token
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const exp = JSON.parse(atob(part)).exp;
    return typeof exp === "number" && exp * 1000 > Date.now() + 5000;
  } catch {
    return false;
  }
}
sessionChannel?.addEventListener("message", (event) => {
  if (
    event.data?.type === "session" &&
    event.data.csrf === csrf() &&
    freshAccess(event.data.value) &&
    typeof event.data.value?.access_token === "string" &&
    typeof event.data.value?.user?.id === "string"
  )
    acceptSession(event.data.value, false);
  if (event.data?.type === "logout") setAccessToken(null);
  if (
    event.data?.type === "request" &&
    credentials &&
    freshAccess(credentials) &&
    credentials.access_token !== event.data.previous &&
    credentialsCsrf === event.data.csrf
  ) {
    sessionChannel.postMessage({
      type: "reply",
      id: event.data.id,
      value: credentials,
    });
  }
});
export function randomUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

async function peerSession(
  previous: string | null,
): Promise<Credentials | null> {
  if (!sessionChannel) return null;
  return new Promise((resolve) => {
    const id = randomUuid();
    const finish = (value: Credentials | null) => {
      clearTimeout(timer);
      sessionChannel.removeEventListener("message", receive);
      resolve(value);
    };
    const receive = (e: MessageEvent) => {
      if (
        e.data?.type === "reply" &&
        e.data.id === id &&
        e.data.value?.access_token &&
        e.data.value.access_token !== previous
      )
        finish(e.data.value);
    };
    const timer = setTimeout(() => finish(null), 150);
    sessionChannel.addEventListener("message", receive);
    sessionChannel.postMessage({ type: "request", id, previous, csrf: csrf() });
  });
}
export function renewToken() {
  if (!refreshing) {
    const previous = accessToken;
    refreshing = withSessionLock(async () => {
      // The lock also covers login/logout. A waiting tab consumes a peer's
      // rotated access token in memory rather than replaying the old cookie.
      if (credentials && accessToken !== previous && freshAccess(credentials))
        return credentials;
      const peer = await peerSession(previous);
      if (peer && freshAccess(peer)) {
        // A peer token is only a transport optimization. Validate the active
        // account server-side before completing startup or restoring a view.
        accessToken = peer.access_token;
        try {
          const user = await api<User>("/api/auth/me", {}, false);
          const checked = { access_token: peer.access_token, user };
          acceptSession(checked, false);
          return checked;
        } catch (e) {
          if (!(e instanceof ApiError) || ![401, 403].includes(e.status))
            throw e;
        }
      }
      const result = await api<Credentials>(
        "/api/auth/refresh",
        { method: "POST" },
        false,
      );
      acceptSession(result);
      return result;
    })
      .catch((error) => {
        setAccessToken(null);
        throw error;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}
export function setAccessToken(value: string | null) {
  accessToken = value;
  if (value === null) {
    credentials = null;
    credentialsCsrf = "";
    window.dispatchEvent(new Event("gridwatch-session-ended"));
  }
}
export function csrf() {
  return (
    document.cookie
      .split("; ")
      .find((v) => v.startsWith("gridwatch_csrf="))
      ?.split("=")[1] || ""
  );
}
export const OFFLINE_CACHE_EVENT = "gridwatch-offline-cache";

export type FetchPhase =
  | "loading"
  | "waking_backend"
  | "error_timeout"
  | "error_offline"
  | "error_server"
  | "success";

export type FetchErrorKind = "error_timeout" | "error_offline" | "error_server";

export const WAKING_BACKEND_THRESHOLD_MS = 4000;
export const DEFAULT_GET_TIMEOUT_MS = 45000;
export const DEFAULT_MUTATION_TIMEOUT_MS = 20000;
export const MAX_GET_RETRIES = 2;
const DEFAULT_GET_RETRY_BACKOFF_MS = [350, 800] as const;
const RETRYABLE_GET_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

export type ApiOptions = RequestInit & {
  onPhaseChange?: (phase: FetchPhase) => void;
  wakingThresholdMs?: number;
  timeoutMs?: number;
  maxRetries?: number;
  retryBackoffMs?: readonly number[];
};

export class ApiError extends Error {
  public readonly kind: FetchErrorKind;
  constructor(
    message: string,
    public status: number,
    kind?: FetchErrorKind,
  ) {
    super(message);
    this.kind =
      kind ??
      (status === 0
        ? "error_offline"
        : status === 408 || status === 504
          ? "error_timeout"
          : "error_server");
  }
}

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function waitForBackoff(
  ms: number,
  signal?: AbortSignal | null,
): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function api<T>(
  path: string,
  options: ApiOptions = {},
  retry = true,
): Promise<T> {
  const {
    onPhaseChange,
    wakingThresholdMs = WAKING_BACKEND_THRESHOLD_MS,
    timeoutMs,
    maxRetries,
    retryBackoffMs = DEFAULT_GET_RETRY_BACKOFF_MS,
    ...fetchInit
  } = options;

  const method = (fetchInit.method || "GET").toUpperCase();
  const isIdempotentGet = method === "GET";
  // NEVER auto-retry POST report submissions or other state-mutating requests.
  const allowedRetries = isIdempotentGet
    ? Math.min(Math.max(0, maxRetries ?? MAX_GET_RETRIES), MAX_GET_RETRIES)
    : 0;
  const perAttemptTimeoutMs =
    timeoutMs ??
    (isIdempotentGet ? DEFAULT_GET_TIMEOUT_MS : DEFAULT_MUTATION_TIMEOUT_MS);

  const callerSignal = fetchInit.signal;
  let settled = false;
  onPhaseChange?.("loading");
  const wakingTimer = setTimeout(() => {
    if (!settled && !callerSignal?.aborted) {
      onPhaseChange?.("waking_backend");
    }
  }, wakingThresholdMs);

  const finishWithError = (err: ApiError): never => {
    settled = true;
    clearTimeout(wakingTimer);
    onPhaseChange?.(err.kind);
    throw err;
  };

  try {
    for (let attempt = 0; attempt <= allowedRetries; attempt++) {
      const attemptedAccessToken = accessToken;
      const attemptedUserId = credentials?.user.id;
      const headers = new Headers(fetchInit.headers);
      if (fetchInit.body) headers.set("Content-Type", "application/json");
      if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
      if (["POST", "PUT", "DELETE", "PATCH"].includes(method))
        headers.set("X-CSRF-Token", csrf());

      const timeoutController = new AbortController();
      let timedOut = false;
      const onCallerAbort = () => timeoutController.abort();
      if (callerSignal) {
        if (callerSignal.aborted) timeoutController.abort();
        else
          callerSignal.addEventListener("abort", onCallerAbort, { once: true });
      }
      const timeoutId = setTimeout(() => {
        timedOut = true;
        timeoutController.abort();
      }, perAttemptTimeoutMs);

      let response: Response;
      try {
        response = await fetch(base + path, {
          ...fetchInit,
          method,
          signal: timeoutController.signal,
          headers,
          credentials: "same-origin",
        });
      } catch (error) {
        clearTimeout(timeoutId);
        callerSignal?.removeEventListener("abort", onCallerAbort);

        if (callerSignal?.aborted) {
          settled = true;
          clearTimeout(wakingTimer);
          throw error;
        }

        if (isBrowserOffline()) {
          return finishWithError(
            new ApiError(
              translate(
                documentLocale(),
                "ইন্টারনেট সংযোগ নেই। সংযোগ এলে আবার চেষ্টা করুন।",
              ),
              0,
              "error_offline",
            ),
          );
        }

        if (attempt < allowedRetries) {
          const delay =
            retryBackoffMs[Math.min(attempt, retryBackoffMs.length - 1)] ?? 400;
          await waitForBackoff(delay, callerSignal);
          continue;
        }

        if (timedOut) {
          return finishWithError(
            new ApiError(apiErrorLabel(504, ""), 504, "error_timeout"),
          );
        }

        return finishWithError(
          new ApiError(apiErrorLabel(502, ""), 502, "error_server"),
        );
      } finally {
        clearTimeout(timeoutId);
        callerSignal?.removeEventListener("abort", onCallerAbort);
      }

      if (
        response.status === 401 &&
        retry &&
        accessToken &&
        path != "/api/auth/refresh"
      ) {
        if (attemptedUserId && credentials?.user.id !== attemptedUserId) {
          return finishWithError(
            new ApiError(
              "অ্যাকাউন্ট বদলেছে। বর্তমান অ্যাকাউন্ট থেকে আবার জমা দিন।",
              409,
              "error_server",
            ),
          );
        }
        try {
          // Another request may have already refreshed while this 401 was in flight.
          if (attemptedAccessToken === accessToken) await renewToken();
          if (attemptedUserId && credentials?.user.id !== attemptedUserId) {
            return finishWithError(
              new ApiError(
                "অ্যাকাউন্ট বদলেছে। বর্তমান অ্যাকাউন্ট থেকে আবার জমা দিন।",
                409,
                "error_server",
              ),
            );
          }
          settled = true;
          clearTimeout(wakingTimer);
          return await api<T>(path, options, false);
        } catch (e) {
          if (e instanceof ApiError && e.status === 409) {
            return finishWithError(e);
          }
          setAccessToken(null);
        }
      }

      if (!response.ok) {
        if (
          attempt < allowedRetries &&
          RETRYABLE_GET_STATUSES.has(response.status) &&
          !callerSignal?.aborted
        ) {
          const delay =
            retryBackoffMs[Math.min(attempt, retryBackoffMs.length - 1)] ?? 400;
          await waitForBackoff(delay, callerSignal);
          continue;
        }

        let detail = "অনুরোধটি সম্পন্ন করা যায়নি।";
        try {
          const data = await response.json();
          detail = Array.isArray(data.fields)
            ? data.fields
                .map(
                  (f: { field: string; message: string }) =>
                    `${f.field.replace(/^body\./, "")}: ${f.message}`,
                )
                .join("; ")
            : typeof data.detail === "string"
              ? data.detail
              : detail;
        } catch {}

        const kind: FetchErrorKind =
          response.status === 408 || response.status === 504
            ? "error_timeout"
            : "error_server";
        return finishWithError(
          new ApiError(
            apiErrorLabel(response.status, detail),
            response.status,
            kind,
          ),
        );
      }

      if (
        typeof window !== "undefined" &&
        response.headers.get("X-GridWatch-Offline-Cache") === "1"
      ) {
        window.dispatchEvent(
          new CustomEvent(OFFLINE_CACHE_EVENT, {
            detail: {
              path,
              cachedAt: response.headers.get("X-GridWatch-Cached-At"),
            },
          }),
        );
      }

      settled = true;
      clearTimeout(wakingTimer);
      onPhaseChange?.("success");
      return response.status === 204 ? (undefined as T) : await response.json();
    }

    return finishWithError(
      new ApiError(apiErrorLabel(504, ""), 504, "error_timeout"),
    );
  } finally {
    settled = true;
    clearTimeout(wakingTimer);
  }
}
export function shortTime(value: string | null) {
  if (!value) return translate(documentLocale(), "প্রকাশের সময় অজানা");
  const timestamp = new Date(value);
  return Number.isFinite(timestamp.valueOf())
    ? displayDigits(localInputTime(timestamp).replace("T", " "))
    : translate(documentLocale(), "সময় অজানা");
}
export function localInputTime(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
export function bdToIso(value: string) {
  return new Date(value + ":00+06:00").toISOString();
}
