"use client";

import { useEffect, useRef } from "react";
import {
  LuCloudLightning,
  LuCloudRain,
  LuExternalLink,
  LuMoon,
  LuWind,
} from "react-icons/lu";
import { useLanguage } from "../language";
import type { Forecast } from "./SylhetWeather";

type WeatherKind = "storm" | "rain" | "clear";

const isStorm = (code: number) => [95, 96, 97, 99].includes(code);
const isSevereRain = (code: number) =>
  isStorm(code) || [65, 67, 82].includes(code);
const isRain = (code: number) =>
  isSevereRain(code) || [51, 53, 55, 56, 57, 61, 63, 66, 80, 81].includes(code);

function classify(code: number): WeatherKind {
  if (isStorm(code)) return "storm";
  if (isRain(code)) return "rain";
  return "clear";
}

function codeLabel(code: number, bn: boolean): string {
  if (isStorm(code)) return bn ? "বজ্রবৃষ্টি" : "Storm";
  if (isSevereRain(code)) return bn ? "ভারী বৃষ্টি" : "Heavy rain";
  if (isRain(code)) return bn ? "বৃষ্টি" : "Rain";
  return bn ? "স্বাভাবিক" : "Clear";
}

/**
 * Live Animated Grid-Weather Feeder-Trip Radar powered by Open-Meteo (/weather).
 * Shows real next 3-hour Sylhet conditions and feeder-trip risk without simulator tabs.
 * Battery-safe: pauses automatically when hidden, in low-data mode, or reduced-motion.
 */
