"use client";

import type {
  AnomalyMetricKey,
  AnomalySignal,
  DailyCumulativeEnergy,
  DerivedGridMetrics,
} from "../../lib/analytics/index.ts";
import { t, type GridLocale } from "../../i18n/index.ts";
import {
  formatDeltaMw,
  formatGwh,
  formatMw,
  formatPercent,
} from "../../lib/format.ts";

export interface HeroKpiStripProps {
  locale: GridLocale;
  metrics: DerivedGridMetrics | null;
  dailyEnergy: DailyCumulativeEnergy | null;
  anomalies: Record<AnomalyMetricKey, AnomalySignal> | null;
}

function severityBadgeText(
  locale: GridLocale,
  signal: AnomalySignal | undefined,
): string | null {
  if (!signal || signal.severity === "INSUFFICIENT_DATA") return null;
  if (signal.severity === "EXTREME") return t(locale, "anomalyExtreme");
  if (signal.severity === "UNUSUAL") return t(locale, "anomalyUnusual");
  if (signal.severity === "WATCH") return t(locale, "anomalyWatch");
  return t(locale, "anomalyNormal");
}

export function HeroKpiStrip({
  locale,
  metrics,
  dailyEnergy,
  anomalies,
}: HeroKpiStripProps) {
  const loadShedMw = metrics?.power.reportedLoadSheddingMw ?? 0;
  const hasLoadShedAlert = loadShedMw > 0;

  const cards = [
    {
      id: "generation",
      title: t(locale, "kpiGeneration"),
      value: formatMw(metrics?.power.generationMw, locale),
      sub:
        metrics?.deltaVsPreviousHourMw !== null &&
        metrics?.deltaVsPreviousHourMw !== undefined
          ? `${formatDeltaMw(metrics.deltaVsPreviousHourMw, locale)} ${t(locale, "kpiDeltaPrevHour")}`
          : dailyEnergy && dailyEnergy.gwh > 0
            ? `${t(locale, "kpiEstimatedEnergy")}: ${formatGwh(dailyEnergy.gwh, locale)}`
            : "—",
      badge: null,
      alert: false,
      formula: t(locale, "basisTrapezoidal"),
    },
    {
      id: "demand",
      title: t(locale, "kpiDemand"),
      value: formatMw(metrics?.power.demandMw, locale),
      sub:
        metrics?.deltaDemandVsPreviousHourMw !== null &&
        metrics?.deltaDemandVsPreviousHourMw !== undefined
          ? `${formatDeltaMw(metrics.deltaDemandVsPreviousHourMw, locale)} ${t(locale, "kpiDeltaPrevHour")}`
          : t(locale, "basisSubstation"),
      badge: severityBadgeText(locale, anomalies?.totalDemand),
      alert: false,
      formula: t(locale, "basisSubstation"),
    },
    {
      id: "loadshed",
      title: t(locale, "kpiLoadShedding"),
      value: formatMw(metrics?.power.reportedLoadSheddingMw, locale),
      sub: hasLoadShedAlert
        ? t(locale, "kpiActiveAlert")
        : t(locale, "kpiNoLoadShedding"),
      badge: severityBadgeText(locale, anomalies?.loadShedding),
      alert: hasLoadShedAlert,
      formula: t(locale, "basisSubstation"),
    },
    {
      id: "imports",
      title: t(locale, "kpiImports"),
      value: formatMw(metrics?.fuelMix.crossBorderImportMw, locale),
      sub: formatPercent(metrics?.fuelMix.crossBorderImportSharePct, locale),
      badge: severityBadgeText(locale, anomalies?.importShare),
      alert: false,
      formula:
        "India (Bheramara HVDC + Tripura + Adani) + Nepal ÷ Total Generation",
    },
    {
      id: "clean",
      title: t(locale, "kpiCleanShare"),
      value: formatPercent(metrics?.fuelMix.cleanEnergySharePct, locale),
      sub: `${t(locale, "fuelSolar")}/${t(locale, "fuelHydro")}/${t(locale, "fuelWind")}: ${formatPercent(metrics?.fuelMix.renewableSharePct, locale)}`,
      badge: null,
      alert: false,
      formula: "(Hydro + Solar + Wind + Nuclear) ÷ Total Generation",
    },
  ];

  return (
    <section
      aria-label="Key Grid Indicators"
      aria-live="polite"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
    >
      {cards.map((card) => (
        <article
          key={card.id}
          className="rounded-xl border p-4 shadow-sm"
          style={{
            backgroundColor: card.alert
              ? "var(--off-bg)"
              : "var(--surface-solid)",
            borderColor: card.alert ? "var(--off-border)" : "var(--border)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <h2
              className="text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-secondary)" }}
            >
              {card.title}
            </h2>
            {card.badge && (
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                style={{
                  backgroundColor: "var(--surface-muted)",
                  color: "var(--text)",
                }}
              >
                {card.badge}
              </span>
            )}
          </div>
          <p
            className="gw-tabular mt-2 text-2xl font-extrabold"
            style={{ color: card.alert ? "var(--off-color)" : "var(--text)" }}
          >
            {card.value}
          </p>
          <p
            className="gw-tabular mt-1 text-xs"
            style={{ color: "var(--text-secondary)" }}
          >
            {card.sub}
          </p>
          <details className="mt-2 text-xs">
            <summary
              className="cursor-pointer font-medium underline-offset-2 hover:underline"
              style={{ color: "var(--gw-series-generation)" }}
            >
              {t(locale, "kpiHowCalculated")}
            </summary>
            <p
              className="mt-1 leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {card.formula}
            </p>
          </details>
        </article>
      ))}
    </section>
  );
}
