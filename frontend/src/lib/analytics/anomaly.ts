import type {
  GridGenerationSnapshot,
  LoadSheddingSnapshot,
} from "../pgcb/schemas.ts";
import { computeFuelMixShares } from "./metrics.ts";

export const MIN_ANOMALY_BASELINE_POINTS = 14;
export const ROBUST_Z_SCALE = 0.6745;

export type AnomalySeverity =
  "NORMAL" | "WATCH" | "UNUSUAL" | "EXTREME" | "INSUFFICIENT_DATA";

export type AnomalyMetricKey =
  "totalDemand" | "coalShare" | "gasShare" | "importShare" | "loadShedding";

export interface AnomalySignal {
  metric: AnomalyMetricKey;
  value: number | null;
  median: number | null;
  mad: number | null;
  robustZ: number | null;
  empiricalPercentile: number | null;
  usedPercentileFallback: boolean;
  baselineCount: number;
  severity: AnomalySeverity;
}

function medianOf(sorted: number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 0
    ? ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
    : (sorted[mid] ?? 0);
}

function classifyRobustMagnitude(absZ: number): AnomalySeverity {
  if (absZ >= 5.0) return "EXTREME";
  if (absZ >= 3.5) return "UNUSUAL";
  if (absZ >= 2.5) return "WATCH";
  return "NORMAL";
}

/**
 * Computes a robust z-score against prior baseline observations:
 *   robustZ = 0.6745 * (value - median) / MAD
 * Requires at least 14 prior observations (caller excludes the selected timestamp).
 * When MAD === 0, falls back to empirical percentile & IQR scaling so flat baselines
 * (e.g. prolonged zero load-shedding) still produce transparent, finite signals.
 */
export function computeRobustZScore(
  metric: AnomalyMetricKey,
  value: number | null,
  baseline: number[],
): AnomalySignal {
  const cleanBaseline = baseline.filter((v) => Number.isFinite(v));
  const baselineCount = cleanBaseline.length;

  if (
    value === null ||
    !Number.isFinite(value) ||
    baselineCount < MIN_ANOMALY_BASELINE_POINTS
  ) {
    return {
      metric,
      value,
      median: null,
      mad: null,
      robustZ: null,
      empiricalPercentile: null,
      usedPercentileFallback: false,
      baselineCount,
      severity: "INSUFFICIENT_DATA",
    };
  }

  const sorted = [...cleanBaseline].sort((a, b) => a - b);
  const median = medianOf(sorted);
  const absDevs = sorted.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
  const mad = medianOf(absDevs);

  // Empirical percentile (proportion of baseline observations strictly <= value)
  const leCount = sorted.filter((v) => v <= value).length;
  const empiricalPercentile = (leCount / baselineCount) * 100;

  if (mad > 0) {
    const robustZ = (ROBUST_Z_SCALE * (value - median)) / mad;
    return {
      metric,
      value,
      median,
      mad,
      robustZ,
      empiricalPercentile,
      usedPercentileFallback: false,
      baselineCount,
      severity: classifyRobustMagnitude(Math.abs(robustZ)),
    };
  }

  // Empirical percentile fallback when MAD === 0
  if (value === median) {
    return {
      metric,
      value,
      median,
      mad: 0,
      robustZ: 0,
      empiricalPercentile,
      usedPercentileFallback: true,
      baselineCount,
      severity: "NORMAL",
    };
  }

  const minVal = sorted[0] ?? median;
  const maxVal = sorted[sorted.length - 1] ?? median;
  const span = maxVal - minVal;
  const sign = value > median ? 1 : -1;

  // If the entire baseline is constant (span === 0), any non-zero deviation is outside 100% of baseline.
  if (span === 0) {
    const magnitude = Math.abs(value - median);
    const pseudoZ = sign * (magnitude > 0 ? 5.0 : 0);
    return {
      metric,
      value,
      median,
      mad: 0,
      robustZ: pseudoZ,
      empiricalPercentile,
      usedPercentileFallback: true,
      baselineCount,
      severity: classifyRobustMagnitude(Math.abs(pseudoZ)),
    };
  }

  // Use empirical tail extremeness + normalized distance from median
  const tailRatio = Math.min(leCount, baselineCount - leCount) / baselineCount;
  const normalizedGap = Math.abs(value - median) / span;
  let severity: AnomalySeverity = "NORMAL";
  let fallbackZ = sign * normalizedGap * 2.5;

  if (value > maxVal || value < minVal) {
    severity = normalizedGap >= 1.5 ? "EXTREME" : "UNUSUAL";
    fallbackZ = sign * (normalizedGap >= 1.5 ? 5.0 : 3.5);
  } else if (tailRatio <= 0.02) {
    severity = "UNUSUAL";
    fallbackZ = sign * 3.5;
  } else if (tailRatio <= 0.07) {
    severity = "WATCH";
    fallbackZ = sign * 2.5;
  }

  return {
    metric,
    value,
    median,
    mad: 0,
    robustZ: fallbackZ,
    empiricalPercentile,
    usedPercentileFallback: true,
    baselineCount,
    severity,
  };
}

/**
 * Evaluates all 5 key grid anomaly metrics for a selected timestamp,
 * strictly excluding the selected timestamp from each rolling baseline.
 */
export function evaluateGridAnomalies(
  selectedTimestampIso: string,
  generationHistory: GridGenerationSnapshot[],
  loadSheddingHistory: LoadSheddingSnapshot[],
): Record<AnomalyMetricKey, AnomalySignal> {
  const selectedGen =
    generationHistory.find((g) => g.timestamp === selectedTimestampIso) ?? null;
  const selectedLs =
    loadSheddingHistory.find((l) => l.timestamp === selectedTimestampIso) ??
    null;

  const priorGen = generationHistory.filter(
    (g) => g.timestamp !== selectedTimestampIso,
  );
  const priorLs = loadSheddingHistory.filter(
    (l) => l.timestamp !== selectedTimestampIso,
  );

  const selectedMix = selectedGen ? computeFuelMixShares(selectedGen) : null;
  const priorMixes = priorGen.map((g) => computeFuelMixShares(g));

  return {
    totalDemand: computeRobustZScore(
      "totalDemand",
      selectedLs?.demandMw ?? null,
      priorLs
        .map((l) => l.demandMw)
        .filter((v): v is number => typeof v === "number"),
    ),
    coalShare: computeRobustZScore(
      "coalShare",
      selectedMix ? selectedMix.coalPct : null,
      priorMixes.map((m) => m.coalPct),
    ),
    gasShare: computeRobustZScore(
      "gasShare",
      selectedMix ? selectedMix.gasPct : null,
      priorMixes.map((m) => m.gasPct),
    ),
    importShare: computeRobustZScore(
      "importShare",
      selectedMix ? selectedMix.crossBorderImportSharePct : null,
      priorMixes.map((m) => m.crossBorderImportSharePct),
    ),
    loadShedding: computeRobustZScore(
      "loadShedding",
      selectedLs?.loadSheddingMw ?? null,
      priorLs
        .map((l) => l.loadSheddingMw)
        .filter((v): v is number => typeof v === "number"),
    ),
  };
}
