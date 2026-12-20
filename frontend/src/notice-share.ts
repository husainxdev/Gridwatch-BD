const areaIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type NoticeScheduleView =
  "" | "announced" | "upcoming" | "in_window" | "cancelled";

export function parseNoticeScheduleView(
  value: string | null,
): NoticeScheduleView {
  return value === "announced" ||
    value === "upcoming" ||
    value === "in_window" ||
    value === "cancelled"
    ? value
    : "";
}

export function parseNoticeScheduleDay(value: string | null): string {
  if (
    !value ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "2000-01-01" ||
    value > "2100-12-31"
  ) {
    return "";
  }
  const day = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(day.getTime()) &&
    day.toISOString().slice(0, 10) === value
    ? value
    : "";
}

export function buildNoticeShareUrl(
  origin: string,
  filters: { area: string; day: string; view: NoticeScheduleView },
): string | null {
  const day = parseNoticeScheduleDay(filters.day);
  if (!areaIdPattern.test(filters.area) || (filters.day !== "" && !day)) {
    return null;
  }
  let from: URL;
  try {
    from = new URL(origin);
  } catch {
    return null;
  }
  if (
    !["https:", "http:"].includes(from.protocol) ||
    from.username ||
    from.password
  ) {
    return null;
  }
  // Start from a clean URL; never copy search, paging, tokens or unrelated
  // query parameters from the source tab.
  const link = new URL("/notices", from.origin);
  link.searchParams.set("location_id", filters.area);
  if (day) link.searchParams.set("schedule_day", day);
  const view = parseNoticeScheduleView(filters.view);
  if (view) link.searchParams.set("schedule_view", view);
  return link.toString();
}
