export type Point = { state: "on" | "off"; at: string };
export function transition(
  previous: Point | undefined,
  state: "unknown" | Point["state"],
  at?: string | null,
): Point | undefined {
  if (
    state === "unknown" ||
    !at ||
    !Number.isFinite(Date.parse(at)) ||
    (previous && Date.parse(previous.at) >= Date.parse(at))
  )
    return;
  return { state, at };
}

export function monthDays(month: string) {
  const start = new Date(month + "-01T00:00:00Z");
  if (!Number.isFinite(+start) || start.toISOString().slice(0, 7) !== month)
    return [];
  const days: string[] = [];
  while (start.toISOString().slice(0, 7) === month) {
    days.push(start.toISOString().slice(0, 10));
    start.setUTCDate(start.getUTCDate() + 1);
  }
  return days;
}

// One sample per observation timestamp, never an inferred outage interval.
export function samples(raw: unknown, now: number, days: 7 | 30) {
  const byTime = new Map<number, Point>();
  if (Array.isArray(raw))
    for (const p of raw) {
      if (
        !p ||
        (p.state !== "on" && p.state !== "off") ||
        typeof p.at !== "string"
      )
        continue;
      const at = Date.parse(p.at);
      if (at > now - days * 86400000 && at <= now)
        byTime.set(at, { at: p.at, state: p.state });
    }
  return [...byTime.entries()]
    .sort(([a], [b]) => b - a)
    .slice(0, 1500)
    .map(([, p]) => p);
}
export function newerBuild(current: string, next: unknown) {
  const sha = /^[a-f0-9]{40}$/;
  return (
    sha.test(current) &&
    typeof next === "string" &&
    sha.test(next) &&
    next !== current
  );
}

// Use UTC civil dates so navigation is independent of the device time zone.
export function moveCalendarDay(day: string, key: string, columns: number) {
  const date = new Date(day + "T00:00:00Z");
  const n = date.getUTCDate();
  const offset = columns === 7 ? date.getUTCDay() : (n - 1) % columns;
  switch (key) {
    case "ArrowRight":
      date.setUTCDate(n + 1);
      break;
    case "ArrowLeft":
      date.setUTCDate(n - 1);
      break;
    case "ArrowDown":
      date.setUTCDate(n + columns);
      break;
    case "ArrowUp":
      date.setUTCDate(n - columns);
      break;
    case "Home":
      date.setUTCDate(Math.max(1, n - offset));
      break;
    case "End": {
      const last = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
      ).getUTCDate();
      date.setUTCDate(Math.min(last, n + columns - 1 - offset));
      break;
    }
    case "PageUp":
    case "PageDown": {
      date.setUTCMonth(date.getUTCMonth() + (key === "PageUp" ? -1 : 1), 1);
      const last = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
      ).getUTCDate();
      date.setUTCDate(Math.min(n, last));
      break;
    }
    default:
      return null;
  }
  const next = date.toISOString().slice(0, 10);
  return next < "2000-01-01" || next > "2100-12-31" ? day : next;
}
