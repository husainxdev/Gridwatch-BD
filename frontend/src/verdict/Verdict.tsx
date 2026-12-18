"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  LuCloudLightning,
  LuZap,
  LuMoon,
  LuSun,
  LuRefreshCw,
  LuList,
  LuMapPin,
} from "react-icons/lu";
import { useSelectedArea } from "../selected-area";
import { useLanguage } from "../language";
import { usePolling } from "../polling";
import { api, type Location } from "../client";
import type { AreaStatus, CommunitySummary } from "../evidence-types";
import { QuickReport } from "../components/QuickReport";
import { useCommunityFreshness } from "../components/LiveAreaStatus";
import { Diagram, hour, useSylhetWeather } from "./Diagram";
import NightConstellation from "./NightConstellation";
import { Actions, Search, read, store, useLabels } from "./Controls";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "./verdict.css";
import "./compact.css";

const MapView = dynamic(() => import("./SylhetMap"), {
  ssr: false,
  loading: () => <div role="status">…</div>,
});
function verdict(s?: CommunitySummary | null) {
  return !s || s.low_confidence || s.with_power === s.without_power
    ? "unknown"
    : s.with_power > s.without_power
      ? "on"
      : "off";
}
function Meter({ summary: s }: { summary?: CommunitySummary }) {
  const { l, num } = useLabels();
  const on = s?.with_power ?? 0,
    off = s?.without_power ?? 0,
    total = on + off,
    count = Math.max(on, off);
  const ratio = total ? Math.round((100 * count) / total) / 100 : 0;
  const color =
    "var(--" + (verdict(s) === "unknown" ? "unk" : verdict(s)) + "-color)";
  const label = l("রিপোর্ট ঐকমত্য মিটার", "Report consensus");
  return (
    <div className="arc-meter-box">
      <div className="arc-meter-label">{label}</div>
      <svg
        className="arc-svg"
        viewBox="0 0 180 100"
        role="img"
        aria-label={
          label + " " + (total ? num(Math.round(100 * ratio)) + "%" : "--")
        }
      >
        <g stroke="var(--border-strong)" strokeWidth="1.5" opacity=".7">
          {Array.from({ length: 17 }, (_, i) => (
            <line
              key={i}
              x1="16"
              y1="86"
              x2="12"
              y2="86"
              transform={"rotate(" + i * 11.25 + " 90 86)"}
            />
          ))}
        </g>
        <path className="arc-track" d="M 22 86 A 68 68 0 0 1 158 86" />
        {total > 0 && (
          <path
            className="arc-fill"
            d="M 22 86 A 68 68 0 0 1 158 86"
            style={{ stroke: color }}
            strokeDasharray="213.6"
            strokeDashoffset={213.6 * (1 - ratio)}
          />
        )}
        <text x="90" y="68" textAnchor="middle" className="arc-val">
          {total ? num(Math.round(100 * ratio)) + "%" : "--"}
        </text>
        <text x="90" y="86" textAnchor="middle" className="arc-sub">
          {total
            ? num(count) + "/" + num(total) + l(" একমত", " agree")
            : l("তথ্য কম", "Low data")}
        </text>
      </svg>
      <div className="arc-foot">
        {l("নির্ভরযোগ্যতা:", "Confidence:")}{" "}
        <span className="arc-tier">
          {s?.low_confidence || !total || ratio < 0.65
            ? l("কম", "Low")
            : ratio >= 0.8 && total >= 8
              ? l("উচ্চ", "High")
              : l("মাঝারি", "Medium")}
        </span>
      </div>
    </div>
  );
}
function reportAge(
  now: number,
  stamp: string,
  num: (v: number) => string,
  l: (bn: string, en: string) => string,
) {
  const minutes = Math.floor((now - Date.parse(stamp)) / 60000);
  return minutes < 1
    ? l("এক মিনিটের কম আগে", "Under a minute ago")
    : num(minutes) + l(" মিনিট আগে", " min ago");
}
function AreaButton({
  a,
  selected,
  summary,
  select,
  pinned,
  pill,
  revision,
  now,
}: {
  a: Location;
  selected: boolean;
  summary?: CommunitySummary;
  select: (id: string) => void;
  pinned: boolean;
  pill: boolean;
  revision: number;
  now: number;
}) {
  const { l, name, num } = useLabels();
  const query = usePolling<CommunitySummary>(
    selected ? null : "/api/reports/summary?location_id=" + a.id,
    "public",
  );
  const fresh = useCommunityFreshness(query.data, query.stale);
  const refreshRow = query.refresh;
  useEffect(() => {
    if (revision && !selected && pill) void refreshRow();
  }, [revision, selected, pill, refreshRow]);
  const s = selected ? summary : fresh ? query.data : null;
  const state = verdict(s);
  const dot = <span className={"status-dot dot-" + state} />;
  const title = (pinned ? "📌 " : "") + name(a);
  if (pill)
    return (
      <button
        className={"area-pill" + (selected ? " active" : "")}
        aria-pressed={selected}
        onClick={() => select(a.id)}
      >
        {dot}
        {title}
      </button>
    );
  return (
    <button
      className={"nearby-row" + (selected ? " selected" : "")}
      onClick={() => select(a.id)}
    >
      <span className="nearby-left">
        {dot}
        <span>
          <span className="nearby-name">{title}</span>
          <span className="nearby-sub">
            {s?.latest_observed_at
              ? reportAge(now, s.latest_observed_at, num, l)
              : query.error
                ? l("আবার চেষ্টা করুন", "Retry")
                : l("সাম্প্রতিক রিপোর্ট নেই", "No recent reports")}
          </span>
        </span>
      </span>
      <span className="nearby-right">
        <span className="nearby-votes tabular">
          {s?.unique_reporters
            ? num(Math.max(s.with_power, s.without_power)) +
              "/" +
              num(s.unique_reporters)
            : "—"}
        </span>
        <span className={"row-pill " + state}>
          {state === "unknown"
            ? l("নিশ্চিত তথ্য নেই", "Unconfirmed")
            : state === "on"
              ? l("বিদ্যুৎ আছে", "Power On")
              : l("বিদ্যুৎ নেই", "Power Out")}
        </span>
      </span>
    </button>
  );
}
type Props = {
  snapshot: AreaStatus | null;
  fresh: boolean;
  loading: boolean;
  failed: boolean;
  refresh: () => Promise<void>;
  refreshing: boolean;
};
export default function Verdict({
  snapshot,
  fresh,
  loading,
  failed,
  refresh,
  refreshing,
}: Props) {
  const { area, choose, open } = useSelectedArea();
  const lang = useLanguage();
  const { en, l, name, num } = useLabels();
  const [dark, setDark] = useState(false),
    [map, setMap] = useState(false),
    [now, setNow] = useState(0),
    [revision, bump] = useState(0);
  const [pins, setPins] = useState<string[]>([]),
    [saved, setSaved] = useState<Location[]>([]);
  const directory = usePolling<{ items: Location[] }>(
    "/api/locations?kind=ward&status=verified&page_size=50",
    "public",
  );
  const weather = useSylhetWeather(revision);
  useEffect(() => {
    setDark(read("gw_v2_theme") === "dark");
    try {
      const ids = JSON.parse(read("gw_v2_pinned") || "[]");
      if (Array.isArray(ids))
        setPins(
          ids.filter(
            (x) => typeof x === "string" && /^[a-f0-9-]{36}$/i.test(x),
          ),
        );
    } catch {}
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!directory.data) return;
    const c = new AbortController();
    const missing = pins
      .filter((id) => !directory.data?.items.some((x) => x.id === id))
      .slice(0, 6);
    void Promise.all(
      missing.map((id) =>
        api<Location>(
          "/api/locations/" + id,
          { signal: c.signal },
          false,
        ).catch(() => null),
      ),
    ).then((rows) => {
      if (!c.signal.aborted) setSaved(rows.filter((x): x is Location => !!x));
    });
    return () => c.abort();
  }, [pins, directory.data]);
  const areas = [
    ...new Map(
      [...(area ? [area] : []), ...saved, ...(directory.data?.items ?? [])].map(
        (x) => [x.id, x],
      ),
    ).values(),
  ]
    .sort(
      (a, b) =>
        (pins.indexOf(a.id) + 1 || Infinity) -
        (pins.indexOf(b.id) + 1 || Infinity),
    )
    .slice(0, 6);
  if (area && !areas.some((x) => x.id === area.id)) areas[5] = area;
  const data = snapshot && snapshot.area.id === area?.id ? snapshot : null;
  const s = fresh ? data?.community : undefined,
    state = verdict(s);
  const age = s?.latest_observed_at
    ? Math.max(0, Math.floor((now - Date.parse(s.latest_observed_at)) / 60000))
    : null;
  const since = s?.latest_observed_at
    ? reportAge(now, s.latest_observed_at, num, l)
    : "";
  const total = s ? s.with_power + s.without_power : 0;
  const forecast = weather.filter(
    (w) =>
      w.time >= Math.floor(now / hour) * hour &&
      w.time < Math.floor(now / hour) * hour + 2 * hour,
  );
  const rain = forecast.flatMap((w) => (w.rain === null ? [] : [w.rain]));
  function select(id: string) {
    if (id !== area?.id)
      void choose(id).catch(() =>
        toast.error(l("এলাকা বদলানো যায়নি", "Could not switch areas")),
      );
  }
  async function reload() {
    bump((x) => x + 1);
    await Promise.all([refresh(), directory.refresh()]);
  }
  const list = (pill: boolean) =>
    areas.map((a) => (
      <AreaButton
        key={a.id}
        a={a}
        selected={area?.id === a.id}
        pinned={pins.includes(a.id)}
        summary={s}
        select={select}
        pill={pill}
        revision={revision}
        now={now}
      />
    ));
  const full = "/?view=full" + (area ? "&location_id=" + area.id : "");
  return (
    <div id="gw" data-theme={dark ? "dark" : "light"} lang={en ? "en" : "bn"}>
      <NightConstellation dark={dark} />
      <div className="app-shell">
        <header className="topbar">
          <div className="topbar-inner">
            <a className="brand" href={full}>
              <span className="brand-icon">
                <LuZap size={18} />
              </span>
              <span className="brand-name">GridWatch BD</span>
              <span className="city-pill">{l("সিলেট", "Sylhet")}</span>
            </a>
            <div className="top-actions">
              <span className="live-pill">
                {data?.instance_mode === "demo" ? (
                  l("নমুনা", "Demo")
                ) : s &&
                  total &&
                  since &&
                  age !== null &&
                  age < s.window_minutes ? (
                  <>
                    <span className="live-dot" />
                    {l("লাইভ · ", "Live · ") + since}
                  </>
                ) : (
                  l("রিপোর্টের অপেক্ষায়", "Awaiting reports")
                )}
              </span>
              <button
                className={"btn-refresh" + (refreshing ? " spinning" : "")}
                aria-label={l("রিফ্রেশ", "Refresh")}
                disabled={refreshing}
                onClick={reload}
              >
                <LuRefreshCw size={14} />
                <span>{l("রিফ্রেশ", "Refresh")}</span>
              </button>
              <button
                className="icon-btn"
                id="lang-toggle"
                onClick={() => lang.choose(en ? "bn" : "en")}
              >
                {en ? "বাং" : "EN"}
              </button>
              <button
                className="icon-btn"
                id="theme-toggle"
                aria-label={l("রাতের মোড", "Night mode")}
                aria-pressed={dark}
                onClick={() => {
                  setDark(!dark);
                  store("gw_v2_theme", dark ? "light" : "dark");
                }}
              >
                {dark ? <LuSun size={16} /> : <LuMoon size={16} />}
              </button>
            </div>
          </div>
        </header>
        <main className="container">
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
            <Search select={select} />
          </section>
          <nav
            className="area-pills"
            aria-label={l("এলাকা নির্বাচন", "Choose area")}
          >
            {list(true)}
            {!total && !loading && areas.length > 0 && (
              <a className="area-pill sample-link" href="/design-preview">
                {l("জিন্দাবাজার · নমুনা", "Zindabazar · Demo")}
              </a>
            )}
            {!areas.length && (
              <button
                className="area-pill"
                onClick={(e) => open(e.currentTarget)}
              >
                {directory.loading ? "…" : l("এলাকা বেছে নিন", "Choose area")}
              </button>
            )}
          </nav>
          <section className="hero-card" data-status={state}>
            <div className="hero-top">
              <div className="hero-main">
                <div className="hero-icon-wrap">
                  <span className="pulse-ring" />
                  <LuZap size={26} />
                </div>
                <div aria-live="polite">
                  <div className="hero-meta-row">
                    <span className={"status-chip " + state}>
                      {state === "unknown"
                        ? l("? নিশ্চিত তথ্য নেই", "? Unverified")
                        : state === "on"
                          ? l("✓ স্বাভাবিক", "✓ Power On")
                          : l("✕ বিদ্যুৎ বিচ্ছিন্ন", "✕ Power Outage")}
                    </span>
                    <span className="meta-caption">
                      {s && total
                        ? (s.low_confidence
                            ? l(
                                "মাত্র " + num(total) + "টি রিপোর্ট",
                                "Only " + num(total) + " reports",
                              )
                            : l(
                                num(total) +
                                  " জনের মধ্যে " +
                                  num(Math.max(s.with_power, s.without_power)) +
                                  " জন একমত",
                                num(Math.max(s.with_power, s.without_power)) +
                                  " of " +
                                  num(total) +
                                  " agreed",
                              )) +
                          " · " +
                          since
                        : l("বাসিন্দাদের রিপোর্ট", "Resident reports")}
                    </span>
                  </div>
                  <h2 className="hero-headline">
                    {loading
                      ? l("তথ্য আসছে…", "Loading…")
                      : !area
                        ? l("এলাকা বেছে নিন", "Choose your area")
                        : name(area) +
                          " — " +
                          (state === "unknown"
                            ? l("নিশ্চিত তথ্য নেই", "Status Unconfirmed")
                            : state === "on"
                              ? l("বিদ্যুৎ আছে", "Power on")
                              : l("বিদ্যুৎ নেই", "Power out"))}
                  </h2>
                  <p className="hero-desc">
                    {s && total
                      ? l(
                          "গত " +
                            num(s.window_minutes) +
                            " মিনিটে " +
                            num(s.with_power) +
                            " জন বাসিন্দা বিদ্যুৎ থাকার এবং " +
                            num(s.without_power) +
                            " জন না থাকার রিপোর্ট করেছেন।",
                          num(s.window_minutes) +
                            " min · " +
                            num(s.with_power) +
                            " reported power on, " +
                            num(s.without_power) +
                            " reported power off.",
                        )
                      : failed
                        ? l(
                            "তথ্য আনতে সমস্যা হয়েছে। রিফ্রেশ করুন।",
                            "Update failed. Refresh to retry.",
                          )
                        : l(
                            "আপনার এলাকার অবস্থা জানাতে নিচের বোতাম চাপুন।",
                            "Use the buttons below to report your connection.",
                          )}
                  </p>
                  <button
                    className="weather-pill"
                    onClick={() =>
                      document
                        .getElementById("schedule-panel")
                        ?.scrollIntoView({ block: "center" })
                    }
                  >
                    <LuCloudLightning size={15} />
                    {forecast.some((x) => x.storm)
                      ? l("বজ্রঝড়ের পূর্বাভাস · ", "Storm forecast · ")
                      : ""}
                    {rain.length === 2
                      ? l(
                          "পরের ২ ঘণ্টায় বৃষ্টির সম্ভাবনা সর্বোচ্চ ",
                          "Peak rain chance over two hours ",
                        ) +
                        num(Math.max(...rain)) +
                        "%"
                      : l(
                          "সিলেটের আবহাওয়া ও সতর্কতা দেখুন",
                          "Sylhet weather & warnings",
                        )}
                  </button>
                </div>
              </div>
              <Meter summary={s} />
            </div>
            <div className="hero-stats">
              {[
                [l("এলাকা / ওয়ার্ড", "Area / ward"), area ? name(area) : "—"],
                [
                  l("সংযোগ এলাকা / ফিডার", "Feeder"),
                  l("যাচাই হয়নি", "Unverified"),
                ],
                [
                  l("গত ২৪ ঘণ্টায় বিদ্যুৎ", "Power in last 24 hours"),
                  l("তথ্য নেই", "Unavailable"),
                ],
              ].map(([label, value]) => (
                <div className="stat-cell" key={label}>
                  <div className="stat-label">{label}</div>
                  <div className="stat-value">{value}</div>
                </div>
              ))}
            </div>
            <div className="hero-action-bar">
              <span className="report-prompt">
                {l(
                  "আপনার বাসায় এখন কী অবস্থা? এক ট্যাপে জানান:",
                  "Report your connection with one tap:",
                )}
              </span>
              <div className="report-actions">
                <QuickReport key={area?.id} inline onReport={reload} />
                <Actions
                  key={"prefs-" + area?.id}
                  pins={pins}
                  update={setPins}
                />
              </div>
            </div>
          </section>
          <section className="bottom-grid">
            {now > 0 ? (
              <Diagram
                en={en}
                now={now}
                data={data}
                fresh={fresh}
                weather={weather}
              />
            ) : (
              <article className="panel">…</article>
            )}
            <article className="panel">
              <div className="panel-head">
                <h3 className="panel-title">
                  {l("পাশের এলাকা", "Nearby areas")}
                </h3>
                <div className="seg-toggle">
                  {[false, true].map((v) => (
                    <button
                      key={String(v)}
                      aria-pressed={map === v}
                      className={"seg-btn" + (map === v ? " active" : "")}
                      onClick={() => setMap(v)}
                    >
                      {v ? (
                        <>
                          <LuMapPin size={14} />
                          {l("মানচিত্র", "Map")}
                        </>
                      ) : (
                        <>
                          <LuList size={14} />
                          {l("তালিকা", "List")}
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>
              {map ? (
                <MapView dark={dark} en={en} />
              ) : (
                <div className="nearby-list">
                  {areas.length
                    ? list(false)
                    : directory.loading
                      ? "…"
                      : l("এলাকা খুঁজুন বা রিফ্রেশ করুন", "Search or refresh")}
                </div>
              )}
            </article>
          </section>
          <footer className="site-footer">
            <span>
              {l(
                "তথ্য সূত্র: বিদ্যুৎ অফিসের নোটিশ, Open-Meteo ও বাসিন্দাদের রিপোর্ট",
                "Sources: utility notices, Open-Meteo & resident reports",
              )}{" "}
              · <a href="/design-preview">{l("নমুনা দেখুন", "View demo")}</a> ·{" "}
              <a href={full}>{l("সব সেবা", "All services")}</a>
            </span>
            <div className="emergency-nums">
              <a href="tel:999">
                {l("জরুরি ", "Emergency ")}
                <strong>{l("৯৯৯", "999")}</strong>
              </a>{" "}
              ·{" "}
              <a href="tel:16200">
                {l("অভিযোগ নম্বর: ", "Complaints: ")}
                <strong>{l("১৬২০০", "16200")}</strong>{" "}
                {l("(বিপিডিবি)", "(BPDB)")}
              </a>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
