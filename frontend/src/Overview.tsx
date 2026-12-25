"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { displayDigits } from "./bangla";
import { api, shortTime } from "./client";
import type { AreaPowerStatus, AreaStatus, NoticePage } from "./evidence-types";
import {
  LuBell,
  LuCheck,
  LuCircleAlert,
  LuCircleHelp,
  LuMapPin,
  LuRefreshCw,
  LuSearch,
  LuZap,
} from "./icons";
import { useTranslations } from "./language";
import { usePolling } from "./polling";
import { useSelectedArea } from "./selected-area";
import { useSession } from "./session";
import { useSylhetWeather } from "./components/SylhetWeather";

type StatusKind = "on" | "off" | "unknown";

type AreaRecord = {
  id: string;
  nameBn: string;
  wardBn: string;
  feederBn: string;
  onVotes: number;
  offVotes: number;
  fluctuateVotes: number;
  updatedBn: string;
  nextHeadlineBn: string | null;
  nextCountdownBn: string | null;
  nextWindowBn: string | null;
  nextProgressPct: number;
  officialNoticeId: string | null;
  officialVerified: boolean;
  hours: Array<"past" | "forecast" | "outage">;
  stormHours: number[];
  rainRiskPct: number[];
};

function currentDhakaHour(): number {
  try {
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dhaka",
      hour: "2-digit",
      hour12: false,
    }).format(new Date());
    const parsed = Number.parseInt(formatted, 10);
    return Number.isFinite(parsed) ? parsed % 24 : 0;
  } catch {
    return (new Date().getUTCHours() + 6) % 24;
  }
}

const RATE_LIMIT_MS = 30 * 60 * 1000; // 30 minutes per person per area
const PIN_STORAGE_KEY = "gw-pinned-area";
const ALERT_STORAGE_KEY = "gw-area-alerts";
const COOLDOWN_STORAGE_KEY = "gw-report-cooldowns";

// Unverified fallback directory entries; zero reports and zero notices always resolve to UNKNOWN (never Power ON or LIVE).
const PLACEHOLDER_AREAS: AreaRecord[] = [
  {
    id: "zindabazar",
    nameBn: "জিন্দাবাজার",
    wardBn: "ওয়ার্ড ১৪",
    feederBn: "বিভাগ-১ · ফিডার-০৪",
    onVotes: 0,
    offVotes: 0,
    fluctuateVotes: 0,
    updatedBn: "যাচাইকৃত তথ্য নেই",
    nextHeadlineBn: null,
    nextCountdownBn: null,
    nextWindowBn: null,
    nextProgressPct: 0,
    officialNoticeId: null,
    officialVerified: false,
    hours: [
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
    ],
    stormHours: [],
    rainRiskPct: [
      10, 10, 12, 15, 15, 18, 20, 22, 25, 28, 32, 38, 44, 52, 72, 68, 54, 40,
      30, 25, 20, 18, 15, 12,
    ],
  },
  {
    id: "amberkhana",
    nameBn: "আম্বরখানা",
    wardBn: "ওয়ার্ড ০১",
    feederBn: "বিভাগ-১ · ফিডার-০২",
    onVotes: 0,
    offVotes: 0,
    fluctuateVotes: 0,
    updatedBn: "যাচাইকৃত তথ্য নেই",
    nextHeadlineBn: null,
    nextCountdownBn: null,
    nextWindowBn: null,
    nextProgressPct: 0,
    officialNoticeId: null,
    officialVerified: false,
    hours: [
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
    ],
    stormHours: [],
    rainRiskPct: [
      12, 12, 14, 15, 18, 20, 22, 24, 28, 32, 36, 40, 48, 58, 70, 64, 48, 36,
      28, 22, 18, 16, 14, 12,
    ],
  },
  {
    id: "uposhohor",
    nameBn: "উপশহর",
    wardBn: "ওয়ার্ড ২২",
    feederBn: "বিভাগ-২ · ফিডার-০৭",
    onVotes: 0,
    offVotes: 0,
    fluctuateVotes: 0,
    updatedBn: "যাচাইকৃত তথ্য নেই",
    nextHeadlineBn: null,
    nextCountdownBn: null,
    nextWindowBn: null,
    nextProgressPct: 0,
    officialNoticeId: null,
    officialVerified: false,
    hours: [
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
    ],
    stormHours: [],
    rainRiskPct: [
      8, 8, 10, 10, 12, 14, 16, 18, 20, 24, 28, 34, 40, 48, 60, 64, 52, 38, 26,
      20, 16, 14, 12, 10,
    ],
  },
  {
    id: "shibganj",
    nameBn: "শিবগঞ্জ",
    wardBn: "ওয়ার্ড ২১",
    feederBn: "বিভাগ-২ · ফিডার-০৯",
    onVotes: 0,
    offVotes: 0,
    fluctuateVotes: 0,
    updatedBn: "যাচাইকৃত তথ্য নেই",
    nextHeadlineBn: null,
    nextCountdownBn: null,
    nextWindowBn: null,
    nextProgressPct: 0,
    officialNoticeId: null,
    officialVerified: false,
    hours: [
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
    ],
    stormHours: [],
    rainRiskPct: [
      10, 10, 10, 12, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 42, 40, 34, 28,
      22, 18, 16, 14, 12, 10,
    ],
  },
  {
    id: "madina-market",
    nameBn: "মদিনা মার্কেট",
    wardBn: "ওয়ার্ড ০৯",
    feederBn: "বিভাগ-৩ · ফিডার-১১",
    onVotes: 0,
    offVotes: 0,
    fluctuateVotes: 0,
    updatedBn: "যাচাইকৃত তথ্য নেই",
    nextHeadlineBn: null,
    nextCountdownBn: null,
    nextWindowBn: null,
    nextProgressPct: 0,
    officialNoticeId: null,
    officialVerified: false,
    hours: [
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "past",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
      "forecast",
    ],
    stormHours: [],
    rainRiskPct: [
      10, 10, 12, 14, 16, 18, 20, 24, 28, 32, 38, 44, 50, 56, 66, 60, 46, 34,
      26, 20, 16, 14, 12, 10,
    ],
  },
];