export function AnimatedWeatherRadar({
  weather,
}: {
  weather: Forecast | null;
}) {
  const bn = useLanguage().locale === "bn";
  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const now = Date.now();
  const upcoming = (weather?.hours ?? [])
    .filter((h) => h.time >= now - 1800000 && h.time <= now + 3 * 3600000)
    .slice(0, 3);

  const primaryCode =
    upcoming.find((h) => isStorm(h.code))?.code ??
    upcoming.find((h) => isSevereRain(h.code))?.code ??
    weather?.code ??
    0;

  const kind: WeatherKind = weather ? classify(primaryCode) : "clear";

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0;
    let h = 0;
    let rafId: number | null = null;
    let lastFrame = 0;
    let flashAlpha = 0;
    let nextFlashAt = 2400;

    let drops: Array<{
      x: number;
      y: number;
      len: number;
      speed: number;
      alpha: number;
    }> = [];
    let particles: Array<{ x: number; y: number; r: number; phase: number }> =
      [];

    const shouldRun = () =>
      !document.hidden &&
      document.documentElement.dataset.lowData !== "true" &&
      !reducedMotion.matches;

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(260, rect.width);
      h = Math.max(120, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const dropCount = kind === "storm" ? 36 : 22;
      drops = Array.from({ length: dropCount }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        len: 9 + Math.random() * 12,
        speed: (kind === "storm" ? 4.0 : 2.8) + Math.random() * 2.5,
        alpha: 0.14 + Math.random() * 0.18,
      }));
      particles = Array.from({ length: 18 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 1.3,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const stop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      ctx.clearRect(0, 0, w, h);
    };

    const draw = (ts: number) => {
      if (!shouldRun()) {
        stop();
        return;
      }
      if (ts - lastFrame >= 33) {
        lastFrame = ts;
        ctx.clearRect(0, 0, w, h);
        const isDark = document.documentElement.dataset.theme === "dark";

        if (kind === "storm" || kind === "rain") {
          const grad = ctx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(
            0,
            kind === "storm"
              ? "rgba(239, 68, 68, 0.03)"
              : "rgba(59, 130, 246, 0.02)",
          );
          grad.addColorStop(
            1,
            isDark ? "rgba(59, 130, 246, 0.09)" : "rgba(37, 99, 235, 0.05)",
          );
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);

          if (kind === "storm") {
            if (ts > nextFlashAt) {
              flashAlpha = isDark ? 0.14 : 0.08;
              nextFlashAt = ts + 3600 + Math.random() * 4500;
            }
            if (flashAlpha > 0.004) {
              ctx.fillStyle = `rgba(191, 219, 254, ${flashAlpha.toFixed(3)})`;
              ctx.fillRect(0, 0, w, h);
              flashAlpha *= 0.86;
            }
          }

          ctx.lineWidth = 1;
          for (const d of drops) {
            d.x -= d.speed * (kind === "storm" ? 0.34 : 0.18);
            d.y += d.speed;
            if (d.y > h + 16) {
              d.y = -16;
              d.x = Math.random() * (w + 40);
            }
            if (d.x < -16) d.x = w + 16;
            ctx.strokeStyle = isDark
              ? `rgba(147, 197, 253, ${d.alpha.toFixed(2)})`
              : `rgba(37, 99, 235, ${(d.alpha * 0.65).toFixed(2)})`;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(
              d.x - d.len * (kind === "storm" ? 0.3 : 0.16),
              d.y + d.len,
            );
            ctx.stroke();
          }
        } else {
          const grad = ctx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, "rgba(16, 185, 129, 0.01)");
          grad.addColorStop(
            1,
            isDark ? "rgba(16, 185, 129, 0.06)" : "rgba(16, 185, 129, 0.04)",
          );
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);

          for (const p of particles) {
            const pulse =
              0.25 + 0.55 * (0.5 + 0.5 * Math.sin(ts * 0.0018 + p.phase));
            ctx.fillStyle = isDark
              ? `rgba(110, 231, 183, ${(pulse * 0.5).toFixed(2)})`
              : `rgba(5, 150, 105, ${(pulse * 0.25).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    const sync = () => {
      if (shouldRun()) {
        if (rafId === null) {
          lastFrame = 0;
          rafId = requestAnimationFrame(draw);
        }
      } else {
        stop();
      }
    };

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-low-data"],
    });

    resize();
    sync();

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", sync);
    reducedMotion.addEventListener("change", sync);

    return () => {
      stop();
      observer.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", sync);
      reducedMotion.removeEventListener("change", sync);
    };
  }, [kind]);

  const badgeText =
    kind === "storm"
      ? bn
        ? "উচ্চ ফিডার-ট্রিপ ঝুঁকি"
        : "High Feeder-Trip Risk"
      : kind === "rain"
        ? bn
          ? "মাঝারি লাইন ঝুঁকি"
          : "Moderate Line Risk"
        : bn
          ? "আবহাওয়া স্বাভাবিক"
          : "Clear Grid Weather";

  const headline =
    kind === "storm"
      ? bn
        ? "সিলেটে বজ্রবৃষ্টির পূর্বাভাস — আকস্মিক ফিডার ট্রিপ হতে পারে"
        : "Thunderstorms in Sylhet — Sudden feeder trips possible"
      : kind === "rain"
        ? bn
          ? "সিলেটে বৃষ্টির সম্ভাবনা — ওভারহেড লাইনে সাময়িক বিভ্রাট হতে পারে"
          : "Rain expected in Sylhet — Brief overhead line interruptions possible"
        : bn
          ? "আগামী ৩ ঘণ্টায় আবহাওয়াজনিত বিভ্রাটের ঝুঁকি কম"
          : "Low weather-related grid risk over the next 3 hours";

  const Icon =
    kind === "storm"
      ? LuCloudLightning
      : kind === "rain"
        ? LuCloudRain
        : LuMoon;

  return (
    <section
      ref={stageRef}
      className={`gw-weather-radar gw-weather-${kind}`}
      aria-label={
        bn ? "সিলেট গ্রিড আবহাওয়া ও ঝুঁকি" : "Sylhet grid weather and risk"
      }
    >
      <canvas
        ref={canvasRef}
        className="gw-weather-canvas"
        aria-hidden="true"
      />
      <div className="gw-weather-inner">
        <div className="gw-weather-main">
          <div className="gw-weather-meta">
            <span className={`gw-weather-pill gw-weather-pill-${kind}`}>
              <Icon aria-hidden="true" size={14} />
              <span>{badgeText}</span>
            </span>
            <span className="gw-weather-source">
              {bn
                ? "Open-Meteo · সিলেট (আগামী ৩ ঘণ্টা)"
                : "Open-Meteo · Sylhet (Next 3 hours)"}
            </span>
          </div>
          <h2 className="gw-weather-title">{headline}</h2>
        </div>

        <div className="gw-weather-right">
          {upcoming.length > 0 && (
            <div className="gw-weather-hours" role="list">
              {upcoming.map((pt, idx) => {
                const timeStr =
                  idx === 0
                    ? bn
                      ? "এখন"
                      : "Now"
                    : new Date(pt.time).toLocaleTimeString(
                        bn ? "bn-BD" : "en-GB",
                        {
                          timeZone: "Asia/Dhaka",
                          hour: "numeric",
                        },
                      );
                return (
                  <div
                    key={pt.time}
                    className="gw-weather-hour-chip"
                    role="listitem"
                  >
                    <span className="gw-weather-hour-time">{timeStr}</span>
                    <strong className="gw-weather-hour-state">
                      {codeLabel(pt.code, bn)}
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
          <a
            className="gw-weather-bmd"
            href="https://www.bmd.gov.bd/web/en/warning"
            target="_blank"
            rel="noopener noreferrer"
          >
            <LuWind aria-hidden="true" size={13} />
            <span>{bn ? "BMD সতর্কবার্তা" : "BMD Warnings"}</span>
            <LuExternalLink aria-hidden="true" size={12} />
          </a>
        </div>
      </div>
    </section>
  );
}
