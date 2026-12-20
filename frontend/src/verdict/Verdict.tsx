"use client";

import { neighborhoods, type Neighborhood } from "./neighborhoods";
import { sampleAreas } from "./preview-data";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  LuActivity,
  LuCheck,
  LuCircleAlert,
  LuCloudLightning,
  LuClock,
  LuList,
  LuMapPin,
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
import { Diagram, hour, useWeatherForecast } from "./Diagram";
import { Actions, read, Search, useLabels } from "./Controls";
import { pinnedAreas, placePinKey } from "./pins";
import { CivicShell, useNight } from "../CivicShell";
import type { MapStatus } from "./SylhetMap";

const MapView = dynamic(() => import("./SylhetMap"), { ssr: false });
function ThemedMap(props: Omit<React.ComponentProps<typeof MapView>, "dark">) {
  return <MapView {...props} dark={useNight()} />;
}

type Reading = {
  on: number;
  off: number;
  age?: number;
  lowConfidence: boolean;
};
type Vote = "on" | "off";
function verdict(reading?: Reading) {
  if (!reading || reading.lowConfidence || reading.on === reading.off)
    return "unknown";
  return reading.on > reading.off ? "on" : "off";
}

export default function Verdict({
  snapshot,
  fresh,
  samplePreview,
  initialTime,
  failed,
  unselectedNoticeFailed,
  refresh,
  refreshing,
}: {
  snapshot: AreaStatus | null;
  fresh: boolean;
  samplePreview: boolean;
  initialTime: number;
  failed: boolean;
  unselectedNoticeFailed: boolean;
  refresh: () => Promise<void>;
  refreshing: boolean;
}) {
  const { area, choose, open } = useSelectedArea();
  const accountId = useSession().user?.id;
  const [params] = useSearchParams();
  const areaPicker = useRef<HTMLButtonElement>(null);
  const { en, l, name, num } = useLabels();
  const [map, setMap] = useState(() => params.get("view") === "map");
  const [now, setNow] = useState(initialTime);
  const [revision, bump] = useState(0);
  const [lastRefresh, setLastRefresh] = useState(0);
  const [pins, setPins] = useState<string[]>([]);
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
        (!deepLink && (sampleMode || !area)
          ? (pinnedPlace ?? neighborhoods[0])
          : null));
  const sample =
    neighborhood && sampleMode ? sampleAreas[neighborhood.en] : null;
  const forecast = useWeatherForecast(revision, !sample);
  const data = snapshot && snapshot.area.id === area?.id ? snapshot : null;
  const community = fresh ? data?.community : undefined;
  const verifiedReading: Reading | undefined = community
    ? {
        on: community.with_power,
        off: community.without_power,
        age: community.latest_observed_at
          ? Math.max(
              0,
              Math.floor(
                (now - Date.parse(community.latest_observed_at)) / 60000,
              ),
            )
          : undefined,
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
    setPins(pinnedAreas(accountId));
    setPlacePins([]);
    try {
      const preferences: unknown = JSON.parse(
        read(placePinKey(accountId)) ?? "[]",
      );
      if (Array.isArray(preferences))
        setPlacePins(
          preferences.filter(
            (value): value is string => typeof value === "string",
          ),
        );
    } catch {
      // The overview also works with unavailable browser storage.
    }
  }, [accountId]);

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
      on: entry.on + Number(vote === "on"),
      off: entry.off + Number(vote === "off"),
      age: vote === "on" || vote === "off" ? 0 : entry.age,
      lowConfidence: entry.on + entry.off < 3,
    };
  }
  function selectNeighborhood(place: Neighborhood) {
    setLocality({ place, locationId: deepLink });
  }
  const hasConnection =
    !neighborhood || (!sample && verifiedPlace === neighborhood);
  const reading = neighborhood ? readingFor(neighborhood) : verifiedReading;
  const state = verdict(reading);
  const total = (reading?.on ?? 0) + (reading?.off ?? 0);
  const agreeing = Math.max(reading?.on ?? 0, reading?.off ?? 0);
  const ratio = total ? agreeing / total : 0;
  const confidence =
    ratio >= 0.75 && total >= 10
      ? l("উচ্চ", "High")
      : ratio >= 0.6 && total >= 5
        ? l("মাঝারি", "Medium")
        : l("কম", "Low");
  const StatusIcon = state === "on" ? LuZap : LuZapOff;
  const BadgeIcon =
    state === "on" ? LuCheck : state === "off" ? LuCircleAlert : LuActivity;
  const label = (value: ReturnType<typeof verdict>) =>
    value === "on"
      ? l("বিদ্যুৎ আছে", "Power on")
      : value === "off"
        ? l("বিদ্যুৎ নেই", "Power out")
        : l("নিশ্চিত তথ্য নেই", "Unconfirmed");
  const areaName = neighborhood
    ? l(neighborhood.bn, neighborhood.en)
    : area
      ? name(area)
      : l("সিলেট", "Sylhet");
  const ageLabel = (age: number) =>
    age === 0
      ? l("এইমাত্র", "Just now")
      : num(age) + l(" মিনিট আগে", " min ago");
  const upcomingWeather = forecast.data.filter(
    (point) =>
      point.time >= Math.floor(now / hour) * hour &&
      point.time < now + 2 * hour,
  );
  const showWeather = sample || upcomingWeather.some(({ storm }) => storm);
  const justRefreshed = lastRefresh > 0 && now - lastRefresh < 3000;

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

  function wardFor(place: Neighborhood) {
    if (sampleMode)
      return l("ওয়ার্ড ", "Ward ") + num(sampleAreas[place.en].ward);
    return place === verifiedPlace && area?.ancestor_names?.length
      ? area.ancestor_names[area.ancestor_names.length - 1]
      : l("ওয়ার্ড যাচাই হয়নি", "Ward unconfirmed");
  }

  return (
    <CivicShell>
      <section className="page-head">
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
        <Search
          select={(id) => void select(id)}
          selectNeighborhood={selectNeighborhood}
        />
      </section>

      <nav
        className="area-pills"
        aria-label={l("এলাকা নির্বাচন", "Choose area")}
      >
        {orderedPlaces.map((place) => (
          <button
            key={place.en}
            type="button"
            className={
              "area-pill neighborhood-pill" +
              (neighborhood === place ? " active" : "")
            }
            aria-pressed={neighborhood === place}
            onClick={() => selectNeighborhood(place)}
          >
            <span
              className={"status-dot dot-" + verdict(readingFor(place))}
              aria-hidden
            />
            {placePins.includes("place:" + place.en) && (
              <LuPin size={16} aria-hidden />
            )}
            {l(place.bn, place.en)}
          </button>
        ))}
        <button
          className="area-pill area-picker-pill"
          type="button"
          ref={areaPicker}
          onClick={(event) => open(event.currentTarget)}
        >
          {l("সব এলাকা", "All areas")}
        </button>
      </nav>

      <section className="hero-card" data-status={state} data-sample={!!sample}>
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
            {sample || data?.instance_mode === "demo" ? (
              <span>{l("নমুনা", "Sample")}</span>
            ) : (
              <span className="verdict-live-badge">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="4.35" fill="currentColor" />
                  <path d="M10.75 9.6v4.8l3.75-2.4Z" fill="white" />
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="1.6"
                  >
                    <path
                      className="verdict-live-wave"
                      d="M6.7 7.1a7.5 7.5 0 0 0 0 9.8m10.6-9.8a7.5 7.5 0 0 1 0 9.8"
                    />
                    <path
                      className="verdict-live-wave verdict-live-wave-outer"
                      d="M3.9 4.6a11.3 11.3 0 0 0 0 14.8m16.2-14.8a11.3 11.3 0 0 1 0 14.8"
                    />
                  </g>
                </svg>
                LIVE
              </span>
            )}
            {reading?.age !== undefined ? (
              <span>{ageLabel(reading.age)}</span>
            ) : !fresh && data?.retrieved_at && !sample ? (
              <span>
                {l("শেষ আপডেট ", "Last update ") + shortTime(data.retrieved_at)}
              </span>
            ) : null}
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
          <div className="hero-reading" role="status">
            {(state !== "unknown" || total >= 3) && (
              <div className="hero-meta-row">
                <span className={"status-chip " + state}>
                  <BadgeIcon size={16} aria-hidden />
                  {state === "on"
                    ? l("স্বাভাবিক", "Normal")
                    : state === "off"
                      ? l("বিভ্রাট", "Outage")
                      : l("তথ্য কম", "Limited data")}
                </span>
                <span className="hero-consensus">
                  {total < 3
                    ? l("রিপোর্ট কম", "Too few reports")
                    : l(
                        `${num(total)} জনের মধ্যে ${num(agreeing)} জন একমত · নির্ভরযোগ্যতা ${confidence}`,
                        `${num(agreeing)} of ${num(total)} agree · Confidence ${confidence}`,
                      )}
                </span>
              </div>
            )}
            <h2 className="hero-headline">{areaName}</h2>
            <p className="verdict-status-line">
              {state === "unknown"
                ? l(
                    "বিদ্যুতের অবস্থা এখনো নিশ্চিত নয়",
                    "Electricity status is not yet confirmed",
                  )
                : label(state)}
            </p>
            <p
              className="hero-desc"
              hidden={!sample && (state === "unknown" || (!reading && !failed))}
            >
              {reading
                ? l(
                    "গত " +
                      num(sample ? 30 : (community?.window_minutes ?? 30)) +
                      " মিনিটের রিপোর্টের ভিত্তিতে",
                    "Based on reports from the last " +
                      num(sample ? 30 : (community?.window_minutes ?? 30)) +
                      " minutes",
                  )
                : failed
                  ? l(
                      "তথ্য আনতে সমস্যা হয়েছে। আবার চেষ্টা করুন।",
                      "Update failed. Try refreshing.",
                    )
                  : null}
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
          </div>
        </div>

        {showWeather && (
          <a
            className="hero-weather"
            href="https://www.bmd.gov.bd/web/en/warning"
            target="_blank"
            rel="noreferrer"
          >
            <LuCloudLightning size={18} aria-hidden />
            <span>
              {l(
                "পরের ২ ঘণ্টায় ঝড়ের সম্ভাবনা। ফোন চার্জ দিয়ে রাখুন।",
                "Storms are possible in the next two hours. Keep your phone charged.",
              )}{" "}
              <small>
                {sample
                  ? l("(নমুনা · BMD সতর্কতা)", "(Sample · BMD warning)")
                  : "(Open-Meteo)"}
              </small>
            </span>
          </a>
        )}

        <div className="hero-action-bar">
          <p className="report-prompt">
            {l(
              "আপনার বাসায় এখন কী অবস্থা? এক ট্যাপে জানান:",
              "How is your connection? Report with one tap:",
            )}
          </p>
          <Actions
            neighborhood={neighborhood ?? undefined}
            sample={!!sample}
            key={neighborhood?.en ?? area?.id}
            pins={neighborhood ? placePins : pins}
            update={neighborhood ? setPlacePins : setPins}
          />
        </div>
        <div className="report-actions">
          {sample && neighborhood ? (
            <>
              {(
                [
                  ["on", LuZap, l("বিদ্যুৎ আছে", "Power on")],
                  ["off", LuZapOff, l("বিদ্যুৎ নেই", "Power out")],
                  state === "on"
                    ? ([
                        null,
                        LuActivity,
                        l("বারবার যাচ্ছে-আসছে", "Power fluctuating"),
                      ] as const)
                    : (["off", LuClock, l("এখনো আসেনি", "Still out")] as const),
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
                      if (areaPicker.current) open(areaPicker.current);
                    }
                  : undefined
              }
            />
          )}
        </div>
      </section>

      <section className="bottom-grid">
        <Diagram
          en={en}
          now={now}
          data={hasConnection ? data : null}
          unselectedNoticeFailed={unselectedNoticeFailed}
          fresh={hasConnection && fresh}
          weather={forecast.data}
          weatherLoading={forecast.loading}
          sample={!!sample}
          sampleTime={initialTime}
          power={state}
          onRetry={() => void reload()}
        />
        <article className="panel">
          <div className="panel-head">
            <h3 className="panel-title">{l("পাশের এলাকা", "Nearby areas")}</h3>
            <div className="seg-toggle">
              <button
                type="button"
                aria-pressed={!map}
                className={"seg-btn" + (!map ? " active" : "")}
                onClick={() => setMap(false)}
              >
                <LuList size={14} aria-hidden /> {l("তালিকা", "List")}
              </button>
              <button
                type="button"
                aria-pressed={map}
                className={"seg-btn" + (map ? " active" : "")}
                onClick={() => setMap(true)}
              >
                <LuMapPin size={14} aria-hidden /> {l("মানচিত্র", "Map")}
              </button>
            </div>
          </div>
          {map ? (
            <ThemedMap
              en={en}
              selected={neighborhood ?? undefined}
              statuses={
                Object.fromEntries(
                  neighborhoods.map((place) => [
                    place.en,
                    verdict(readingFor(place)),
                  ]),
                ) as Record<Neighborhood["en"], MapStatus>
              }
              onSelect={selectNeighborhood}
            />
          ) : (
            <div className="nearby-list">
              {orderedPlaces.map((place) => {
                const stats = readingFor(place);
                const status = verdict(stats);
                return (
                  <button
                    key={place.en}
                    type="button"
                    className={
                      "nearby-row" + (neighborhood === place ? " selected" : "")
                    }
                    aria-pressed={neighborhood === place}
                    onClick={() => {
                      selectNeighborhood(place);
                      window.scrollTo({ top: 0, behavior: "auto" });
                    }}
                  >
                    <span className="nearby-left">
                      <span
                        className={"status-dot dot-" + status}
                        aria-hidden
                      />
                      <span>
                        <span className="nearby-name">
                          {placePins.includes("place:" + place.en) && (
                            <LuPin size={14} aria-hidden />
                          )}
                          {l(place.bn, place.en)}
                        </span>
                        <span className="nearby-sub">
                          {wardFor(place)}
                          {stats?.age !== undefined &&
                            " · " + ageLabel(stats.age)}
                        </span>
                      </span>
                    </span>
                    <span className="nearby-right">
                      <span className="nearby-votes tabular">
                        {stats
                          ? num(Math.max(stats.on, stats.off)) +
                            "/" +
                            num(stats.on + stats.off) +
                            l(" একমত", " agree")
                          : l("০ রিপোর্ট", "0 reports")}
                      </span>
                      <span className={"row-pill " + status}>
                        {label(status)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </article>
      </section>
    </CivicShell>
  );
}
