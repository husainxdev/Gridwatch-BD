"use client";

import { usePlaceLabel, useTranslations } from "../language";

import { useRef, useState } from "react";
import { ApiError, api, shortTime } from "../client";
import { formatNumber } from "../bangla";
import type { CommunitySummary, Report } from "../evidence-types";
import { LuCheck, LuLoaderCircle, LuX } from "../icons";
import { usePolling } from "../polling";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";
import { CommunityReportBadge, reportBrowserId } from "./CommunityReports";
import { Button, Card } from "./ui";
import { SkeletonLine } from "./Skeleton";
import { AreaControl } from "./AreaControl";
import { useCommunityFreshness } from "./LiveAreaStatus";

type Pulse = { recent: CommunitySummary; without_power_by_interval: number[] };

export function QuickReport({ onReport }: { onReport: () => Promise<void> }) {
  const { user, checking } = useSession();
  return (
    <ReportPanel
      key={checking ? "checking" : (user?.id ?? "guest")}
      onReport={onReport}
    />
  );
}

function ReportPanel({ onReport }: { onReport: () => Promise<void> }) {
  const t = useTranslations();
  const placeLabel = usePlaceLabel();
  const { area, loading } = useSelectedArea();
  const { user, checking } = useSession();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState<"power_off" | "power_back" | null>(null);
  const [receipt, setReceipt] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const pending = useRef<{ key: string; area: string; kind: string } | null>(
    null,
  );
  const activeArea = useRef(area?.id);
  activeArea.current = area?.id;
  const pulse = usePolling<Pulse>(
    area ? `/api/reports/pulse?location_id=${area.id}` : null,
    "public",
  );
  async function send(kind: "power_off" | "power_back") {
    if (inFlight.current || checking || loading || !area) return;
    const device = reportBrowserId();
    if (!device && !user) {
      setError(
        t(
          "এই ব্রাউজারে রিপোর্ট সংরক্ষণের অনুমতি পাওয়া যায়নি। প্রবেশ করে রিপোর্ট দিন।",
        ),
      );
      return;
    }
    const retry = pending.current;
    const key =
      retry?.area === area.id && retry.kind === kind
        ? retry.key
        : crypto.randomUUID();
    pending.current = { key, area: area.id, kind };
    inFlight.current = true;
    setBusy(kind);
    setReceipt(null);
    setError("");
    try {
      const report = await api<Report>(
        user ? "/api/reports" : "/api/reports/guest",
        {
          method: "POST",
          body: JSON.stringify({
            location_id: area.id,
            kind,
            device_id: device,
            idempotency_key: key,
          }),
        },
      );
      pending.current = null;
      if (activeArea.current === area.id) setReceipt(report);
      // Refresh failures must not turn a confirmed submission into a failure.
      await Promise.allSettled([pulse.refresh(), onReport()]);
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status >= 400 &&
        cause.status < 500
      )
        pending.current = null;
      if (activeArea.current === area.id) {
        setError(
          cause instanceof ApiError
            ? cause.message
            : t(
                "রিপোর্ট জমা হয়েছে কি না নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।",
              ),
        );
      }
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  const recent = pulse.data?.recent;
  const pulseFresh = useCommunityFreshness(recent, pulse.stale);
  const buckets = pulse.data?.without_power_by_interval ?? [];

  return (
    <Card
      title={t("নিজের সংযোগের অবস্থা জানান")}
      className="quick-report civic-section civic-area-status"
    >
      <AreaControl compact />
      {loading || checking ? (
        <SkeletonLine />
      ) : !area ? (
        <p className="hint">
          {t("আপডেট দেখতে বা রিপোর্ট দিতে আগে এলাকা বেছে নিন।")}
        </p>
      ) : (
        <>
          <CommunityReportBadge />
          <div className="area-report-actions">
            <p className="hint">
              {t("এটি GridWatch-এ রিপোর্ট, বিদ্যুৎ অফিসে অভিযোগ নয়।")}
            </p>
            <div
              className="inline-actions one-tap-report-buttons"
              aria-busy={busy !== null}
            >
              <Button
                type="button"
                className="btn-primary"
                disabled={busy !== null}
                onClick={() => void send("power_back")}
              >
                {busy === "power_back" ? (
                  <LuLoaderCircle
                    className="report-submit-spinner"
                    aria-hidden="true"
                  />
                ) : (
                  <LuCheck aria-hidden="true" />
                )}
                {t("বিদ্যুৎ আছে")}
              </Button>
              <Button
                type="button"
                className="btn-outline quick-report-off"
                disabled={busy !== null}
                onClick={() => void send("power_off")}
              >
                {busy === "power_off" ? (
                  <LuLoaderCircle
                    className="report-submit-spinner"
                    aria-hidden="true"
                  />
                ) : (
                  <LuX aria-hidden="true" />
                )}
                {t("বিদ্যুৎ নেই")}
              </Button>
            </div>
            <a className="area-report-office-link" href="#emergency-contact">
              {t("বিদ্যুৎ অফিসে যোগাযোগ")}
            </a>
            <div className="report-feedback" role="status" aria-live="polite">
              {receipt ? (
                <>
                  <p>{t("ধন্যবাদ, আপনার সংযোগের রিপোর্ট জমা হয়েছে।")}</p>
                  <p>
                    {t(
                      "{0} · {1} · {2}",
                      placeLabel(area.name_bn, area.name_en),
                      t(
                        receipt.kind === "power_off"
                          ? "বিদ্যুৎ নেই"
                          : "বিদ্যুৎ আছে",
                      ),
                      shortTime(receipt.observed_at),
                    )}
                  </p>
                </>
              ) : busy ? (
                t("রিপোর্ট জমা হচ্ছে…")
              ) : null}
            </div>
            {error && (
              <p className="field-error report-error" role="alert">
                {t(error)}
              </p>
            )}
          </div>
          {pulse.loading && <SkeletonLine />}
          {pulse.error && (
            <p className="hint">
              {t("সাম্প্রতিক রিপোর্টের হিসাব পাওয়া যায়নি।")}
            </p>
          )}
          {recent && recent.unique_reporters > 0 && (
            <div className="area-report-summary">
              {!pulseFresh && (
                <p className="hint">{t("আগের সংগৃহীত রিপোর্টের হিসাব")}</p>
              )}
              <strong>
                {t(
                  recent.low_confidence
                    ? "পাওয়া রিপোর্ট দিয়ে এলাকার অবস্থা নিশ্চিত নয়।"
                    : "সাম্প্রতিক ব্যবহারকারীর রিপোর্ট",
                )}
              </strong>
              {recent.unique_reporters > 0 && (
                <p>
                  {t(
                    "বিদ্যুৎ আছে: {0} · বিদ্যুৎ নেই: {1}",
                    formatNumber(recent.with_power),
                    formatNumber(recent.without_power),
                  )}
                </p>
              )}
              {recent.latest_observed_at && (
                <p>
                  {t("সর্বশেষ পর্যবেক্ষণ:")}{" "}
                  <time dateTime={recent.latest_observed_at}>
                    {shortTime(recent.latest_observed_at)}
                  </time>
                </p>
              )}
            </div>
          )}
          {recent && recent.unique_reporters > 0 && buckets.length > 0 && (
            <details className="area-pulse-details">
              <summary>{t("গত এক ঘণ্টার রিপোর্ট দেখুন")}</summary>
              <div
                className="report-pulse-bars"
                role="img"
                aria-label={t(
                  "গত এক ঘণ্টায় প্রতি ১০ মিনিটে বিদ্যুৎ নেই রিপোর্ট: {0}",
                  buckets.map((count) => formatNumber(count)).join(", "),
                )}
              >
                {buckets.map((count, index) => (
                  <meter
                    key={index}
                    min={0}
                    max={Math.max(1, ...buckets)}
                    value={count}
                    aria-hidden="true"
                  />
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </Card>
  );
}
