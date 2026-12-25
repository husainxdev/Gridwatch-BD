"use client";

import { useEffect, useState } from "react";
import { formatNumber } from "../bangla";
import { shortTime } from "../client";
import type { AreaPowerStatus, CommunitySummary } from "../evidence-types";
import { LuActivity, LuClock, LuInfo } from "../icons";
import { useTranslations } from "../language";
import { pollInterval } from "../polling";

export function useCommunityFreshness(
  summary: CommunitySummary | null | undefined,
  stale: boolean,
) {
  const [now, setNow] = useState<number | null>(null);
  const retrieved = Date.parse(summary?.retrieved_at ?? "");
  const start = retrieved - 5000;
  const end = Math.min(
    retrieved + pollInterval * 2 + 5000,
    summary?.unique_reporters
      ? Date.parse(summary.next_report_expiry_at ?? "")
      : Infinity,
  );
  useEffect(() => {
    if (stale || !Number.isFinite(end)) return;
    let timer: number | undefined;
    function update() {
      window.clearTimeout(timer);
      const instant = Date.now();
      setNow(instant);
      const next = instant < start ? start : end;
      if (next > instant)
        timer = window.setTimeout(update, Math.min(next - instant, 2147483647));
    }
    update();
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [start, end, stale]);
  return !stale && now !== null && now >= start && now < end;
}

export function LiveAreaStatus({
  summary,
  fresh,
  loading,
  compact = false,
  areaStatus,
  isStale = false,
}: {
  summary?: CommunitySummary | null;
  fresh: boolean;
  loading?: boolean;
  compact?: boolean;
  areaStatus?: AreaPowerStatus;
  isStale?: boolean;
}) {
  const t = useTranslations();
  const state =
    !summary || !fresh || isStale
      ? loading && !summary
        ? "loading"
        : "stale"
      : areaStatus === "VERIFIED_SCHEDULED_OUTAGE" ||
          areaStatus === "CONFIRMED_OUTAGE"
        ? "off"
        : !summary.unique_reporters
          ? "empty"
          : summary.with_power > 0 && summary.without_power > 0
            ? "mixed"
            : summary.low_confidence || areaStatus === "UNVERIFIED_USER_REPORTS"
              ? "uncertain"
              : summary.without_power > 0
                ? "off"
                : summary.with_power > 0
                  ? "on"
                  : "empty";
  const labels = {
    loading: "সাম্প্রতিক রিপোর্ট লোড হচ্ছে…",
    stale: "তথ্য পুরোনো — বর্তমান অবস্থা অজানা",
    empty: "বর্তমান অবস্থা অজানা — এখনো যাচাইকৃত তথ্য নেই",
    mixed: "মিশ্র রিপোর্ট — কারও আছে, কারও নেই",
    uncertain: "অযাচাইকৃত ব্যবহারকারী রিপোর্ট — অবস্থা নিশ্চিত নয়",
    off:
      areaStatus === "VERIFIED_SCHEDULED_OUTAGE"
        ? "যাচাইকৃত ঘোষিত বিদ্যুৎ বিভ্রাট চলছে"
        : "বিদ্যুৎ নেই বলে রিপোর্ট এসেছে",
    on: "বিদ্যুৎ আছে বলে রিপোর্ট এসেছে",
  };
  const Icon = state === "loading" || state === "stale" ? LuClock : LuActivity;
  return (
    <section
      className={
        compact ? "live-area-status live-area-compact" : "live-area-status"
      }
      data-state={state}
    >
      <div className="live-area-top">
        {!compact && (
          <span className="live-area-icon" aria-hidden="true">
            <Icon />
          </span>
        )}
        <div>
          {!compact && (
            <p className="live-area-kicker">{t("এলাকার সাম্প্রতিক অবস্থা")}</p>
          )}
          <h3>
            <span role="status">{t(labels[state])}</span>
          </h3>
        </div>
      </div>
      <p className="live-area-disclaimer">
        <LuInfo aria-hidden="true" />
        {t("ব্যবহারকারীর রিপোর্ট, সরকারি নয়")}
      </p>
      {fresh && summary && summary.unique_reporters > 0 && (
        <>
          <p>
            {t(
              "গত {0} মিনিটে {1} জন স্বতন্ত্র রিপোর্টকারী",
              formatNumber(summary.window_minutes),
              formatNumber(summary.unique_reporters),
            )}
          </p>
          {summary.low_confidence && state === "mixed" && (
            <p>{t("রিপোর্ট কম — অবস্থা নিশ্চিত নয়")}</p>
          )}
        </>
      )}
      {state === "stale" && (
        <p>{t("সর্বশেষ যাচাই পুরোনো; সরাসরি ফিডার সংযোগ নেই।")}</p>
      )}
      {summary?.latest_observed_at && (
        <p className="live-area-time">
          {t("সর্বশেষ পর্যবেক্ষণ:")} {shortTime(summary.latest_observed_at)}
        </p>
      )}
      {(!compact || ["mixed", "on", "off"].includes(state)) && (
        <p>{t("বিদ্যুতের অবস্থা: নিশ্চিত নয়")}</p>
      )}
    </section>
  );
}
