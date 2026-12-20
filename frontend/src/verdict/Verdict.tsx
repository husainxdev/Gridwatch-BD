"use client";

import { AreaAtAGlance } from "../components/AreaAtAGlance";
import { LuPhoneCall, LuShieldAlert, LuClipboardList } from "react-icons/lu";
import { SylhetDistrictMap } from "./SylhetDistrictMap";

import { neighborhoods, type Neighborhood } from "./neighborhoods";
import { sampleAreas } from "./preview-data";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  LuActivity,
  LuCheck,
  LuCircleAlert,
  LuCloudLightning,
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
import { OfficeStats } from "./OfficeStats";
import { Actions, read, Search, useLabels } from "./Controls";
import { pinnedAreas, placePinKey } from "./pins";
import { CivicShell } from "../CivicShell";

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
  const { area, choose } = useSelectedArea();
  const accountId = useSession().user?.id;
  const [params] = useSearchParams();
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
        <span className="verdict-divider-orbit" aria-hidden="true">
          <svg viewBox="0 0 22 22" focusable="false">
            <circle className="verdict-orbit-track" cx="11" cy="11" r="7.5" />
            <g className="verdict-orbit-dots">
              <circle cx="11" cy="3.5" r="1.15" />
              <circle cx="17.5" cy="7.25" r="1.15" />
              <circle cx="17.5" cy="14.75" r="1.15" />
              <circle cx="11" cy="18.5" r="1.15" />
              <circle cx="4.5" cy="14.75" r="1.15" />
              <circle cx="4.5" cy="7.25" r="1.15" />
            </g>
          </svg>
        </span>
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
      </nav>

      <section
        className="hero-card"
        id="area-status-view"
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
        {neighborhood && !sample && (
          <div className="verdict-area-notices">
            <a
              href={
                hasConnection && data
                  ? "/notices?location_id=" + encodeURIComponent(data.area.id)
                  : "/notices#sylhet-offices"
              }
            >
              {l("বিদ্যুৎ অফিসের নোটিশ দেখুন", "See utility notices")}
            </a>
            {!hasConnection && (
              <small>
                {l(
                  "রিপোর্ট পাঠাতে আগে সার্চে আপনার যাচাই করা ওয়ার্ড বাছুন।",
                  "Choose your verified ward in search before sending a report.",
                )}
              </small>
            )}
          </div>
        )}
      </section>

      {(neighborhood
        ? placePins.includes("place:" + neighborhood.en)
        : area && pins.includes(area.id)) && (
        <section className="panel" style={{ padding: 20, marginBlock: 16 }}>
          <h2 className="panel-title">
            {l("আমার এলাকা", "My area")} · {areaName}
          </h2>
          {hasConnection &&
          data?.available &&
          data.area.id === area?.id &&
          data.instance_mode === "pilot" ? (
            <AreaAtAGlance
              snapshot={data}
              stale={!fresh || failed}
              communityFresh={fresh && !failed}
            />
          ) : (
            <p>
              {l(
                "কভারেজ নিশ্চিত নয় · ঘোষিত বন্ধের তথ্য নেই",
                "Coverage unconfirmed · No schedule data",
              )}
            </p>
          )}
          <p>
            {l(
              "যাচাইকৃত ফেরার সময় পাওয়া যায়নি।",
              "No verified restoration time available.",
            )}
          </p>
        </section>
      )}
      <section className="bottom-grid">
        <OfficeStats
          data={hasConnection && !sample ? data : null}
          now={now}
          failed={unselectedNoticeFailed || (hasConnection && failed)}
          onRetry={() => void reload()}
        />
        <section
          className="panel outage-help"
          id="outage-help"
          aria-labelledby="outage-title"
        >
          <h2 className="panel-title" id="outage-title">
            {l("বিদ্যুৎ গেলে কী করবেন?", "What to do during a power cut")}
          </h2>
          <div className="outage-help-grid">
            <article>
              <h3>
                <LuPhoneCall aria-hidden />
                {l("কোথায় জানাবেন", "Who to call")}
              </h3>
              <p>
                {l(
                  "বিপিডিবির গ্রাহক হলে সরাসরি অভিযোগ করুন। পল্লী বিদ্যুতের গ্রাহক হলে বিলের স্থানীয় অভিযোগ কেন্দ্রে ফোন করুন।",
                  "BPDB customers can call the complaints line. For Palli Bidyut, use the local number on your bill.",
                )}
              </p>
              <a className="btn btn-outline" href="tel:16200">
                {l("বিপিডিবি · ১৬২০০", "BPDB · 16200")}
              </a>
            </article>
            <article>
              <h3>
                <LuClipboardList aria-hidden />
                {l("ফোনের আগে", "Before calling")}
              </h3>
              <p>
                {l(
                  "বিলের গ্রাহক নম্বর, ঠিকানা ও কখন বিদ্যুৎ গেছে লিখে রাখুন। প্রতিবেশীদেরও বিদ্যুৎ গেছে কি না জানালে দপ্তরের কাজে সুবিধা হবে।",
                  "Have your customer number, address and the time the power went out ready. Mention whether neighbours are affected too.",
                )}
              </p>
              <a className="btn btn-outline" href="/notices#sylhet-offices">
                {l("দপ্তরের নোটিশ দেখুন", "Check office notices")}
              </a>
            </article>
            <article>
              <h3>
                <LuShieldAlert aria-hidden />
                {l("তার ছিঁড়ে পড়লে", "Fallen power lines")}
              </h3>
              <p>
                {l(
                  "তার ও আশপাশের জমে থাকা পানি থেকে দূরে থাকুন। অন্যদেরও দূরে রাখুন। আগুন লাগলে বা কেউ বিদ্যুৎস্পৃষ্ট হলে জরুরি সাহায্য নিন।",
                  "Stay away from the wire and nearby standing water. Keep others away. Call emergency services for a fire or electric shock.",
                )}
              </p>
              <a className="btn btn-outline" href="tel:999">
                {l("জরুরি সহায়তা · ৯৯৯", "Emergency · 999")}
              </a>
            </article>
          </div>
        </section>
        <div
          className="verdict-map-card"
          id="sylhet-neighborhood-map"
          ref={mapStage}
        >
          <SylhetDistrictMap />
        </div>
      </section>
    </CivicShell>
  );
}
