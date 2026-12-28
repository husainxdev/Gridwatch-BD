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
