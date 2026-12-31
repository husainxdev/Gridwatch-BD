"use client";

import { useReportWebVitals } from "next/web-vitals";

export function WebVitalsReporter() {
  useReportWebVitals((metric) => {
    if (
      metric.name !== "LCP" &&
      metric.name !== "INP" &&
      metric.name !== "CLS" &&
      metric.name !== "TTFB"
    ) {
      return;
    }
    if (typeof window !== "undefined" && process.env.NODE_ENV !== "test") {
      // Non-blocking structured telemetry hook for Core Web Vitals
      queueMicrotask(() => {
        if (typeof performance !== "undefined" && performance.mark) {
          performance.mark(`gw-vital-${metric.name.toLowerCase()}`);
        }
      });
    }
  });

  return null;
}
