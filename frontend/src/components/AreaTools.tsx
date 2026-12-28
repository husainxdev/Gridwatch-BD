"use client";
import { useState, useEffect, useRef } from "react";
import { bst } from "../verdict/status-summary";
import { transition, monthDays, type Point } from "../area-tools";

export function SignalLog({
  en,
  state,
  at,
  watch,
  watchOff,
  onWatch,
}: {
  en: boolean;
  state: Point["state"] | "unknown";
  at?: string | null;
  watch: boolean;
  watchOff: boolean;
  onWatch: (value: boolean) => void;
}) {
  const [points, setPoints] = useState<Point[]>([]);
  const last = useRef<Point | undefined>(undefined);

  const [alert, setAlert] = useState("");
  useEffect(() => {
    const prev = last.current;
    const enabled = state === "on" ? watch : watchOff;
    if (!enabled) setAlert("");
    if (state === "unknown") {
      last.current = undefined;
      setAlert("");
      return;
    }
    const next = transition(prev, state, at);
    if (!next) return;
    last.current = next;
    if (prev?.state === state) {
      setPoints((old) => [next, ...old.slice(1)]);
      return;
    }
    setPoints((old) =>
      [next, ...old.filter((p) => p.at !== next.at)].slice(0, 10),
    );
    setAlert(enabled && prev ? next.at : "");
  }, [state, at, watch, watchOff]);
  return (
    <div className="gw-signals">
      <details>
        <summary>
          {en ? "Community signal history" : "স্থানীয় রিপোর্টের ইতিহাস"}
        </summary>
        <p>
          {en
            ? "This page only · latest observation per signal. Actual outage and restoration times are unconfirmed."
            : "শুধু এই পেজে দেখা সংকেতের সর্বশেষ পর্যবেক্ষণ। প্রকৃত বিভ্রাট বা ফেরার সময় নিশ্চিত নয়।"}
        </p>
        {!points.length ? (
          <p>
            {en
              ? "Insufficient recent reports"
              : "সাম্প্রতিক রিপোর্ট অপর্যাপ্ত"}
          </p>
        ) : (
          <ul>
            {points.map((p) => (
              <li key={p.at}>
                {bst(p.at, en)} ·{" "}
                {p.state === "on"
                  ? en
                    ? "Mostly on"
                    : "বেশিরভাগের বিদ্যুৎ আছে"
                  : en
                    ? "Mostly off"
                    : "বেশিরভাগের বিদ্যুৎ নেই"}
              </li>
            ))}
          </ul>
        )}
        <label>
          <input
            type="checkbox"
            checked={watch}
            onChange={(e) => {
              onWatch(e.target.checked);
            }}
          />{" "}
          {en
            ? "Show a message when reports shift from mostly off to mostly on while this page is open"
            : "পেজ খোলা থাকলে অধিকাংশ রিপোর্ট ‘নেই’ থেকে ‘আছে’ হলে বার্তা দেখান"}
        </label>
      </details>
      <div role="status">
        {alert &&
          ((watch && state === "on") || (watchOff && state === "off")) && (
            <strong>
              {state === "off"
                ? en
                  ? "Most reports now indicate no power. Check your own connection."
                  : "বেশিরভাগ রিপোর্টে এখন বিদ্যুৎ নেই। নিজের সংযোগ যাচাই করুন।"
                : en
                  ? "Most reports now indicate power. Check your own connection."
                  : "বেশিরভাগ রিপোর্টে এখন বিদ্যুৎ আছে। নিজের সংযোগ যাচাই করুন।"}{" "}
              {bst(alert, en)}
            </strong>
          )}
      </div>
    </div>
  );
}

export function MonthPicker({
  en,
  day,
  today,
  choose,
}: {
  en: boolean;
  day: string;
  today: string;
  choose: (d: string) => void;
}) {
  const [month, setMonth] = useState((day || today).slice(0, 7));
  useEffect(() => {
    setMonth((day || today).slice(0, 7));
  }, [day, today]);
  const days = monthDays(month);
  const date = new Date(days[0] + "T00:00:00Z");
  const locale = en ? "en-GB" : "bn-BD";
  function move(delta: number) {
    date.setUTCMonth(date.getUTCMonth() + delta);
    setMonth(date.toISOString().slice(0, 7));
  }
  return (
    <>
      <p>
        {en
          ? "Select a date to check notices. Dates alone do not indicate outages."
          : "নোটিশ খুঁজতে তারিখ বাছুন। তারিখ নিজে বিভ্রাটের সংকেত নয়।"}
      </p>
      <div className="inline-actions">
        <button
          type="button"
          disabled={month === "2000-01"}
          onClick={() => move(-1)}
          aria-label={en ? "Previous month" : "আগের মাস"}
        >
          ‹
        </button>
        <strong aria-live="polite">
          {date.toLocaleDateString(locale, {
            timeZone: "UTC",
            month: "long",
            year: "numeric",
          })}
        </strong>
        <button
          type="button"
          disabled={month === "2100-12"}
          onClick={() => move(1)}
          aria-label={en ? "Next month" : "পরের মাস"}
        >
          ›
        </button>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7,minmax(0,1fr))",
          textAlign: "center",
        }}
      >
        {Array.from({ length: 7 }, (_, i) => (
          <small key={i}>
            {new Date(Date.UTC(2024, 0, 7 + i)).toLocaleDateString(locale, {
              weekday: "short",
              timeZone: "UTC",
            })}
          </small>
        ))}
        {days.map((d, i) => (
          <button
            type="button"
            key={d}
            title={new Date(d + "T00:00:00Z").toLocaleDateString(locale, {
              dateStyle: "full",
              timeZone: "UTC",
            })}
            aria-current={d === today ? "date" : undefined}
            aria-pressed={day === d}
            style={{ gridColumn: i ? undefined : date.getUTCDay() + 1 }}
            onClick={() => choose(d)}
          >
            {(i + 1).toLocaleString(locale)}
          </button>
        ))}
      </div>
    </>
  );
}
