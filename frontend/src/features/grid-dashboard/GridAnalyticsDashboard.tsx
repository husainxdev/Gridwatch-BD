"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, useTransition } from "react";
import type {
  GridHistoryPayload,
  GridLatestPayload,
} from "../../lib/cache/ingest.ts";
import {
  deriveGridMetrics,
  estimateDailyEnergyTrapezoidal,
  evaluateGridAnomalies,
} from "../../lib/analytics/index.ts";
import { t, type GridLocale } from "../../i18n/index.ts";
import { formatCsvNumber, formatMw, formatPercent } from "../../lib/format.ts";
import { GridStatusBar, type GridTheme } from "./GridStatusBar.tsx";
import { HeroKpiStrip } from "./HeroKpiStrip.tsx";
import { DistributorDirectory } from "./DistributorDirectory.tsx";
import { MethodologyDrawer } from "./MethodologyDrawer.tsx";
import { WebVitalsReporter } from "./WebVitalsReporter.tsx";

const TimeSeriesChart = dynamic(
  () => import("./TimeSeriesChart.tsx").then((m) => m.TimeSeriesChart),
  {
    ssr: false,
    loading: () => (
      <div
        aria-busy="true"
        className="h-[340px] w-full animate-pulse rounded-xl border"
        style={{
          backgroundColor: "var(--surface-muted)",
          borderColor: "var(--border)",
        }}
      />
    ),
  },
);

type CompareMode = "yesterday" | "7d" | "peak";
type SectionKey =
  "overview" | "fuel" | "demand" | "distributors" | "methodology";

export interface GridAnalyticsDashboardProps {
  initialLocale: GridLocale;
  initialLatest: GridLatestPayload;
  initialHistory: GridHistoryPayload;
}

