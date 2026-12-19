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
    revision: number;
  }>({ data: [], received: 0, revision: -1 });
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
          last = Date.now();
          setResult({
            data: Array.isArray(response) ? response : [],
            received: last,
            revision,
          });
        }
      } catch {
        if (!controller.signal.aborted)
          setResult({ data: [], received: Date.now(), revision });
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
  fresh,
  weather,
  weatherLoading,
  sample,
  sampleTime,
  power,
}: {
  en: boolean;
  now: number;
  fresh: boolean;
  data: AreaStatus | null;
  weather: Weather[];
  weatherLoading: boolean;
  sample: boolean;
  sampleTime: number;
  power: "on" | "off" | "unknown";
}) {
  const [pick, setPick] = useState<number | null>(null);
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
  const issue = data?.notice_source_status.state;
  const warning =
    issue === "stale"
      ? l("তথ্য পুরোনো", "Out of date")
      : issue === "fetch_failed"
        ? l("নতুন তথ্য আসেনি", "Update failed")
        : "";
  const starts = n ? Date.parse(n.starts_at) : 0;
  const ends = n ? Date.parse(n.ends_at) : 0;
  const delta = Math.max(0, starts - now);
  const minutes = Math.ceil(delta / 60000);
  const source = data?.schedules.items.find(
    (x) =>
      x.starts_at === n?.starts_at && x.notice.source_url === n?.source_url,
  )?.notice.source_name;
  // Bangladesh standard time is UTC+6 year-round.
  const currentHour = new Date(now + 6 * hour).getUTCHours();
  const start = (Math.floor(now / hour) - currentHour) * hour;
  const cells = Array.from({ length: 24 }, (_, i) => {
    const t = start + i * hour;
    const w = sample
      ? {
          time: t,
          rain: sampleRain[(i - currentHour + 13 + 24) % 24],
          storm: false,
        }
      : weather.find((reading) => reading.time === t);
    const scheduled =
      (n && starts < t + hour && ends > t) ||
      data?.schedules.items.some(
        (item) =>
          item.notice.verified &&
          item.status === "announced" &&
          Date.parse(item.starts_at) < t + hour &&
          Date.parse(item.ends_at) > t,
      );
    const observed =
      (sample || fresh) && i === currentHour && power !== "unknown"
        ? power
        : null;
    const kind = observed ?? (scheduled ? "warn" : sample ? "on" : "unk");
    return { t, w, kind, x: 22.75 + i * 21.5, y: 132 - (w?.rain ?? 0) * 0.67 };
  });
  const c = cells[pick ?? currentHour];
  const nowX = cells[currentHour].x;
  // Keep gaps where data is missing, so partial forecasts still render without
  // turning unknown hours into a zero-percent reading.
  const segments: (typeof cells)[] = [];
  let segment: typeof cells = [];
  for (const cell of cells) {
    if (cell.w?.rain == null) {
      if (segment.length) segments.push(segment);
      segment = [];
    } else {
      segment.push(cell);
    }
  }
  if (segment.length) segments.push(segment);
  return (
    <article className="panel" id="schedule-panel">
      <div className="panel-head">
        <h3 className="panel-title">
          {l("এরপর কী? ও ২৪ ঘণ্টার ডায়াগ্রাম", "Next up & 24-hour outlook")}
        </h3>
        <span className="panel-sub-badge">
          {sample
            ? l("নমুনা বিজ্ঞপ্তি #৪৮২", "Sample notice #482")
            : warning || source || l("ঘোষিত সূচি", "Official schedule")}
        </span>
      </div>
      <div className="next-box">
        <div className="next-top">
          <div className="next-headline">
            {n?.title ??
              l(
                "পরবর্তী ঘোষিত সময়সূচি পাওয়া যায়নি",
                "No upcoming schedule published",
              )}
          </div>
          <div className="next-countdown">
            {delta > 0
              ? (minutes >= 60
                  ? num(Math.floor(minutes / 60)) + l(" ঘণ্টা ", " h ")
                  : "") +
                num(minutes % 60) +
                l(" মিনিট বাকি", " min left")
              : ""}
          </div>
        </div>
        {n && (
          <div className="progress-track">
            <div
              className="progress-bar"
              style={{
                width:
                  (delta > 0
                    ? Math.max(0, 100 - (100 * delta) / (24 * hour))
                    : 0) + "%",
              }}
            />
          </div>
        )}
        <div className="next-source">
          {n ? (
            <>
              <span>
                {new Date(n.starts_at).toLocaleDateString(
                  en ? "en-GB" : "bn-BD",
                  { timeZone: "Asia/Dhaka" },
                )}{" "}
                · {clock(starts)} – {clock(ends)}
                {(starts + 6 * hour) % (24 * hour) >
                (ends + 6 * hour) % (24 * hour)
                  ? l(" (পরদিন)", " (next day)")
                  : ""}{" "}
                · {n.coverage_label}
              </span>
              {n.source_url && (
                <a href={n.source_url}>{l("মূল নোটিশ", "Source")}</a>
              )}
            </>
          ) : (
            <a
              href={data ? "/notices?location_id=" + data.area.id : "/notices"}
            >
              {l("বিদ্যুৎ অফিসের নোটিশ দেখুন", "Check official notices")} →
            </a>
          )}
        </div>
      </div>
      <div className="diagram-head">
        <span className="diagram-title">
          {l(
            "২৪ ঘণ্টার বিদ্যুৎ ও ঝড়-বৃষ্টির ঝুঁকি রেখা",
            "24h power & weather",
          )}
        </span>
        <div className="diagram-legend">
          {[
            ["on", l("বিদ্যুৎ", "Power")],
            ["off", l("লোডশেডিং", "Outage")],
            ["warn", l("বৃষ্টির ঝুঁকি", "Rain chance")],
          ].map(([k, v]) => (
            <span key={k} className="leg-item">
              <span className="leg-swatch" data-series={k} />
              {v}
            </span>
          ))}
        </div>
      </div>
      <div className="diagram-wrap">
        <svg
          className="diagram-svg"
          viewBox="0 0 540 158"
          preserveAspectRatio="none"
          tabIndex={0}
          role="slider"
          aria-label={l("ঘণ্টা", "Hour")}
          aria-valuemin={0}
          aria-valuemax={23}
          aria-valuenow={pick ?? currentHour}
          aria-valuetext={clock(c.t)}
          onKeyDown={(e) => {
            if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
              e.preventDefault();
              setPick(
                Math.max(
                  0,
                  Math.min(
                    23,
                    (pick ?? currentHour) + (e.key === "ArrowLeft" ? -1 : 1),
                  ),
                ),
              );
            }
          }}
        >
          <defs>
            <linearGradient id="storm-grad" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--chart-amber)" stopOpacity=".42" />
              <stop
                offset="100%"
                stopColor="var(--chart-amber)"
                stopOpacity=".02"
              />
            </linearGradient>
            {["off", "warn"].map((kind) => (
              <pattern
                key={kind}
                id={"hatch-" + kind}
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform={kind === "off" ? "rotate(45)" : "rotate(-45)"}
              >
                <rect
                  width="6"
                  height="6"
                  fill="var(--chart-outage)"
                  opacity={kind === "off" ? 0.88 : 0.58}
                />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke="var(--chart-hatch)"
                  strokeWidth={kind === "off" ? 1.6 : 1.8}
                  opacity={kind === "off" ? 0.55 : 0.7}
                />
              </pattern>
            ))}
          </defs>
          <line
            x1="12"
            x2="528"
            y1="90"
            y2="90"
            stroke="var(--chart-amber)"
            opacity=".4"
            strokeDasharray="3 3"
          />
          {segments.map((points) => {
            const first = points[0];
            const last = points[points.length - 1];
            const line = points.reduce((path, point, index) => {
              if (!index) return `M ${point.x} ${point.y}`;
              const previous = points[index - 1];
              const midpoint = (previous.x + point.x) / 2;
              return (
                path +
                ` C ${midpoint} ${previous.y}, ${midpoint} ${point.y}, ${point.x} ${point.y}`
              );
            }, "");
            return (
              <g key={first.t} data-forecast-curve>
                <path
                  d={`${line} L ${last.x} 132 L ${first.x} 132 Z`}
                  fill="url(#storm-grad)"
                />
                <path
                  d={line}
                  fill="none"
                  stroke="var(--chart-amber)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          {c.w?.rain != null && (
            <circle
              cx={c.x}
              cy={c.y}
              r="4.5"
              fill="var(--chart-amber)"
              stroke="var(--surface-muted)"
              strokeWidth="2"
            />
          )}
          {!segments.length && (
            <text
              x="270"
              y="99"
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="13"
            >
              {weatherLoading
                ? l("আবহাওয়ার পূর্বাভাস আসছে", "Loading forecast")
                : l("আবহাওয়ার তথ্য পাওয়া যায়নি", "Forecast unavailable")}
            </text>
          )}
          {cells.map((p, i) => (
            <g
              key={i}
              className="hour-hit"
              onPointerEnter={() => setPick(i)}
              onClick={() => setPick(i)}
            >
              <rect
                x={p.x - 9.25}
                y="30"
                data-power={p.kind}
                width="18.5"
                height="26"
                rx="4"
                fill={
                  p.kind === "off" || p.kind === "warn"
                    ? "url(#hatch-" + p.kind + ")"
                    : p.kind === "on"
                      ? "var(--chart-power)"
                      : "var(--chart-unknown)"
                }
                stroke={p === c ? "var(--text)" : "none"}
                strokeWidth="1.4"
              />
              {(i % 4 === 0 || i === 23) && (
                <text
                  x={p.x}
                  y="152"
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--text-muted)"
                  className="tabular"
                >
                  {clock(p.t)}
                </text>
              )}
              <rect
                x={p.x - 10.75}
                y="10"
                width="21.5"
                height="128"
                rx="4"
                fill={p === c ? "rgba(148,163,184,.14)" : "transparent"}
              />
            </g>
          ))}
          <g pointerEvents="none">
            <line
              x1={nowX}
              x2={nowX}
              y1="10"
              y2="132"
              stroke="var(--text)"
              strokeWidth="1.4"
              strokeDasharray="3 2"
              opacity=".85"
            />
            <rect
              x={nowX - 18}
              y="0"
              width="36"
              height="14"
              rx="4"
              fill="var(--pill-active-bg)"
            />
            <text
              x={nowX}
              y="10.5"
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="var(--pill-active-text)"
            >
              {l("এখন", "NOW")}
            </text>
          </g>
        </svg>
        <div className="diagram-inspector">
          <span aria-live="polite">
            {clock(c.t)} ·{" "}
            {
              {
                unk: l("অজানা", "Unknown"),
                warn: l("ঘোষিত বন্ধ", "Scheduled"),
                on: l("আছে বলে রিপোর্ট", "On report"),
                off: l("নেই বলে রিপোর্ট", "Off report"),
              }[c.kind]
            }{" "}
            · {c.w?.storm ? l("বজ্রঝড় · ", "Storm · ") : ""}
            {l("বৃষ্টি ", "Rain ")}
            {c.w?.rain != null ? num(c.w.rain) + "%" : "—"}
          </span>
          <a
            className="bmd-link"
            href="https://www.bmd.gov.bd/web/en/warning"
            target="_blank"
            rel="noopener noreferrer"
          >
            BMD {l("সতর্কতা", "warnings")} <LuExternalLink size={12} />
          </a>
        </div>
      </div>
    </article>
  );
}
