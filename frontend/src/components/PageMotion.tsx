"use client";

import { useEffect } from "react";
import { useCurrentPath } from "../navigation";

/** Progressive enhancement: content is visible even without JS or observers. */
export function PageMotion() {
  const path = useCurrentPath();
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;
    const seen = new WeakSet<Element>();
    const enabled = () =>
      !preference.matches && root.dataset.lowData !== "true";
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          if (enabled()) entry.target.setAttribute("data-motion", "entered");
        }
      },
      { threshold: 0.08 },
    );
    const discover = () => {
      document.querySelectorAll("main [data-reveal]").forEach((element) => {
        if (seen.has(element)) return;
        seen.add(element);
        observer.observe(element);
      });
    };
    discover();
    const changes = new MutationObserver(discover);
    const main = document.getElementById("main");
    if (main) changes.observe(main, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      changes.disconnect();
    };
  }, [path]);
  return null;
}
