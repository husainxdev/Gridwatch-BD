import { useState, useEffect } from "react";
import { LuExternalLink } from "react-icons/lu";
import type { AreaStatus } from "../evidence-types";
import { api } from "../client";
import { sampleRain } from "./preview-data";
export type Weather = { time: number; rain: number | null; storm: boolean };
export function useSylhetWeather(revision: number) {
  return useWeatherForecast(revision).data;
}
export function useWeatherForecast(revision: number, enabled = true) {
  const [result, setResult] = useState<{
    data: Weather[];
    received: number;
    failed: boolean;
    revision: number;
  }>({ data: [], received: 0, failed: false, revision: -1 });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let pending = false;
    let last = 0;
    async function load() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await api<Weather[]>(
          "/sylhet-weather",
          { signal: controller.signal },
          false,
        );
        if (!controller.signal.aborted) {
          if (!Array.isArray(response) || !response.length)
            throw new Error("Unavailable");
          last = Date.now();
          setResult({
            failed: false,
            data: response,
            received: last,
            revision,
          });
        }
      } catch {
        if (!controller.signal.aborted)
          setResult((old) => ({ ...old, failed: true, revision }));
      } finally {
        pending = false;
      }
    }
    void load();
    const timer = setInterval(load, 900000);
    const resume = () => {
      if (Date.now() - last >= 900000) void load();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      controller.abort();
    };
  }, [revision, enabled]);
  return { ...result, loading: result.revision !== revision };
}
export const hour = 3600000;
export function Diagram({
  en,
  now,
  data,
  unselectedNoticeFailed,
  fresh,
  weather,
  weatherLoading,
  sample,
  sampleTime,
  onRetry,
}: {
  en: boolean;
  now: number;
  fresh: boolean;
  data: AreaStatus | null;
  unselectedNoticeFailed: boolean;
  weather: Weather[];
  weatherLoading: boolean;
  sample: boolean;
  sampleTime: number;
  onRetry: () => void;
}) {
  const [powerPick, setPowerPick] = useState<number | null>(null);
  const [orbitPaused, setOrbitPaused] = useState(false);
  const [rainPick, setRainPick] = useState<number | null>(null);
  const l = (bn: string, eng: string) => (en ? eng : bn);
  const num = (v: number) => v.toLocaleString(en ? "en" : "bn");
  const clock = (time: number) =>
    new Date(time).toLocaleTimeString(en ? "en-GB" : "bn-BD", {
      timeZone: "Asia/Dhaka",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  const sampleStart = Math.floor(sampleTime / 60000) * 60000 + 150 * 60000;
  const notice = data?.next_notice;
  const n = sample
    ? {
        title: l(
          clock(sampleStart) + " · নমুনা লোডশেডিং",
          clock(sampleStart) + " · Sample load shedding",
        ),
        starts_at: new Date(sampleStart).toISOString(),
        ends_at: new Date(sampleStart + hour).toISOString(),
        coverage_label: l("নমুনা সময়সীমা", "Example window"),
        source_url: null,
      }
    : notice && Date.parse(notice.starts_at) > now
      ? notice
      : null;
  const issue = unselectedNoticeFailed
    ? "fetch_failed"
    : data?.notice_source_status.state;
  const warning =
    issue === "stale"
      ? l("তথ্য পুরোনো", "Out of date")
      : issue === "fetch_failed"
        ? l("নোটিশ আনা যায়নি", "Notices unavailable")
        : "";
  const starts = n ? Date.parse(n.starts_at) : 0;
  const ends = n ? Date.parse(n.ends_at) : 0;
  const todayHour = new Date(now + 6 * hour).getUTCHours();
  const dayStart = Math.floor(now / hour) * hour - todayHour * hour;
  const safeSource = (url: string | null | undefined) =>
    /^https?:\/\//i.test(url ?? "") ? url : null;
  const reportRows = sample
    ? []
    : (data?.recent_reports ?? []).filter(
        (r) =>
          !r.is_demo &&
          r.location_id === data?.area.id &&
          Date.parse(r.observed_at) <= now,
      );
  const cells = Array.from({ length: 24 }, (_, i) => {
    const t = dayStart + i * hour;
    const official = !sample
      ? (data?.schedules.items ?? []).filter(
          (item) =>
            item.notice.verified &&
            !item.is_demo &&
            !item.notice.is_demo &&
            item.status === "announced" &&
            Date.parse(item.starts_at) < t + hour &&
            Date.parse(item.ends_at) > t,
        )
      : [];
    const reports = reportRows
      .filter((r) => {
        const observed = Date.parse(r.observed_at);
        return observed >= t && observed < t + hour;
      })
      .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at));
    const example = Boolean(sample && n && starts < t + hour && ends > t);
    return { t, official, reports, example };
  });
  const choice = powerPick ?? todayHour;
  const powerCell = cells[choice];
  const evidence = (cell: typeof powerCell) =>
    cell.example
      ? l("নমুনা নোটিশ", "Sample notice")
      : cell.official.length
        ? l("সরকারি নোটিশ", "Official notice")
        : cell.reports.length
          ? l("এলাকার রিপোর্ট", "Local report")
          : l("তথ্য নেই", "No evidence");
  const localReportLabel = (kind: string, fallback: string) =>
    kind === "power_back"
      ? l("বিদ্যুৎ ফেরার রিপোর্ট", "Power restored report")
      : kind === "power_off" || kind === "still_off"
        ? l("বিদ্যুৎ না থাকার রিপোর্ট", "Power-off report")
        : l(fallback, "Local electricity report");

  const evidenceWindows = [
    ...new Map(
      cells
        .flatMap((cell) => cell.official)
        .map((item) => [
          item.id,
          {
            id: item.id,
            start: Date.parse(item.starts_at),
            end: Date.parse(item.ends_at),
            selected: powerCell.official.some((x) => x.id === item.id),
          },
        ]),
    ).values(),
    ...(sample && n
      ? [
          {
            id: "sample",
            start: starts,
            end: ends,
            selected: powerCell.example,
          },
        ]
      : []),
  ].flatMap((window) => {
    const first = Math.max(window.start, dayStart);
    const last = Math.min(window.end, dayStart + 24 * hour);
    return last > first
      ? [
          {
            ...window,
            offset: (first - dayStart) / hour,
            length: (last - first) / hour,
          },
        ]
      : [];
  });

  // Open-Meteo's hourly precipitation probability describes the hour ending at the timestamp.
  const rainStart = Math.floor(now / hour) * hour;
  const rainHours = Array.from({ length: 6 }, (_, i) => {
    const t = rainStart + i * hour;
    const entry = sample
      ? { rain: sampleRain[(i + 13) % sampleRain.length], storm: false }
      : weather.find((reading) => reading.time === t + hour);
    const value = entry?.rain;
    return {
      t,
      value:
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= 100
          ? Math.round(value)
          : null,
      storm: entry?.storm === true,
    };
  });
  const chosenRain =
    rainHours.find((reading) => reading.t === rainPick) ?? rainHours[0];
  const knownRain = rainHours.filter(
    (row): row is typeof row & { value: number } => row.value !== null,
  );
  const lowestRain = knownRain.reduce<(typeof knownRain)[number] | null>(
    (best, row) => (!best || row.value < best.value ? row : best),
    null,
  );
  const sameRain =
    knownRain.length === rainHours.length &&
    knownRain.every((row) => row.value === knownRain[0].value);
  const rainInterval = (t: number) => clock(t) + "–" + clock(t + hour);
  const percent = (value: number) =>
    new Intl.NumberFormat(en ? "en-GB" : "bn-BD", {
      style: "percent",
      maximumFractionDigits: 0,
    }).format(value / 100);
  return (
    <div className="sylhet-schedule-column" id="schedule-panel">
      <div className="sylhet-info-pair">
        <div className="sylhet-schedule-views">
          <section
            className="sylhet-schedule-view rain rain-hourly"
            id="rain-hourly"
            aria-labelledby="sylhet-rain-title"
          >
            <header>
              <div>
                <h4 id="sylhet-rain-title">
                  {l("বৃষ্টির ঝুঁকি", "Rain risk")}
                </h4>
                <small>
                  {sample
                    ? l("নমুনা পূর্বাভাস", "Sample forecast")
                    : l("সিলেট · আগামী ৬ ঘণ্টা", "Sylhet · Next 6 hours")}
                </small>
              </div>

              <span
                className="rain-weather-symbol"
                aria-hidden="true"
                data-weather={
                  chosenRain.storm
                    ? "storm"
                    : chosenRain.value == null
                      ? "unknown"
                      : chosenRain.value > 0
                        ? "possible"
                        : "dry"
                }
              >
                <svg
                  viewBox="0 0 54 36"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.65"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M13 23h27a6 6 0 0 0 0-12h-2a9 9 0 0 0-17-2 7 7 0 0 0-8 4 5 5 0 0 0 0 10Z" />
                  {chosenRain.value != null && chosenRain.value > 0 && (
                    <path
                      className="rain-symbol-drops"
                      d="m19 27-2 4m11-4-2 4m11-4-2 4"
                    />
                  )}
                </svg>
              </span>
            </header>
            <div
              className="rain-hourly-reading"
              aria-live="polite"
              aria-atomic="true"
            >
              <strong key={chosenRain.t} className="rain-hourly-percent">
                {chosenRain.value == null ? "—" : percent(chosenRain.value)}
              </strong>
              <div>
                <time>{rainInterval(chosenRain.t)}</time>
                <span>
                  {chosenRain.value != null
                    ? l("বৃষ্টির সম্ভাবনা", "Chance of rain")
                    : weatherLoading && !sample
                      ? l("পূর্বাভাস লোড হচ্ছে", "Loading forecast")
                      : l("পূর্বাভাস পাওয়া যায়নি", "Forecast unavailable")}
                </span>
              </div>
            </div>
            <div
              className="rain-hourly-bars"
              role="group"
              aria-label={l("ঘণ্টা বেছে নাও", "Select a forecast hour")}
            >
              {rainHours.map(({ t, value }) => (
                <button
                  key={t}
                  type="button"
                  className="rain-hourly-button"
                  aria-pressed={chosenRain.t === t}
                  aria-label={
                    rainInterval(t) +
                    ": " +
                    (value == null
                      ? l("পূর্বাভাস নেই", "Forecast unavailable")
                      : percent(value))
                  }
                  onClick={() => setRainPick(t)}
                  data-missing={value == null}
                >
                  <span className="rain-hourly-slot" aria-hidden="true">
                    <i
                      style={{
                        height: value == null ? "100%" : `max(3px, ${value}%)`,
                      }}
                    />
                  </span>
                  <span className="rain-hourly-tick" aria-hidden="true">
                    {clock(t)}
                  </span>
                </button>
              ))}
            </div>
            {chosenRain.storm && (
              <p>
                {l(
                  "এই সময়ে বজ্রঝড়ের পূর্বাভাস আছে",
                  "Thunderstorm forecast for this hour",
                )}
              </p>
            )}

            {lowestRain && !sameRain && (
              <button
                type="button"
                className="rain-best-window"
                onClick={() => setRainPick(lowestRain.t)}
              >
                <span>{l("কম সম্ভাবনার সময়", "Lowest chance in view")}</span>
                <strong>
                  {rainInterval(lowestRain.t)} · {percent(lowestRain.value)}
                </strong>
              </button>
            )}
            {sameRain && (
              <p className="rain-even-note">
                {l(
                  "ছয় ঘণ্টাতেই সম্ভাবনা একই",
                  "Same chance across all six hours",
                )}
              </p>
            )}

            <div className="rain-hourly-sources">
              {!sample && (
                <a
                  href="https://open-meteo.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open-Meteo
                </a>
              )}
              <a
                className="bmd-link"
                href="https://www.bmd.gov.bd/web/en/warning"
                target="_blank"
                rel="noopener noreferrer"
              >
                BMD {l("সতর্কতা", "warnings")} <LuExternalLink size={12} />
              </a>
            </div>
          </section>
        </div>

        <section
          className="sylhet-power-orbit power-evidence-clock"
          id="power-orbit"
          aria-labelledby="sylhet-power-title"
          data-paused={orbitPaused}
        >
          <div className="power-orbit-dial evidence-dial">
            <svg viewBox="0 0 180 180" aria-hidden="true">
              <defs>
                <linearGradient
                  id="sylhet-clock-glow"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop stopColor="#b790da" stopOpacity=".15" />
                  <stop offset=".55" stopColor="#9b9cdb" />
                  <stop offset="1" stopColor="#83c8df" />
                </linearGradient>
              </defs>
              <circle className="orbit-guide" cx="90" cy="90" r="68" />
              <circle
                className="orbit-guide orbit-inner"
                cx="90"
                cy="90"
                r="55"
              />

              <g className="clock-evidence-windows">
                {evidenceWindows.map((window) => (
                  <circle
                    key={window.id}
                    cx="90"
                    cy="90"
                    r="74"
                    pathLength="24"
                    strokeDasharray={window.length + " " + (24 - window.length)}
                    transform={`rotate(${window.offset * 15 - 90} 90 90)`}
                    data-selected={window.selected}
                  />
                ))}
              </g>

              <g className="orbit-sweep">
                <path className="orbit-veil" d="M90 22A68 68 0 0 1 158 90" />
                <path d="M90 22A68 68 0 0 1 158 90" />
                <circle cx="158" cy="90" r="3.4" />
              </g>
              <g
                className="evidence-clock-hand"
                style={{ transform: `rotate(${choice * 15}deg)` }}
              >
                <path d="M90 13l-3.2 7h6.4Z" />
              </g>
            </svg>
            <div className="power-orbit-center" aria-live="polite">
              <h4 id="sylhet-power-title">{l("বিদ্যুৎ ঘড়ি", "Power clock")}</h4>
              <time>{clock(powerCell.t)}</time>
              <span>
                {!fresh &&
                powerCell.reports.length &&
                !powerCell.official.length
                  ? l("শেষ পাওয়া রিপোর্ট", "Last available report")
                  : evidence(powerCell)}
              </span>
            </div>
            <div
              role="group"
              aria-label={l("আজকের ২৪ ঘণ্টা", "Today’s 24 hours")}
              className="evidence-dial-hours"
            >
              {cells.map((cell, i) => {
                const theta = (i / 24) * Math.PI * 2;
                return (
                  <button
                    key={cell.t}
                    type="button"
                    style={{
                      left: (50 + 43 * Math.sin(theta)).toFixed(3) + "%",
                      top: (50 - 43 * Math.cos(theta)).toFixed(3) + "%",
                    }}
                    className="evidence-hour"
                    data-evidence={
                      cell.official.length || cell.example
                        ? "notice"
                        : cell.reports.length
                          ? "report"
                          : "none"
                    }
                    aria-label={clock(cell.t) + ": " + evidence(cell)}
                    aria-pressed={choice === i}
                    onClick={() => setPowerPick(i)}
                  >
                    {i % 3 === 0 ? num(i) : <span aria-hidden="true">·</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="power-orbit-controls power-evidence-details">
            {data && (
              <span className="power-evidence-area">
                {en
                  ? (data.area.name_en ?? data.area.name_bn)
                  : data.area.name_bn}
              </span>
            )}
            <label htmlFor="power-orbit-hour">
              {l("ঘণ্টা বাছুন", "Choose an hour")}
            </label>
            <input
              id="power-orbit-hour"
              type="range"
              min={0}
              max={23}
              value={choice}
              onChange={(event) => setPowerPick(Number(event.target.value))}
              aria-valuetext={clock(powerCell.t)}
            />

            <figure
              className="power-signal"
              aria-label={l(
                "ঘণ্টাভিত্তিক নোটিশ ও রিপোর্টের সিগন্যাল",
                "Hourly notice and report signal",
              )}
            >
              <svg
                viewBox="0 0 252 44"
                aria-hidden="true"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="evidence-signal-sheen">
                    <stop stopColor="#98a9d7" stopOpacity=".12" />
                    <stop offset=".61" stopColor="#8c81c8" />
                    <stop offset="1" stopColor="#86c5da" stopOpacity=".48" />
                  </linearGradient>
                </defs>
                <path
                  className="power-signal-line"
                  d={cells
                    .map((_, i) => `M${6 + i * 10} 24q2.5-5 5 0t5 0`)
                    .join("")}
                />
                {cells.map((cell, i) => {
                  const x = 11 + i * 10,
                    notice = cell.official.length > 0 || cell.example,
                    report = cell.reports.length > 0;
                  return (
                    <g key={cell.t} data-chosen={choice === i}>
                      {notice && (
                        <path
                          className="signal-notice"
                          d={`M${x - 4} 23h1l1-5 2 10 2-6h2`}
                        />
                      )}
                      {report && (
                        <circle
                          className="signal-report"
                          cx={x}
                          cy="34"
                          r="2.5"
                        />
                      )}
                    </g>
                  );
                })}
                <line
                  className="signal-pick"
                  x1={11 + choice * 10}
                  x2={11 + choice * 10}
                  y1="5"
                  y2="37"
                />
              </svg>
              <div className="power-signal-ticks" aria-hidden="true">
                {[0, 6, 12, 18, 23].map((h) => (
                  <span key={h}>{num(h)}</span>
                ))}
              </div>
              <figcaption>
                <span>
                  <i className="signal-notice-dot" />
                  {l("নোটিশ", "Notice")}
                </span>
                <span>
                  <i className="signal-report-dot" />
                  {l("এলাকার রিপোর্ট", "Local report")}
                </span>
              </figcaption>
            </figure>

            <div aria-live="polite" className="power-evidence-result">
              {!sample && issue === "fetch_failed" && (
                <p className="power-notice-error">
                  <strong>{warning}</strong>{" "}
                  {l(
                    "বিদ্যুৎ অফিসের তথ্য এই মুহূর্তে যাচাই করা যাচ্ছে না।",
                    "The utility source could not be checked right now.",
                  )}
                </p>
              )}
              {evidenceWindows.length > 0 && (
                <small className="power-evidence-key">
                  {l(
                    "রঙিন রেখা: নোটিশের সময়সীমা",
                    "Colored arc: notice period",
                  )}
                </small>
              )}
              <strong>
                {clock(powerCell.t)}–{clock(powerCell.t + hour)}
              </strong>
              {powerCell.example && n && (
                <p>
                  {l("নমুনা, বাস্তব নোটিশ নয়", "Example, not a real notice")}:{" "}
                  {clock(starts)}–{clock(ends)}
                </p>
              )}
              {powerCell.official.map((item) => {
                const href = safeSource(item.notice.source_url);
                return (
                  <div key={item.id}>
                    <p>
                      {item.notice.title} · {clock(Date.parse(item.starts_at))}–
                      {clock(Date.parse(item.ends_at))}
                    </p>
                    {item.coverage_label && (
                      <small>{item.coverage_label}</small>
                    )}
                    {href && (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {item.notice.source_name ||
                          l("মূল নোটিশ", "Original notice")}
                      </a>
                    )}
                  </div>
                );
              })}
              {powerCell.reports.length > 0 && (
                <p>
                  {localReportLabel(
                    powerCell.reports[0].kind,
                    powerCell.reports[0].kind_label,
                  )}{" "}
                  · {clock(Date.parse(powerCell.reports[0].observed_at))} ·{" "}
                  {l(
                    "ব্যক্তিগত সংযোগের রিপোর্ট",
                    "Individual connection report",
                  )}
                </p>
              )}
              {!powerCell.official.length &&
                !powerCell.reports.length &&
                !powerCell.example && (
                  <p>
                    {!data && !sample
                      ? l(
                          "এলাকা বেছে নিলে নোটিশ ও রিপোর্ট দেখা যাবে।",
                          "Choose an area to see notices and reports.",
                        )
                      : l(
                          "এই ঘণ্টায় যাচাই করা নোটিশ বা এলাকার রিপোর্ট নেই। বিদ্যুৎ থাকবে কি না নিশ্চিত নয়।",
                          "No verified notice or local report for this hour. Power availability is unknown.",
                        )}
                  </p>
                )}
              {!!powerCell.official.length &&
                warning &&
                issue !== "fetch_failed" && (
                  <small>
                    {warning} ·{" "}
                    {l("মূল উৎস মিলিয়ে দেখুন", "Check the original source")}
                  </small>
                )}
            </div>
            <div className="power-source-actions">
              <a
                href={
                  data ? "/notices?location_id=" + data.area.id : "/notices"
                }
              >
                {l("বিদ্যুৎ অফিসের নোটিশ", "Utility notices")}
              </a>
              {issue === "fetch_failed" && (
                <button type="button" onClick={onRetry}>
                  {l("আবার চেষ্টা করুন", "Retry")}
                </button>
              )}
            </div>
            <button
              type="button"
              className="orbit-motion-toggle"
              aria-pressed={orbitPaused}
              onClick={() => setOrbitPaused((v) => !v)}
            >
              {orbitPaused
                ? l("অ্যানিমেশন চালু করুন", "Resume animation")
                : l("অ্যানিমেশন থামান", "Pause animation")}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
