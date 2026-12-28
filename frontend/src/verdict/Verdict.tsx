"use client";

import { ReportBreakdown } from "./ReportBreakdown";
import { SkeletonLine } from "../components/Skeleton";
import { ElectricityFacts } from "../components/ElectricityFacts";
import type { HomeSummary } from "../components/CivicHomeSections";
import { DistrictList, SylhetDistrictMap } from "./SylhetDistrictMap";

import { neighborhoods, type Neighborhood } from "./neighborhoods";
import { sampleAreas } from "./preview-data";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  LuActivity,
  LuCalendarDays,
  LuArrowRight,
  LuExternalLink,
  LuCheck,
  LuCircleAlert,
  LuCloudLightning,
  LuMessageCircle,
  LuPlugZap,
  LuRotateCcw,
  LuUnplug,
  LuPin,
  LuRefreshCw,
  LuZap,
  LuZapOff,
} from "react-icons/lu";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";
import { shortTime } from "../client";
import { Link, useSearchParams } from "../navigation";
import type { AreaStatus } from "../evidence-types";
import { QuickReport } from "../components/QuickReport";
import { SylhetClock } from "./SylhetClock";
import { hour, useWeatherForecast } from "./Diagram";
import {
  Actions,
  buildWhatsAppShareUrl,
  read,
  store,
  Search,
  useLabels,
} from "./Controls";
import { FeederComplaintCard } from "./FeederComplaintCard";
import { SignalLog } from "../components/AreaTools";
import { PgcbLiveBar } from "./PgcbLiveBar";
import { LocalPins } from "./LocalPins";
import { savePins, pinnedAreas, placePinKey } from "./pins";
import { CivicShell } from "../CivicShell";

