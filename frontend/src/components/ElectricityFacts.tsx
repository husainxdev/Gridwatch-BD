import { useEffect, useState } from "react";
import { api, type Location, type Page } from "../client";
import { displayDigits, formatNumber } from "../bangla";
import { useTranslations, usePlaceLabel } from "../language";
import { useSelectedArea } from "../selected-area";
import { SkeletonLine } from "./Skeleton";
import { Button } from "./ui";
import { LuMapPin } from "../icons";
import snapshot from "../electricity-snapshot.json";

export function ElectricityFacts({
  standalone = false,
}: {
  standalone?: boolean;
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
        <strong className="facts-source">{t("সারা দেশ · বিশ্বব্যাংক")}</strong>
        <Heading id="national-title">
          {t(
            "বাংলাদেশের বিদ্যুৎ চিত্র · {0}",
            displayDigits(String(latest.year)),
          )}
        </Heading>
        <p>
          {standalone
            ? t("এটি সারা দেশের বছরভিত্তিক হিসাব।")
            : t(
                "এটি সারা দেশের বছরভিত্তিক হিসাব। আপনার এলাকার আজকের খবর উপরে দেখুন।",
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

export function useVerifiedWards() {
  const [wards, setWards] = useState<Location[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api<Page<Location>>(
      "/api/locations?kind=ward&status=verified&page_size=5",
      { signal: controller.signal },
      false,
    )
      .then((data) =>
        setWards(
          data.items.filter(
            (item) =>
              item.kind === "ward" &&
              item.verification_status === "verified" &&
              item.slug.startsWith("sylhet-city-ward-"),
          ),
        ),
      )
      .catch(() => {
        if (!controller.signal.aborted) setWards([]);
      });
    return () => controller.abort();
  }, []);
  return wards;
}

export function WardShortcuts({ wards }: { wards: Location[] | null }) {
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
