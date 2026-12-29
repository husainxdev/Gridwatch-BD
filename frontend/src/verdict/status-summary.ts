export function provenance(
  sample: boolean,
  reports: boolean,
  notice: boolean,
  en: boolean,
) {
  if (sample)
    return [en ? "Sample preview · not live data" : "নমুনা · সরাসরি তথ্য নয়"];
  const lines = [];
  if (reports)
    lines.push(
      en
        ? "Community reports · not an official utility feed"
        : "স্থানীয় রিপোর্ট · বিদ্যুৎ সংস্থার সরাসরি তথ্য নয়",
    );
  if (notice)
    lines.push(
      en
        ? "Official planned notice · live power status is still unconfirmed"
        : "সরকারি পরিকল্পিত নোটিশ · বর্তমান বিদ্যুৎ পরিস্থিতি অনিশ্চিত",
    );
  return lines.length
    ? lines
    : [
        en
          ? "No verified community reports or official notices yet"
          : "এখনো যাচাই করা স্থানীয় রিপোর্ট বা সরকারি নোটিশ নেই",
      ];
}
const dhakaClock = (locale: string) =>
  new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: "h23",
  });
const clocks = { en: dhakaClock("en-GB"), bn: dhakaClock("bn-BD") };
export function bst(value?: string | null, en = true) {
  const stamp = Date.parse(value ?? "");
  if (!Number.isFinite(stamp)) return "";
  return clocks[en ? "en" : "bn"].format(stamp) + " BST";
}
export function observation(
  c:
    | {
        latest_observed_at: string | null;
        window_minutes?: number;
        next_report_expiry_at?: string | null;
      }
    | undefined,
  now: number,
  ok: boolean,
) {
  const t = Date.parse(c?.latest_observed_at ?? "");
  if (!Number.isFinite(t) || t > now) return "unverified";
  return ok &&
    now - t < (c?.window_minutes ?? 30) * 60000 &&
    (!c?.next_report_expiry_at || now < Date.parse(c.next_report_expiry_at))
    ? "current"
    : "stale";
}
type Signal = {
  on: number;
  off: number;
  unique: number;
  lowConfidence: boolean;
  current: boolean;
};
export function deriveAreaVerdict(r?: Signal) {
  if (
    !r ||
    !r.current ||
    r.lowConfidence !== false ||
    ![r.on, r.off, r.unique].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    r.unique < 3 ||
    r.on + r.off < 3 ||
    Math.max(r.on, r.off) < 0.6 * (r.on + r.off)
  )
    return "unknown";
  return r.on > r.off ? "on" : "off";
}
export function tier(total: number, ratio: number) {
  return total < 3 || ratio < 0.6
    ? "unknown"
    : total >= 10 && ratio >= 0.75
      ? "high"
      : total >= 5
        ? "medium"
        : "low";
}
type WindowDetails = {
  starts_at: string;
  ends_at: string;
  coverage_label: string;
};
type OriginalNotice = { title: string; source_url: string };
type PlannedNotice = WindowDetails & OriginalNotice;
type ScheduleEntry = WindowDetails & {
  notice: OriginalNotice;
  status_label?: string;
};

export function planned(n?: PlannedNotice | null, s?: ScheduleEntry) {
  return (
    n ??
    (s
      ? { ...s, title: s.notice.title, source_url: s.notice.source_url }
      : null)
  );
}
// Only a verified, future next_notice can be promoted. A schedule list
// entry may be cancelled or historical and remains a reference only.
export function summarizeSchedule(
  selected: {
    available: boolean;
    next_notice?: PlannedNotice | null;
    schedules?: { items: ScheduleEntry[] };
    notice_source_status?: { state: string; checked_at: string | null };
  } | null,
  now: number,
  unavailable: boolean,
) {
  const source = selected?.notice_source_status;
  const next = selected?.next_notice;
  const notice = planned(next, selected?.schedules?.items[0]);
  const checkedAt = source?.checked_at;
  if (!unavailable && selected?.available) {
    if (next && source?.state === "verified_notice") {
      const start = Date.parse(next.starts_at);
      if (start > now && Date.parse(next.ends_at) > start)
        return { state: "upcoming", notice: next, checkedAt } as const;
    }
    if (
      !notice &&
      (source?.state === "verified_notice" || source?.state === "no_notices")
    )
      return { state: "empty", notice: null, checkedAt } as const;
  }
  return { state: "unconfirmed", notice, checkedAt } as const;
}

export function shareText(
  area: string,
  state: "on" | "off" | "unknown",
  sample: boolean,
  stale: boolean,
  observed: string,
  checked: string,
  en: boolean,
) {
  const status = sample
    ? en
      ? "Sample · not live"
      : "নমুনা · সরাসরি নয়"
    : stale
      ? en
        ? "Stale"
        : "পুরোনো তথ্য"
      : state === "unknown"
        ? en
          ? "Power status unverified"
          : "বিদ্যুৎ পরিস্থিতি যাচাই হয়নি"
        : en
          ? "Unofficial · Power reported " + state.toUpperCase()
          : "বেসরকারি রিপোর্ট · " +
            (state === "on" ? "বিদ্যুৎ আছে" : "বিদ্যুৎ নেই");
  const time = observed
    ? (en ? "Observed " : "পর্যবেক্ষণ ") + observed
    : checked
      ? (en ? "Last checked " : "শেষ যাচাই ") + checked
      : en
        ? "time unconfirmed"
        : "সময় অনিশ্চিত";
  return ["GridWatch BD", area, status, time].join(" · ");
}

export function pulseVerdict(
  summary:
    | {
        latest_observed_at: string | null;
        window_minutes: number;
        next_report_expiry_at?: string | null;
        with_power: number;
        without_power: number;
        unique_reporters: number;
        low_confidence: boolean;
      }
    | undefined,
  fresh: boolean,
  now: number,
) {
  if (!summary) return "unknown";
  return deriveAreaVerdict({
    on: summary.with_power,
    off: summary.without_power,
    unique: summary.unique_reporters,
    lowConfidence: summary.low_confidence,
    current: observation(summary, now, fresh) === "current",
  });
}
