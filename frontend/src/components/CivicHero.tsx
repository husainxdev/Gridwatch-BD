import { useState, useEffect } from "react";
import {
  LuActivity,
  LuCircleHelp,
  LuMapPin,
  LuZap,
  LuZapOff,
  LuChevronRight,
  LuRefreshCw,
} from "react-icons/lu";
import { usePlaceLabel, useLanguage } from "../language";
import { formatNumber } from "../bangla";
import { useSelectedArea } from "../selected-area";
import type { Location, CommunitySummary, AreaStatus } from "../evidence-types";
import { HomeAreaSearch } from "./HomeAreaSearch";
import { QuickReport } from "./QuickReport";
import { WeatherChip, type Forecast } from "./SylhetWeather";
import { useCommunityFreshness } from "./LiveAreaStatus";
import { usePolling } from "../polling";

export function signalFor(
  summary: CommunitySummary | null | undefined,
  fresh: boolean,
) {
  if (
    !fresh ||
    !summary ||
    summary.low_confidence ||
    summary.unique_reporters < 3 ||
    summary.with_power === summary.without_power
  )
    return "idle";
  return summary.with_power > summary.without_power ? "on" : "off";
}

export function Age({ time }: { time: string }) {
  const bn = useLanguage().locale === "bn";
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const m = Math.max(0, Math.floor((now - Date.parse(time)) / 60000));
  if (!now || !Number.isFinite(m)) return null;
  return (
    <time dateTime={time}>
      {m
        ? formatNumber(m) + (bn ? " মিনিট আগে" : " min ago")
        : bn
          ? "এইমাত্র"
          : "just now"}
    </time>
  );
}