function deriveLocalContractStatus(
  onVotes: number,
  offVotes: number,
): AreaPowerStatus {
  const total = onVotes + offVotes;
  if (total === 0) return "UNKNOWN";
  if (total >= 3 && offVotes >= 3 && offVotes > onVotes)
    return "CONFIRMED_OUTAGE";
  return "UNVERIFIED_USER_REPORTS";
}

function computeVerification(
  onVotes: number,
  offVotes: number,
  contractStatus?: AreaPowerStatus,
  isStale = false,
  t: (key: string, ...values: string[]) => string = (k) => k,
) {
  const total = onVotes + offVotes;
  const agreed = Math.max(onVotes, offVotes);
  const resolved =
    contractStatus ?? deriveLocalContractStatus(onVotes, offVotes);

  if (resolved === "VERIFIED_SCHEDULED_OUTAGE") {
    return {
      contract: resolved,
      status: "off" as StatusKind,
      agreed,
      total,
      lineBn: isStale
        ? t("বিদ্যুৎ অফিসের নোটিশের সময়সূচি · সর্বশেষ যাচাই পুরোনো")
        : t("বিদ্যুৎ অফিসের যাচাইকৃত নোটিশের সময়সূচি চলছে"),
      badgeBn: isStale ? t("ঘোষিত বিভ্রাট · পুরোনো তথ্য") : t("ঘোষিত বিভ্রাট"),
      verdictBn: t("যাচাইকৃত ঘোষিত বিদ্যুৎ বিভ্রাট"),
    };
  }

  if (resolved === "CONFIRMED_OUTAGE") {
    return {
      contract: resolved,
      status: "off" as StatusKind,
      agreed: offVotes || agreed,
      total,
      lineBn:
        total >= 3
          ? t(
              "{0} জনের মধ্যে {1} জন বিদ্যুৎ না থাকার কথা জানিয়েছেন",
              displayDigits(String(total)),
              displayDigits(String(offVotes)),
            )
          : t("যাচাইকৃত রেকর্ডে বিদ্যুৎ বিভ্রাট চলছে"),
      badgeBn: isStale
        ? t("নিশ্চিত বিভ্রাট · পুরোনো তথ্য")
        : t("নিশ্চিত বিভ্রাট"),
      verdictBn: t("বিদ্যুৎ বিভ্রাট নিশ্চিত"),
    };
  }

  if (resolved === "UNVERIFIED_USER_REPORTS") {
    return {
      contract: resolved,
      status: "unknown" as StatusKind,
      agreed,
      total,
      lineBn: t(
        "{0}টি ব্যবহারকারী রিপোর্ট ({1} আছে · {2} নেই) — সরকারি ফিডার যাচাইকৃত নয়",
        displayDigits(String(total)),
        displayDigits(String(onVotes)),
        displayDigits(String(offVotes)),
      ),
      badgeBn: isStale ? t("পুরোনো রিপোর্ট") : t("অযাচাইকৃত রিপোর্ট"),
      verdictBn: t("অযাচাইকৃত ব্যবহারকারী রিপোর্ট"),
    };
  }

  return {
    contract: "UNKNOWN" as AreaPowerStatus,
    status: "unknown" as StatusKind,
    agreed: 0,
    total,
    lineBn: isStale
      ? t(
          "হালনাগাদ যাচাই নেই · সক্রিয় নোটিশ বা যাচাইকৃত রিপোর্ট পাওয়া যায়নি",
        )
      : t("সক্রিয় কোনো সরকারি নোটিশ বা যাচাইকৃত রিপোর্ট নেই"),
    badgeBn: isStale ? t("পুরোনো তথ্য") : t("অবস্থা অজানা"),
    verdictBn: isStale
      ? t("তথ্য পুরোনো — বর্তমান অবস্থা অজানা")
      : t("বর্তমান অবস্থা অজানা"),
  };
}

