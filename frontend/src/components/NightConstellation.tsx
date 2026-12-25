"use client";

import { useEffect, useRef } from "react";

interface NodePoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}

/**
 * Subtle warm amber-gold constellation mesh shown only in Night Mode.
 * Battery-safe: pauses automatically on hidden tabs, light mode, low-data mode,
 * and prefers-reduced-motion, and caps frame rate on mobile viewports.
 */
export function NightConstellation() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let nodes: NodePoint[] = [];
    let width = 0;
    let height = 0;
    let rafId: number | null = null;
    let lastFrame = 0;
    const pointer = { x: -9999, y: -9999 };

    const isActive = () => {
      const root = document.documentElement;
      return (
        root.dataset.theme === "dark" &&
        root.dataset.lowData !== "true" &&
        !document.hidden &&
        !reducedMotion.matches
      );
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isMobile = width < 768;
      const count = isMobile
        ? Math.max(14, Math.min(24, Math.floor((width * height) / 42000)))
        : Math.max(24, Math.min(44, Math.floor((width * height) / 36000)));

      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.24,
        vy: (Math.random() - 0.5) * 0.24,
        r: 1.4 + Math.random() * 1.3,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const stop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      ctx.clearRect(0, 0, width, height);
    };

    const drawFrame = (now: number) => {
      if (!isActive()) {
        stop();
        return;
      }

      const minInterval = width < 768 ? 33 : 16; // ~30fps on mobile, 60fps desktop
      if (now - lastFrame >= minInterval) {
        lastFrame = now;
        ctx.clearRect(0, 0, width, height);
        const maxDist = width < 768 ? 135 : 175;

        for (let i = 0; i < nodes.length; i++) {
          const p = nodes[i];
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
          if (p.y < -20) p.y = height + 20;
          if (p.y > height + 20) p.y = -20;
        }

        for (let i = 0; i < nodes.length; i++) {
          const a = nodes[i];
          for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            if (dist < maxDist) {
              const alpha = (1 - dist / maxDist) * 0.15;
              ctx.strokeStyle = `rgba(217, 162, 62, ${alpha.toFixed(3)})`;
              ctx.lineWidth = 0.85;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
          if (width >= 768) {
            const md = Math.hypot(a.x - pointer.x, a.y - pointer.y);
            if (md < 160) {
              const alpha = (1 - md / 160) * 0.2;
              ctx.strokeStyle = `rgba(245, 192, 86, ${alpha.toFixed(3)})`;
              ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(pointer.x, pointer.y);
              ctx.stroke();
            }
          }
        }

        for (let i = 0; i < nodes.length; i++) {
          const p = nodes[i];
          const pulse = 0.65 + 0.35 * Math.sin(now * 0.0014 + p.phase);
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 5);
          grad.addColorStop(
            0,
            `rgba(245, 188, 78, ${(0.52 * pulse).toFixed(3)})`,
          );
          grad.addColorStop(
            0.35,
            `rgba(217, 152, 48, ${(0.16 * pulse).toFixed(3)})`,
          );
          grad.addColorStop(1, "rgba(217, 152, 48, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(253, 212, 120, ${(0.72 * pulse).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    const syncLoop = () => {
      if (isActive()) {
        if (rafId === null) {
          lastFrame = 0;
          rafId = requestAnimationFrame(drawFrame);
        }
      } else {
        stop();
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const onMouseLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };

    const observer = new MutationObserver(syncLoop);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-low-data"],
    });

    resize();
    syncLoop();

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave);
    document.addEventListener("visibilitychange", syncLoop);
    reducedMotion.addEventListener("change", syncLoop);

    return () => {
      stop();
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("visibilitychange", syncLoop);
      reducedMotion.removeEventListener("change", syncLoop);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="gw-night-constellation"
      aria-hidden="true"
    />
  );
}