function Pick({
  ward,
  row = false,
  selectedSignal,
}: {
  ward: Location;
  row?: boolean;
  selectedSignal?: ReturnType<typeof signalFor>;
}) {
  const { area, choose, loading } = useSelectedArea();
  const name = usePlaceLabel()(ward.name_bn, ward.name_en);
  const bn = useLanguage().locale === "bn";
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const result = usePolling<CommunitySummary>(
    row && !selectedSignal
      ? "/api/reports/summary?location_id=" + ward.id
      : null,
    "public",
  );
  const fresh = useCommunityFreshness(
    result.data,
    result.stale || Boolean(result.error),
  );
  const signal = selectedSignal ?? signalFor(result.data, fresh);
  const Icon =
    signal === "idle" ? LuCircleHelp : signal === "on" ? LuZap : LuZapOff;
  const status =
    result.loading && !result.data
      ? bn
        ? "দেখছি…"
        : "Loading…"
      : signal === "idle"
        ? bn
          ? "তথ্য কম"
          : "Unknown"
        : signal === "on"
          ? bn
            ? "আছে"
            : "On"
          : bn
            ? "নেই"
            : "Off";
  return (
    <button
      type="button"
      className={row ? "pulse-row" : "local-chip"}
      data-power={signal}
      aria-pressed={area?.id === ward.id}
      disabled={busy || loading}
      onClick={async () => {
        setBusy(true);
        setFailed(false);
        try {
          await choose(ward.id);
          requestAnimationFrame(() =>
            document.getElementById("home-title")?.focus(),
          );
        } catch {
          setFailed(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      {!row && <LuMapPin aria-hidden="true" />}
      <span>{name}</span>
      {row && (
        <>
          <svg
            viewBox="0 0 600 40"
            preserveAspectRatio="none"
            className="wave"
            aria-hidden="true"
          >
            <path
              vectorEffect="non-scaling-stroke"
              d={
                signal === "on"
                  ? "M0 20H74l6-5 6 5h16l6-16 8 32 7-16h35l7-8 7 8h122l6-5 6 5h16l6-16 8 32 7-16h35l7-8 7 8h120l6-5 6 5h16l6-16 8 32 7-16H600"
                  : "M0 20H600"
              }
            />
          </svg>
          <strong>
            <Icon aria-hidden="true" />
            {status}
          </strong>
          <LuChevronRight aria-hidden="true" />
        </>
      )}
      {failed && (
        <span role="alert">{bn ? "আবার চেষ্টা করুন" : "Try again"}</span>
      )}
    </button>
  );
}

export function CityPulse({
  wards,
  snapshot,
  fresh,
}: {
  wards: Location[] | null;
  snapshot: AreaStatus | null;
  fresh: boolean;
}) {
  const { area } = useSelectedArea();
  const bn = useLanguage().locale === "bn";
  return (
    <section className="city-pulse" aria-labelledby="pulse-heading">
      <div className="pulse-title">
        <h2 id="pulse-heading">
          <LuActivity aria-hidden="true" />
          {bn ? "শহরের বিদ্যুৎ পরিস্থিতি" : "City pulse"}
        </h2>
        <span>{bn ? "সিলেট সিটি কর্পোরেশন" : "Sylhet City Corporation"}</span>
      </div>
      <p>
        {bn
          ? "এলাকাবাসীর সাম্প্রতিক রিপোর্ট। তিনজনের কম বা সমান ভোট হলে অবস্থা অনিশ্চিত।"
          : "Recent community reports. Ties and fewer than three reporters are inconclusive."}
      </p>
      <div className="pulse-table">
        {wards === null ? (
          <div className="skeleton-line" />
        ) : wards.length ? (
          wards.map((w) => (
            <Pick
              key={w.id}
              ward={w}
              row
              selectedSignal={
                area?.id === w.id
                  ? signalFor(
                      snapshot?.area.id === w.id
                        ? snapshot.community
                        : undefined,
                      fresh,
                    )
                  : undefined
              }
            />
          ))
        ) : (
          <p>
            {bn
              ? "ওয়ার্ডের তথ্য এখন পাওয়া যাচ্ছে না।"
              : "Ward data unavailable."}
          </p>
        )}
      </div>
    </section>
  );
}

export function CivicHero({
  wards,
  snapshot,
  weather,
  fresh,
  error,
  refresh,
}: {
  wards: Location[] | null;
  snapshot: AreaStatus | null;
  weather: Forecast | null;
  fresh: boolean;
  error: boolean;
  refresh: () => Promise<void>;
}) {
  const { area, loading } = useSelectedArea();
  const bn = useLanguage().locale === "bn";
  const name = usePlaceLabel()(area?.name_bn, area?.name_en);
  const summary =
    snapshot?.area.id === area?.id ? snapshot?.community : undefined;
  const signal = signalFor(summary, fresh && !error);
  const active = signal !== "idle";
  const count =
    summary && (signal === "on" ? summary.with_power : summary.without_power);
  const Icon =
    signal === "on" ? LuZap : signal === "off" ? LuZapOff : LuCircleHelp;
  const answer =
    signal === "on"
      ? bn
        ? "বিদ্যুৎ আছে"
        : "Power is on"
      : signal === "off"
        ? bn
          ? "বিদ্যুৎ নেই"
          : "Power is off"
        : bn
          ? "নিশ্চিত তথ্য নেই"
          : "Status uncertain";
  return (
    <section
      className="night-hero"
      data-power={signal}
      aria-labelledby="home-title"
    >
      <div className="night-sky" aria-hidden="true" />
      <div className="night-inner">
        <div className="lamp" aria-hidden="true">
          <div className="lamp-art" />
        </div>
        <div className="night-copy">
          <div className="night-place">
            <LuMapPin aria-hidden="true" />
            {area ? name : bn ? "সিলেট, বাংলাদেশ" : "Sylhet, Bangladesh"}
          </div>
          <div role="status" aria-live="polite" aria-atomic="true">
            <h1 id="home-title" tabIndex={-1}>
              {!area ? (
                <>
                  {bn ? "আপনার এলাকায়" : "In your area,"}{" "}
                  <span>{bn ? "বিদ্যুৎ আছে?" : "is the power on?"}</span>
                </>
              ) : (
                <span>
                  <span className="sr-only">{name} </span>
                  <Icon aria-hidden="true" />
                  {answer}
                </span>
              )}
            </h1>
            {!area ? (
              <p>
                {bn
                  ? "এলাকা বেছে নিন, তারপর এখানে অবস্থা দেখা যাবে"
                  : "Choose an area to see its power status."}
              </p>
            ) : loading || (!snapshot && !error) ? (
              <div className="skeleton-line" />
            ) : error || (!fresh && summary) ? (
              <p>
                {bn ? "সাম্প্রতিক তথ্য পাওয়া যায়নি।" : "No current data."}{" "}
                {snapshot && (
                  <>
                    <Age time={snapshot.retrieved_at} />
                    {summary &&
                      (bn
                        ? " · আগের রিপোর্টে আছে " +
                          formatNumber(summary.with_power) +
                          " · নেই " +
                          formatNumber(summary.without_power)
                        : " · Previous reports: " +
                          summary.with_power +
                          " on, " +
                          summary.without_power +
                          " off")}
                  </>
                )}{" "}
                <button onClick={() => void refresh()}>
                  <LuRefreshCw aria-hidden="true" />
                  {bn ? "আবার চেষ্টা করুন" : "Retry"}
                </button>
              </p>
            ) : (
              <p>
                {active
                  ? bn
                    ? formatNumber(count ?? 0) +
                      " জন বলেছেন " +
                      (signal === "on" ? "আছে" : "নেই")
                    : formatNumber(count ?? 0) + " report power " + signal
                  : bn
                    ? "আছে " +
                      formatNumber(summary?.with_power ?? 0) +
                      " · নেই " +
                      formatNumber(summary?.without_power ?? 0)
                    : "On " +
                      formatNumber(summary?.with_power ?? 0) +
                      " · Off " +
                      formatNumber(summary?.without_power ?? 0)}
                {summary?.latest_observed_at && (
                  <>
                    {" "}
                    · <Age time={summary.latest_observed_at} />
                  </>
                )}
              </p>
            )}
          </div>
          {!area ? (
            <>
              <HomeAreaSearch />
              <div className="ward-shortcuts">
                {wards?.slice(0, 4).map((w) => (
                  <Pick key={w.id} ward={w} />
                ))}
              </div>
            </>
          ) : (
            <>
              <WeatherChip weather={weather} />
              <div id="quick-report">
                <QuickReport key={area.id} compact hero onReport={refresh} />
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
