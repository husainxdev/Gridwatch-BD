"use client";

import { useTranslations } from "./language";

import { useState } from "react";
import { AreaPageBanner } from "./components/AreaControl";
import {
  EmptyState,
  Button,
  ButtonLink,
  Card,
  PageHeading,
  Field,
  TextInput,
} from "./components/ui";
import { SkeletonLine } from "./components/Skeleton";
import { NoticeSourcePanel } from "./components/NoticeEvidence";
import { displayDigits, formatNumber } from "./bangla";
import { shortTime } from "./client";
import type { NoticeSourceStatus, PlanWindow } from "./evidence-types";
import { usePolling } from "./polling";
import { useSelectedArea } from "./selected-area";

type Insight = {
  source: NoticeSourceStatus;
  next_today: PlanWindow | null;
  recorded_days: number;
  days: { date: string; minutes: number[] }[];
  current_month_minutes: number;
  previous_month_minutes: number;
  open_events: number;
};
const devices = [
  ["ফ্যান", 60],
  ["বাতি", 10],
  ["ওয়াইফাই রাউটার", 12],
  ["ল্যাপটপ", 65],
  ["ফ্রিজ", 150],
  ["টিভি", 80],
] as const;

function duration(minutes: number, t: import("./locale").Translate) {
  const hours = Math.floor(minutes / 60);
  return `${hours ? t("{0} ঘণ্টা ", formatNumber(hours)) : ""}${t("{0} মিনিট", formatNumber(Math.round(minutes % 60)))}`;
}

const numeric = (value: string) =>
  Number(
    value.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6)),
  );

function BackupCalculator({ data }: { data: Insight | null }) {
  const t = useTranslations();
  const [quantities, setQuantities] = useState<string[]>([
    t("১"),
    t("১"),
    t("০"),
    t("০"),
    t("০"),
    t("০"),
  ]);
  const [voltage, setVoltage] = useState(t("১২"));
  const [ampHours, setAmpHours] = useState(t("১০০"));
  const [usable, setUsable] = useState(t("৫০"));
  const [efficiency, setEfficiency] = useState(t("৮৫"));
  const totalWatts = devices.reduce(
    (sum, [, watts], index) =>
      sum + Math.max(0, numeric(quantities[index]) || 0) * watts,
    0,
  );
  const estimate =
    (60 *
      numeric(voltage) *
      numeric(ampHours) *
      numeric(usable) *
      numeric(efficiency)) /
    10000 /
    totalWatts;
  const valid =
    Number.isFinite(estimate) &&
    estimate > 0 &&
    numeric(usable) <= 100 &&
    numeric(efficiency) <= 100;
  const next = data?.next_today;
  return (
    <Card title={t("ব্যাটারি কতক্ষণ চলতে পারে")}>
      <p>
        {t(
          "ব্যাটারির গায়ে লেখা ভোল্ট ও অ্যাম্পিয়ার-ঘণ্টা দিন। যন্ত্রের ওয়াট আনুমানিক।",
        )}
      </p>
      <div className="source-stat-grid">
        {devices.map(([name, watts], index) => (
          <Field key={name} label={t(name)}>
            <TextInput
              value={quantities[index]}
              inputMode="numeric"
              maxLength={2}
              onChange={(event) =>
                setQuantities(
                  quantities.map((value, i) =>
                    i === index
                      ? displayDigits(
                          event.target.value.replace(/[^০-৯0-9]/g, ""),
                        )
                      : value,
                  ),
                )
              }
            />
            <small>
              {t("প্রতিটি প্রায় ")}
              {formatNumber(watts)}
              {t(" ওয়াট")}
            </small>
          </Field>
        ))}
      </div>
      <div className="history-filters">
        {[
          [t("ভোল্ট"), voltage, setVoltage],
          [t("অ্যাম্পিয়ার-ঘণ্টা"), ampHours, setAmpHours],
          [t("ব্যবহারযোগ্য চার্জ (%)"), usable, setUsable],
          [t("রূপান্তরের দক্ষতা (%)"), efficiency, setEfficiency],
        ].map(([label, value, change]) => (
          <Field label={String(label)} key={String(label)}>
            <TextInput
              inputMode="decimal"
              maxLength={7}
              value={String(value)}
              onChange={(event) =>
                (change as (value: string) => void)(
                  displayDigits(event.target.value.replace(/[^০-৯0-9.]/g, "")),
                )
              }
            />
          </Field>
        ))}
      </div>
      <p role="status">
        {valid
          ? t(
              "মোট {0} ওয়াটে আনুমানিক {1} চলতে পারে।",
              formatNumber(totalWatts),
              duration(Math.floor(estimate), t),
            )
          : t(
              "ব্যাটারি ও অন্তত একটি যন্ত্রের তথ্য দিন। শতাংশ ১০০-এর বেশি হতে পারে না।",
            )}
      </p>
      {next && (
        <p>
          {t("আজকের পরবর্তী ঘোষিত সময় ")}
          {shortTime(next.starts_at)} — {shortTime(next.ends_at)}
          {t("। ঘোষণার দৈর্ঘ্য")}{" "}
          {duration(
            (Date.parse(next.ends_at) - Date.parse(next.starts_at)) / 60_000,
            t,
          )}
          ।
        </p>
      )}
      <p className="hint">
        {t(
          "ব্যাটারির বয়স, যন্ত্রের ওঠানামা ও শুরুর অতিরিক্ত চাহিদায় বাস্তব সময় বদলাতে পারে।",
        )}
      </p>
    </Card>
  );
}

