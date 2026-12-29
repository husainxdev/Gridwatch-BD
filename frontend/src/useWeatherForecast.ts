"use client";
import { useState, useEffect } from "react";
import { api } from "./client";
import { validForecast, type Weather } from "./weather-status";
export function useWeatherForecast(revision: number, enabled = true) {
  const [result, setResult] = useState<{
    data: Weather[];
    received: number;
    failed: boolean;
    revision: number;
  }>({ data: [], received: 0, failed: false, revision: -1 });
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
          if (!validForecast(response, Date.now()))
            throw new Error("Unavailable");
          last = Date.now();
          setResult({
            failed: false,
            data: response,
            received: last,
            revision,
          });
        }
      } catch {
        if (!controller.signal.aborted)
          setResult((old) => ({ ...old, failed: true, revision }));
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
