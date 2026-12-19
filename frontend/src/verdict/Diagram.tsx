import { useState, useEffect } from "react";
import { LuExternalLink } from "react-icons/lu";
import type { AreaStatus } from "../evidence-types";
import { api } from "../client";
export type Weather = { time: number; rain: number | null; storm: boolean };
export function useSylhetWeather(revision: number) {
  return useWeatherForecast(revision).data;
}
export function useWeatherForecast(revision: number) {
  const [result, setResult] = useState<{
    data: Weather[];
    received: number;
    revision: number;
  }>({ data: [], received: 0, revision: -1 });
  useEffect(() => {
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
  }, [revision]);
  return { ...result, loading: result.revision !== revision };
}
export const hour = 3600000;
export function Diagram({
  en,
  now,
  data,
  fresh,
  weather,
}: {
  en: boolean;
  now: number;
  fresh: boolean;
  data: AreaStatus | null;
  weather: Weather[];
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
  const n =
    data?.next_notice && Date.parse(data.next_notice.starts_at) > now
      ? data.next_notice
      : null;
  const issue = data?.notice_source_status.state;
  const warning =
    issue === "stale"
      ? l("তথ্য পুরোনো", "Out of date")
      : issue === "fetch_failed"
        ? l("নতুন তথ্য আসেনি", "Update failed")
        : "";
  const delta = n ? Date.parse(n.starts_at) - now : 0;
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
    const w = weather.find((r) => r.time === t);
    const schedule = data?.schedules.items.find(
      (r) =>
        r.notice.verified &&
        r.status === "announced" &&
        Date.parse(r.starts_at) < t + hour &&
        Date.parse(r.ends_at) > t,
    );
    const report =
      i === currentHour && fresh
        ? data?.recent_reports.find((r) => Date.parse(r.observed_at) >= t)
        : null;
    const kind = report
      ? report.kind === "power_back"
        ? "on"
        : "off"
      : schedule ||
          (n && Date.parse(n.starts_at) < t + hour && Date.parse(n.ends_at) > t)
        ? "warn"
        : "unk";
    return { t, w, kind, x: 22.75 + i * 21.5, y: 132 - (w?.rain ?? 0) * 0.7 };
  });
  const c = cells[pick ?? currentHour];
  const nowX = cells[currentHour].x;
  const line = cells.every((p) => p.w?.rain != null)
    ? cells.reduce(
        (path, p, i) =>
          i
            ? path +
              " C " +
              (p.x - 10.75) +
              " " +
              cells[i - 1].y +
              ", " +
              (p.x - 10.75) +
              " " +
              p.y +
              ", " +
              p.x +
              " " +
              p.y
            : "M " + p.x + " " + p.y,
        "",
      )
    : "";
  return (
    <article className="panel" id="schedule-panel">
      <div className="panel-head">
        <h3 className="panel-title">
          {l("এরপর কী? ও ২৪ ঘণ্টার ডায়াগ্রাম", "Next up & 24-hour outlook")}
        </h3>
        <span className="panel-sub-badge">
          {warning || source || l("ঘোষিত সূচি", "Official schedule")}
        </span>
      </div>
      <div className="next-box">
        <div className="next-top">
          <div className="next-headline">
            {n?.title ||
              (!data
                ? l("এলাকা বেছে নিন", "Choose an area")
                : data.notice_source_status.state === "unchecked"
                  ? l("নোটিশ এখনো যাচাই হয়নি", "Notices not checked yet")
                  : l(
                      "পরবর্তী সময়সূচি পাওয়া যায়নি",
                      "No upcoming schedule found",
                    ))}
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
        <div className="next-source">
          {n ? (
            <>
              <span>
                {new Date(n.starts_at).toLocaleDateString(
                  en ? "en-GB" : "bn-BD",
                  { timeZone: "Asia/Dhaka" },
                )}{" "}
                · {clock(Date.parse(n.starts_at))} –{" "}
                {clock(Date.parse(n.ends_at))} · {n.coverage_label}
              </span>
              <a href={n.source_url}>{l("মূল নোটিশ", "Source")}</a>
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
              <span
                className="leg-swatch"
                style={{ background: "var(--" + k + "-color)" }}
              />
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
            <linearGradient id="storm-grad" x2="0" y2="1">
              <stop stopColor="#F59E0B" stopOpacity=".42" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity=".02" />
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
                  fill="var(--off-color)"
                  opacity={kind === "off" ? 0.88 : 0.58}
                />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke="#fff"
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
            stroke="var(--warn-color)"
            opacity=".4"
            strokeDasharray="3 3"
          />
          {line ? (
            <>
              <path
                d={line + " L517.25 132 L22.75 132Z"}
                fill="url(#storm-grad)"
              />
              <path
                d={line}
                fill="none"
                stroke="var(--warn-color)"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle
                cx={c.x}
                cy={c.y}
                r="4.5"
                fill="var(--warn-color)"
                stroke="var(--surface)"
                strokeWidth="2"
              />
            </>
          ) : (
            <text
              x="270"
              y="99"
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="13"
            >
              {l("আবহাওয়ার তথ্য পাওয়া যায়নি", "Forecast unavailable")}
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
                y="18"
                width="18.5"
                height="26"
                rx="4"
                fill={
                  p.kind === "off" || p.kind === "warn"
                    ? "url(#hatch-" + p.kind + ")"
                    : "var(--" + p.kind + "-color)"
                }
                stroke={p === c ? "var(--text)" : "none"}
                strokeWidth="1.4"
                opacity={p.kind === "unk" ? 0.35 : p.kind === "on" ? 0.88 : 1}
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
