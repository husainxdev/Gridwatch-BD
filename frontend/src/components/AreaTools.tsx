"use client";
import { calendarLabels } from "../display-time";
import { useMemo, useState, useEffect, useRef } from "react";
import { bst } from "../verdict/status-summary";
import {
  transition,
  samples,
  monthDays,
  moveCalendarDay,
  type Point,
} from "../area-tools";

export function SignalLog({
  refresh,
  scope,
  en,
  state,
  at,
  watch,
  watchOff,
  onWatch,
}: {
  refresh: () => Promise<void>;
  scope: string;
  en: boolean;
  state: Point["state"] | "unknown";
  at?: string | null;
  watch: boolean;
  watchOff: boolean;
  onWatch: (value: boolean) => void;
}) {
  const [points, setPoints] = useState<Point[]>([]);
  const last = useRef<Point | undefined>(undefined);

  const key = "gw-history:" + scope;
  const [history, setHistory] = useState<Point[] | null>(null);
  const [period, setPeriod] = useState<7 | 30>(7);
  const [storageError, setStorageError] = useState(false);
  const [notify, setNotify] = useState(false);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null)
        setHistory(samples(JSON.parse(saved), Date.now(), 30));
    } catch {
      setStorageError(true);
    }
  }, [key]);
  const recording = history !== null;
  useEffect(() => {
    if (!recording || !at || state === "unknown") return;
    setHistory(
      (old) => old && samples([...old, { at, state }], Date.now(), 30),
    );
  }, [recording, state, at]);
  useEffect(() => {
    if (history)
      try {
        localStorage.setItem(key, JSON.stringify(history));
      } catch {
        setStorageError(true);
      }
  }, [history, key]);
  const recent = samples(history, Date.now(), period);
  const off = recent.filter((p) => p.state === "off").length;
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
  // Standard polling pauses on hidden tabs. Resume only for a single opted-in area.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);
  useEffect(() => {
    if (!watch && !watchOff) {
      setNotify(false);
      return;
    }
    if (!notify) return;
    const timer = window.setInterval(() => {
      if (!document.hidden || !navigator.onLine) return;
      if (Notification.permission !== "granted") {
        setNotify(false);
        setBlocked(true);
        return;
      }
      void refreshRef.current().catch(() => setBlocked(true));
    }, 120000);
    return () => window.clearInterval(timer);
  }, [notify, watch, watchOff]);
  const sent = useRef("");
  useEffect(() => {
    if (
      !notify ||
      !alert ||
      sent.current === alert ||
      state === "unknown" ||
      !(state === "on" ? watch : watchOff)
    )
      return;
    sent.current = alert;
    if (document.visibilityState !== "hidden") return;
    const message =
      state === "on"
        ? en
          ? "Most reports now indicate power"
          : "অধিকাংশ রিপোর্টে এখন বিদ্যুৎ আছে"
        : en
          ? "Most reports now indicate no power"
          : "অধিকাংশ রিপোর্টে এখন বিদ্যুৎ নেই";
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!reg?.active) throw Error();
        return reg.showNotification("GridWatch BD", {
          body: message + " · " + bst(alert, en),
        });
      })
      .catch(() => setBlocked(true));
  }, [alert, state, notify, en, watch, watchOff]);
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
        {(watch || watchOff) && (
          <label>
            <input
              type="checkbox"
              checked={notify}
              onChange={async (e) => {
                if (!e.target.checked) {
                  setNotify(false);
                  return;
                }
                sent.current = alert;
                try {
                  if (
                    !("Notification" in window) ||
                    !("serviceWorker" in navigator) ||
                    (await Notification.requestPermission()) !== "granted"
                  )
                    throw Error();
                  if (
                    !(await navigator.serviceWorker.getRegistration())?.active
                  )
                    throw Error();
                  setNotify(true);
                  setBlocked(false);
                } catch {
                  setBlocked(true);
                }
              }}
            />
            {en
              ? "Check every 2 minutes while this tab is in the background and notify me. The browser may pause checks."
              : "ট্যাব পেছনে খোলা থাকলে ২ মিনিট পরপর যাচাই করে বার্তা দিন। ব্রাউজার যাচাই থামাতে পারে।"}
          </label>
        )}
        {blocked && (
          <p role="status">
            {en
              ? "Device notifications unavailable. Check browser permissions."
              : "ডিভাইসে বার্তা দেওয়া যায়নি। ব্রাউজারের অনুমতি দেখুন।"}
          </p>
        )}
        <label>
          <input
            type="checkbox"
            checked={recording}
            onChange={(e) => {
              setStorageError(false);
              if (e.target.checked) setHistory([]);
              else {
                setHistory(null);
                try {
                  localStorage.removeItem(key);
                } catch {
                  setStorageError(true);
                }
              }
            }}
          />
          {en
            ? "Keep up to 30 days of observations on this device. Turn off to erase."
            : "এই ডিভাইসে সর্বোচ্চ ৩০ দিনের পর্যবেক্ষণ রাখুন। বন্ধ করলে মুছে যাবে।"}
        </label>
        {storageError && (
          <p role="status">
            {en
              ? "Local storage failed. Check browser settings."
              : "স্থানীয় সংরক্ষণে সমস্যা। ব্রাউজার সেটিংস দেখুন।"}
          </p>
        )}
        {recording && (
          <div className="gw-trends">
            {([7, 30] as const).map((d) => (
              <button
                type="button"
                key={d}
                aria-pressed={period === d}
                onClick={() => setPeriod(d)}
              >
                {en ? d + " days" : d.toLocaleString("bn") + " দিন"}
              </button>
            ))}
            <p role="status">
              {!recent.length
                ? en
                  ? "No qualifying samples"
                  : "যথেষ্ট তথ্য নেই"
                : en
                  ? "Observations · mostly on " +
                    (recent.length - off) +
                    " · mostly off " +
                    off
                  : "পর্যবেক্ষণ · বেশিরভাগের আছে " +
                    (recent.length - off).toLocaleString("bn") +
                    " · নেই " +
                    off.toLocaleString("bn")}
            </p>
            <small>
              {en
                ? "Up to 1,500 distinct observation times seen here. Not outage counts or durations."
                : "এখানে দেখা সর্বোচ্চ ১,৫০০টি আলাদা পর্যবেক্ষণ। বিভ্রাটের সংখ্যা বা সময়কাল নয়।"}
            </small>
          </div>
        )}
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
  const [cursor, setCursor] = useState(day || today);
  const [month, setMonth] = useState((day || today).slice(0, 7));
  useEffect(() => {
    setMonth((day || today).slice(0, 7));
    setCursor(day || today);
  }, [day, today]);
  const grid = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef(false);
  const tabDay =
    [cursor, day, today].find((d) => d.startsWith(month + "-")) ||
    month + "-01";
  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }, [tabDay]);
  const labels = useMemo(() => calendarLabels(en), [en]);
  const days = useMemo(
    () =>
      monthDays(month).map((day, i) => ({
        day,
        title: labels.full(Date.parse(day + "T00:00:00Z")),
        number: labels.number(i + 1),
      })),
    [month, labels],
  );
  const date = new Date(month + "-01T00:00:00Z");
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
        <strong aria-live="polite">{labels.month(date)}</strong>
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
        ref={grid}
        className="month-days"
        role="group"
        aria-label={labels.month(date)}
      >
        {labels.weekdays.map((name, i) => (
          <small key={i} aria-hidden="true">
            {name}
          </small>
        ))}
        {days.map(({ day: d, title, number }, i) => (
          <button
            type="button"
            key={d}
            title={title}
            aria-current={d === today ? "date" : undefined}
            aria-pressed={day === d}
            tabIndex={tabDay === d ? 0 : -1}
            onFocus={() => setCursor(d)}
            onKeyDown={(event) => {
              if (
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey
              )
                return;
              const columns = Number(
                getComputedStyle(
                  event.currentTarget.parentElement!,
                ).getPropertyValue("--month-columns"),
              );
              const next = moveCalendarDay(d, event.key, columns);
              if (!next) return;
              event.preventDefault();
              if (next === d) return;
              pendingFocus.current = true;
              setMonth(next.slice(0, 7));
              setCursor(next);
            }}
            style={
              {
                "--day-start": i ? "auto" : date.getUTCDay() + 1,
              } as React.CSSProperties
            }
            onClick={() => choose(d)}
          >
            <span aria-hidden="true" className="month-weekday">
              {labels.weekdays[(date.getUTCDay() + i) % 7]}
            </span>
            <span className="month-number">{number}</span>
          </button>
        ))}
      </div>
    </>
  );
}
