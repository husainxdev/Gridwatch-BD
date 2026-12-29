export type PreviewKind =
  "power_back" | "power_off" | "still_off" | "fluctuating";
export function correction(kind: string) {
  if (kind === "power_back") return "power_off" as const;
  if (kind === "power_off" || kind === "still_off")
    return "power_back" as const;
  return null;
}
export function preview(area: string, kind: PreviewKind, now: number) {
  return { area, kind, time: new Date(now).toISOString() };
}
