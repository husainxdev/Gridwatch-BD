// Calendar cells represent civil dates. Only instants use the Dhaka clock.
export function calendarLabels(en: boolean) {
  const locale = en ? "en-GB" : "bn-BD";
  const weekday = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "short",
  });
  const month = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
  const full = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    dateStyle: "full",
  });
  const number = new Intl.NumberFormat(locale);
  return {
    weekdays: Array.from({ length: 7 }, (_, i) =>
      weekday.format(Date.UTC(2024, 0, 7 + i)),
    ),
    month: month.format,
    full: full.format,
    number: number.format,
  };
}

const clocks = new Map<boolean, Intl.DateTimeFormat>();
export function dhakaTime(value: string | number, en: boolean) {
  const stamp = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(stamp) || Math.abs(stamp) > 8.64e15) return "—";
  let clock = clocks.get(en);
  if (!clock) {
    clock = new Intl.DateTimeFormat(en ? "en-GB" : "bn-BD", {
      timeZone: "Asia/Dhaka",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    clocks.set(en, clock);
  }
  return clock.format(stamp);
}