export function GridAnalyticsDashboard({
  initialLocale,
  initialLatest,
  initialHistory,
}: GridAnalyticsDashboardProps) {
  const [locale, setLocale] = useState<GridLocale>(initialLocale);
  const [theme, setTheme] = useState<GridTheme>("light");
  const [latest, setLatest] = useState<GridLatestPayload>(initialLatest);
  const [history, setHistory] = useState<GridHistoryPayload>(initialHistory);
  const [isOffline, setIsOffline] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [, startTransition] = useTransition();

  // URL-synced exploration state
  const [selectedDate, setSelectedDate] = useState<string>(
    initialLatest.generation?.timestamp.slice(0, 10) ?? "",
  );
  const [compare, setCompare] = useState<CompareMode>("yesterday");
  const [section, setSection] = useState<SectionKey>("overview");
  const [distributorQuery, setDistributorQuery] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlDate = params.get("date");
    const urlCompare = params.get("compare");
    const urlSection = params.get("section");
    const urlQ = params.get("q");
    if (urlDate && /^\d{4}-\d{2}-\d{2}$/.test(urlDate))
      setSelectedDate(urlDate);
    if (
      urlCompare === "yesterday" ||
      urlCompare === "7d" ||
      urlCompare === "peak"
    ) {
      setCompare(urlCompare);
    }
    if (
      urlSection === "overview" ||
      urlSection === "fuel" ||
      urlSection === "demand" ||
      urlSection === "distributors" ||
      urlSection === "methodology"
    ) {
      setSection(urlSection);
    }
    if (urlQ) setDistributorQuery(urlQ);

    const savedTheme = localStorage.getItem("gw_v2_theme");
    if (
      savedTheme === "dark" ||
      savedTheme === "light" ||
      savedTheme === "high-contrast"
    ) {
      setTheme(savedTheme);
    }
    setIsOffline(!navigator.onLine);
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("gw_v2_theme", theme);
    } catch {
      // Ignore storage denial
    }
  }, [theme]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedDate) params.set("date", selectedDate);
    params.set("compare", compare);
    params.set("section", section);
    if (distributorQuery.trim()) params.set("q", distributorQuery.trim());
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, "", nextUrl);
  }, [selectedDate, compare, section, distributorQuery]);

  const metrics = useMemo(() => {
    if (!latest.generation) return null;
    const prevGen = history.generation[1] ?? null;
    const prevLs = history.loadShedding[1] ?? null;
    return deriveGridMetrics(
      latest.generation,
      latest.loadShedding,
      prevGen,
      prevLs,
    );
  }, [latest, history]);

  const dailyEnergy = useMemo(
    () =>
      history.generation.length > 0
        ? estimateDailyEnergyTrapezoidal(
            history.generation,
            selectedDate || undefined,
          )
        : null,
    [history.generation, selectedDate],
  );

  const anomalies = useMemo(() => {
    if (!latest.generation) return null;
    return evaluateGridAnomalies(
      latest.generation.timestamp,
      history.generation,
      history.loadShedding,
    );
  }, [latest.generation, history.generation, history.loadShedding]);

  async function handleRetryRefresh() {
    try {
      const [lRes, hRes] = await Promise.all([
        fetch("/api/v1/grid/latest"),
        fetch("/api/v1/grid/history?hours=48"),
      ]);
      if (lRes.ok) setLatest((await lRes.json()) as GridLatestPayload);
      if (hRes.ok) setHistory((await hRes.json()) as GridHistoryPayload);
    } catch {
      // Keep cached state intact
    }
  }

  function handleExportCsv() {
    const header =
      "timestamp_iso,generation_mw,gas_mw,coal_mw,liquid_mw,hydro_mw,solar_mw,wind_mw,nuclear_mw,india_bheramara_mw,india_tripura_mw,india_adani_mw,nepal_mw";
    const rows = history.generation.map((g) =>
      [
        g.timestamp,
        formatCsvNumber(g.generationMw),
        formatCsvNumber(g.gasMw),
        formatCsvNumber(g.coalMw),
        formatCsvNumber(g.liquidFuelMw),
        formatCsvNumber(g.hydroMw),
        formatCsvNumber(g.solarMw),
        formatCsvNumber(g.windMw),
        formatCsvNumber(g.nuclearMw),
        formatCsvNumber(g.indiaImports.bheramaraHvdc),
        formatCsvNumber(g.indiaImports.tripura),
        formatCsvNumber(g.indiaImports.adani),
        formatCsvNumber(g.nepalMw),
      ].join(","),
    );
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gridwatch-bd-${selectedDate || "latest"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const sections: Array<{ key: SectionKey; label: string }> = [
    { key: "overview", label: t(locale, "sectionOverview") },
    { key: "fuel", label: t(locale, "sectionFuelImports") },
    { key: "demand", label: t(locale, "sectionDemandLoadShed") },
    { key: "distributors", label: t(locale, "sectionDistributors") },
    { key: "methodology", label: t(locale, "sectionMethodology") },
  ];

  return (
    <div
      className="gw-analytics-root min-h-screen pb-16"
      style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
    >
      <WebVitalsReporter />
      <GridStatusBar
        locale={locale}
        theme={theme}
        status={latest.status}
        staleMinutes={latest.staleMinutes}
        isOffline={isOffline}
        onToggleLocale={() =>
          startTransition(() => setLocale((l) => (l === "bn" ? "en" : "bn")))
        }
        onChangeTheme={(next) => startTransition(() => setTheme(next))}
        onOpenMethodology={() => setMethodologyOpen(true)}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              {t(locale, "appTitle")}
            </h1>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {t(locale, "appSubtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="gw-touch-target rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-solid)",
              color: "var(--text)",
            }}
          >
            {t(locale, "exportCsv")}
          </button>
        </div>

        {(latest.status === "stale" || latest.status === "unavailable") && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium"
            style={{
              backgroundColor: "var(--amber-surface)",
              borderColor: "var(--chart-amber)",
              color: "var(--text)",
            }}
          >
            <span>{t(locale, "delayedBanner")}</span>
            <button
              type="button"
              onClick={handleRetryRefresh}
              className="gw-touch-target rounded-lg border px-3 py-1.5 font-bold"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--surface-solid)",
              }}
            >
              {t(locale, "retryButton")}
            </button>
          </div>
        )}

        <HeroKpiStrip
          locale={locale}
          metrics={metrics}
          dailyEnergy={dailyEnergy}
          anomalies={anomalies}
        />

        {/* Comparison pills, BST date picker & section nav */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"
          style={{
            backgroundColor: "var(--surface-solid)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {(["yesterday", "7d", "peak"] as CompareMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => startTransition(() => setCompare(mode))}
                aria-pressed={compare === mode}
                className="gw-touch-target rounded-full border px-3 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor:
                    compare === mode
                      ? "var(--pill-active-bg)"
                      : "var(--surface-muted)",
                  color:
                    compare === mode
                      ? "var(--pill-active-text)"
                      : "var(--text)",
                  borderColor: "var(--border-strong)",
                }}
              >
                {mode === "yesterday"
                  ? t(locale, "compareYesterday")
                  : mode === "7d"
                    ? t(locale, "compare7DayAvg")
                    : t(locale, "comparePeakDay")}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="gw-date-bst" className="text-xs font-semibold">
              {t(locale, "datePickerLabel")}
            </label>
            <input
              id="gw-date-bst"
              type="date"
              value={selectedDate}
              onChange={(e) =>
                startTransition(() => setSelectedDate(e.target.value))
              }
              className="gw-tabular gw-touch-target rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--surface-muted)",
                color: "var(--text)",
              }}
            />
          </div>
        </div>

        <nav aria-label="Dashboard sections" className="flex flex-wrap gap-2">
          {sections.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() =>
                startTransition(() => {
                  setSection(s.key);
                  if (s.key === "methodology") setMethodologyOpen(true);
                })
              }
              aria-current={section === s.key ? "page" : undefined}
              className="gw-touch-target rounded-lg border px-3 py-2 text-xs font-semibold"
              style={{
                backgroundColor:
                  section === s.key
                    ? "var(--pill-active-bg)"
                    : "var(--surface-solid)",
                color:
                  section === s.key ? "var(--pill-active-text)" : "var(--text)",
                borderColor: "var(--border-strong)",
              }}
            >
              {s.label}
            </button>
          ))}
        </nav>

        {(section === "overview" || section === "demand") && (
          <TimeSeriesChart
            locale={locale}
            generation={history.generation}
            loadShedding={history.loadShedding}
          />
        )}

        {(section === "overview" || section === "fuel") && metrics && (
          <section
            className="rounded-xl border p-4 shadow-sm"
            style={{
              backgroundColor: "var(--surface-solid)",
              borderColor: "var(--border)",
            }}
          >
            <h2 className="mb-3 text-base font-bold">
              {t(locale, "sectionFuelImports")}
            </h2>
            <div className="gw-tabular grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {[
                { label: t(locale, "fuelGas"), pct: metrics.fuelMix.gasPct },
                { label: t(locale, "fuelCoal"), pct: metrics.fuelMix.coalPct },
                {
                  label: t(locale, "fuelLiquid"),
                  pct: metrics.fuelMix.liquidFuelPct,
                },
                {
                  label: t(locale, "fuelHydro"),
                  pct: metrics.fuelMix.hydroPct,
                },
                {
                  label: t(locale, "fuelSolar"),
                  pct: metrics.fuelMix.solarPct,
                },
                {
                  label: t(locale, "fuelNuclear"),
                  pct: metrics.fuelMix.nuclearPct,
                },
                {
                  label: t(locale, "fuelImports"),
                  pct: metrics.fuelMix.crossBorderImportSharePct,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border p-3"
                  style={{
                    backgroundColor: "var(--surface-muted)",
                    borderColor: "var(--border)",
                  }}
                >
                  <p
                    className="text-xs font-semibold"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {item.label}
                  </p>
                  <p className="mt-1 text-lg font-extrabold">
                    {formatPercent(item.pct, locale)}
                  </p>
                </div>
              ))}
            </div>
            {latest.generation && (
              <p
                className="gw-tabular mt-3 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                Bheramara HVDC:{" "}
                {formatMw(latest.generation.indiaImports.bheramaraHvdc, locale)}{" "}
                · Tripura:{" "}
                {formatMw(latest.generation.indiaImports.tripura, locale)} ·
                Adani: {formatMw(latest.generation.indiaImports.adani, locale)}{" "}
                · Nepal: {formatMw(latest.generation.nepalMw, locale)}
              </p>
            )}
          </section>
        )}

        {(section === "overview" || section === "distributors") && (
          <DistributorDirectory
            locale={locale}
            query={distributorQuery}
            onQueryChange={(next) =>
              startTransition(() => setDistributorQuery(next))
            }
          />
        )}
      </main>

      <MethodologyDrawer
        locale={locale}
        open={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
      />
    </div>
  );
}
