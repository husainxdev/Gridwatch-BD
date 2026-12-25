import { useEffect, useState } from "react";
import { api, type Location, type Page } from "../client";
import { displayDigits, formatNumber } from "../bangla";
import { useLanguage, useTranslations, usePlaceLabel } from "../language";
import { useSelectedArea } from "../selected-area";
import { SkeletonLine } from "./Skeleton";
import { Button } from "./ui";
import { LuMapPin } from "../icons";
import snapshot from "../electricity-snapshot.json";

export function ElectricityFacts({
  standalone = false,
  showTrend = false,
}: {
  standalone?: boolean;
  showTrend?: boolean;
}) {
  const t = useTranslations();
  const [series, setSeries] = useState(snapshot);
  useEffect(() => {
    const controller = new AbortController();
    api<typeof snapshot>(
      "/national-electricity",
      { signal: controller.signal },
      false,
    )
      .then((rows) => {
        if (
          Array.isArray(rows) &&
          rows.length &&
          rows.every(
            (r) =>
              Number.isInteger(r?.year) &&
              Number.isFinite(r.kwh) &&
              Number.isFinite(r.access),
          )
        )
          setSeries(rows);
      })
      .catch(() => {}); // The dated snapshot remains available offline.
    return () => controller.abort();
  }, []);
  const latest = series[0];
  const Heading = standalone ? "h1" : "h2";
  const kwh = (n: number) => t("{0} ইউনিট", formatNumber(Math.round(n)));
  return (
    <section className="national-facts panel" aria-labelledby="national-title">
      <div>
        <strong className="facts-source">
          {t("জাতীয় প্রেক্ষাপট · সারা দেশ (পিজিসিবি ও বিশ্বব্যাংক)")}
        </strong>
        <Heading id="national-title">
          {t(
            "বাংলাদেশের জাতীয় বিদ্যুৎ প্রেক্ষাপট · {0}",
            displayDigits(String(latest.year)),
          )}
        </Heading>
        <p>
          {standalone
            ? t(
                "এটি পিজিসিবি ও বিশ্বব্যাংকের জাতীয় পর্যায়ের সারা দেশের বছরভিত্তিক হিসাব—সিলেটের স্থানীয় কোনো এলাকার বর্তমান বিদ্যুৎ অবস্থা নয়।",
              )
            : t(
                "এটি পিজিসিবি ও বিশ্বব্যাংকের জাতীয় পর্যায়ের সারা দেশের প্রেক্ষাপট—সিলেটের স্থানীয় কোনো এলাকার বর্তমান বিদ্যুৎ অবস্থা নয়।",
              )}
        </p>
      </div>
      <dl>
        <div>
          <dt>{t("বিদ্যুৎ সুবিধা পান")}</dt>
          <dd>
            {t("{0}% মানুষ", formatNumber(Number(latest.access.toFixed(1))))}
          </dd>
        </div>
        <div>
          <dt>{t("মাথাপিছু বার্ষিক ব্যবহার")}</dt>
          <dd>{kwh(latest.kwh)}</dd>
        </div>
      </dl>
      {showTrend && <ElectricityTrend series={series} />}
      <details>
        <summary>{t("বছরভিত্তিক তথ্য ও উৎস")}</summary>
        <table>
          <thead>
            <tr>
              <th>{t("বছর")}</th>
              <th>{t("বিদ্যুৎ সুবিধা")}</th>
              <th>{t("মাথাপিছু ব্যবহার")}</th>
            </tr>
          </thead>
          <tbody>
            {series.map((row) => (
              <tr key={row.year}>
                <th scope="row">{displayDigits(String(row.year))}</th>
                <td>{formatNumber(Number(row.access.toFixed(1)))}%</td>
                <td>{kwh(row.kwh)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>{t("১ ইউনিট = ১ কিলোওয়াট ঘণ্টা। উৎস: বিশ্বব্যাংক")}</p>
        <a href="https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS?locations=BD">
          {t("বিদ্যুৎ সুবিধা")}
        </a>
        <a href="https://data.worldbank.org/indicator/EG.USE.ELEC.KH.PC?locations=BD">
          {t("মাথাপিছু ব্যবহার")}
        </a>
      </details>
    </section>
  );
}

type WardListResult = Location[] & {
  fetchError?: string;
  retry?: () => void;
};

export function useVerifiedWards(): WardListResult | null {
  const [wards, setWards] = useState<WardListResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setWards(null);
    api<Page<Location>>(
      "/api/locations?kind=ward&status=verified&page_size=5",
      { signal: controller.signal },
      false,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        const filtered = data.items.filter(
          (item) =>
            item.kind === "ward" &&
            item.verification_status === "verified" &&
            item.slug.startsWith("sylhet-city-ward-"),
        ) as WardListResult;
        setWards(filtered);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const failed = [] as WardListResult;
        failed.fetchError =
          err instanceof Error
            ? err.message
            : "ওয়ার্ডের তালিকা আনা যায়নি। আবার চেষ্টা করুন।";
        failed.retry = () => setAttempt((n) => n + 1);
        setWards(failed);
      });
    return () => controller.abort();
  }, [attempt]);
  return wards;
}

export function WardShortcuts({ wards }: { wards: WardListResult | null }) {
  const t = useTranslations(),
    label = usePlaceLabel();
  const selection = useSelectedArea();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (wards === null)
    return (
      <div className="ward-shortcuts" aria-hidden="true">
        <strong>
          <SkeletonLine width="medium" />
        </strong>
        {Array.from({ length: 6 }, (_, i) => (
          <div className="ward-placeholder" key={i}>
            <SkeletonLine />
          </div>
        ))}
      </div>
    );
  if (wards.fetchError)
    return (
      <div className="ward-shortcuts" role="alert">
        <p>{t(wards.fetchError)}</p>
        {wards.retry && (
          <Button type="button" className="btn-outline" onClick={wards.retry}>
            {t("আবার চেষ্টা করুন")}
          </Button>
        )}
      </div>
    );
  if (!wards.length) return null;
  return (
    <div className="ward-shortcuts">
      <strong>
        <LuMapPin aria-hidden="true" />
        {t("সিলেট সিটি কর্পোরেশন")}
      </strong>
      {wards.map((item) => (
        <Button
          type="button"
          className="btn-outline"
          key={item.id}
          aria-pressed={selection.area?.id === item.id}
          disabled={busy || selection.loading}
          onClick={async () => {
            setBusy(true);
            setError(false);
            try {
              await selection.choose(item.id);
              requestAnimationFrame(() =>
                document.getElementById("area-overview")?.focus(),
              );
            } catch {
              setError(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          {label(item.name_bn, item.name_en)}
        </Button>
      ))}
      <Button
        type="button"
        className="btn-primary"
        onClick={(e) => selection.open(e.currentTarget, "সিলেট")}
      >
        {t("অন্য ওয়ার্ড")}
      </Button>
      {error && <p role="alert">{t("এলাকা বাছা যায়নি। আবার চেষ্টা করুন।")}</p>}
    </div>
  );
}

function ElectricityTrend({ series }: { series: typeof snapshot }) {
  const { locale } = useLanguage();
  const en = locale === "en";
  const [metric, setMetric] = useState<"access" | "kwh">("kwh");
  const rows = series.slice(0, 5).reverse();
  const latest = rows[rows.length - 1];
  const previous = rows[rows.length - 2];
  if (!previous) return null;
  const usage = metric === "kwh";
  const max = usage ? Math.max(1, ...rows.map((row) => row.kwh)) : 100;
  const delta = latest[metric] - previous[metric];
  const change = usage
    ? previous.kwh > 0
      ? (delta / previous.kwh) * 100
      : null
    : delta;
  const format = new Intl.NumberFormat(en ? "en" : "bn", {
    maximumFractionDigits: 1,
    useGrouping: false,
  });
  const signed = new Intl.NumberFormat(en ? "en" : "bn", {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  return (
    <section className="electricity-trend">
      <div className="trend-controls">
        <button
          type="button"
          aria-pressed={usage}
          onClick={() => setMetric("kwh")}
        >
          {en ? "Annual units per person" : "মাথাপিছু বার্ষিক ইউনিট"}
        </button>
        <button
          type="button"
          aria-pressed={!usage}
          onClick={() => setMetric("access")}
        >
          {en ? "Electricity access" : "বিদ্যুৎ সুবিধা"}
        </button>
      </div>
      <div className="trend-bars">
        {rows.map((row) => (
          <div key={row.year}>
            <strong>
              {format.format(usage ? Math.round(row.kwh) : row.access)}
              {!usage && "%"}
            </strong>
            <span aria-hidden style={{ height: (row[metric] / max) * 80 }} />
            <small>{format.format(row.year)}</small>
          </div>
        ))}
      </div>
      {change !== null && latest.year === previous.year + 1 && (
        <p aria-live="polite">
          {format.format(previous.year)}
          {en ? " to " : " থেকে "}
          {format.format(latest.year)} ·{" "}
          {usage
            ? en
              ? "Per capita use"
              : "মাথাপিছু ব্যবহার"
            : en
              ? "Electricity access"
              : "বিদ্যুৎ সুবিধা"}{" "}
          <strong>
            {signed.format(change)}
            {usage ? "%" : en ? " percentage points" : " শতাংশ পয়েন্ট"}
          </strong>
        </p>
      )}
    </section>
  );
}