export function AreaTools() {
  const t = useTranslations();
  const { area, loading, open } = useSelectedArea();
  const [status, setStatus] = useState("");
  const [shared, setShared] = useState("");
  const insights = usePolling<Insight>(
    area ? `/api/area-insights?location_id=${area.id}` : null,
    "public",
  );
  async function areaLink() {
    if (!area) return;
    const link = new URL("/notices", window.location.origin);
    link.searchParams.set("location_id", area.id);
    try {
      await navigator.clipboard.writeText(link.href);
      setStatus(t("এলাকার নোটিশের লিংক কপি হয়েছে।"));
    } catch {
      setShared(link.href);
      setStatus(t("লিংকটি বেছে নিয়ে কপি করুন।"));
    }
  }
  return (
    <>
      <AreaPageBanner section={t("হিসাব ও সহায়তা")}>
        <PageHeading>{t("বিদ্যুৎ ও পরিকল্পনার সহায়ক সরঞ্জাম")}</PageHeading>
      </AreaPageBanner>
      <BackupCalculator data={insights.data} />
      {area ? (
        <Card title={t("এলাকার নথিভুক্ত বিভ্রাট")}>
          {insights.loading && <SkeletonLine />}
          {insights.error && <p role="alert">{t(insights.error)}</p>}
          {insights.data && (
            <>
              <NoticeSourcePanel source={insights.data.source} />
              <p>
                {t("গত ৩০ দিনের মধ্যে ")}
                {formatNumber(insights.data.recorded_days)}{" "}
                {t("দিনে সময়সহ যাচাই করা বিভ্রাট নথিভুক্ত আছে।")}
              </p>
              <p>
                {t("এই মাসে ")}
                {duration(insights.data.current_month_minutes, t)}
                {t(" · গত মাসে ")}
                {duration(insights.data.previous_month_minutes, t)}
                {t(" নথিভুক্ত।")}
              </p>
              {!!insights.data.open_events && (
                <p>
                  {formatNumber(insights.data.open_events)}
                  {t("টি ঘটনার শেষ সময় অজানা।")}
                </p>
              )}
              {insights.data.recorded_days > 0 && (
                <div
                  className="insight-heatmap"
                  role="region"
                  aria-label={t("গত ৩০ দিনের ঘণ্টাভিত্তিক নথিভুক্ত বিভ্রাট")}
                  tabIndex={0}
                >
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">{t("তারিখ")}</th>
                        {Array.from({ length: 24 }, (_, hour) => (
                          <th scope="col" key={hour}>
                            {formatNumber(hour)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {insights.data.days.map((day) => (
                        <tr key={day.date}>
                          <th scope="row">{displayDigits(day.date)}</th>
                          {day.minutes.map((value, hour) => (
                            <td
                              key={hour}
                              data-recorded={value > 0}
                              data-deep={value >= 28}
                              style={{
                                backgroundColor:
                                  value > 0
                                    ? `rgba(27,77,62,${0.18 + Math.min(0.77, value / 78)})`
                                    : undefined,
                              }}
                              aria-label={
                                value > 0
                                  ? t(
                                      "{0} মিনিট নথিভুক্ত",
                                      formatNumber(Math.round(value)),
                                    )
                                  : t("রেকর্ড নেই")
                              }
                            >
                              {value > 0
                                ? formatNumber(Math.round(value))
                                : "–"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="hint">
                {t(
                  "নথি ছাড়া কোনো ঘণ্টায় বিদ্যুৎ ছিল কি না বোঝা যায় না। স্থিতিশীলতার স্কোরের জন্য যথেষ্ট পর্যবেক্ষণ নেই।",
                )}
              </p>
            </>
          )}
        </Card>
      ) : (
        !loading && (
          <EmptyState
            title={t("এলাকা বাছুন")}
            action={{
              label: t("এলাকা নির্বাচন করুন"),
              onClick: (event) => open(event.currentTarget),
            }}
          >
            {t("এলাকা বেছে নিলে নথিভুক্ত বিভ্রাটের হিসাব দেখা যাবে।")}
          </EmptyState>
        )
      )}
      <Card title={t("পরিবারের সঙ্গে এলাকার লিংক দিন")}>
        <p>
          {t(
            "লিংক থেকে একই এলাকার নোটিশ দেখা যাবে। প্রত্যেকে নিজের অ্যাকাউন্টে ওই এলাকার স্মরণিকা চালু করতে পারবেন।",
          )}
        </p>
        <div className="inline-actions">
          {area && (
            <Button
              className="btn-primary"
              type="button"
              onClick={() => void areaLink()}
            >
              {t("লিংক কপি করুন")}
            </Button>
          )}
          <ButtonLink className="btn-outline" to="/notifications/settings">
            {t("এলাকার বার্তার সেটিংস")}
          </ButtonLink>
        </div>
        {status && <p role="status">{status}</p>}
        {shared && (
          <Field label={t("এলাকার লিংক")}>
            <TextInput
              value={shared}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
          </Field>
        )}
      </Card>
      <Card title={t("বিদ্যুৎ ফিরলে")}>
        <p>
          {t(
            "ভারী যন্ত্র একসঙ্গে চালু না করে ধাপে ধাপে চালান। ফ্রিজ বা শীতাতপ নিয়ন্ত্রকের জন্য প্রস্তুতকারকের নির্দেশনা অনুসরণ করুন।",
          )}
        </p>
      </Card>
    </>
  );
}
