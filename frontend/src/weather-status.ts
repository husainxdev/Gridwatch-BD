export function weatherStatus(received: number, failed: boolean, now: number) {
  return !received
    ? "unavailable"
    : failed || now - received > 1800000
      ? "stale"
      : "current";
}

export const hour = 3600000;
export type Weather = {
  time: number;
  rain: number | null;
  storm: boolean | null;
};

// Open-Meteo labels precipitation probability by the end of the interval.
export function forecastWindow(rows: Weather[], now: number, hours: number) {
  const start = Math.floor(now / hour) * hour;
  return rows.filter(
    ({ time }) => time > start && time <= start + hours * hour,
  );
}

export function validForecast(rows: unknown, now: number): rows is Weather[] {
  if (!Array.isArray(rows) || !rows.length) return false;
  return (
    rows.every(
      (row, i) =>
        row &&
        Number.isSafeInteger(row.time) &&
        row.time % hour === 0 &&
        (i === 0 || row.time > rows[i - 1].time) &&
        (row.rain === null ||
          (Number.isFinite(row.rain) && row.rain >= 0 && row.rain <= 100)) &&
        (row.storm === null || typeof row.storm === "boolean"),
    ) && forecastWindow(rows, now, 24).length > 0
  );
}