import { dhakaDays, noticeQuery } from "../notice-filters";
import { areaRoute, guestPlaceKey } from "../area-route-state";
import {
  shareText,
  deriveAreaVerdict,
  bst,
  observation,
  planned,
  provenance,
  tier,
} from "./status-summary";
type Reading = {
  on: number;
  off: number;
  unique: number;
  current: boolean;
  age?: number;
  lowConfidence: boolean;
};
type Vote = "on" | "off";
export default function Verdict({
  snapshot,
  fresh,
  samplePreview,
  initialTime,
  failed,
  loading,
  savedAt,
  fromCache,
  summaryFailed,
  summaryLoading,
  summary,
  refresh,
  refreshing,
}: {
  snapshot: AreaStatus | null;
  fresh: boolean;
  samplePreview: boolean;
  initialTime: number;
  failed: boolean;
  loading: boolean;
  savedAt: string | null;
  fromCache: boolean;
  summaryFailed: boolean;
  summaryLoading: boolean;
  summary: HomeSummary | null | undefined;
  refresh: () => Promise<void>;
  refreshing: boolean;
}) {
  const { area, choose } = useSelectedArea();
  const { user, checking } = useSession();
  const accountId = user?.id;
  const [params, setParams] = useSearchParams();
  const { en, l, name, num } = useLabels();
  const mapStage = useRef<HTMLDivElement>(null);
  const mapRequested = params.get("view") === "map";
  useEffect(() => {
    if (mapRequested) mapStage.current?.scrollIntoView({ block: "nearest" });
  }, [mapRequested]);
  const [now, setNow] = useState(initialTime);
  const [revision, bump] = useState(0);
  const [lastRefresh, setLastRefresh] = useState(0);
  const [pins, setPins] = useState<string[]>([]);
  const [shareOrigin, setShareOrigin] = useState(
    "https://gridwatch-bd.vercel.app",
  );
  useEffect(() => {
    setShareOrigin(window.location.origin);
  }, []);
  const [placePins, setPlacePins] = useState<string[]>([]);
  const [votes, setVotes] = useState<Partial<Record<Neighborhood["en"], Vote>>>(
    {},
  );
  const [receipt, setReceipt] = useState<Neighborhood["en"]>();
  const [locality, setLocality] = useState<{
    place: Neighborhood;
    locationId: string | null;
  } | null>(null);

  const deepLink = params.get("location_id");
  const sampleMode = samplePreview && !deepLink;
  const sharedPlace = !deepLink
    ? neighborhoods.find((place) => place.en === params.get("neighborhood"))
    : undefined;
  const pinnedPlace = neighborhoods.find(
    (place) => "place:" + place.en === placePins[0],
  );
  const orderedPlaces = pinnedPlace
    ? [pinnedPlace, ...neighborhoods.filter((place) => place !== pinnedPlace)]
    : neighborhoods;
  const neighborhood =
    locality && locality.locationId === deepLink
      ? locality.place
      : (sharedPlace ??
        (!deepLink && sampleMode ? (pinnedPlace ?? neighborhoods[0]) : null));
  const sample =
    neighborhood && sampleMode ? sampleAreas[neighborhood.en] : null;
  const [optionalFeeds, setOptionalFeeds] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setOptionalFeeds(root.dataset.lowData !== "true");
    const observer = new MutationObserver(update);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-low-data"],
    });
    update();
    return () => observer.disconnect();
  }, []);
  const forecast = useWeatherForecast(revision, !sample && optionalFeeds);
  const data =
    snapshot?.area && snapshot.area.id === area?.id ? snapshot : null;
  const community = data?.community;
  const freshness = observation(
    community,
    now,
    fresh && !failed && !!data?.available,
  );
  const verifiedReading: Reading | undefined = community
    ? {
        unique: community.unique_reporters,
        current: freshness === "current",
        on: community.with_power,
        off: community.without_power,
        lowConfidence: community.low_confidence,
      }
    : undefined;

  const verifiedPlace =
    area?.kind === "neighborhood" && area.verification_status === "verified"
      ? neighborhoods.find((place) =>
          [place.bn, place.en, ...place.aliases].some(
            (value) =>
              value.normalize("NFC").toLowerCase() ===
                area.name_bn.normalize("NFC").toLowerCase() ||
              value.toLowerCase() === area.name_en?.toLowerCase(),
          ),
        )
      : undefined;

  useEffect(() => {
    if (!checking && !accountId && !deepLink && !sharedPlace && !sampleMode) {
      const place = neighborhoods.find((p) => p.en === read(guestPlaceKey));
      if (place) setLocality({ place, locationId: null });
    }
    setPins(pinnedAreas(accountId));
    setPlacePins([]);
    try {
      const preferences: unknown = JSON.parse(
        read(placePinKey(accountId)) ?? "[]",
      );
      if (Array.isArray(preferences))
        setPlacePins([
          ...new Set(
            preferences.filter((value): value is string =>
              neighborhoods.some((place) => "place:" + place.en === value),
            ),
          ),
        ]);
    } catch {
      // The overview also works with unavailable browser storage.
    }
  }, [accountId, checking]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!lastRefresh) return;
    const timer = setTimeout(() => setLastRefresh(0), 3000);
    return () => clearTimeout(timer);
  }, [lastRefresh]);

  function readingFor(place: Neighborhood): Reading | undefined {
    if (!sampleMode)
      return place === verifiedPlace ? verifiedReading : undefined;
    const entry = sampleAreas[place.en];
    const vote = votes[place.en];
    return {
      current: true,
      unique: entry.on + entry.off,
      on: entry.on + Number(vote === "on"),
      off: entry.off + Number(vote === "off"),
      age: vote === "on" || vote === "off" ? 0 : entry.age,
      lowConfidence: entry.on + entry.off < 3,
    };
  }
  function selectNeighborhood(place: Neighborhood) {
    if (!sampleMode && !accountId) store(guestPlaceKey, place.en);
    if (!sampleMode) {
      setParams(
        (previous) => {
          previous.delete("location_id");
          previous.set("neighborhood", place.en);
          return previous;
        },
        { replace: true },
      );
    }
    setLocality({ place, locationId: sampleMode ? deepLink : null });
  }
  const hasConnection =
    !neighborhood || (!sample && verifiedPlace === neighborhood);
  const reading = neighborhood ? readingFor(neighborhood) : verifiedReading;
  const state = deriveAreaVerdict(reading);
  const total = (reading?.on ?? 0) + (reading?.off ?? 0);
  const agreeing = Math.max(reading?.on ?? 0, reading?.off ?? 0);
  const ratio = total ? agreeing / total : 0;
  const level = tier(total, ratio);
  const confidence =
    level === "high"
      ? l("উচ্চ", "High")
      : level === "medium"
        ? l("মাঝারি", "Medium")
        : l("কম", "Low");
  const selected = hasConnection && !sample ? data : null;
  const preview = !!sample || selected?.instance_mode === "demo";
  const alertArea =
    hasConnection && area
      ? area.id
      : neighborhood
        ? "place:" + neighborhood.en
        : undefined;
  const alertKey = "gw_alerts_" + (accountId ?? "guest") + ":" + alertArea;
  const [settings, setSettings] = useState<{
    key: string;
    values: boolean[];
  }>();
  const prefs = settings?.key === alertKey ? settings.values : [false, false];
  useEffect(() => {
    setSettings({
      key: alertKey,
      values: [0, 1].map((i) => read(alertKey + i) === "true"),
    });
  }, [alertKey]);
  function setAlertPref(i: number, checked: boolean) {
    setSettings({
      key: alertKey,
      values: prefs.map((v, index) => (index === i ? checked : v)),
    });
    store(alertKey + i, String(checked));
  }
  const notice = planned(selected?.next_notice, selected?.schedules?.items[0]);
  const stale = !!selected && freshness === "stale";
  const observed = bst(selected?.community?.latest_observed_at, en);
  const checked = bst(selected?.retrieved_at, en);
  const StatusIcon = state === "on" ? LuZap : LuZapOff;
  const BadgeIcon =
    state === "on" ? LuCheck : state === "off" ? LuCircleAlert : LuActivity;
  const label = (value: ReturnType<typeof deriveAreaVerdict>) =>
    value === "on"
      ? l("রিপোর্ট অনুযায়ী বিদ্যুৎ আছে", "Power reported on")
      : value === "off"
        ? l("রিপোর্ট অনুযায়ী বিদ্যুৎ নেই", "Power reported off")
        : l("নিশ্চিত তথ্য নেই", "Unconfirmed");
  const areaName = neighborhood
    ? l(neighborhood.bn, neighborhood.en)
    : area
      ? name(area)
      : l("সিলেট", "Sylhet");
  const message = shareText(
    areaName,
    state,
    preview,
    stale,
    observed,
    checked,
    en,
  );
  const evidenceLines =
    !preview && !notice && !total
      ? failed
        ? [
            l(
              "রিপোর্ট ও নোটিশ যাচাই করা যায়নি",
              "Reports and notices could not be verified",
            ),
          ]
        : loading
          ? [l("তথ্য যাচাই চলছে…", "Checking available information…")]
          : !selected
            ? [
                l(
                  "স্থানীয় রিপোর্ট দেখতে যাচাই করা এলাকা বাছুন",
                  "Select a verified area for local reports",
                ),
              ]
            : provenance(false, false, false, en)
      : provenance(preview, total > 0, !!notice, en);
  const missingTotal = summaryLoading
    ? l("লোড হচ্ছে…", "Loading…")
    : summaryFailed
      ? l("যাচাই হয়নি", "Unverified")
      : l("তথ্য নেই", "No data");
  const showCoverage = !failed || sample || !!summary;
  const route = (path: string) =>
    areaRoute(
      path,
      hasConnection && !sample ? area?.id : undefined,
      neighborhood?.en,
    );
  const source = selected?.notice_source_status;
  const next = selected?.next_notice;
  const showNotice =
    next &&
    !fromCache &&
    selected.available &&
    !failed &&
    source?.state === "verified_notice" &&
    Date.parse(next.starts_at) > now &&
    Date.parse(next.ends_at) > Date.parse(next.starts_at);
  const noticePath = route("/notices");
  const ageLabel = (age: number) =>
    age === 0
      ? l("এইমাত্র", "Just now")
      : num(age) + l(" মিনিট আগে", " min ago");
  const upcomingWeather = forecast.data.filter(
    (point) =>
      point.time >= Math.floor(now / hour) * hour &&
      point.time < now + 2 * hour,
  );
  const showWeather =
    sample || (!forecast.failed && upcomingWeather.some(({ storm }) => storm));
  const justRefreshed = lastRefresh > 0 && now - lastRefresh < 3000;
  const chipStatuses = {
    on: l("বিদ্যুৎ আছে", "Power on"),
    off: l("বিদ্যুৎ নেই", "Power out"),
    unknown: l("নিশ্চিত নয়", "Unconfirmed"),
  };

  function changePins(ids: string[], places = false) {
    if (!savePins(ids, places, accountId)) {
      toast.error(l("পিন সংরক্ষণ করা যায়নি", "Could not save pins"));
      return false;
    }
    (places ? setPlacePins : setPins)(ids);
    return true;
  }
  async function select(id: string) {
    setLocality(null);
    try {
      await choose(id);
    } catch {
      toast.error(l("এলাকা বদলানো যায়নি", "Could not switch areas"));
    }
  }

  async function reload() {
    if (!sample) {
      bump((value) => value + 1);
      await refresh();
    }
    const timestamp = Date.now();
    setNow(timestamp);
    setLastRefresh(timestamp);
  }

  const dashboard = !!area && hasConnection && !preview;
  const schedule = (
    <aside
      className="schedule-brief"
      data-planned-notice={notice ? "true" : undefined}
      aria-labelledby="schedule-title"
    >
      <h2 id="schedule-title">
        <LuCalendarDays aria-hidden size={22} />
        {l("ঘোষিত সময়সূচি", "Announced schedule")}
      </h2>
      {area && hasConnection && !preview && (
        <div className="local-days">
          {dhakaDays(now).map((date, i) => (
            <Link
              key={date}
              to={"/notices?" + noticeQuery(area.id, date, "", "", "")}
            >
              {i ? l("আগামীকাল", "Tomorrow") : l("আজ", "Today")}
            </Link>
          ))}
        </div>
      )}
      {loading && !preview && area && hasConnection && (
        <div className="home-skeleton">
          <SkeletonLine />
          <SkeletonLine width="medium" />
        </div>
      )}
      {showNotice ? (
        <>
          <strong>{next.title}</strong>
          <p>
            <time dateTime={next.starts_at}>{bst(next.starts_at, en)}</time> –{" "}
            <time dateTime={next.ends_at}>{bst(next.ends_at, en)}</time>{" "}
          </p>
          <p>
            {en
              ? "Check the original notice for the exact area covered."
              : next.coverage_label}
          </p>
          {/^https?:\/\//i.test(next.source_url) && (
            <a href={next.source_url} target="_blank" rel="noopener noreferrer">
              {l("মূল নোটিশ", "Original notice")}{" "}
              <LuExternalLink size={15} aria-hidden />
            </a>
          )}
        </>
      ) : (
        <p>
          {loading && !sample && area && hasConnection
            ? l("সময়সূচি খোঁজা হচ্ছে…", "Checking schedules…")
            : !hasConnection || !area || sample
              ? l(
                  "স্থানীয় রিপোর্ট ও ঘোষিত সময়সূচি একসঙ্গে দেখতে এলাকা বাছুন।",
                  "Choose an area to see local reports and announced schedules together.",
                )
              : failed ||
                  fromCache ||
                  !!notice ||
                  !selected?.available ||
                  !["verified_notice", "no_notices"].includes(
                    source?.state ?? "",
                  )
                ? l(
                    "এই এলাকার আসন্ন সময়সূচি নিশ্চিত করা যায়নি।",
                    "Upcoming schedules for this area are unconfirmed.",
                  )
                : l(
                    "এই এলাকার জন্য আসন্ন কোনো ঘোষণা পাওয়া যায়নি।",
                    "No upcoming announcement found for this area.",
                  )}
        </p>
      )}
      {!dashboard && !preview && (!area || !hasConnection) && (
        <button
          type="button"
          className="dashboard-start"
          onClick={() => document.getElementById("area-search")?.focus()}
        >
          {l(
            "ড্যাশবোর্ডের জন্য এলাকা খুঁজুন",
            "Find an area for your dashboard",
          )}
          <LuArrowRight aria-hidden size={17} />
        </button>
      )}
      {notice && !showNotice && (
        <div className="previous-notice">
          <small>{l("নোটিশের রেকর্ড", "Notice on file")}</small>
          <strong>{notice.title}</strong>
          {"status_label" in notice &&
            typeof notice.status_label === "string" && (
              <p>{notice.status_label}</p>
            )}
          <p>
            {bst(notice.starts_at, en)} – {bst(notice.ends_at, en)} ·{" "}
            {notice.coverage_label}
          </p>
          {/^https?:\/\//i.test(notice.source_url) && (
            <a href={notice.source_url}>{l("মূল নোটিশ", "Official source")}</a>
          )}
        </div>
      )}
      {bst(source?.checked_at, en) && (
        <small>
          {l("উৎস যাচাই", "Source checked")} · {bst(source?.checked_at, en)}
        </small>
      )}
      <small>
        {l(
          "ঘোষিত সময় বর্তমান বিদ্যুৎ পরিস্থিতি নিশ্চিত করে না।",
          "A planned schedule does not confirm live power status.",
        )}
      </small>
      {(showNotice || dashboard) && (
        <Link className="schedule-action" to={noticePath}>
          {l("সব নোটিশ দেখুন", "Browse notices")}
          <LuArrowRight aria-hidden size={18} />
        </Link>
      )}
    </aside>
  );
  return (
    <CivicShell>
      <section className="page-head verdict-page-head">
        <div>
          <h1 className="page-title">
            {l("আপনার এলাকায় বিদ্যুৎ আছে?", "Is there power in your area?")}
          </h1>
          <p className="page-sub">
            {l(
              "এলাকা খুঁজে সর্বশেষ অবস্থা ও ঘোষিত সময়সূচি দেখুন।",
              "Search for an area to see its latest status and announced schedules.",
            )}
          </p>
        </div>
        <div className="verdict-search-control">
          <label htmlFor="area-search">
            {l("আপনার এলাকা বাছুন", "Choose your area")}
          </label>
          <Search select={(id) => void select(id)} />
        </div>
      </section>

      {!checking && !sampleMode && (
        <>
          <LocalPins
            key={accountId ?? "guest"}
            ids={pins}
            account={!!accountId}
            save={(ids) => changePins(ids)}
            choose={select}
          />
          <LocalPins
            places
            ids={placePins}
            save={(ids) => changePins(ids, true)}
            choose={(id) => {
              const p = neighborhoods.find((p) => "place:" + p.en === id);
              if (p) selectNeighborhood(p);
            }}
          />
        </>
      )}
      <nav
        className="area-pills"
        aria-label={l("এলাকা নির্বাচন", "Choose area")}
      >
        {orderedPlaces.map((place) => {
          const status = deriveAreaVerdict(readingFor(place));
          return (
            <button
              key={place.en}
              type="button"
              className={
                "area-pill neighborhood-pill" +
                (neighborhood === place ? " active" : "")
              }
              aria-pressed={neighborhood === place}
              aria-describedby={"home-chip-status-" + status}
              onClick={() => selectNeighborhood(place)}
            >
              <span className={"status-dot dot-" + status} aria-hidden />
              {placePins.includes("place:" + place.en) && (
                <LuPin size={16} aria-hidden />
              )}
              {l(place.bn, place.en)}
            </button>
          );
        })}
        <ul
          className="area-status-legend"
          aria-label={l(
            "এলাকার বিদ্যুৎ অবস্থার চিহ্ন",
            "Area power status legend",
          )}
        >
          {Object.entries(chipStatuses).map(([status, label]) => (
            <li key={status} id={"home-chip-status-" + status}>
              <span className={"status-dot dot-" + status} aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      </nav>

      <div
        className="area-feature"
        data-dashboard={dashboard}
        data-scheduled={!!showNotice}
      >
        <section
          className="hero-card home-status-card"
          id="area-status-view"
          aria-labelledby="home-area-title"
          data-status={state}
          data-sample={!!sample}
        >
          <svg
            className="verdict-bridge-backdrop"
            viewBox="0 0 560 145"
            preserveAspectRatio="xMaxYMid meet"
            aria-hidden="true"
            focusable="false"
          >
            <path
              className="verdict-bridge-silhouette"
              d="M12 109h536v8H12zM32 108C90 42 177 20 280 20s190 22 248 88z"
            />
            <g className="verdict-bridge-truss">
              <path d="M12 109h536M32 108C90 42 177 20 280 20s190 22 248 88M56 91h448M106 57v51m58-72v72m58-83v83m58-88v88m58-83v83m58-72v72m58-51v51M56 91l50 17 58-72 58 72 58-88 58 88 58-72 58 72 50-17M96 108v19m368-19v19" />
              <path d="M58 132c32-7 61-7 91 0s59 7 89 0 60-7 89 0 60 7 89 0 60-7 89 0" />
            </g>
            <path className="verdict-bridge-glint" d="M61 91h438" />
            <path
              className="verdict-bridge-sweep"
              d="M61 91h438"
              pathLength="100"
            />
          </svg>
          <div className="hero-live-bar">
            <div className="live-pill verdict-status-heading">
              <span className="verdict-live-badge">
                {preview
                  ? l("নমুনা", "Sample")
                  : stale
                    ? l("পুরোনো তথ্য", "Stale")
                    : state === "unknown"
                      ? l("যাচাই হয়নি", "Unverified")
                      : l("সাম্প্রতিক রিপোর্ট", "Recent reports")}
              </span>
              {sample && reading?.age !== undefined && (
                <span>{ageLabel(reading.age)}</span>
              )}
            </div>
            <button
              className="btn-refresh"
              type="button"
              disabled={!sample && refreshing}
              onClick={() => void reload()}
            >
              <LuRefreshCw
                size={18}
                aria-hidden
                className={refreshing ? "refreshing" : undefined}
              />
              {justRefreshed && !failed
                ? l("এইমাত্র", "Just now")
                : sample
                  ? l("নমুনা রিফ্রেশ", "Refresh sample")
                  : l("রিফ্রেশ", "Refresh")}
            </button>
          </div>

          <div className="hero-main">
            <div className="hero-icon-wrap">
              {state === "unknown" ? (
                <SylhetClock english={en} />
              ) : (
                <StatusIcon size={32} aria-hidden />
              )}
            </div>
            <div
              className="hero-reading"
              role="status"
              aria-busy={loading && !preview}
            >
              {area && hasConnection && !preview && (
                <small className="local-kicker">
                  {l("আমার এলাকা", "My area")}
                </small>
              )}
              <h2 className="hero-headline" id="home-area-title">
                {areaName}
              </h2>
              <p className="verdict-status-line">
                {state === "unknown"
                  ? l(
                      "বিদ্যুতের অবস্থা এখনো নিশ্চিত নয়",
                      "Electricity status is not yet confirmed",
                    )
                  : label(state)}
              </p>
              {selected && !preview && (fromCache || savedAt) && (
                <div className="offline-evidence">
                  <strong>
                    {fromCache
                      ? l("অফলাইন কপি", "Offline copy")
                      : l("আগের তথ্য", "Previous snapshot")}
                  </strong>
                  <p>
                    {l(
                      "পুরোনো তথ্য · বর্তমান অবস্থা নিশ্চিত নয়",
                      "Stale data · current status unknown",
                    )}
                  </p>
                  {bst(savedAt, en) && (
                    <small>
                      {l("শেষ সংরক্ষণ", "Last saved")} · {bst(savedAt, en)}
                    </small>
                  )}
                </div>
              )}
              {loading && !preview && !selected && (
                <div className="home-skeleton">
                  <SkeletonLine width="medium" />
                  <SkeletonLine width="short" />
                </div>
              )}
              {evidenceLines.map((line) => (
                <p key={line} data-provenance>
                  {line}
                </p>
              ))}
              {!dashboard && observed && (
                <div>
                  {l("পর্যবেক্ষণ", "Observed")} · {observed}
                </div>
              )}
              {checked && (
                <div className="dashboard-checked">
                  {l("শেষ যাচাই", "Last checked")} · {checked}
                </div>
              )}
              {!dashboard && (
                <>
                  {" "}
                  {(total > 0 || stale) && (
                    <div className="hero-meta-row">
                      <span className={"status-chip " + state}>
                        <BadgeIcon size={16} aria-hidden />
                        {state === "on"
                          ? l("বিদ্যুৎ থাকার রিপোর্ট", "Reported on")
                          : state === "off"
                            ? l("বিদ্যুৎ না থাকার রিপোর্ট", "Reported off")
                            : l("তথ্য কম", "Limited data")}
                      </span>
                      <span className="hero-consensus">
                        {state === "unknown"
                          ? num(total) +
                            l(" রিপোর্ট · ", " reports · ") +
                            (stale
                              ? l("পুরোনো তথ্য", "Stale")
                              : total < 3 || (reading?.unique ?? 0) < 3
                                ? l(
                                    "রিপোর্ট বা রিপোর্টকারী কম",
                                    "Too few reports or reporters",
                                  )
                                : ratio < 0.6
                                  ? l("মতভেদ", "Mixed reports")
                                  : l("যাচাই হয়নি", "Unverified"))
                          : l(
                              `${num(total)} জনের মধ্যে ${num(agreeing)} জন একমত · নির্ভরযোগ্যতা ${confidence}`,
                              `${num(agreeing)} of ${num(total)} agree · Confidence ${confidence}`,
                            )}
                      </span>
                    </div>
                  )}
                  <p className="hero-desc" hidden={!reading && !sample}>
                    {reading && total > 0 && !sample && (
                      <span>
                        {l(
                          `${num(total)} রিপোর্ট · ${num(reading.unique)} জন · আছে ${num(reading.on)}, নেই ${num(reading.off)}। `,
                          `${num(total)} reports · ${num(reading.unique)} reporters · ${num(reading.on)} on, ${num(reading.off)} off. `,
                        )}
                      </span>
                    )}
                    {reading &&
                      l(
                        `${num(sample ? 30 : (community?.window_minutes ?? 30))} মিনিটে অন্তত ৩ জন ও ৩ রিপোর্ট। কম ৩–৪ ও মাঝারি ৫+ এর জন্য অন্তত ৬০% একমত, উচ্চ ১০+ ও অন্তত ৭৫%।`,
                        `Within ${sample ? 30 : (community?.window_minutes ?? 30)} min, minimum 3 reporters and 3 reports. Low 3–4 and medium 5+ require ≥60% agreement. High requires 10+ and ≥75%.`,
                      )}
                    {failed &&
                      selected &&
                      l(" হালনাগাদ ব্যর্থ।", " Refresh failed.")}
                    {sample && (
                      <span className="sample-caption">
                        {l("নমুনা তথ্য", "Sample data")}
                      </span>
                    )}
                    {sample && (
                      <Link className="sample-caption" to="/?preview=live">
                        {l("বাস্তব তথ্য দেখুন", "View live data")}
                      </Link>
                    )}
                  </p>
                </>
              )}
            </div>
          </div>

          {dashboard && (
            <div className="dashboard-overview">
              <ReportBreakdown
                community={selected?.community}
                confidence={state === "unknown" ? null : confidence}
                observed={observed}
                loading={loading}
                available={!!selected?.available && !failed}
                stale={stale || fromCache || !!savedAt}
                href={route("/services?section=reports")}
              />
              {schedule}
            </div>
          )}
          {area && hasConnection && !preview && (
            <SignalLog
              key={alertKey}
              scope={alertKey}
              refresh={refresh}
              watch={prefs[0]}
              watchOff={prefs[1]}
              onWatch={(checked) => setAlertPref(0, checked)}
              en={en}
              state={
                fromCache || !fresh || failed
                  ? "unknown"
                  : deriveAreaVerdict(verifiedReading)
              }
              at={community?.latest_observed_at}
            />
          )}
          {showWeather && (sample || optionalFeeds) && (
            <a
              className="hero-weather"
              href="https://www.bmd.gov.bd/web/en/warning"
              target="_blank"
              rel="noreferrer"
            >
              <LuCloudLightning size={18} aria-hidden />
              <span className="hero-weather-copy">
                <strong className="hero-weather-message">
                  {l(
                    "পরের ২ ঘণ্টায় ঝড়ের সম্ভাবনা। ফোন চার্জ দিয়ে রাখুন।",
                    "Storms are possible in the next two hours. Keep your phone charged.",
                  )}
                </strong>
                <small className="hero-weather-source">
                  {sample
                    ? l("(নমুনা · BMD সতর্কতা)", "(Sample · BMD warning)")
                    : "(Open-Meteo)"}
                </small>
              </span>
            </a>
          )}

          <section
            className="home-reporting"
            aria-labelledby="home-report-prompt"
          >
            <p className="report-prompt" id="home-report-prompt">
              {l(
                "আপনার বাসার বর্তমান অবস্থা বাছুন",
                "Choose your current connection status",
              )}
            </p>
            <div className="report-actions">
              {sample && neighborhood ? (
                <>
                  {(
                    [
                      ["on", LuPlugZap, l("বিদ্যুৎ আছে", "Power on")],
                      ["off", LuUnplug, l("বিদ্যুৎ নেই", "Power out")],
                      state === "on"
                        ? ([
                            null,
                            LuActivity,
                            l("বারবার যাচ্ছে-আসছে", "Power fluctuating"),
                          ] as const)
                        : ([
                            "off",
                            LuRotateCcw,
                            l("এখনো আসেনি", "Still out"),
                          ] as const),
                    ] as const
                  ).map(([vote, Icon, text], index) => (
                    <button
                      type="button"
                      className="btn-report"
                      key={text}
                      data-report={["on", "off", "other"][index]}
                      onClick={() => {
                        if (vote)
                          setVotes((previous) => ({
                            ...previous,
                            [neighborhood.en]: vote,
                          }));
                        setReceipt(neighborhood.en);
                      }}
                    >
                      <Icon aria-hidden /> {text}
                    </button>
                  ))}
                  {receipt === neighborhood.en && (
                    <p className="report-result" role="status">
                      {l(
                        "নমুনা রিপোর্ট এই প্রিভিউতে যোগ হয়েছে।",
                        "Sample observation added to this preview.",
                      )}
                    </p>
                  )}
                </>
              ) : (
                <QuickReport
                  key={neighborhood?.en ?? area?.id}
                  inline
                  heroStatus={state}
                  onReport={reload}
                  onChooseConnection={
                    !hasConnection
                      ? () => {
                          document.getElementById("area-search")?.focus();
                        }
                      : undefined
                  }
                />
              )}
            </div>
          </section>
          <div
            className="hero-action-bar home-status-utilities"
            role="group"
            aria-label={l("এলাকার অন্যান্য কাজ", "More area actions")}
          >
            <Actions
              prefs={prefs}
              setAlertPref={setAlertPref}
              alertsAvailable={!!area && hasConnection && !preview}
              message={message}
              neighborhood={neighborhood ?? undefined}
              sample={!!sample}
              key={neighborhood?.en ?? area?.id}
              pins={neighborhood ? placePins : pins}
              update={(ids) => changePins(ids, !!neighborhood)}
            />
          </div>
          <div className="verdict-area-notices">
            {(neighborhood || area) && (
              <a
                className="verdict-whatsapp-link"
                href={buildWhatsAppShareUrl({
                  message,
                  sample: !!sample,
                  neighborhoodEn: neighborhood?.en,
                  locationId: area?.id,
                  origin: shareOrigin,
                })}
                target="_blank"
                rel="noreferrer"
              >
                <LuMessageCircle size={15} aria-hidden />
                {l("হোয়াটসঅ্যাপে শেয়ার করুন", "Share on WhatsApp")}
              </a>
            )}
            {(neighborhood || area) && !sample && (
              <>
                {!dashboard && !showCoverage && (
                  <Link to={route("/notices")}>
                    {l("বিদ্যুৎ অফিসের নোটিশ দেখুন", "See utility notices")}
                  </Link>
                )}
                {!dashboard && (
                  <Link to={route("/services?section=reports")}>
                    {l("রিপোর্ট", "Reports")}
                  </Link>
                )}
                {!hasConnection && (
                  <small>
                    {l(
                      "রিপোর্ট পাঠাতে আগে সার্চে আপনার যাচাই করা ওয়ার্ড বাছুন।",
                      "Choose your verified ward in search before sending a report.",
                    )}
                  </small>
                )}
              </>
            )}
          </div>
        </section>

        {!dashboard && schedule}
      </div>
      {optionalFeeds && <PgcbLiveBar />}

      <section className="bottom-grid">
        <article
          className="panel coverage-summary"
          aria-labelledby="coverage-title"
        >
          <header>
            <h2 id="coverage-title">
              {l("বিদ্যুৎ তথ্য এক নজরে", "Electricity overview")}
            </h2>
            {summary?.notice_source_status?.checked_at && (
              <small>
                {l("উৎস যাচাই", "Source checked")} ·{" "}
                {shortTime(summary.notice_source_status.checked_at)}
              </small>
            )}
          </header>
          {(failed || summaryFailed) && !sample && (
            <div className="power-notice-error" role="alert">
              <strong>
                {failed
                  ? l("নোটিশ আনা যায়নি", "Could not load notices")
                  : l(
                      "এলাকা ও নোটিশের মোট সংখ্যা যাচাই করা যায়নি",
                      "Area and notice totals could not be verified",
                    )}
              </strong>
              {failed && (
                <p>
                  {l(
                    "বিদ্যুৎ অফিসের তথ্য এই মুহূর্তে যাচাই করা যাচ্ছে না।",
                    "Utility information cannot be verified right now.",
                  )}
                </p>
              )}
              <button
                type="button"
                className="btn btn-outline"
                disabled={refreshing}
                onClick={() => void refresh()}
              >
                {l("আবার চেষ্টা করুন", "Retry")}
              </button>
            </div>
          )}
          {showCoverage && (
            <div className="coverage-metrics">
              <Link to="/areas">
                <span>{l("যাচাই করা এলাকা", "Verified areas")}</span>
                <strong>
                  {summary?.verified_areas
                    ? num(summary.verified_areas)
                    : missingTotal}
                </strong>
                <span>{l("এলাকা খুঁজুন", "Find an area")} →</span>
              </Link>
              <Link to={route("/notices")}>
                <span>{l("যাচাই করা নোটিশ", "Verified notices")}</span>
                <strong>
                  {summary?.verified_notices != null &&
                  (summary.verified_notices > 0 ||
                    summary.notice_source_status?.checked_at)
                    ? num(summary.verified_notices)
                    : missingTotal}
                </strong>
                <span>{l("সময়সূচি দেখুন", "View schedules")} →</span>
              </Link>
            </div>
          )}
        </article>
        <div id="electricity-overview">
          <ElectricityFacts showTrend />
        </div>
        <div
          className="verdict-map-card"
          id="sylhet-neighborhood-map"
          ref={mapStage}
        >
          <h2>{l("সিলেট জেলার মানচিত্র", "Sylhet district map")}</h2>
          <DistrictList />
          <SylhetDistrictMap />
        </div>
      </section>
      <FeederComplaintCard
        area={hasConnection && !preview ? (area ?? undefined) : undefined}
        neighborhood={neighborhood ?? undefined}
      />
    </CivicShell>
  );
}
