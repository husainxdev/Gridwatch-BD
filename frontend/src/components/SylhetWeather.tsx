import { useEffect, useState } from "react";
import { LuCloudRain, LuCloudLightning } from "react-icons/lu";
import { useLanguage } from "../language";
import type { AreaStatus } from "../evidence-types";
type Point = { time: number; code: number };
export type Forecast = { at: number; code: number; hours: Point[] };
const storm = (code: number) => [95, 96, 97, 99].includes(code);
const severe = (code: number) => storm(code) || [65, 67, 82].includes(code);
const rain = (code: number) =>
  severe(code) || [51, 53, 55, 56, 57, 61, 63, 66, 80, 81].includes(code);
export function useSylhetWeather() {
  const [weather, set] = useState<Forecast | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function update() {
      try {
        const response = await fetch("/weather", { signal: controller.signal });
        const data: Forecast = await response.json();
        if (!controller.signal.aborted)
          set(
            Array.isArray(data.hours) &&
              Math.abs(Date.now() - data.at) < 45 * 60000
              ? data
              : null,
          );
      } catch {
        if (!controller.signal.aborted) set(null);
      }
    }
    void update();
    const timer = setInterval(update, 1200000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);
  return weather;
}
export function Warning({ weather }: { weather: Forecast | null }) {
  const bn = useLanguage().locale === "bn";
  if (!weather) return null;
  const now = Date.now(),
    next = weather.hours.filter(
      (h) => h.time > now && h.time <= now + 7200000 && severe(h.code),
    );
  if (!next.length) return null;
  return (
    <aside className="storm-strip">
      <LuCloudLightning aria-hidden="true" />
      <span>
        {bn
          ? next.some((h) => storm(h.code))
            ? "সিলেটে ঝড়ের সম্ভাবনা। ফোন চার্জ দিয়ে রাখুন।"
            : "সিলেটে ভারী বৃষ্টির সম্ভাবনা। ফোন চার্জ দিয়ে রাখুন।"
          : "Storms or heavy rain possible in Sylhet. Charge your phone."}
      </span>
      <a href="https://www.bmd.gov.bd/web/en/warning">
        {bn ? "আবহাওয়া অধিদপ্তর" : "BMD warnings"} ↗
      </a>
    </aside>
  );
}
export function WeatherChip({ weather }: { weather: Forecast | null }) {
  const bn = useLanguage().locale === "bn";
  if (!weather || !rain(weather.code)) return null;
  return (
    <span className="rain-chip">
      <LuCloudRain aria-hidden="true" />
      {storm(weather.code)
        ? bn
          ? "সিলেটে এখন ঝড়বৃষ্টি চলছে"
          : "Storm in Sylhet"
        : bn
          ? "সিলেটে এখন বৃষ্টি হচ্ছে"
          : "Rain in Sylhet"}
    </span>
  );
}
export function DayBar({
  weather,
  snapshot,
}: {
  weather: Forecast | null;
  snapshot: AreaStatus;
}) {
  const bn = useLanguage().locale === "bn";
  const day = 86400000,
    zone = 21600000,
    start =
      Math.floor((Date.parse(snapshot.retrieved_at) + zone) / day) * day - zone;
  const periods = snapshot.schedules.items.filter(
    (x) =>
      Date.parse(x.ends_at) > start && Date.parse(x.starts_at) < start + day,
  );
  const ticks =
    weather?.hours.filter(
      (x) => x.time >= start && x.time < start + day && rain(x.code),
    ) ?? [];
  if (!periods.length) return null;
  const position = (n: number) =>
    Math.max(0, Math.min(100, ((n - start) / day) * 100));
  return (
    <figure className="day-bar">
      <figcaption>
        {bn
          ? "আজকের ঘোষিত সময় · বাংলাদেশ সময়"
          : "Announced today · Bangladesh time"}
      </figcaption>
      <div className="day-track">
        {periods.map((p, i) => (
          <i
            key={i}
            style={{
              left: position(Date.parse(p.starts_at)) + "%",
              right: 100 - position(Date.parse(p.ends_at)) + "%",
            }}
          />
        ))}
      </div>
      <div className="day-rain">
        {ticks.map((h) => {
          const Icon = storm(h.code) ? LuCloudLightning : LuCloudRain;
          return (
            <Icon
              key={h.time}
              size={16}
              style={{ left: position(h.time) + "%" }}
              aria-label={
                (bn ? "সিলেটের বৃষ্টির পূর্বাভাস " : "Sylhet rain forecast ") +
                new Date(h.time).toLocaleTimeString(bn ? "bn-BD" : "en-GB", {
                  timeZone: "Asia/Dhaka",
                  hour: "numeric",
                })
              }
            />
          );
        })}
      </div>
      <div className="day-labels">
        {(bn
          ? ["০০", "০৬", "১২", "১৮", "২৪"]
          : ["00", "06", "12", "18", "24"]
        ).map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </figure>
  );
}
