"use client";

import { useLanguage, usePlaceLabel, useTranslations } from "../language";

import { useEffect, useRef, useState } from "react";
import { ApiError, api, shortTime, type Location, type Page } from "../client";
import { formatNumber } from "../bangla";
import type { CommunitySummary, Report } from "../evidence-types";
import { LuCheck, LuLoaderCircle, LuX } from "../icons";
import { LuActivity, LuPlugZap, LuRotateCcw, LuUnplug } from "react-icons/lu";
import { usePolling } from "../polling";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";
import { reportBrowserId } from "./CommunityReports";
import { Button, Card } from "./ui";
import { SkeletonLine } from "./Skeleton";
import { AreaControl } from "./AreaControl";
import { useCommunityFreshness } from "./LiveAreaStatus";

import {
  preview,
  correction,
  type PreviewKind as ReportKind,
} from "../report-preview";
import { bst } from "../verdict/status-summary";

type Pulse = { recent: CommunitySummary; without_power_by_interval: number[] };

export function QuickReport({
  onReport,
  compact = false,
  inline = false,
  heroStatus,
  onChooseConnection,
}: {
  onReport: () => Promise<void>;
  compact?: boolean;
  inline?: boolean;
  heroStatus?: "on" | "off" | "unknown";
  onChooseConnection?: () => void;
}) {
  const { user, checking } = useSession();
  return (
    <ReportPanel
      key={checking ? "checking" : (user?.id ?? "guest")}
      onReport={onReport}
      compact={compact}
      inline={inline}
      heroStatus={heroStatus}
      onChooseConnection={onChooseConnection}
    />
  );
}

