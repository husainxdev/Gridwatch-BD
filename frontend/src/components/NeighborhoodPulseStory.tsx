"use client";

import { useMemo } from "react";
import { useTranslations } from "../language";
import type { AreaStatus } from "../evidence-types";
import { SectionHeading } from "./ui";

type SlotKind = "on" | "off" | "scheduled" | "unknown";

type Props = {
  area: { id: string; name_bn: string; name_en?: string | null } | null;
  snapshot?: AreaStatus | null;
  fresh: boolean;
  visualState: "idle" | "quiet" | "on" | "off" | "mixed";
  hasLiveReports: boolean;
  previewMode: "idle" | "on" | "off";
};

const BUILDINGS = [
  { x: 14, y: 62, w: 72, roof: 46, windows: [26, 54], wy: 76, tank: true },
  { x: 102, y: 34, w: 74, roof: 18, windows: [116, 144], wy: 50, tank: false },
  { x: 192, y: 68, w: 70, roof: 54, windows: [204, 232], wy: 84, tank: false },
  { x: 278, y: 24, w: 76, roof: 10, windows: [292, 322], wy: 40, tank: true },
  { x: 370, y: 52, w: 72, roof: 38, windows: [382, 412], wy: 68, tank: false },
  { x: 458, y: 38, w: 74, roof: 24, windows: [472, 502], wy: 54, tank: true },
  { x: 548, y: 64, w: 72, roof: 50, windows: [560, 590], wy: 80, tank: false },
  { x: 636, y: 42, w: 70, roof: 28, windows: [648, 676], wy: 58, tank: false },
];

function computeHourlySlots(
  snapshot: AreaStatus | null | undefined,
  fresh: boolean,
): SlotKind[] {
  const slots: SlotKind[] = Array.from({ length: 24 }, () => "unknown");
  if (!snapshot) return slots;

  const endMs = Date.now();
  const startMs = endMs - 24 * 3_600_000;

  for (const schedule of snapshot.schedules.items) {
    if (schedule.status === "cancelled") continue;
    const s = Date.parse(schedule.starts_at);
    const e = Date.parse(schedule.ends_at);
    if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
    for (let i = 0; i < 24; i++) {
      const slotStart = startMs + i * 3_600_000;
      const slotEnd = slotStart + 3_600_000;
      if (s < slotEnd && e > slotStart) {
        slots[i] = "scheduled";
      }
    }
  }

  for (const report of snapshot.recent_reports) {
    const t = Date.parse(report.observed_at);
    if (!Number.isFinite(t) || t < startMs || t > endMs) continue;
    const idx = Math.min(
      23,
      Math.max(0, Math.floor((t - startMs) / 3_600_000)),
    );
    if (report.kind === "power_back") {
      slots[idx] = "on";
    } else if (report.kind === "power_off" || report.kind === "still_off") {
      slots[idx] = "off";
    }
  }

  if (fresh && snapshot.community.unique_reporters > 0) {
    const { with_power, without_power } = snapshot.community;
    if (with_power > without_power) slots[23] = "on";
    else if (without_power > with_power) slots[23] = "off";
  }

  return slots;
}

