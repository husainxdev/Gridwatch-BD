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
  LuCircleHelp,
  LuClock,
  LuCloudLightning,
  LuList,
  LuMapPin,
  LuPin,
  LuRefreshCw,
  LuZap,
  LuZapOff,
} from "react-icons/lu";
import { useSelectedArea } from "../selected-area";
import { Link, useSearchParams } from "../navigation";
import type { AreaStatus } from "../evidence-types";
import { QuickReport } from "../components/QuickReport";
import { Diagram, hour, useWeatherForecast } from "./Diagram";
import { Actions, read, Search, useLabels } from "./Controls";
import { pinnedAreas } from "./pins";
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
type Vote = "on" | "off" | "fluctuating";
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
  refresh,
  refreshing,
}: {
  snapshot: AreaStatus | null;
  fresh: boolean;
  samplePreview: boolean;
  initialTime: number;
  failed: boolean;
  refresh: () => Promise<void>;
  refreshing: boolean;
}) {
  const { area, choose, open } = useSelectedArea();
  const [params] = useSearchParams();
  const areaPicker = useRef<HTMLButtonElement>(null);
  const { en, l, name, num } = useLabels();
  const [map, setMap] = useState(() => params.get("view") === "map");
  const [now, setNow] = useState(initialTime);
  const [revision, bump] = useState(0);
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
  const neighborhood =
    locality && locality.locationId === deepLink
      ? locality.place
      : (sharedPlace ??
        (!deepLink && (sampleMode || !area) ? neighborhoods[0] : null));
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
    setPins(pinnedAreas());
    try {
      const preferences: unknown = JSON.parse(
        read("gridwatch-place-pins") ?? "[]",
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
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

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
    state === "unknown" || ratio < 0.65
      ? l("কম", "Low")
      : ratio >= 0.8 && total >= 8
        ? l("উচ্চ", "High")
        : l("মাঝারি", "Medium");
  const StatusIcon =
    state === "on" ? LuZap : state === "off" ? LuZapOff : LuCircleHelp;
  const BadgeIcon =
    state === "on" ? LuCheck : state === "off" ? LuCircleAlert : LuCircleHelp;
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
  const severeRain = sample
    ? 72
    : Math.max(0, ...upcomingWeather.map(({ rain }) => rain ?? 0));
  const showWeather = sample || upcomingWeather.some(({ storm }) => storm);

  async function select(id: string) {
    setLocality(null);
    try {
      await choose(id);
    } catch {
      toast.error(l("এলাকা বদলানো যায়নি", "Could not switch areas"));
    }
  }

  async function reload() {
    setNow(Date.now());
    if (sample) return;
    bump((value) => value + 1);
    await refresh();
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
            {l("বিদ্যুৎ সরবরাহ পরিস্থিতি", "Electricity supply status")}
          </h1>
          <p className="page-sub">
            {l(
              "ঘোষিত শিডিউল ও বাসিন্দাদের জমা দেওয়া রিপোর্টের ভিত্তিতে হালনাগাদ",
              "Based on announced schedules and resident reports",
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
        {neighborhoods.map((place) => (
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
        <div className="hero-live-bar">
          <div className="live-pill">
            {reading?.age !== undefined ? (
              <>
                <span className="live-dot" aria-hidden />
                {sample || data?.instance_mode === "demo"
                  ? l("নমুনা", "Sample")
                  : l("লাইভ", "Live")}
                {" · "}
                {ageLabel(reading.age)}
              </>
            ) : (
              l("এলাকার পরিস্থিতি", "Neighborhood status")
            )}
          </div>
          <button
            className="btn-refresh"
            type="button"
            disabled={!sample && refreshing}
            onClick={() => void reload()}
          >
            <LuRefreshCw size={16} aria-hidden /> {l("রিফ্রেশ", "Refresh")}
          </button>
        </div>

        <div className="hero-main">
          <div className="hero-icon-wrap">
            <StatusIcon size={28} aria-hidden />
          </div>
          <div aria-live="polite">
            <div className="hero-meta-row">
              <span className={"status-chip " + state}>
                <BadgeIcon size={16} aria-hidden />
                {state === "on"
                  ? l("স্বাভাবিক", "Normal")
                  : state === "off"
                    ? l("বিভ্রাট", "Outage")
                    : l("অনিশ্চিত", "Unconfirmed")}
              </span>
              <span className="meta-caption">
                {total > 0
                  ? l(
                      num(total) +
                        " জনের মধ্যে " +
                        num(agreeing) +
                        " জন একমত · নির্ভরযোগ্যতা ",
                      num(agreeing) +
                        " of " +
                        num(total) +
                        " agree · Confidence ",
                    ) + confidence
                  : l("সাম্প্রতিক রিপোর্ট নেই", "No recent reports")}
              </span>
            </div>
            <h2 className="hero-headline">
              {areaName} — {label(state)}
            </h2>
            <p className="hero-desc">
              {reading && total > 0
                ? l(
                    "গত " +
                      num(sample ? 30 : (community?.window_minutes ?? 30)) +
                      " মিনিটে " +
                      num(reading.on) +
                      " জন বিদ্যুৎ থাকার এবং " +
                      num(reading.off) +
                      " জন না থাকার রিপোর্ট করেছেন।",
                    num(reading.on) +
                      " reported power on and " +
                      num(reading.off) +
                      " reported an outage.",
                  )
                : !neighborhood && failed
                  ? l(
                      "তথ্য আনতে সমস্যা হয়েছে। রিফ্রেশ করুন।",
                      "Update failed. Refresh to retry.",
                    )
                  : l(
                      "এই এলাকার সরবরাহ নিশ্চিত করার মতো রিপোর্ট পাওয়া যায়নি।",
                      "Power supply has yet to be confirmed by reports.",
                    )}
              {sample && (
                <span className="sample-caption">
                  {l("নমুনা তথ্য", "Sample data")}
                </span>
              )}
              <Link
                className="sample-caption"
                to={sample ? "/?preview=live" : "/?preview=sample"}
              >
                {sample
                  ? l("বাস্তব তথ্য দেখুন", "View live data")
                  : l("নমুনা দেখুন", "View sample")}
              </Link>
            </p>
            {showWeather && (
              <a className="hero-weather" href="#schedule-panel">
                <LuCloudLightning size={17} aria-hidden />
                {l(
                  "পরের ২ ঘণ্টায় বৃষ্টির সম্ভাবনা ",
                  "Rain chance in the next 2 hours ",
                )}
                {num(severeRain)}%
              </a>
            )}
          </div>
        </div>

        <dl className="hero-metadata">
          <div>
            <dt>{l("এলাকা / ওয়ার্ড", "Area / ward")}</dt>
            <dd>{neighborhood ? wardFor(neighborhood) : areaName}</dd>
          </div>
          <div>
            <dt>{l("সংযোগ এলাকা / ফিডার", "Connection area / feeder")}</dt>
            <dd>
              {sample
                ? l(
                    "বিভাগ-" + num(1) + " · ফিডার-" + (en ? "04" : "০৪"),
                    "Division 1 · Feeder 04",
                  )
                : l("ফিডার নিশ্চিত নয়", "Feeder unconfirmed")}
            </dd>
          </div>
        </dl>

        <div className="hero-action-bar">
          <span className="report-prompt">
            {l(
              "আপনার বাসায় এখন কী অবস্থা? এক ট্যাপে জানান:",
              "Report your connection with one tap:",
            )}
          </span>
          <Actions
            sample={!!sample}
            neighborhood={neighborhood ?? undefined}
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
                  [
                    state === "on" ? "fluctuating" : "off",
                    state === "on" ? LuActivity : LuClock,
                    state === "on"
                      ? l("বারবার যাচ্ছে-আসছে", "Power fluctuating")
                      : l("এখনো আসেনি", "Still out"),
                  ],
                ] as const
              ).map(([vote, Icon, text], index) => (
                <button
                  type="button"
                  className="btn-report"
                  key={text}
                  data-report={["on", "off", "other"][index]}
                  onClick={() => {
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
          fresh={hasConnection && fresh}
          weather={forecast.data}
          weatherLoading={forecast.loading}
          sample={!!sample}
          sampleTime={initialTime}
          power={state}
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
              {neighborhoods.map((place) => {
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
                    onClick={() => selectNeighborhood(place)}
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
