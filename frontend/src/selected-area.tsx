"use client";

import { guestPlaceKey } from "./area-route-state";
import { useTranslations } from "./language";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getNumeralStyle, subscribeNumerals } from "./bangla";
import { api, ApiError, type Location } from "./client";
import { usePathname } from "next/navigation";
import { useSearchParams } from "./navigation";
import { useSession } from "./session";
import { pinnedAreas } from "./verdict/pins";
import { AreaDrawer } from "./components/AreaDrawer";

type Preference = {
  area: Location | null;
  unavailable: "selected" | "default" | null;
};
type AreaState = {
  area: Location | null;
  loading: boolean;
  message: string;
  restoreFailed: boolean;
  refresh: () => void;
  choose: (id: string) => Promise<void>;
  open: (control: HTMLElement, query?: string) => void;
};
const empty: Preference = { area: null, unavailable: null };
const Context = createContext<AreaState | null>(null);
const guestKey = "gridwatch-selected-area";
const accountPath = "/api/me/selected-area";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const selectedRoutes = new Set([
  "/",
  "/dashboard",
  "/activities",
  "/notices",
  "/history",
  "/tools",
  "/services",
]);

function guestArea() {
  try {
    return window.localStorage.getItem(guestKey) || "";
  } catch {
    return "";
  }
}

async function verifiedArea(id: string, signal?: AbortSignal) {
  if (!uuid.test(id)) throw new ApiError("এলাকাটি পাওয়া যায়নি।", 404);
  const area = await api<Location>(`/api/locations/${id}`, { signal });
  if (area.verification_status !== "verified")
    throw new ApiError("এলাকাটি এখন যাচাইকৃত নয়। অন্য এলাকা বাছুন।", 422);
  return area;
}

export function SelectedAreaProvider({ children }: { children: ReactNode }) {
  const { user, checking } = useSession();
  return (
    <AreaStore account={user?.id} checking={checking}>
      {children}
    </AreaStore>
  );
}

