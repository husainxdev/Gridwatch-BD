"use client";

import { useEffect, useRef } from "react";

/**
 * Adds a subtle pointer-driven 3D tilt to an element by updating CSS custom
 * properties. Disabled for touch/coarse pointers and reduced-motion users, so
 * it never affects layout, scrolling or keyboard use.
 */
export function useTilt<T extends HTMLElement>(maxDeg = 6) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof window === "undefined") return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || calm.matches) return;
    let frame = 0;
    const reset = () => {
      cancelAnimationFrame(frame);
      node.style.setProperty("--tilt-x", "0deg");
      node.style.setProperty("--tilt-y", "0deg");
      node.style.setProperty("--glare-x", "50%");
      node.style.setProperty("--glare-y", "0%");
      node.removeAttribute("data-tilting");
    };
    const move = (event: PointerEvent) => {
      if (document.documentElement.dataset.lowData === "true") {
        reset();
        return;
      }
      const box = node.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        node.dataset.tilting = "true";
        node.style.setProperty(
          "--tilt-x",
          `${((0.5 - y) * maxDeg).toFixed(2)}deg`,
        );
        node.style.setProperty(
          "--tilt-y",
          `${((x - 0.5) * maxDeg).toFixed(2)}deg`,
        );
        node.style.setProperty("--glare-x", `${(x * 100).toFixed(1)}%`);
        node.style.setProperty("--glare-y", `${(y * 100).toFixed(1)}%`);
      });
    };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerleave", reset);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerleave", reset);
    };
  }, [maxDeg]);
  return ref;
}
