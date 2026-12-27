export function weatherStatus(received: number, failed: boolean, now: number) {
  return !received
    ? "unavailable"
    : failed || now - received > 1800000
      ? "stale"
      : "current";
}