function AreaStore({
  account,
  checking,
  children,
}: {
  account?: string;
  checking: boolean;
  children: ReactNode;
}) {
  const t = useTranslations();
  useSyncExternalStore(subscribeNumerals, getNumeralStyle, () => "bangla");
  const translate = useRef(t);
  useEffect(() => {
    translate.current = t;
  }, [t]);
  const path = usePathname();
  const scope = checking ? "checking" : (account ?? "guest");
  const [owner, setOwner] = useState(scope);
  const scoped = owner === scope;
  const [params, setParams] = useSearchParams();
  const requested = selectedRoutes.has(path)
    ? params.get("location_id") || ""
    : "";
  const deepLink = requested ? `${path}:${requested}` : "";
  const [preference, setPreference] = useState<Preference>(empty);
  const [restored, setRestored] = useState(false);
  const [message, setMessage] = useState("");
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [handled, setHandled] = useState("");
  const [resolvedLink, resolveLink] = useState("");
  const [revision, setRevision] = useState(0);
  const [trigger, setTrigger] = useState<{
    control: HTMLElement;
    query?: string;
    path: string;
    pending: boolean;
  }>();
  const channel = useRef<BroadcastChannel | null>(null);
  const active = useRef(true);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const initialVisit = useRef(true);
  const stateVersion = useRef(0);
  const sessionEpoch = useRef(0);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const guestLink =
    !requested &&
    params.has("neighborhood") &&
    (path === "/services" || path === "/notices");
  const areaId = scoped ? preference.area?.id || "" : "";

  useEffect(() => {
    const version = stateVersion;
    active.current = true;
    return () => {
      active.current = false;
      version.current++;
    };
  }, []);

  useEffect(() => {
    // Reset only account-owned state when the session changes.
    sessionEpoch.current++;
    stateVersion.current++;
    writes.current = Promise.resolve();
    setOwner(scope);
    setPreference(empty);
    setRestored(false);
    setHandled("");
    resolveLink("");
    setMessage("");
    setRestoreFailed(false);
    setTrigger((current) =>
      current?.pending ? { ...current, pending: checking } : undefined,
    );
  }, [scope, checking]);

  const refresh = useCallback(
    () => setRevision((previous) => previous + 1),
    [],
  );

  useEffect(() => {
    if (checking) return;
    const controller = new AbortController();
    const previousVersion = stateVersion.current;
    async function restore() {
      try {
        let result = empty;
        const url = new URL(window.location.href);
        const firstPin =
          initialVisit.current &&
          url.pathname === "/" &&
          !url.searchParams.has("location_id")
            ? pinnedAreas(account)[0]
            : undefined;
        if (account) {
          result = await api<Preference>(accountPath, {
            signal: controller.signal,
          });
        } else {
          const id = guestArea();
          if (id)
            result = {
              area: await verifiedArea(id, controller.signal),
              unavailable: null,
            };
        }
        // A pin is a local opening preference. Do not write to the user's account.
        if (firstPin && firstPin !== result.area?.id) {
          try {
            const pinned = await verifiedArea(firstPin, controller.signal);
            if (window.location.href === url.href)
              result = { area: pinned, unavailable: null };
          } catch {
            /* Keep the restored preference when the pin is unavailable. */
          }
        }
        if (
          !controller.signal.aborted &&
          previousVersion === stateVersion.current
        ) {
          initialVisit.current = false;
          setPreference(result);
          setMessage("");
          setRestoreFailed(false);
        }
      } catch (error) {
        if (
          !controller.signal.aborted &&
          previousVersion === stateVersion.current
        ) {
          if (
            !account &&
            error instanceof ApiError &&
            [404, 422].includes(error.status)
          )
            setPreference({ area: null, unavailable: "selected" });
          else {
            setRestoreFailed(true);
            setMessage(
              translate.current(
                "নির্বাচিত এলাকার তথ্য লোড হয়নি। আবার চেষ্টা করুন।",
              ),
            );
          }
        }
      } finally {
        if (!controller.signal.aborted) setRestored(true);
      }
    }
    void restore();
    return () => controller.abort();
  }, [account, checking, revision]);

  useEffect(() => {
    if (checking) return;
    if (!account) {
      const sync = (event: StorageEvent) => {
        if (event.key === guestKey) refresh();
      };
      window.addEventListener("storage", sync);
      return () => window.removeEventListener("storage", sync);
    }
    if (typeof BroadcastChannel === "undefined") return;
    const connection = new BroadcastChannel("gridwatch-area");
    channel.current = connection;
    const sync = (event: MessageEvent) => {
      if (event.data === account) refresh();
    };
    connection.addEventListener("message", sync);
    return () => {
      channel.current = null;
      connection.close();
    };
  }, [account, checking, refresh]);

  const save = useCallback(
    (id: string) => {
      // Serialize commits so a slower request cannot overwrite a later confirmed area.
      const epoch = sessionEpoch.current;
      const current = () =>
        active.current &&
        currentScope.current === scope &&
        epoch === sessionEpoch.current;
      const request = writes.current.then(async () => {
        if (!current()) return;
        if (!uuid.test(id))
          throw new ApiError(t("এলাকাটি পাওয়া যায়নি।"), 404);
        const next = account
          ? await api<Preference>(accountPath, {
              method: "PUT",
              body: JSON.stringify({ location_id: id }),
            })
          : { area: await verifiedArea(id), unavailable: null };
        if (!current()) return;
        if (next.area)
          try {
            localStorage.removeItem(guestPlaceKey);
          } catch {}
        if (!account) {
          try {
            window.localStorage.setItem(guestKey, id);
          } catch {
            /* Session still works. */
          }
        }
        stateVersion.current++;
        setPreference(next);
        setMessage("");
        setRestoreFailed(false);
        if (account) channel.current?.postMessage(account);
      });
      writes.current = request.catch(() => {});
      return request;
    },
    [account, scope, t],
  );

  useEffect(() => {
    // The browser updates its URL synchronously, before Next publishes search params.
    // A render with the previous query must never restore the previous area.
    if (
      window.location.pathname !== path ||
      (selectedRoutes.has(path) &&
        (new URLSearchParams(window.location.search).get("location_id") ||
          "") !== requested)
    )
      return;
    // A protected route can still be mounted while an expired session redirects.
    // Its account-specific URL must never become the next guest's preference.
    if (!account && ["/dashboard", "/history", "/activities"].includes(path))
      return;
    if (!deepLink) {
      if (handled) setHandled("");
      if (resolvedLink) resolveLink("");
      return;
    }
    if (!scoped || !restored || handled === deepLink) return;
    setHandled(deepLink);
    if (requested === areaId) {
      resolveLink(deepLink);
      return;
    }
    const epoch = sessionEpoch.current;
    void save(requested)
      .catch((error) => {
        if (
          active.current &&
          currentScope.current === scope &&
          epoch === sessionEpoch.current
        )
          setMessage(
            error instanceof ApiError
              ? error.message
              : t("লিংকের এলাকা খোলা যায়নি।"),
          );
      })
      .finally(() => {
        if (
          active.current &&
          currentScope.current === scope &&
          epoch === sessionEpoch.current
        )
          resolveLink(deepLink);
      });
  }, [
    path,
    deepLink,
    handled,
    resolvedLink,
    restored,
    account,
    requested,
    areaId,
    scope,
    scoped,
    t,
    save,
  ]);

  async function choose(id: string) {
    const previousPath = window.location.pathname;
    const epoch = sessionEpoch.current;
    await save(id);
    if (
      active.current &&
      currentScope.current === scope &&
      epoch === sessionEpoch.current &&
      window.location.pathname === previousPath &&
      selectedRoutes.has(previousPath)
    ) {
      // Restored selections can have a bare URL. Save that selection in the
      // current entry before pushing the next one, so Back can restore it.
      const previous = new URLSearchParams(window.location.search);
      if (
        areaId &&
        areaId !== id &&
        !previous.get("location_id") &&
        !previous.has("neighborhood")
      ) {
        previous.set("location_id", areaId);
        setParams(previous, { replace: true });
      }
      setHandled(`${previousPath}:${id}`);
      resolveLink(`${previousPath}:${id}`);
      setParams((old) => {
        old.set("location_id", id);
        old.delete("neighborhood");
        old.delete("page");
        return old;
      });
    }
  }

  function close() {
    setTrigger(undefined);
    if (trigger?.control.isConnected) trigger.control.focus();
  }

  return (
    <Context.Provider
      value={{
        area: scoped && !guestLink ? preference.area : null,
        loading:
          checking ||
          !scoped ||
          !restored ||
          Boolean(deepLink && deepLink !== resolvedLink),
        message: !scoped
          ? ""
          : message ||
            (preference.unavailable === "default"
              ? t(
                  "আপনার ডিফল্ট এলাকাটি এখন উপলব্ধ নয়। নিজে একটি যাচাইকৃত এলাকা বাছুন।",
                )
              : preference.unavailable === "selected"
                ? t("নির্বাচিত এলাকাটি এখন উপলব্ধ নয়। অন্য এলাকা বাছুন।")
                : ""),
        refresh,
        restoreFailed: scoped && restoreFailed,
        choose,
        open: (control, query) =>
          setTrigger({ control, path, query, pending: checking }),
      }}
    >
      {children}
      {!checking && scoped && trigger?.path === path && (
        <AreaDrawer
          area={preference.area}
          account={account}
          initialQuery={trigger.query}
          onConfirm={choose}
          onClose={close}
        />
      )}
    </Context.Provider>
  );
}

export function useSelectedArea() {
  const state = useContext(Context);
  if (!state) throw new Error("SelectedAreaProvider is required");
  return state;
}
