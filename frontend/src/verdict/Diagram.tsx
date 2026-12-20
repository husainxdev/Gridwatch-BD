import { useState, useEffect } from "react";
import { api } from "../client";
export type Weather = { time: number; rain: number | null; storm: boolean };
export function useSylhetWeather(revision: number) {
  return useWeatherForecast(revision).data;
}
export function useWeatherForecast(revision: number, enabled = true) {
  const [result, setResult] = useState<{
    data: Weather[];
    received: number;
    revision: number;
  }>({ data: [], received: 0, revision: -1 });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let pending = false;
    let last = 0;
    async function load() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await api<Weather[]>(
          "/sylhet-weather",
          { signal: controller.signal },
          false,
        );
        if (!controller.signal.aborted) {
          last = Date.now();
          setResult({
            data: Array.isArray(response) ? response : [],
            received: last,
            revision,
          });
        }
      } catch {
        if (!controller.signal.aborted)
          setResult({ data: [], received: Date.now(), revision });
      } finally {
        pending = false;
      }
    }
    void load();
    const timer = setInterval(load, 900000);
    const resume = () => {
      if (Date.now() - last >= 900000) void load();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      controller.abort();
    };
  }, [revision, enabled]);
  return { ...result, loading: result.revision !== revision };
}
export const hour = 3600000;
