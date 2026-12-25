"use client";

import { usePlaceLabel, useTranslations } from "../language";

import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  api,
  randomUuid,
  shortTime,
  type Location,
  type Page,
} from "../client";
import { formatNumber } from "../bangla";
import type { CommunitySummary, Report } from "../evidence-types";
import { LuCheck, LuLoaderCircle, LuX } from "../icons";
import { usePolling } from "../polling";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";
import { reportBrowserId } from "./CommunityReports";
import { Button, Card } from "./ui";
import { SkeletonLine } from "./Skeleton";
import { AreaControl } from "./AreaControl";
import { useCommunityFreshness } from "./LiveAreaStatus";

type Pulse = { recent: CommunitySummary; without_power_by_interval: number[] };

export function QuickReport({
  onReport,
  compact = false,
  hero = false,
}: {
  onReport: () => Promise<void>;
  compact?: boolean;
  hero?: boolean;
}) {
  const { user, checking } = useSession();
  return (
    <ReportPanel
      key={checking ? "checking" : (user?.id ?? "guest")}
      onReport={onReport}
      compact={compact}
      hero={hero}
    />
  );
}

function ReportPanel({
  onReport,
  compact,
  hero,
}: {
  onReport: () => Promise<void>;
  compact: boolean;
  hero: boolean;
}) {
  const t = useTranslations();
  const placeLabel = usePlaceLabel();
  const { area, loading, choose, open } = useSelectedArea();
  const { user, checking } = useSession();
  const [quickAreas, setQuickAreas] = useState<Location[]>([]);
  const [choosingArea, setChoosingArea] = useState(false);
  useEffect(() => {
    if (area) return;
    const controller = new AbortController();
    api<Page<Location>>(
      "/api/locations?status=verified&page_size=50",
      { signal: controller.signal },
      false,
    )
      .then((res) => {
        if (!controller.signal.aborted && Array.isArray(res.items)) {
          setQuickAreas(res.items);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [area]);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState<"power_off" | "power_back" | null>(null);
  const [receipt, setReceipt] = useState<Report | null>(null);
  const [suggestLogin, setSuggestLogin] = useState(false);
  const [error, setError] = useState("");
  const [showPulse, setShowPulse] = useState(false);
  const [autoPulse, setAutoPulse] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    if (hero) return;
    const update = () => setAutoPulse(root.dataset.lowData !== "true");
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-low-data"],
    });
    return () => observer.disconnect();
  }, [hero]);
  const pending = useRef<{ key: string; area: string; kind: string } | null>(
    null,
  );
  const activeArea = useRef(area?.id);
  activeArea.current = area?.id;
  const pulse = usePolling<Pulse>(
    area && (autoPulse || showPulse)
      ? `/api/reports/pulse?location_id=${area.id}`
      : null,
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
      retry?.area === area.id && retry.kind === kind ? retry.key : randomUuid();
    pending.current = { key, area: area.id, kind };
    inFlight.current = true;
    setBusy(kind);
    setReceipt(null);
    setError("");
    setSuggestLogin(false);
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
      await Promise.allSettled(
        hero ? [onReport()] : [pulse.refresh(), onReport()],
      );
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status >= 400 &&
        cause.status < 500
      )
        pending.current = null;
      if (activeArea.current === area.id) {
        setSuggestLogin(
          !user &&
            cause instanceof ApiError &&
            cause.status === 429 &&
            !cause.message.includes("ইতিমধ্যে"),
        );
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
      className={
        compact
          ? "quick-report quick-report-compact"
          : "quick-report civic-section civic-area-status"
      }
    >
      {area && !hero && <AreaControl compact />}
      {loading || checking ? (
        <SkeletonLine />
      ) : !area ? (
        <div className="quick-report-area-select">
          <label
            className="quick-report-select-label"
            htmlFor="quick-report-area-dropdown"
          >
            {t("আপডেট দেখতে বা রিপোর্ট দিতে আগে এলাকা বেছে নিন।")}
          </label>
          <select
            id="quick-report-area-dropdown"
            className="select quick-report-select"
            value=""
            disabled={choosingArea}
            onChange={async (event) => {
              const value = event.target.value;
              if (!value) return;
              if (value === "__browse__") {
                open(event.currentTarget);
                return;
              }
              setChoosingArea(true);
              try {
                await choose(value);
              } finally {
                setChoosingArea(false);
              }
            }}
          >
            <option value="">{t("এলাকা বেছে নিন…")}</option>
            {quickAreas.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {placeLabel(loc.name_bn, loc.name_en)}
              </option>
            ))}
            <option value="__browse__">{t("সব এলাকা থেকে খুঁজুন…")}</option>
          </select>
        </div>
      ) : (
        <>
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
                className="btn-primary quick-report-on"
                disabled={busy !== null}
                aria-label={
                  hero && receipt?.kind === "power_back"
                    ? undefined
                    : t("বিদ্যুৎ আছে")
                }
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
                {hero && receipt?.kind === "power_back"
                  ? t("রিপোর্ট জমা হয়েছে")
                  : t(hero ? "আছে" : "বিদ্যুৎ আছে")}
              </Button>
              <Button
                type="button"
                className="btn-outline quick-report-off"
                disabled={busy !== null}
                aria-label={
                  hero && receipt?.kind === "power_off"
                    ? undefined
                    : t("বিদ্যুৎ নেই")
                }
                onClick={() => void send("power_off")}
              >
                {busy === "power_off" ? (
                  <LuLoaderCircle
                    className="report-submit-spinner"
                    aria-hidden="true"
                  />
                ) : hero && receipt?.kind === "power_off" ? (
                  <LuCheck aria-hidden="true" />
                ) : (
                  <LuX aria-hidden="true" />
                )}
                {hero && receipt?.kind === "power_off"
                  ? t("রিপোর্ট জমা হয়েছে")
                  : t(hero ? "নেই" : "বিদ্যুৎ নেই")}
              </Button>
            </div>
            {!hero && (
              <a className="area-report-office-link" href="#emergency-contact">
                {t("বিদ্যুৎ অফিসে যোগাযোগ")}
              </a>
            )}
            <div className="report-feedback" role="status" aria-live="polite">
              {receipt ? (
                <>
                  <p>
                    <LuCheck aria-hidden="true" />
                    {t("রিপোর্ট জমা হয়েছে")}
                  </p>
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
                {t(error)} {suggestLogin && <a href="/login">{t("প্রবেশ")}</a>}
              </p>
            )}
          </div>
          {(autoPulse || showPulse) && (
            <section className="hourly-reports">
              <h3>{t("গত এক ঘণ্টায় ‘বিদ্যুৎ নেই’ রিপোর্ট")}</h3>
              {pulse.loading ? (
                <SkeletonLine />
              ) : pulse.error && !recent ? (
                <p role="alert">
                  {t("সাম্প্রতিক রিপোর্টের হিসাব পাওয়া যায়নি।")}{" "}
                  <Button type="button" onClick={() => void pulse.refresh()}>
                    {t("আবার চেষ্টা করুন")}
                  </Button>
                </p>
              ) : (
                recent && (
                  <>
                    {!pulseFresh && (
                      <p className="hint">
                        {t("আগের সংগৃহীত রিপোর্টের হিসাব")}
                      </p>
                    )}
                    {buckets.some((count) => count > 0) ? (
                      <figure>
                        <figcaption>
                          {t(
                            "প্রতি ১০ মিনিটে কতজন জানিয়েছেন · শেষ সময় {0}",
                            shortTime(recent.window_end),
                          )}
                        </figcaption>
                        <ol className="pulse-columns">
                          {buckets.map((count, index) => (
                            <li key={index}>
                              <strong>{formatNumber(count)}</strong>
                              <div aria-hidden="true">
                                <i
                                  style={{
                                    height:
                                      (count / Math.max(...buckets)) * 100 +
                                      "%",
                                  }}
                                />
                              </div>
                              <span>
                                {formatNumber((buckets.length - index) * 10)}–
                                {formatNumber(
                                  (buckets.length - index - 1) * 10,
                                )}
                              </span>
                            </li>
                          ))}
                        </ol>
                        <p>{t("কত মিনিট আগে")}</p>
                      </figure>
                    ) : (
                      <p>{t("এই সময়ে কেউ বিদ্যুৎ নেই বলে জানাননি।")}</p>
                    )}
                  </>
                )
              )}
            </section>
          )}
          {!hero && (
            <details
              className="area-pulse-details"
              onToggle={(event) => setShowPulse(event.currentTarget.open)}
            >
              <summary>
                {t(
                  autoPulse
                    ? "গত ১০ মিনিটের হিসাব"
                    : "গত এক ঘণ্টার রিপোর্ট দেখুন",
                )}
              </summary>
              {recent && (
                <p>
                  {t(
                    "বিদ্যুৎ আছে: {0} · বিদ্যুৎ নেই: {1}",
                    formatNumber(recent.with_power),
                    formatNumber(recent.without_power),
                  )}
                </p>
              )}
            </details>
          )}
        </>
      )}
    </Card>
  );
}
