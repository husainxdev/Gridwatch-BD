import assert from "node:assert/strict";
import test from "node:test";
import type {
  GridGenerationSnapshot,
  LoadSheddingSnapshot,
} from "../pgcb/schemas.ts";
import {
  BANGLADESH_DISTRIBUTORS,
  computeFuelMixShares,
  computeRobustZScore,
  deriveGridMetrics,
  estimateDailyEnergyTrapezoidal,
  evaluateGridAnomalies,
  searchDistributors,
} from "./index.ts";

function makeGen(
  iso: string,
  generationMw: number,
  overrides?: Partial<GridGenerationSnapshot>,
): GridGenerationSnapshot {
  return {
    date: iso.slice(0, 10),
    timeBst: iso.slice(11, 19),
    timestamp: iso,
    generationMw,
    gasMw: 5000,
    liquidFuelMw: 1000,
    coalMw: 2000,
    hydroMw: 100,
    solarMw: 300,
    windMw: 50,
    nuclearMw: 550,
    indiaImports: {
      bheramaraHvdc: 500,
      tripura: 100,
      adani: 350,
      total: 950,
    },
    nepalMw: 50,
    remarks: null,
    reconciliation: {
      domesticSumMw: 9000,
      importSumMw: 1000,
      computedTotalMw: 10000,
      reportedTotalMw: generationMw,
      discrepancyMw: 0,
      includesImports: true,
      warning: null,
    },
    ...overrides,
  };
}

function makeLs(
  iso: string,
  demandMw: number,
  loadSheddingMw: number,
): LoadSheddingSnapshot {
  return {
    date: iso.slice(0, 10),
    timeBst: iso.slice(11, 19),
    timestamp: iso,
    demandMw,
    supplyMw: demandMw - loadSheddingMw,
    loadSheddingMw,
    remarks: null,
  };
}

test("computeFuelMixShares computes unrounded fuel, import, renewable, and clean shares", () => {
  const snap = makeGen("2026-12-30T19:30:00+06:00", 10000);
  const mix = computeFuelMixShares(snap);
  assert.equal(mix.gasPct, 50);
  assert.equal(mix.coalPct, 20);
  assert.equal(mix.crossBorderImportMw, 1000);
  assert.equal(mix.crossBorderImportSharePct, 10);
  assert.equal(mix.renewableMw, 450);
  assert.equal(mix.renewableSharePct, 4.5);
  assert.equal(mix.cleanEnergyMw, 1000);
  assert.equal(mix.cleanEnergySharePct, 10);

  const derived = deriveGridMetrics(
    snap,
    makeLs("2026-12-30T19:30:00+06:00", 10500, 500),
    makeGen("2026-12-30T18:30:00+06:00", 9800),
    makeLs("2026-12-30T18:30:00+06:00", 10200, 400),
  );
  assert.equal(derived.power.demandReportingBasis, "substation_side");
  assert.equal(derived.power.reserveDeficitMarginMw, -500);
  assert.equal(derived.deltaVsPreviousHourMw, 200);
  assert.equal(derived.deltaDemandVsPreviousHourMw, 300);
});

test("estimateDailyEnergyTrapezoidal integrates hourly and 30-min evening peak readings accurately", () => {
  const readings = [
    makeGen("2026-12-30T18:00:00+06:00", 10000),
    makeGen("2026-12-30T18:30:00+06:00", 12000),
    makeGen("2026-12-30T19:00:00+06:00", 12000),
    makeGen("2026-12-30T20:00:00+06:00", 10000),
  ];
  const energy = estimateDailyEnergyTrapezoidal(readings, "2026-12-30");
  assert.equal(energy.basis, "estimated_trapezoidal");
  assert.equal(energy.mwh, 22500);
  assert.equal(energy.gwh, 22.5);
  assert.equal(energy.coveredHours, 2);
});

test("computeRobustZScore handles <14 baseline, standard tiers, and MAD === 0 fallback", () => {
  const tooSmall = computeRobustZScore(
    "totalDemand",
    12000,
    [10000, 10100, 10200],
  );
  assert.equal(tooSmall.severity, "INSUFFICIENT_DATA");

  // 16-point baseline around 10000 with MAD = 75
  const baseline = [
    9800, 9850, 9900, 9900, 9950, 9950, 10000, 10000, 10000, 10000, 10050,
    10050, 10100, 10100, 10150, 10200,
  ];
  assert.equal(
    computeRobustZScore("totalDemand", 10050, baseline).severity,
    "NORMAL",
  );
  // 0.6745 * 300 / 75 = 2.698 -> WATCH
  assert.equal(
    computeRobustZScore("totalDemand", 10300, baseline).severity,
    "WATCH",
  );
  // 0.6745 * 450 / 75 = 4.047 -> UNUSUAL
  assert.equal(
    computeRobustZScore("totalDemand", 10450, baseline).severity,
    "UNUSUAL",
  );
  // 0.6745 * 700 / 75 = 6.295 -> EXTREME
  assert.equal(
    computeRobustZScore("totalDemand", 10700, baseline).severity,
    "EXTREME",
  );

  // MAD === 0 flat baseline (e.g., 16 hours of 0 MW load-shedding)
  const flatZeros = Array.from({ length: 16 }, () => 0);
  const flatNormal = computeRobustZScore("loadShedding", 0, flatZeros);
  assert.equal(flatNormal.usedPercentileFallback, true);
  assert.equal(flatNormal.severity, "NORMAL");

  const flatSpike = computeRobustZScore("loadShedding", 350, flatZeros);
  assert.equal(flatSpike.usedPercentileFallback, true);
  assert.equal(flatSpike.severity, "EXTREME");
});

test("evaluateGridAnomalies excludes selected timestamp from rolling baseline", () => {
  const genHistory: GridGenerationSnapshot[] = [];
  const lsHistory: LoadSheddingSnapshot[] = [];
  for (let i = 0; i < 16; i += 1) {
    const hour = String(i).padStart(2, "0");
    const iso = `2026-12-30T${hour}:00:00+06:00`;
    genHistory.push(makeGen(iso, 10000 + (i % 3) * 50));
    lsHistory.push(makeLs(iso, 10000 + (i % 3) * 50, 0));
  }
  const selectedIso = "2026-12-30T15:00:00+06:00";
  const signals = evaluateGridAnomalies(selectedIso, genHistory, lsHistory);
  assert.equal(signals.totalDemand.baselineCount, 15);
  assert.equal(signals.loadShedding.baselineCount, 15);
});

test("BANGLADESH_DISTRIBUTORS covers all 6 official utilities and supports search", () => {
  assert.equal(BANGLADESH_DISTRIBUTORS.length, 6);
  const codes = BANGLADESH_DISTRIBUTORS.map((d) => d.code).sort();
  assert.deepEqual(codes, ["BPDB", "BREB", "DESCO", "DPDC", "NESCO", "WZPDCL"]);
  assert.equal(searchDistributors("DESCO").length, 1);
  assert.ok(searchDistributors("Sylhet").some((d) => d.code === "BPDB"));
});
