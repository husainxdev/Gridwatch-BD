import type {
  GridGenerationSnapshot,
  LoadSheddingSnapshot,
} from "../pgcb/schemas.ts";

export type EnergyCalculationBasis = "estimated_trapezoidal" | "pgcb_published";
export type DemandReportingBasis = "substation_side" | "generation_side";

export interface InstantaneousPowerReading {
  timestampIso: string;
  unit: "MW";
  generationMw: number | null;
  demandMw: number | null;
  demandReportingBasis: DemandReportingBasis;
  supplyMw: number | null;
  reportedLoadSheddingMw: number | null;
  reserveDeficitMarginMw: number | null;
}

export interface DailyCumulativeEnergy {
  dateBst: string;
  unit: "GWh";
  mwh: number;
  gwh: number;
  basis: EnergyCalculationBasis;
  sampleCount: number;
  coveredHours: number;
}

export interface FuelMixShares {
  gasPct: number;
  coalPct: number;
  liquidFuelPct: number;
  hydroPct: number;
  solarPct: number;
  windPct: number;
  nuclearPct: number;
  crossBorderImportMw: number;
  crossBorderImportSharePct: number;
  renewableMw: number;
  renewableSharePct: number;
  cleanEnergyMw: number;
  cleanEnergySharePct: number;
}

export interface DerivedGridMetrics {
  power: InstantaneousPowerReading;
  fuelMix: FuelMixShares;
  deltaVsPreviousHourMw: number | null;
  deltaDemandVsPreviousHourMw: number | null;
}

function safeValue(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function safeRatioPct(numerator: number, denominator: number): number {
  if (!Number.isFinite(denominator) || denominator <= 0) return 0;
  return (numerator / denominator) * 100;
}

/**
 * Computes unrounded fuel mix, cross-border import share, renewable share,
 * and clean energy share (renewables + nuclear) from a PGCB generation snapshot.
 * Rounding is strictly deferred to display formatters.
 */
export function computeFuelMixShares(
  snapshot: GridGenerationSnapshot,
): FuelMixShares {
  const total = safeValue(snapshot.generationMw);
  const gas = safeValue(snapshot.gasMw);
  const coal = safeValue(snapshot.coalMw);
  const liquid = safeValue(snapshot.liquidFuelMw);
  const hydro = safeValue(snapshot.hydroMw);
  const solar = safeValue(snapshot.solarMw);
  const wind = safeValue(snapshot.windMw);
  const nuclear = safeValue(snapshot.nuclearMw);
  const imports =
    safeValue(snapshot.indiaImports.bheramaraHvdc) +
    safeValue(snapshot.indiaImports.tripura) +
    safeValue(snapshot.indiaImports.adani) +
    safeValue(snapshot.nepalMw);

  const renewableMw = hydro + solar + wind;
  const cleanEnergyMw = renewableMw + nuclear;

  return {
    gasPct: safeRatioPct(gas, total),
    coalPct: safeRatioPct(coal, total),
    liquidFuelPct: safeRatioPct(liquid, total),
    hydroPct: safeRatioPct(hydro, total),
    solarPct: safeRatioPct(solar, total),
    windPct: safeRatioPct(wind, total),
    nuclearPct: safeRatioPct(nuclear, total),
    crossBorderImportMw: imports,
    crossBorderImportSharePct: safeRatioPct(imports, total),
    renewableMw,
    renewableSharePct: safeRatioPct(renewableMw, total),
    cleanEnergyMw,
    cleanEnergySharePct: safeRatioPct(cleanEnergyMw, total),
  };
}

/**
 * Builds instantaneous power and derived metrics, clearly distinguishing
 * substation-side demand (Adapter B) from generation (Adapter A).
 */
export function deriveGridMetrics(
  generation: GridGenerationSnapshot,
  loadShedding: LoadSheddingSnapshot | null,
  previousGeneration: GridGenerationSnapshot | null = null,
  previousLoadShedding: LoadSheddingSnapshot | null = null,
): DerivedGridMetrics {
  const genMw = generation.generationMw;
  const demandMw = loadShedding?.demandMw ?? null;
  const supplyMw = loadShedding?.supplyMw ?? null;
  const reportedLoadSheddingMw = loadShedding?.loadSheddingMw ?? null;
  const reserveDeficitMarginMw =
    genMw !== null && demandMw !== null ? genMw - demandMw : null;

  const deltaVsPreviousHourMw =
    genMw !== null &&
    previousGeneration?.generationMw !== null &&
    previousGeneration?.generationMw !== undefined
      ? genMw - previousGeneration.generationMw
      : null;

  const deltaDemandVsPreviousHourMw =
    demandMw !== null &&
    previousLoadShedding?.demandMw !== null &&
    previousLoadShedding?.demandMw !== undefined
      ? demandMw - previousLoadShedding.demandMw
      : null;

  return {
    power: {
      timestampIso: generation.timestamp,
      unit: "MW",
      generationMw: genMw,
      demandMw,
      demandReportingBasis: "substation_side",
      supplyMw,
      reportedLoadSheddingMw,
      reserveDeficitMarginMw,
    },
    fuelMix: computeFuelMixShares(generation),
    deltaVsPreviousHourMw,
    deltaDemandVsPreviousHourMw,
  };
}

/**
 * Integrates half-hourly / hourly instantaneous MW readings into cumulative
 * daily energy (MWh / GWh) using the trapezoidal rule.
 * Explicitly labeled `estimated_trapezoidal` to distinguish from PGCB published totals.
 */
export function estimateDailyEnergyTrapezoidal(
  snapshots: GridGenerationSnapshot[],
  dateBst?: string,
): DailyCumulativeEnergy {
  const targetDate =
    dateBst ??
    (snapshots[0]?.timestamp
      ? snapshots[0].timestamp.slice(0, 10)
      : new Date().toISOString().slice(0, 10));

  const dayPoints = snapshots
    .filter((s) => s.timestamp.slice(0, 10) === targetDate)
    .map((s) => ({
      ms: Date.parse(s.timestamp),
      mw: s.generationMw,
    }))
    .filter(
      (p): p is { ms: number; mw: number } =>
        Number.isFinite(p.ms) &&
        typeof p.mw === "number" &&
        Number.isFinite(p.mw),
    )
    .sort((a, b) => a.ms - b.ms);

  if (dayPoints.length < 2) {
    return {
      dateBst: targetDate,
      unit: "GWh",
      mwh: 0,
      gwh: 0,
      basis: "estimated_trapezoidal",
      sampleCount: dayPoints.length,
      coveredHours: 0,
    };
  }

  let totalMwh = 0;
  let totalHours = 0;
  for (let i = 1; i < dayPoints.length; i += 1) {
    const prev = dayPoints[i - 1]!;
    const curr = dayPoints[i]!;
    const dtHours = (curr.ms - prev.ms) / 3_600_000;
    if (dtHours <= 0 || dtHours > 6) continue;
    totalMwh += ((prev.mw + curr.mw) / 2) * dtHours;
    totalHours += dtHours;
  }

  return {
    dateBst: targetDate,
    unit: "GWh",
    mwh: totalMwh,
    gwh: totalMwh / 1000,
    basis: "estimated_trapezoidal",
    sampleCount: dayPoints.length,
    coveredHours: totalHours,
  };
}
