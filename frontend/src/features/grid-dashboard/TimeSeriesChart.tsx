"use client";

import {
  useMemo,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type {
  GridGenerationSnapshot,
  LoadSheddingSnapshot,
} from "../../lib/pgcb/schemas.ts";
import { t, type GridLocale } from "../../i18n/index.ts";
import { formatBstTime, formatMw } from "../../lib/format.ts";

export interface TimeSeriesPoint {
  timestampIso: string;
  ms: number;
  generationMw: number;
  demandMw: number | null;
  loadSheddingMw: number | null;
  importsMw: number;
  remarks: string | null;
}

export interface TimeSeriesChartProps {
  locale: GridLocale;
  generation: GridGenerationSnapshot[];
  loadShedding: LoadSheddingSnapshot[];
}

const VIEW_W = 860;
const VIEW_H = 340;
const PAD = { top: 24, right: 112, bottom: 44, left: 64 };
const PLOT_W = VIEW_W - PAD.left - PAD.right;
const PLOT_H = VIEW_H - PAD.top - PAD.bottom;

function isNightHourBst(iso: string): boolean {
  const hour = Number.parseInt(iso.slice(11, 13), 10);
  if (!Number.isFinite(hour)) return false;
  return hour < 6 || hour >= 18;
}

export function TimeSeriesChart({
  locale,
  generation,
  loadShedding,
}: TimeSeriesChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const points = useMemo<TimeSeriesPoint[]>(() => {
    const lsMap = new Map<string, LoadSheddingSnapshot>();
    for (const row of loadShedding) {
      lsMap.set(row.timestamp, row);
    }
    return [...generation]
      .filter((g) => typeof g.generationMw === "number")
      .map((g) => {
        const ls = lsMap.get(g.timestamp);
        const importsMw =
          (g.indiaImports.bheramaraHvdc ?? 0) +
          (g.indiaImports.tripura ?? 0) +
          (g.indiaImports.adani ?? 0) +
          (g.nepalMw ?? 0);
        return {
          timestampIso: g.timestamp,
          ms: Date.parse(g.timestamp),
          generationMw: g.generationMw ?? 0,
          demandMw: ls?.demandMw ?? null,
          loadSheddingMw: ls?.loadSheddingMw ?? null,
          importsMw,
          remarks: g.remarks ?? ls?.remarks ?? null,
        };
      })
      .filter((p) => Number.isFinite(p.ms))
      .sort((a, b) => a.ms - b.ms);
  }, [generation, loadShedding]);

  if (points.length === 0) {
    return (
      <div
        className="flex h-[340px] items-center justify-center rounded-xl border p-6 text-sm"
        style={{
          backgroundColor: "var(--surface-solid)",
          borderColor: "var(--border)",
          color: "var(--text-secondary)",
        }}
      >
        {t(locale, "emptyState")}
      </div>
    );
  }

  const minMs = points[0]!.ms;
  const maxMs = Math.max(points[points.length - 1]!.ms, minMs + 3_600_000);
  const maxMw = Math.max(
    1000,
    ...points.map((p) => Math.max(p.generationMw, p.demandMw ?? 0)),
  );
  const yCeiling = Math.ceil(maxMw / 2000) * 2000;

  const xOf = (ms: number) =>
    PAD.left + ((ms - minMs) / (maxMs - minMs)) * PLOT_W;
  const yOf = (mw: number) => PAD.top + PLOT_H - (mw / yCeiling) * PLOT_H;

  const genPath = points
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xOf(p.ms).toFixed(1)},${yOf(p.generationMw).toFixed(1)}`,
    )
    .join(" ");

  const demandPts = points.filter((p) => p.demandMw !== null);
  const demandPath = demandPts
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xOf(p.ms).toFixed(1)},${yOf(p.demandMw!).toFixed(1)}`,
    )
    .join(" ");

  const lsPts = points.filter((p) => p.loadSheddingMw !== null);
  const lsPath = lsPts
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xOf(p.ms).toFixed(1)},${yOf(p.loadSheddingMw!).toFixed(1)}`,
    )
    .join(" ");

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(yCeiling * r));
  const xTickStep = Math.max(1, Math.floor(points.length / 6));
  const xTicks = points.filter((_, idx) => idx % xTickStep === 0);

  function handleKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev === null ? 0 : Math.min(points.length - 1, prev + 1),
      );
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev === null ? points.length - 1 : Math.max(0, prev - 1),
      );
    } else if (e.key === "Escape") {
      setActiveIndex(null);
    }
  }

  function handlePointer(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i += 1) {
      const dist = Math.abs(xOf(points[i]!.ms) - relX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    setActiveIndex(bestIdx);
  }

  const activePoint =
    activeIndex !== null ? (points[activeIndex] ?? null) : null;
  const lastGen = points[points.length - 1]!;
  const lastDemand = demandPts[demandPts.length - 1];

  return (
    <section
      className="rounded-xl border p-4 shadow-sm"
      style={{
        backgroundColor: "var(--surface-solid)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold" style={{ color: "var(--text)" }}>
            {t(locale, "chartTitle")}
          </h2>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            {t(locale, "chartKeyboardHint")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowTable((prev) => !prev)}
          className="gw-touch-target rounded-lg border px-3 py-2 text-xs font-semibold"
          style={{
            borderColor: "var(--border-strong)",
            backgroundColor: "var(--surface-muted)",
            color: "var(--text)",
          }}
        >
          {showTable
            ? t(locale, "chartHideTable")
            : t(locale, "chartShowTable")}
        </button>
      </div>

      {activePoint && (
        <div
          role="status"
          aria-live="polite"
          className="gw-tabular mb-3 flex flex-wrap gap-4 rounded-lg border px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: "var(--surface-muted)",
            borderColor: "var(--border-strong)",
            color: "var(--text)",
          }}
        >
          <span>
            <strong>{t(locale, "tableTime")}:</strong>{" "}
            {formatBstTime(activePoint.timestampIso, locale)}
          </span>
          <span>
            <strong>{t(locale, "kpiGeneration")}:</strong>{" "}
            {formatMw(activePoint.generationMw, locale)}
          </span>
          <span>
            <strong>{t(locale, "kpiDemand")}:</strong>{" "}
            {formatMw(activePoint.demandMw, locale)}
          </span>
          <span>
            <strong>{t(locale, "kpiLoadShedding")}:</strong>{" "}
            {formatMw(activePoint.loadSheddingMw, locale)}
          </span>
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          role="img"
          aria-label={t(locale, "chartAriaLabel")}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onPointerMove={handlePointer}
          onPointerLeave={() => setActiveIndex(null)}
          className="h-auto w-full min-w-[320px] touch-pan-y select-none"
        >
          {/* Dhaka sunrise/sunset day-night shading bands */}
          <g aria-hidden="true">
            {points.map((p, idx) => {
              if (!isNightHourBst(p.timestampIso)) return null;
              const nextMs = points[idx + 1]?.ms ?? p.ms + 3_600_000;
              const x1 = xOf(p.ms);
              const x2 = Math.min(PAD.left + PLOT_W, xOf(nextMs));
              return (
                <rect
                  key={`night-${p.timestampIso}`}
                  x={x1}
                  y={PAD.top}
                  width={Math.max(2, x2 - x1)}
                  height={PLOT_H}
                  fill="var(--gw-chart-night)"
                />
              );
            })}
          </g>

          {/* Horizontal grid lines */}
          <g aria-hidden="true">
            {yTicks.map((tick) => {
              const y = yOf(tick);
              return (
                <g key={`y-${tick}`}>
                  <line
                    x1={PAD.left}
                    x2={PAD.left + PLOT_W}
                    y1={y}
                    y2={y}
                    stroke="var(--gw-chart-grid)"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="var(--text-secondary)"
                    className="gw-tabular"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}
          </g>

          {/* X-axis true time ticks */}
          <g aria-hidden="true">
            {xTicks.map((pt) => (
              <text
                key={`x-${pt.timestampIso}`}
                x={xOf(pt.ms)}
                y={VIEW_H - 12}
                textAnchor="middle"
                fontSize="11"
                fill="var(--text-secondary)"
                className="gw-tabular"
              >
                {formatBstTime(pt.timestampIso, locale)}
              </text>
            ))}
          </g>

          {/* Series 1: Generation (Solid line + Circle markers) */}
          <path
            d={genPath}
            fill="none"
            stroke="var(--gw-series-generation)"
            strokeWidth="2.6"
          />
          {points.map((p, idx) => (
            <circle
              key={`g-${p.timestampIso}`}
              cx={xOf(p.ms)}
              cy={yOf(p.generationMw)}
              r={activeIndex === idx ? 5 : 2.6}
              fill="var(--gw-series-generation)"
            />
          ))}

          {/* Series 2: Demand (Dashed line + Square markers) */}
          {demandPath && (
            <>
              <path
                d={demandPath}
                fill="none"
                stroke="var(--gw-series-demand)"
                strokeWidth="2.4"
                strokeDasharray="8 4"
              />
              {demandPts.map((p) => (
                <rect
                  key={`d-${p.timestampIso}`}
                  x={xOf(p.ms) - 2.5}
                  y={yOf(p.demandMw!) - 2.5}
                  width="5"
                  height="5"
                  fill="var(--gw-series-demand)"
                />
              ))}
            </>
          )}

          {/* Series 3: Load-Shedding (Dotted line) */}
          {lsPath && (
            <path
              d={lsPath}
              fill="none"
              stroke="var(--gw-series-loadshed)"
              strokeWidth="2.4"
              strokeDasharray="3 3"
            />
          )}

          {/* Direct end-of-line series labels (never color alone) */}
          <text
            x={PAD.left + PLOT_W + 8}
            y={yOf(lastGen.generationMw) + 4}
            fontSize="11"
            fontWeight="700"
            fill="var(--gw-series-generation)"
          >
            ● {t(locale, "kpiGeneration")}
          </text>
          {lastDemand && lastDemand.demandMw !== null && (
            <text
              x={PAD.left + PLOT_W + 8}
              y={Math.min(PAD.top + PLOT_H - 18, yOf(lastDemand.demandMw) + 18)}
              fontSize="11"
              fontWeight="700"
              fill="var(--gw-series-demand)"
            >
              ■ {t(locale, "kpiDemand")}
            </text>
          )}
          <text
            x={PAD.left + PLOT_W + 8}
            y={PAD.top + PLOT_H}
            fontSize="11"
            fontWeight="700"
            fill="var(--gw-series-loadshed)"
          >
            ⋯ {t(locale, "kpiLoadShedding")}
          </text>

          {/* Active inspection vertical cursor */}
          {activePoint && (
            <line
              aria-hidden="true"
              x1={xOf(activePoint.ms)}
              x2={xOf(activePoint.ms)}
              y1={PAD.top}
              y2={PAD.top + PLOT_H}
              stroke="var(--text)"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
          )}
        </svg>
      </div>

      {showTable && (
        <div className="mt-4 overflow-x-auto">
          <table className="gw-tabular w-full border-collapse text-left text-xs">
            <thead>
              <tr
                className="border-b"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <th className="py-2 pr-3">{t(locale, "tableTime")}</th>
                <th className="py-2 pr-3">{t(locale, "tableGeneration")}</th>
                <th className="py-2 pr-3">{t(locale, "tableDemand")}</th>
                <th className="py-2 pr-3">{t(locale, "tableLoadShedding")}</th>
                <th className="py-2 pr-3">{t(locale, "tableImports")}</th>
                <th className="py-2">{t(locale, "tableRemarks")}</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr
                  key={`row-${p.timestampIso}`}
                  className="border-b"
                  style={{ borderColor: "var(--border)" }}
                >
                  <td className="py-1.5 pr-3">
                    {formatBstTime(p.timestampIso, locale)}
                  </td>
                  <td className="py-1.5 pr-3">
                    {formatMw(p.generationMw, locale)}
                  </td>
                  <td className="py-1.5 pr-3">
                    {formatMw(p.demandMw, locale)}
                  </td>
                  <td className="py-1.5 pr-3">
                    {formatMw(p.loadSheddingMw, locale)}
                  </td>
                  <td className="py-1.5 pr-3">
                    {formatMw(p.importsMw, locale)}
                  </td>
                  <td className="py-1.5">{p.remarks ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
