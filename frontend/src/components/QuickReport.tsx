"use client";

import { usePlaceLabel, useTranslations } from "../language";

import { useRef, useState } from "react";
import { api } from "../client";
import { formatNumber } from "../bangla";
import type { CommunitySummary } from "../evidence-types";
import { LuCheck, LuX } from "../icons";
import { usePolling } from "../polling";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";
import { CommunityReportBadge, reportBrowserId } from "./CommunityReports";
import { Button, Card } from "./ui";
import { SkeletonLine } from "./Skeleton";

type Pulse = { recent: CommunitySummary; without_power_by_interval: number[] };

export function QuickReport({ onReport }: { onReport: () => Promise<void> }) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const { area, loading, open } = useSelectedArea();
  const { user } = useSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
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
    if (busy || !area) return;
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
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await api(user ? "/api/reports" : "/api/reports/guest", {
        method: "POST",
        body: JSON.stringify({
          location_id: area.id,
          kind,
          device_id: device,
          idempotency_key: key,
        }),
      });
      pending.current = null;
      if (activeArea.current === area.id)
        setMessage(t("ধন্যবাদ, আপনার সংযোগের রিপোর্ট জমা হয়েছে।"));
      await Promise.all([pulse.refresh(), onReport()]);
    } catch (cause) {
      if (activeArea.current === area.id) setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const buckets = pulse.data?.without_power_by_interval ?? [];
  return (
    <Card
      title={t("এখন কি আপনার এলাকায় বিদ্যুৎ আছে?")}
      className="quick-report civic-section"
    >
      <CommunityReportBadge />
      {loading ? (
        <SkeletonLine />
      ) : area ? (
        <>
          <p>{placeLabel(area.name_bn, area.name_en)}</p>
          <div className="inline-actions">
            <Button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => void send("power_back")}
            >
              <LuCheck aria-hidden="true" />
              {t(" আছে")}
            </Button>
            <Button
              type="button"
              className="btn-outline quick-report-off"
              disabled={busy}
              onClick={() => void send("power_off")}
            >
              <LuX aria-hidden="true" />
              {t(" নেই")}
            </Button>
          </div>
          {message && <p role="status">{t(message)}</p>}
          {error && (
            <p className="field-error" role="alert">
              {t(error)}
            </p>
          )}
          {pulse.loading && <SkeletonLine />}
          {pulse.error && (
            <p className="hint">
              {t("সাম্প্রতিক রিপোর্টের হিসাব পাওয়া যায়নি।")}
            </p>
          )}
          {pulse.data && (
            <>
              <p>
                {t("গত ১০ মিনিটে ")}
                {formatNumber(pulse.data.recent.without_power)}
                {t(" জন বিদ্যুৎ নেই বলেছেন।")}{" "}
                {pulse.data.recent.low_confidence &&
                  t("রিপোর্ট কম, তাই এলাকার অবস্থা বোঝা যায় না।")}
              </p>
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
            </>
          )}
        </>
      ) : (
        <Button
          type="button"
          className="btn-primary"
          onClick={(event) => open(event.currentTarget)}
        >
          {t("এলাকা নির্বাচন করুন")}
        </Button>
      )}
    </Card>
  );
}