export function NeighborhoodPulseStory({
  area,
  snapshot,
  fresh,
  visualState,
  hasLiveReports,
  previewMode,
}: Props) {
  const t = useTranslations();
  const withPower = fresh ? (snapshot?.community.with_power ?? 0) : 0;
  const withoutPower = fresh ? (snapshot?.community.without_power ?? 0) : 0;
  const totalReports = withPower + withoutPower;

  const slots = useMemo(
    () => computeHourlySlots(snapshot, fresh),
    [snapshot, fresh],
  );

  const litWindowCount = useMemo(() => {
    const totalWindows = BUILDINGS.length * 2;
    if (hasLiveReports && totalReports > 0) {
      return Math.round((withPower / totalReports) * totalWindows);
    }
    if (visualState === "on") return totalWindows;
    if (visualState === "off") return 0;
    return -1;
  }, [hasLiveReports, withPower, totalReports, visualState]);

  const ribbonLabel = !area
    ? t("২৪ ঘণ্টার ফিতা: এখনো এলাকা বাছাই হয়নি")
    : slots.every((s) => s === "unknown")
      ? t("২৪ ঘণ্টার ফিতা: এখনো তথ্য নেই")
      : t("২৪ ঘণ্টার ফিতা: নির্বাচিত এলাকার সাম্প্রতিক রিপোর্ট ও ঘোষিত সময়");

  const skylineLabel = hasLiveReports
    ? t("রাতের পাড়া: এলাকার সাম্প্রতিক রিপোর্ট অনুযায়ী জানালার আলোর দৃশ্য")
    : previewMode === "on"
      ? t("ডেমো প্রিভিউ: পাড়ার জানালাগুলোতে আলো জ্বলছে")
      : previewMode === "off"
        ? t("ডেমো প্রিভিউ: পাড়ার জানালাগুলো নিভে আছে")
        : t("রাতের পাড়া: এলাকা বাছলে রিপোর্ট অনুযায়ী জানালার আলো দেখাবে");

  return (
    <div className="editorial-story-bands" data-visual-state={visualState}>
      <section className="editorial-ribbon-band" aria-labelledby="ribbon-title">
        <SectionHeading id="ribbon-title">{t("গত ২৪ ঘণ্টা")}</SectionHeading>
        <div className="power-ribbon-track" role="img" aria-label={ribbonLabel}>
          <div className="power-ribbon-cells" aria-hidden="true">
            {slots.map((kind, index) => (
              <span
                key={index}
                className="power-ribbon-cell"
                data-kind={kind}
              />
            ))}
          </div>
          <span className="power-ribbon-wave" aria-hidden="true" />
        </div>
        <div className="power-ribbon-axis" aria-hidden="true">
          <span>{t("২৪ ঘণ্টা আগে")}</span>
          <span>{t("১২ ঘণ্টা আগে")}</span>
          <span>{t("এখন")}</span>
        </div>
        <p className="editorial-ribbon-legend">
          {t(
            "এলাকা বাছলে দেখাবে: সবুজ = ছিল, মেরুন = ছিল না, হলুদ = ঘোষিত লোডশেডিং, ধূসর = তথ্য নেই",
          )}
        </p>
      </section>

      <section
        className="editorial-skyline-band"
        aria-labelledby="skyline-title"
      >
        <SectionHeading id="skyline-title">{t("রাতের পাড়া")}</SectionHeading>
        <div className="skyline-stage" data-state={visualState}>
          <svg
            className="skyline-svg"
            viewBox="0 0 720 136"
            role="img"
            aria-label={skylineLabel}
          >
            {BUILDINGS.map((b, bIndex) => {
              const cx = b.x + b.w / 2;
              return (
                <g key={b.x} className="skyline-building">
                  {b.tank && (
                    <rect
                      x={b.x + 12}
                      y={b.roof - 7}
                      width="14"
                      height="7"
                      rx="2"
                      className="skyline-tank"
                    />
                  )}
                  <path
                    d={`M${b.x} 136V${b.y}L${cx} ${b.roof}L${b.x + b.w} ${b.y}V136Z`}
                    className="skyline-silhouette"
                  />
                  {b.windows.map((wx, wOffset) => {
                    const idx = bIndex * 2 + wOffset;
                    const winState =
                      litWindowCount < 0
                        ? "neutral"
                        : idx < litWindowCount
                          ? idx % 3 === 0
                            ? "warm"
                            : "lit"
                          : "dark";
                    return (
                      <rect
                        key={wx}
                        x={wx}
                        y={b.wy}
                        width="14"
                        height="17"
                        rx="2"
                        className="skyline-window"
                        data-win={winState}
                        style={{
                          transitionDelay: `${(idx % 8) * 55}ms`,
                        }}
                      />
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>
        <p className="skyline-caption">
          {hasLiveReports
            ? t(
                "নির্বাচিত এলাকার সাম্প্রতিক রিপোর্ট অনুযায়ী জানালার আলোর দৃশ্য।",
              )
            : t("ডেমো: উপরের পাওয়ার বোতাম চাপলে জানালাগুলো জ্বলে বা নেভে।")}
        </p>
      </section>
    </div>
  );
}