function ReportPanel({
  onReport,
  compact,
  inline,
  heroStatus,
  onChooseConnection,
}: {
  onReport: () => Promise<void>;
  compact: boolean;
  inline: boolean;
  heroStatus?: "on" | "off" | "unknown";
  onChooseConnection?: () => void;
}) {
  const t = useTranslations();
  const { locale } = useLanguage();
  const placeLabel = usePlaceLabel();
  const { area, loading, choose, open } = useSelectedArea();
  const { user, checking } = useSession();
  const [quickAreas, setQuickAreas] = useState<Location[]>([]);
  const [choosingArea, setChoosingArea] = useState(false);
  useEffect(() => {
    if (inline || area) return;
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
  }, [area, inline]);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState<ReportKind | null>(null);
  const [receipt, setReceipt] = useState<Report | null>(null);
  const [localReport, setLocalReport] = useState("");
  const [error, setError] = useState("");
  const [showPulse, setShowPulse] = useState(false);
  const [autoPulse, setAutoPulse] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setAutoPulse(root.dataset.lowData !== "true");
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-low-data"],
    });
    return () => observer.disconnect();
  }, []);
  const support = usePolling<{ fluctuating: boolean }>(
    !inline && area ? "/api/reports/capabilities" : null,
    "public",
  );
  const supportsFluctuation = support.data?.fluctuating === true;
  const pending = useRef<{ key: string; area: string; kind: string } | null>(
    null,
  );
  const activeArea = useRef(area?.id);
  activeArea.current = area?.id;
  const pulse = usePolling<Pulse>(
    !inline && area && (autoPulse || showPulse)
      ? `/api/reports/pulse?location_id=${area.id}`
      : null,
    "public",
  );
  async function send(kind: ReportKind, action = kind) {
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
    setDraft(null);
    setBusy(action);
    setLocalReport("");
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

  const [draft, setDraft] = useState<ReturnType<typeof preview> | null>(null);
  // Discard area-specific UI without dropping an in-flight retry key.
  useEffect(() => {
    setDraft(null);
    setError("");
    setLocalReport("");
    setReceipt(null);
  }, [area?.id]);
  function stage(kind: ReportKind) {
    if (!area) return;
    setError("");
    setLocalReport("");
    setDraft(preview(area.id, kind, Date.now()));
  }
  if (inline) {
    const fluctuating = heroStatus === "on";
    const disabled = loading || checking || busy !== null;
    const en = locale === "en";
    const current = receipt?.location_id === area?.id ? receipt : null;
    const opposite = current && correction(current.kind);
    function confirmDraft() {
      if (!area || !draft || draft.area !== area.id || disabled) return;
      setDraft(null);
      if (draft.kind !== "fluctuating") {
        void send(draft.kind);
        return;
      }
      setReceipt(null);
      setError("");
      try {
        localStorage.setItem("gridwatch-fluctuation:" + area.id, draft.time);
        setLocalReport(
          locale === "bn"
            ? "ওঠানামার তথ্য এই ডিভাইসে রাখা হয়েছে। কমিউনিটির ভোট অপরিবর্তিত।"
            : "Fluctuation recorded on this device. Community votes are unchanged.",
        );
      } catch {
        setError(
          locale === "bn"
            ? "এই ডিভাইসে তথ্য রাখা যায়নি।"
            : "Could not save on this device.",
        );
      }
    }
    const feedback =
      error || localReport || (current && t("রিপোর্ট জমা হয়েছে"));
    return (
      <>
        {(
          [
            { kind: "power_back", label: t("বিদ্যুৎ আছে"), Icon: LuPlugZap },
            { kind: "power_off", label: t("বিদ্যুৎ নেই"), Icon: LuUnplug },
          ] as const
        ).map(({ kind, label, Icon }) => (
          <button
            key={kind}
            type="button"
            className="btn-report"
            data-report={kind === "power_back" ? "on" : "off"}
            disabled={disabled}
            onClick={(e) => {
              if (onChooseConnection) return onChooseConnection();
              if (!area) return open(e.currentTarget);
              stage(kind);
            }}
          >
            <Icon size={19} aria-hidden />
            {busy === kind ? "…" : label}
          </button>
        ))}
        <button
          type="button"
          className="btn-report"
          data-report="other"
          disabled={disabled}
          onClick={(e) => {
            if (onChooseConnection) return onChooseConnection();
            if (!area) return open(e.currentTarget);
            if (!fluctuating) {
              stage(user ? "still_off" : "power_off");
              return;
            }
            stage("fluctuating");
          }}
        >
          {fluctuating ? (
            <LuActivity size={19} aria-hidden />
          ) : (
            <LuRotateCcw size={19} aria-hidden />
          )}
          {busy === "still_off"
            ? "…"
            : fluctuating
              ? locale === "bn"
                ? "বারবার যাচ্ছে-আসছে"
                : "Power fluctuating"
              : locale === "bn"
                ? "এখনো আসেনি"
                : "Still out"}
        </button>
        {area && draft?.area === area.id && (
          <div className="report-result report-preview">
            <p role="status">
              {placeLabel(area.name_bn, area.name_en)} ·{" "}
              {t(
                {
                  power_back: "বিদ্যুৎ আছে",
                  power_off: "বিদ্যুৎ নেই",
                  still_off: "এখনো আসেনি",
                  fluctuating: "বারবার যাচ্ছে-আসছে",
                }[draft.kind],
              )}{" "}
              · {en ? "Preview time" : "প্রিভিউ সময়"} {bst(draft.time, en)}
            </p>
            <button
              className="report-confirm"
              type="button"
              disabled={disabled}
              onClick={confirmDraft}
            >
              {draft.kind === "fluctuating"
                ? en
                  ? "Save on device"
                  : "ডিভাইসে রাখুন"
                : en
                  ? "Confirm & send"
                  : "নিশ্চিত করে পাঠান"}
            </button>
            <button type="button" onClick={() => setDraft(null)}>
              {en ? "Cancel" : "বাতিল"}
            </button>
          </div>
        )}
        {feedback && !draft && (
          <p className="report-result" role="status">
            {feedback}{" "}
            {current && (
              <>
                {bst(current.observed_at, en)}{" "}
                {opposite && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => stage(opposite)}
                  >
                    {en
                      ? "Correct with a new report"
                      : "নতুন রিপোর্ট দিয়ে সংশোধন"}
                  </button>
                )}
              </>
            )}
          </p>
        )}
      </>
    );
  }
  const fix =
    receipt && receipt.location_id === area?.id && correction(receipt.kind);
  const en = locale === "en";
  return (
    <Card
      title={t("নিজের সংযোগের অবস্থা জানান")}
      className={
        compact
          ? "quick-report quick-report-compact"
          : "quick-report civic-section civic-area-status"
      }
    >
      {area && <AreaControl compact />}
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
              {supportsFluctuation && (
                <Button
                  type="button"
                  className="btn-outline"
                  disabled={busy !== null}
                  onClick={() => void send("fluctuating")}
                >
                  <LuActivity aria-hidden="true" />
                  {locale === "bn" ? "বারবার যাচ্ছে-আসছে" : "Power fluctuating"}
                </Button>
              )}
            </div>
            <a className="area-report-office-link" href="#emergency-contact">
              {t("বিদ্যুৎ অফিসে যোগাযোগ")}
            </a>
            <div className="report-feedback" role="status" aria-live="polite">
              {receipt && receipt.location_id === area.id ? (
                <>
                  <p>{t("ধন্যবাদ, আপনার সংযোগের রিপোর্ট জমা হয়েছে।")}</p>
                  <p>
                    {t(
                      "{0} · {1} · {2}",
                      placeLabel(area.name_bn, area.name_en),
                      receipt.kind === "fluctuating" && locale === "en"
                        ? "Power fluctuating"
                        : t(receipt.kind_label),
                      shortTime(receipt.observed_at),
                    )}
                  </p>
                  {fix &&
                    (draft?.area === area.id && draft.kind === fix ? (
                      <div>
                        <p>
                          {placeLabel(area.name_bn, area.name_en)} ·{" "}
                          {t(
                            fix === "power_back"
                              ? "বিদ্যুৎ আছে"
                              : "বিদ্যুৎ নেই",
                          )}{" "}
                          · {bst(draft.time, en)}
                        </p>
                        <p>
                          {en
                            ? "Sends a new report and keeps the original."
                            : "আগেরটি রেখে নতুন রিপোর্ট পাঠানো হবে।"}
                        </p>
                        <Button type="button" onClick={() => void send(fix)}>
                          {en ? "Confirm & send" : "নিশ্চিত করে পাঠান"}
                        </Button>
                        <Button type="button" onClick={() => setDraft(null)}>
                          {en ? "Cancel" : "বাতিল"}
                        </Button>
                      </div>
                    ) : (
                      <Button type="button" onClick={() => stage(fix)}>
                        {en ? "Correct report" : "রিপোর্ট সংশোধন"}
                      </Button>
                    ))}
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
                    {(!pulseFresh || recent.low_confidence) && (
                      <p className="hint">
                        {locale === "bn"
                          ? "নিশ্চিত তথ্য নেই"
                          : "Status unconfirmed"}
                        {!pulseFresh && (
                          <> · {t("আগের সংগৃহীত রিপোর্টের হিসাব")}</>
                        )}
                      </p>
                    )}
                    {recent.latest_observed_at && (
                      <p className="hint">
                        {locale === "bn" ? "শেষ রিপোর্ট" : "Latest report"} ·{" "}
                        <time dateTime={recent.latest_observed_at}>
                          {shortTime(recent.latest_observed_at)}
                        </time>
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
            {recent &&
              pulseFresh &&
              !recent.low_confidence &&
              recent.with_power !== recent.without_power && (
                <p>
                  {locale === "bn"
                    ? `${formatNumber(Math.max(recent.with_power, recent.without_power))}/${formatNumber(recent.unique_reporters)} একমত`
                    : `${formatNumber(Math.max(recent.with_power, recent.without_power))}/${formatNumber(recent.unique_reporters)} agree`}
                </p>
              )}
          </details>
        </>
      )}
    </Card>
  );
}
