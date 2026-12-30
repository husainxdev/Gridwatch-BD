import { useMemo, useSyncExternalStore } from "react";
import { api, ApiError, OFFLINE_CACHE_EVENT, type FetchPhase } from "./client";

const configured = Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS || 30000);
export const pollInterval = Number.isFinite(configured)
  ? Math.max(5000, Math.min(configured, 300000))
  : 30000;
type Snapshot<T> = {
  phase: FetchPhase;
  status: number | null;
  data: T | null;
  error: string;
  loading: boolean;
  retrievedAt: string | null;
  offlineCached: boolean;
};
const entries = new Map<string, Entry<unknown>>();
const empty: Snapshot<never> = {
  phase: "loading",
  status: null,
  data: null,
  error: "",
  loading: false,
  retrievedAt: null,
  offlineCached: false,
};
const initial: Snapshot<never> = { ...empty, phase: "loading", loading: true };
class Entry<T> {
  state: Snapshot<T> = {
    phase: "loading",
    status: null,
    data: null,
    error: "",
    loading: true,
    retrievedAt: null,
    offlineCached: false,
  };
  listeners = new Set<() => void>();
  timer: ReturnType<typeof setTimeout> | undefined;
  controller: AbortController | undefined;
  failures = 0;
  running: Promise<void> | null = null;
  constructor(readonly path: string) {}
  emit(next: Snapshot<T>) {
    this.state = next;
    this.listeners.forEach((fn) => fn());
  }
  refresh = () => {
    if (this.running) return this.running;
    clearTimeout(this.timer);
    if (
      !navigator.onLine &&
      (this.state.data || !navigator.serviceWorker?.controller)
    ) {
      this.emit({
        ...this.state,
        phase: "error_offline",
        loading: false,
        error:
          "ইন্টারনেট সংযোগ নেই; আগের তথ্য থাকলে পুরোনো হিসেবে দেখানো হচ্ছে।",
      });
      return Promise.resolve();
    }
    const c = new AbortController();
    this.controller = c;
    this.emit({ ...this.state, phase: "loading", loading: !this.state.data });
    let servedOffline = false;
    let offlineSavedAt: string | null = null;
    const onOfflineCache = (event: Event) => {
      const detail = (
        event as CustomEvent<{ path?: string; cachedAt?: string | null }>
      ).detail;
      if (detail?.path === this.path) {
        servedOffline = true;
        offlineSavedAt = detail.cachedAt ?? null;
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener(OFFLINE_CACHE_EVENT, onOfflineCache);
    }
    this.running = api<T>(this.path, {
      signal: c.signal,
      onPhaseChange: (phase) => {
        if (c.signal.aborted) return;
        if (phase === "loading" || phase === "waking_backend") {
          this.emit({
            ...this.state,
            phase,
            loading: !this.state.data,
          });
        }
      },
    })
      .then((data) => {
        if (!c.signal.aborted) {
          this.failures = 0;
          this.emit({
            phase: "success",
            data,
            status: null,
            error: "",
            loading: false,
            retrievedAt: servedOffline
              ? offlineSavedAt
              : new Date().toISOString(),
            offlineCached: servedOffline,
          });
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) {
          this.failures++;
          const kind =
            e instanceof ApiError
              ? e.kind
              : !navigator.onLine
                ? "error_offline"
                : "error_server";
          this.emit({
            ...this.state,
            phase: kind,
            loading: false,
            error: (e as Error).message,
            status: e instanceof ApiError ? e.status : null,
          });
        }
      })
      .finally(() => {
        if (typeof window !== "undefined") {
          window.removeEventListener(OFFLINE_CACHE_EVENT, onOfflineCache);
        }
        if (this.controller !== c) return;
        this.running = null;
        if (
          this.listeners.size &&
          !c.signal.aborted &&
          !document.hidden &&
          navigator.onLine
        )
          this.timer = setTimeout(
            this.refresh,
            Math.min(pollInterval * 2 ** this.failures, 300000),
          );
      });
    return this.running;
  };
  activity = () => {
    clearTimeout(this.timer);
    if (document.hidden || !navigator.onLine) {
      this.controller?.abort();
      this.running = null;
      if (!navigator.onLine)
        this.emit({
          ...this.state,
          phase: "error_offline",
          loading: false,
          error: "ইন্টারনেট সংযোগ নেই; তথ্য হালনাগাদ হয়নি।",
        });
    } else void this.refresh();
  };
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      document.addEventListener("visibilitychange", this.activity);
      window.addEventListener("online", this.activity);
      window.addEventListener("offline", this.activity);
      if (!document.hidden) void this.refresh();
    }
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) {
        this.stop();
      }
    };
  };
  stop() {
    clearTimeout(this.timer);
    this.controller?.abort();
    this.running = null;
    document.removeEventListener("visibilitychange", this.activity);
    window.removeEventListener("online", this.activity);
    window.removeEventListener("offline", this.activity);
  }
}
if (typeof window !== "undefined")
  window.addEventListener("gridwatch-session-ended", () => {
    entries.forEach((e, key) => {
      // Published, privacy-filtered evidence belongs to no account. A failed
      // anonymous startup refresh must not erase an otherwise healthy public board.
      if (key.startsWith("public:")) return;
      e.stop();
      e.emit({ ...empty });
      entries.delete(key);
    });
  });
export function usePolling<T>(path: string | null, userId: string) {
  const entry = useMemo(() => {
    if (!path || typeof window === "undefined") return null;
    const key = `${userId}:${path}`;
    const existing = entries.get(key);
    if (existing?.state.status === 404 && !existing.listeners.size) {
      existing.stop();
      entries.delete(key);
    }
    if (!entries.has(key)) {
      if (entries.size >= 32) {
        for (const [oldKey, old] of entries) {
          if (!old.listeners.size) {
            old.stop();
            entries.delete(oldKey);
            break;
          }
        }
      }
      entries.set(key, new Entry(path));
    }
    return entries.get(key)! as Entry<T>;
  }, [path, userId]);
  const snapshot = useSyncExternalStore(
    entry?.subscribe || (() => () => {}),
    () => entry?.state || empty,
    () => (path ? initial : empty),
  );
  return {
    ...snapshot,
    refresh: entry?.refresh || (() => Promise.resolve()),
    stale:
      !!snapshot.error ||
      snapshot.offlineCached ||
      (!!snapshot.retrievedAt &&
        Date.now() - Date.parse(snapshot.retrievedAt) > pollInterval * 2),
  };
}

// Manual shell refresh shares each mounted query's in-flight request.
export async function refreshVisible() {
  await Promise.all(
    Array.from(entries.values(), (entry) =>
      entry.listeners.size ? entry.refresh() : undefined,
    ),
  );
}
