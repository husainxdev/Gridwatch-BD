export function dhakaDays(now: number) {
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return [format.format(now), format.format(now + 86400000)];
}
export function noticeQuery(
  area: string,
  day: string,
  office: string,
  search: string,
  view: string,
) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries({
    location_id: area,
    schedule_day: day,
    office,
    search,
    schedule_view: view,
  }))
    if (value) q.set(key, value);
  return q.toString();
}