export function Overview() {
  const t = useTranslations();
  const selection = useSelectedArea();
  const { user } = useSession();
  const weather = useSylhetWeather();
  const NOW_HOUR = useMemo(() => currentDhakaHour(), []);

  const [areas, setAreas] = useState<AreaRecord[]>(PLACEHOLDER_AREAS);
  const [pinnedId, setPinnedId] = useState<string>("zindabazar");
  const [activeId, setActiveId] = useState<string>("zindabazar");
  const [query, setQuery] = useState("");
  const [spinning, setSpinning] = useState(false);
  const [justRefreshed, setJustRefreshed] = useState(false);
  const [reportNote, setReportNote] = useState("");
  const [reportError, setReportError] = useState("");
  const [lastFailedReport, setLastFailedReport] = useState<
    "on" | "off" | "fluctuate" | null
  >(null);
  const [chartTab, setChartTab] = useState<"power" | "rain">("power");
  const [nearbyView, setNearbyView] = useState<"list" | "map">("list");
  const [alerts, setAlerts] = useState<
    Record<string, { on: boolean; off: boolean }>
  >({});
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [isOffline, setIsOffline] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const alertDialogRef = useRef<HTMLDialogElement>(null);

  const selectedBackendId = selection.loading ? "" : (selection.area?.id ?? "");
  const board = usePolling<AreaStatus>(
    selectedBackendId
      ? `/api/area-overview?location_id=${encodeURIComponent(selectedBackendId)}&page=1`
      : null,
    "public",
  );
  const notices = usePolling<NoticePage>(
    "/api/notices?page_size=3&include_schedule=true" +
      (selectedBackendId
        ? `&location_id=${encodeURIComponent(selectedBackendId)}`
        : ""),
    "public",
  );

  // Restore pinned area, alerts, and 30-minute cooldowns per device/account
  useEffect(() => {
    const keySuffix = user ? `-${user.id}` : "";
    try {
      const savedPin =
        localStorage.getItem(PIN_STORAGE_KEY + keySuffix) ||
        localStorage.getItem(PIN_STORAGE_KEY);
      if (savedPin && PLACEHOLDER_AREAS.some((a) => a.id === savedPin)) {
        setPinnedId(savedPin);
        setActiveId(savedPin);
      }
      const savedAlerts = localStorage.getItem(ALERT_STORAGE_KEY + keySuffix);
      if (savedAlerts) setAlerts(JSON.parse(savedAlerts));
      const savedCooldowns = localStorage.getItem(COOLDOWN_STORAGE_KEY);
      if (savedCooldowns) setCooldowns(JSON.parse(savedCooldowns));
    } catch {}
  }, [user]);

  // Track offline state
  useEffect(() => {
    const updateOnline = () => setIsOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  // "/" keyboard shortcut focuses search on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Put pinned area first in chip order
  const orderedAreas = useMemo(() => {
    const pinned = areas.find((a) => a.id === pinnedId);
    const rest = areas.filter((a) => a.id !== pinnedId);
    return pinned ? [pinned, ...rest] : areas;
  }, [areas, pinnedId]);

  const activeArea = useMemo(
    () => areas.find((a) => a.id === activeId) ?? areas[0],
    [areas, activeId],
  );

  // Bind backend 4-state area_status, provenance, and staleness without treating missing data as Power ON
  const liveOnVotes = board.data
    ? board.data.community.with_power
    : activeArea.onVotes;
  const liveOffVotes = board.data
    ? board.data.community.without_power
    : activeArea.offVotes;
  const isStaleData = Boolean(isOffline || board.stale || board.data?.is_stale);
  const lastVerifiedLabel = board.data?.last_verified_at
    ? shortTime(board.data.last_verified_at)
    : board.data?.community.latest_observed_at
      ? shortTime(board.data.community.latest_observed_at)
      : t(activeArea.updatedBn);

  const verification = computeVerification(
    liveOnVotes,
    liveOffVotes,
    board.data?.area_status,
    isStaleData,
    t,
  );

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return areas.filter(
      (a) =>
        a.nameBn.toLowerCase().includes(q) ||
        a.wardBn.toLowerCase().includes(q) ||
        a.feederBn.toLowerCase().includes(q),
    );
  }, [areas, query]);

  // Weather chip shown ONLY when storm/heavy rain is imminent (hidden when calm)
  const hasStormAlert = useMemo(() => {
    if (weather) {
      const now = Date.now();
      return weather.hours.some(
        (h) =>
          h.time > now &&
          h.time <= now + 7200000 &&
          [95, 96, 97, 99, 65, 67, 82].includes(h.code),
      );
    }
    return activeArea.stormHours.length > 0;
  }, [weather, activeArea]);

  async function handleRefresh() {
    setSpinning(true);
    setJustRefreshed(false);
    try {
      await Promise.all([board.refresh(), notices.refresh()]);
    } catch {}
    window.setTimeout(() => {
      setSpinning(false);
      setJustRefreshed(true);
    }, 300);
  }

  function handlePin(id: string) {
    setPinnedId(id);
    const keySuffix = user ? `-${user.id}` : "";
    try {
      localStorage.setItem(PIN_STORAGE_KEY + keySuffix, id);
      localStorage.setItem(PIN_STORAGE_KEY, id);
    } catch {}
    toast.success("এলাকাটি পিন করা হয়েছে");
  }

  async function handleToggleAlert(field: "on" | "off", checked: boolean) {
    if (
      checked &&
      typeof Notification !== "undefined" &&
      Notification.permission === "default"
    ) {
      try {
        await Notification.requestPermission();
      } catch {}
    }
    const next = {
      ...alerts,
      [activeArea.id]: {
        on: alerts[activeArea.id]?.on ?? false,
        off: alerts[activeArea.id]?.off ?? false,
        [field]: checked,
      },
    };
    setAlerts(next);
    const keySuffix = user ? `-${user.id}` : "";
    try {
      localStorage.setItem(ALERT_STORAGE_KEY + keySuffix, JSON.stringify(next));
    } catch {}
  }

  async function handleReport(kind: "on" | "off" | "fluctuate") {
    const last = cooldowns[activeArea.id] ?? 0;
    const elapsed = Date.now() - last;
    if (elapsed < RATE_LIMIT_MS) {
      const minsLeft = Math.ceil((RATE_LIMIT_MS - elapsed) / 60000);
      toast(
        `একই এলাকায় ${displayDigits(String(minsLeft))} মিনিট পর আবার রিপোর্ট করতে পারবেন।`,
      );
      return;
    }

    setReportError("");
    setLastFailedReport(null);

    // POST report submissions are NEVER auto-retried; surface failures with an explicit manual Retry action.
    if (selectedBackendId && (kind === "on" || kind === "off")) {
      try {
        await api("/api/reports", {
          method: "POST",
          body: JSON.stringify({
            location_id: selectedBackendId,
            status: kind === "on" ? "power_on" : "power_off",
          }),
        });
      } catch (err) {
        setReportNote("");
        setLastFailedReport(kind);
        setReportError(
          err instanceof Error
            ? err.message
            : t("রিপোর্ট জমা দেওয়া যায়নি। আবার চেষ্টা করুন।"),
        );
        return;
      }
    }

    setAreas((prev) =>
      prev.map((a) =>
        a.id === activeArea.id
          ? {
              ...a,
              onVotes: kind === "on" ? a.onVotes + 1 : a.onVotes,
              offVotes: kind === "off" ? a.offVotes + 1 : a.offVotes,
              fluctuateVotes:
                kind === "fluctuate" ? a.fluctuateVotes + 1 : a.fluctuateVotes,
              updatedBn: "এইমাত্র",
            }
          : a,
      ),
    );

    const nextCooldowns = { ...cooldowns, [activeArea.id]: Date.now() };
    setCooldowns(nextCooldowns);
    try {
      localStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(nextCooldowns));
    } catch {}
    setReportNote("রিপোর্ট জমা হয়েছে");
    toast.success("রিপোর্ট জমা হয়েছে");
  }

  function selectAreaAndScroll(id: string) {
    setActiveId(id);
    setJustRefreshed(false);
    setReportNote("");
    setReportError("");
    setLastFailedReport(null);
    setQuery("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const areaAlert = alerts[activeArea.id] ?? { on: false, off: false };
  const hasAnyAlert = areaAlert.on || areaAlert.off;
  const isRateLimited =
    Date.now() - (cooldowns[activeArea.id] ?? 0) < RATE_LIMIT_MS;

  return (
    <div>
      {isOffline && (
        <div
          className="gw-error-box"
          role="status"
          style={{ marginBottom: 16 }}
        >
          <strong>অফলাইন মোড · শেষ আপডেট {activeArea.updatedBn}</strong>
        </div>
      )}

      {/* 2. Title + Subtitle + Search */}
      <div className="gw-page-top">
        <div>
          <h1 className="gw-page-title">বিদ্যুৎ সরবরাহ পরিস্থিতি</h1>
          <p className="gw-page-sub">
            ঘোষিত সময়সূচি ও বাসিন্দাদের রিপোর্টের ভিত্তিতে সিলেটের সর্বশেষ
            অবস্থা
          </p>
        </div>

        <div className="gw-search-wrap">
          <LuSearch className="gw-search-icon" size={18} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            className="gw-search-input gw-glass-strong"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="এলাকা, ওয়ার্ড বা ফিডার খুঁজুন…"
            aria-label="এলাকা, ওয়ার্ড বা ফিডার খুঁজুন"
          />
          <span className="gw-search-kbd" aria-hidden="true">
            /
          </span>

          {query.trim().length > 0 && (
            <div className="gw-search-results gw-glass-strong" role="listbox">
              {searchMatches.length === 0 ? (
                <div style={{ padding: "10px 12px", fontSize: 14 }}>
                  কোনো এলাকা পাওয়া যায়নি
                </div>
              ) : (
                searchMatches.map((m) => {
                  const v = computeVerification(
                    m.onVotes,
                    m.offVotes,
                    undefined,
                    isOffline,
                    t,
                  );
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className="gw-search-item"
                      onClick={() => selectAreaAndScroll(m.id)}
                    >
                      <span>
                        <strong>{m.nameBn}</strong> · {m.wardBn}
                      </span>
                      <span className={`gw-status-pill ${v.status}`}>
                        {v.verdictBn}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. Horizontally Scrollable Area Chips (Pinned Area First) */}
      <div className="gw-chips-row" role="list" aria-label="এলাকা নির্বাচন">
        {orderedAreas.map((a) => {
          const v =
            a.id === activeArea.id
              ? verification
              : computeVerification(
                  a.onVotes,
                  a.offVotes,
                  undefined,
                  isOffline,
                  t,
                );
          const isPinned = a.id === pinnedId;
          const isActive = a.id === activeArea.id;
          return (
            <button
              key={a.id}
              type="button"
              role="listitem"
              className={`gw-chip gw-glass-strong${isActive ? " active" : ""}`}
              aria-pressed={isActive}
              onClick={() => selectAreaAndScroll(a.id)}
            >
              <span className={`gw-dot ${v.status}`} aria-hidden="true" />
              {isPinned && <LuMapPin size={15} aria-hidden="true" />}
              <span>{a.nameBn}</span>
            </button>
          );
        })}
      </div>

      {/* 4. Main Status Card (top ~35% status tint, lower clean glass) */}
      <section
        className="gw-hero-card gw-glass-card"
        data-status={verification.status}
        aria-label="বর্তমান বিদ্যুৎ পরিস্থিতি"
      >
        <div className="gw-hero-content">
          <div className="gw-hero-live-row">
            <div className="gw-live-pill" role="status">
              <span className="gw-live-dot" aria-hidden="true" />
              <span>
                {notices.phase === "waking_backend" ||
                board.phase === "waking_backend"
                  ? t("সার্ভার চালু হচ্ছে, একটু অপেক্ষা করুন…")
                  : isStaleData
                    ? `${t("পুরোনো তথ্য")} · ${lastVerifiedLabel}`
                    : `${t("সর্বশেষ যাচাই")} · ${justRefreshed ? t("এইমাত্র") : lastVerifiedLabel}`}
              </span>
            </div>

            <button
              type="button"
              className="gw-refresh-btn"
              onClick={() => void handleRefresh()}
            >
              <LuRefreshCw
                size={16}
                className={spinning ? "gw-spin-once" : undefined}
                aria-hidden="true"
              />
              <span>রিফ্রেশ</span>
            </button>
          </div>

          {Boolean(selectedBackendId) && board.error && !board.data && (
            <div
              className="gw-error-box"
              role="alert"
              style={{ marginBottom: 14 }}
            >
              <strong>{t("এলাকার তথ্য আনা যায়নি")}</strong>
              <span>{t(board.error)}</span>
              <button
                type="button"
                className="gw-sec-btn"
                onClick={() => void handleRefresh()}
              >
                {t("আবার চেষ্টা করুন")}
              </button>
            </div>
          )}

          <div className="gw-hero-main">
            <div
              className={`gw-status-tile ${verification.status}`}
              aria-hidden="true"
            >
              {verification.status === "on" ? (
                <LuZap size={28} />
              ) : verification.status === "off" ? (
                <LuCircleAlert size={28} />
              ) : (
                <LuCircleHelp size={28} />
              )}
            </div>

            <div>
              <span className={`gw-status-badge ${verification.status}`}>
                {verification.badgeBn}
              </span>
              <h2 className="gw-hero-title">
                {activeArea.nameBn} — {verification.verdictBn}
              </h2>
              <p className="gw-verify-line" role="status">
                {verification.lineBn}
              </p>

              {hasStormAlert && (
                <a
                  className="gw-weather-chip"
                  href="https://www.bmd.gov.bd/web/en/warning"
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>
                    পরের ২ ঘণ্টায় ঝড়ের সম্ভাবনা। ফোন চার্জ দিয়ে রাখুন। (BMD ·
                    ১০ মিনিট আগে)
                  </span>
                </a>
              )}

              <p className="gw-info-row">
                {activeArea.wardBn} · {activeArea.feederBn}
              </p>
            </div>
          </div>

          {/* Secondary Actions Top-Right + Dedicated 3-Button Report Row */}
          <div className="gw-action-head">
            <p className="gw-action-prompt">
              আপনার বাসায় এখন কী অবস্থা? এক ট্যাপে জানান:
            </p>
            <div className="gw-secondary-actions">
              <button
                type="button"
                className="gw-sec-btn"
                aria-pressed={activeArea.id === pinnedId}
                onClick={() => handlePin(activeArea.id)}
              >
                <LuMapPin size={16} aria-hidden="true" />
                <span>
                  {activeArea.id === pinnedId ? "পিন করা" : "পিন করুন"}
                </span>
              </button>
              <button
                type="button"
                className="gw-sec-btn"
                aria-pressed={hasAnyAlert}
                aria-haspopup="dialog"
                onClick={() => alertDialogRef.current?.showModal()}
              >
                <LuBell size={16} aria-hidden="true" />
                <span>অ্যালার্ট</span>
              </button>
            </div>
          </div>

          <div className="gw-report-grid">
            <button
              type="button"
              className="gw-report-btn gw-glass-strong on"
              disabled={isRateLimited}
              onClick={() => void handleReport("on")}
            >
              <span className="gw-dot on" aria-hidden="true" />
              <span>বিদ্যুৎ আছে</span>
            </button>
            <button
              type="button"
              className="gw-report-btn gw-glass-strong off"
              disabled={isRateLimited}
              onClick={() => void handleReport("off")}
            >
              <span className="gw-dot off" aria-hidden="true" />
              <span>বিদ্যুৎ নেই</span>
            </button>
            <button
              type="button"
              className="gw-report-btn gw-glass-strong"
              disabled={isRateLimited}
              onClick={() => void handleReport("fluctuate")}
            >
              <LuZap size={16} aria-hidden="true" />
              <span>বারবার যাচ্ছে-আসছে</span>
            </button>
          </div>

          {reportError && (
            <div
              className="gw-error-box"
              role="alert"
              style={{ marginTop: 12 }}
            >
              <strong>{t("রিপোর্ট জমা হয়নি")}</strong>
              <span>{t(reportError)}</span>
              {lastFailedReport && (
                <button
                  type="button"
                  className="gw-sec-btn"
                  onClick={() => void handleReport(lastFailedReport)}
                >
                  {t("আবার চেষ্টা করুন")}
                </button>
              )}
            </div>
          )}

          {reportNote && (
            <p className="gw-report-feedback" role="status">
              <LuCheck
                size={16}
                style={{ verticalAlign: "-3px", marginRight: 4 }}
                aria-hidden="true"
              />
              {reportNote}
            </p>
          )}
        </div>
      </section>

      {/* 5. Two Side-by-Side Cards */}
      <div className="gw-two-col">
        {/* Left Card: এরপর কী? + 24-hour bar (rain curve in separate tab) */}
        <article className="gw-panel gw-glass-card">
          <div className="gw-panel-head">
            <h2 className="gw-panel-title">এরপর কী?</h2>
            {activeArea.officialVerified && activeArea.officialNoticeId && (
              <span className="gw-notice-tag">
                বিপিডিবি বিজ্ঞপ্তি #{activeArea.officialNoticeId}
              </span>
            )}
          </div>

          {notices.error || (Boolean(selectedBackendId) && board.error) ? (
            <div className="gw-error-box" role="alert">
              <strong>
                {notices.phase === "error_timeout" ||
                board.phase === "error_timeout"
                  ? t("সার্ভার থেকে সাড়া পেতে দেরি হচ্ছে")
                  : notices.phase === "error_offline" ||
                      board.phase === "error_offline"
                    ? t("ইন্টারনেট সংযোগ নেই")
                    : t("নোটিশ আনা যায়নি")}
              </strong>
              <span>
                {t(
                  notices.error ||
                    board.error ||
                    "বিদ্যুৎ অফিসের তথ্য এখন লোড করা যায়নি। একটু পর আবার চেষ্টা করুন।",
                )}
              </span>
              <button
                type="button"
                className="gw-sec-btn"
                onClick={() => void handleRefresh()}
              >
                {t("আবার চেষ্টা করুন")}
              </button>
            </div>
          ) : (notices.loading && !notices.data) ||
            (Boolean(selectedBackendId) && board.loading && !board.data) ? (
            <div className="gw-next-box" role="status" aria-live="polite">
              <h3 className="gw-next-headline">
                {notices.phase === "waking_backend" ||
                board.phase === "waking_backend"
                  ? t("সার্ভার চালু হচ্ছে, একটু অপেক্ষা করুন…")
                  : t("সময়সূচি লোড হচ্ছে…")}
              </h3>
              <p className="gw-privacy-note" style={{ marginTop: 6 }}>
                {notices.phase === "waking_backend" ||
                board.phase === "waking_backend"
                  ? t(
                      "বিনামূল্যের সার্ভার ঘুম থেকে চালু হতে কয়েক সেকেন্ড সময় নিতে পারে।",
                    )
                  : t("বিদ্যুৎ অফিসের সর্বশেষ নোটিশ যাচাই করা হচ্ছে।")}
              </p>
            </div>
          ) : board.data?.next_notice ? (
            <div className="gw-next-box">
              <div className="gw-next-top">
                <h3 className="gw-next-headline">
                  {board.data.next_notice.title}
                </h3>
                <span className="gw-next-countdown">{t("ঘোষিত সূচি")}</span>
              </div>
              <div className="gw-next-meta">
                <span>
                  {shortTime(
                    board.data.next_notice.scheduled_start_at ??
                      board.data.next_notice.starts_at,
                  )}{" "}
                  –{" "}
                  {shortTime(
                    board.data.next_notice.scheduled_end_at ??
                      board.data.next_notice.ends_at,
                  )}
                </span>
                <span>
                  {board.data.next_notice.source_name ||
                    t("যাচাইকৃত সরকারি নোটিশ")}
                </span>
              </div>
            </div>
          ) : notices.data?.items?.length ? (
            <div className="gw-next-box">
              <div className="gw-next-top">
                <h3 className="gw-next-headline">
                  {notices.data.items[0].title}
                </h3>
                <span className="gw-next-countdown">
                  {notices.data.items[0].schedule?.status_label ??
                    t("ঘোষিত সূচি")}
                </span>
              </div>
              <div className="gw-next-meta">
                {notices.data.items[0].schedule ? (
                  <span>
                    {shortTime(
                      notices.data.items[0].schedule.scheduled_start_at ??
                        notices.data.items[0].schedule.starts_at,
                    )}{" "}
                    –{" "}
                    {shortTime(
                      notices.data.items[0].schedule.scheduled_end_at ??
                        notices.data.items[0].schedule.ends_at,
                    )}
                  </span>
                ) : (
                  <span>
                    {shortTime(notices.data.items[0].published_at_source)}
                  </span>
                )}
                <span>
                  {notices.data.items[0].source_name ||
                    t("যাচাইকৃত সরকারি নোটিশ")}
                </span>
              </div>
            </div>
          ) : activeArea.nextHeadlineBn ? (
            <div className="gw-next-box">
              <div className="gw-next-top">
                <h3 className="gw-next-headline">
                  {activeArea.nextHeadlineBn}
                </h3>
                <span className="gw-next-countdown">
                  {activeArea.nextCountdownBn}
                </span>
              </div>

              <div className="gw-progress-label">
                <span>পরবর্তী শিডিউল শুরুর অগ্রগতি</span>
                <span>
                  {displayDigits(String(activeArea.nextProgressPct))}%
                </span>
              </div>
              <div className="gw-progress-track" aria-hidden="true">
                <div
                  className="gw-progress-fill"
                  style={{ width: `${activeArea.nextProgressPct}%` }}
                />
              </div>

              <div className="gw-next-meta">
                <span>{activeArea.nextWindowBn}</span>
                {activeArea.officialVerified && (
                  <span>✓ বিপিডিবি সিলেট যাচাইকৃত</span>
                )}
              </div>
            </div>
          ) : (
            <div className="gw-next-box">
              <h3 className="gw-next-headline">
                {verification.status === "off"
                  ? "ফেরার সময় জানা নেই"
                  : "আজ আর কোনো শিডিউল নেই"}
              </h3>
              <p className="gw-privacy-note" style={{ marginTop: 6 }}>
                {verification.status === "off"
                  ? "অফিসিয়াল নোটিশে ফেরার নির্দিষ্ট সময় উল্লেখ নেই।"
                  : "আজকের জন্য নতুন কোনো ঘোষিত লোডশেডিং পাওয়া যায়নি।"}
              </p>
            </div>
          )}

          {/* 24-hour Bar vs Rain Risk Tab */}
          <div className="gw-panel-head">
            <span style={{ fontWeight: 700, fontSize: 16 }}>
              ২৪ ঘণ্টার চিত্র
            </span>
            <div className="gw-bar-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                className={`gw-bar-tab${chartTab === "power" ? " active" : ""}`}
                aria-selected={chartTab === "power"}
                onClick={() => setChartTab("power")}
              >
                বিদ্যুৎ বার
              </button>
              <button
                type="button"
                role="tab"
                className={`gw-bar-tab${chartTab === "rain" ? " active" : ""}`}
                aria-selected={chartTab === "rain"}
                onClick={() => setChartTab("rain")}
              >
                বৃষ্টির ঝুঁকি
              </button>
            </div>
          </div>

          <div className="gw-24h-wrap">
            {chartTab === "power" ? (
              <>
                <div className="gw-24h-legend">
                  <span className="gw-legend-item">
                    <i className="gw-swatch past" aria-hidden="true" /> আগের
                    তথ্য
                  </span>
                  <span className="gw-legend-item">
                    <i className="gw-swatch forecast" aria-hidden="true" />{" "}
                    পূর্বাভাস
                  </span>
                  <span className="gw-legend-item">
                    <i className="gw-swatch outage" aria-hidden="true" />{" "}
                    বিভ্রাট
                  </span>
                </div>

                <div
                  className="gw-hours-grid"
                  aria-label="২৪ ঘণ্টার বিদ্যুৎ বার"
                >
                  {activeArea.hours.map((kind, hour) => (
                    <div
                      key={hour}
                      className={`gw-hour-cell ${kind}${hour === NOW_HOUR ? " now" : ""}`}
                      title={`${displayDigits(String(hour))}:০০`}
                    >
                      {activeArea.stormHours.includes(hour) && (
                        <span
                          className="gw-hour-storm"
                          title="ঝড়-বৃষ্টির ঝুঁকি"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  ))}
                </div>

                <div className="gw-hours-axis">
                  <span>০০:০০</span>
                  <span>০৬:০০</span>
                  <span>১২:০০</span>
                  <span>১৮:০০</span>
                  <span>২৩:০০</span>
                </div>
              </>
            ) : (
              <div aria-label="২৪ ঘণ্টার বৃষ্টির ঝুঁকি">
                <p className="gw-privacy-note" style={{ marginBottom: 12 }}>
                  উৎস: Open-Meteo · ঝড়ের সময় সতর্কতা আলাদাভাবে BMD থেকে যাচাই
                  করুন
                </p>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(24, minmax(0, 1fr))",
                    alignItems: "end",
                    gap: 3,
                    height: 84,
                    marginBottom: 8,
                  }}
                >
                  {activeArea.rainRiskPct.map((pct, h) => (
                    <div
                      key={h}
                      title={`${displayDigits(String(h))}:০০ — ${displayDigits(String(pct))}%`}
                      style={{
                        height: `${Math.max(8, pct)}%`,
                        borderRadius: "4px 4px 0 0",
                        background: "var(--gw-accent-cyan)",
                        opacity: h === NOW_HOUR ? 1 : 0.65,
                      }}
                    />
                  ))}
                </div>
                <div className="gw-hours-axis">
                  <span>০০:০০</span>
                  <span>০৬:০০</span>
                  <span>১২:০০</span>
                  <span>১৮:০০</span>
                  <span>২৩:০০</span>
                </div>
              </div>
            )}
          </div>
        </article>

        {/* Right Card: পাশের এলাকা (List / Map toggle) */}
        <article className="gw-panel gw-glass-card">
          <div className="gw-panel-head">
            <h2 className="gw-panel-title">পাশের এলাকা</h2>
            <div className="gw-bar-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                className={`gw-bar-tab${nearbyView === "list" ? " active" : ""}`}
                aria-selected={nearbyView === "list"}
                onClick={() => setNearbyView("list")}
              >
                তালিকা
              </button>
              <button
                type="button"
                role="tab"
                className={`gw-bar-tab${nearbyView === "map" ? " active" : ""}`}
                aria-selected={nearbyView === "map"}
                onClick={() => setNearbyView("map")}
              >
                মানচিত্র
              </button>
            </div>
          </div>

          {nearbyView === "list" ? (
            <div className="gw-nearby-list">
              {orderedAreas.map((a) => {
                const v =
                  a.id === activeArea.id
                    ? verification
                    : computeVerification(
                        a.onVotes,
                        a.offVotes,
                        undefined,
                        isOffline,
                        t,
                      );
                const isSelected = a.id === activeArea.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    className={`gw-nearby-row${isSelected ? " active" : ""}`}
                    onClick={() => selectAreaAndScroll(a.id)}
                  >
                    <div className="gw-nearby-left">
                      <span
                        className={`gw-dot ${v.status}`}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="gw-nearby-name">{a.nameBn}</div>
                        <div className="gw-nearby-ward">
                          {a.wardBn} · {a.updatedBn}
                        </div>
                      </div>
                    </div>
                    <div className="gw-nearby-right">
                      <span className="gw-nearby-votes">
                        {v.total < 3
                          ? "রিপোর্ট কম"
                          : `${displayDigits(String(v.agreed))}/${displayDigits(String(v.total))} একমত`}
                      </span>
                      <span className={`gw-status-pill ${v.status}`}>
                        {v.verdictBn}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="gw-next-box" style={{ flex: 1 }}>
              <p style={{ margin: "0 0 12px", fontWeight: 700 }}>
                সিলেট এলাকা মানচিত্র ভিউ
              </p>
              <div style={{ display: "grid", gap: 8 }}>
                {orderedAreas.map((a) => {
                  const v =
                    a.id === activeArea.id
                      ? verification
                      : computeVerification(
                          a.onVotes,
                          a.offVotes,
                          undefined,
                          isOffline,
                          t,
                        );
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className="gw-nearby-row"
                      onClick={() => selectAreaAndScroll(a.id)}
                    >
                      <span>
                        <LuMapPin
                          size={15}
                          style={{ verticalAlign: "-2px", marginRight: 6 }}
                          aria-hidden="true"
                        />
                        {a.nameBn} ({a.wardBn})
                      </span>
                      <span className={`gw-status-pill ${v.status}`}>
                        {v.verdictBn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </article>
      </div>

      {/* Alert Feature Dialog */}
      <dialog
        ref={alertDialogRef}
        className="gw-dialog"
        aria-labelledby="gw-alert-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <h2
          id="gw-alert-title"
          className="gw-panel-title"
          style={{ marginBottom: 8 }}
        >
          {activeArea.nameBn} — অ্যালার্ট
        </h2>
        <p className="gw-privacy-note" style={{ marginBottom: 16 }}>
          যে অপশনটি চালু করবেন, শুধু তখনই ব্রাউজার নোটিফিকেশনের অনুমতি চাওয়া
          হবে।
        </p>

        <label className="gw-toggle-row">
          <span>বিদ্যুৎ এলে জানান</span>
          <input
            type="checkbox"
            checked={areaAlert.on}
            onChange={(e) => void handleToggleAlert("on", e.target.checked)}
          />
        </label>

        <label className="gw-toggle-row">
          <span>বিদ্যুৎ গেলে জানান</span>
          <input
            type="checkbox"
            checked={areaAlert.off}
            onChange={(e) => void handleToggleAlert("off", e.target.checked)}
          />
        </label>

        <button
          type="button"
          className="gw-btn-primary"
          onClick={() => alertDialogRef.current?.close()}
        >
          বন্ধ করুন
        </button>
      </dialog>
    </div>
  );
}
