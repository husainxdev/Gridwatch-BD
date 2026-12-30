import { fetchPgcbHtml, type PgcbFetchOptions } from "./fetch.ts";
import {
  buildDhakaIsoTimestamp,
  normalizeHeaderText,
  parseHtmlTables,
  parseNullableNumber,
  parsePgcbDate,
  sanitizePgcbTime,
  stripHtmlTags,
} from "./normalize.ts";
import {
  GridGenerationSnapshotSchema,
  LoadSheddingSnapshotSchema,
  PgcbStructureDriftError,
  type GridGenerationSnapshot,
  type LoadSheddingSnapshot,
  type PgcbDataQualityWarning,
} from "./schemas.ts";

export const PGCB_GENERATION_URL =
  "https://erp.powergrid.gov.bd/w/generations/view_generations";
export const PGCB_LOADSHED_BN_URL =
  "https://erp.powergrid.gov.bd/web/generations/view_demand_supply_loadshed_bn";

export const RECONCILIATION_TOLERANCE_MW = 5;

export interface PgcbParseOptions {
  logger?: Pick<Console, "warn">;
}

export interface PgcbParseResult<T> {
  sourceUrl: string;
  records: T[];
  warnings: PgcbDataQualityWarning[];
  observedHeaders: string[];
}

type GenerationColumnKey =
  | "date"
  | "time"
  | "generation"
  | "gas"
  | "liquidFuel"
  | "coal"
  | "hydro"
  | "solar"
  | "wind"
  | "nuclear"
  | "bheramaraHvdc"
  | "tripura"
  | "adani"
  | "nepal"
  | "remarks";

const REQUIRED_GENERATION_COLUMNS: readonly GenerationColumnKey[] = [
  "date",
  "time",
  "generation",
  "gas",
  "liquidFuel",
  "coal",
  "hydro",
  "solar",
  "wind",
  "nuclear",
  "bheramaraHvdc",
  "tripura",
  "adani",
  "nepal",
];

const GENERATION_MATCHERS: Record<GenerationColumnKey, RegExp[]> = {
  date: [/\bdate\b/, /তারিখ/],
  time: [/\btime\b/, /সময়|সময়/],
  generation: [
    /generation\s*\(mw\)/,
    /^generation\b/,
    /মোট\s*উৎপাদন|উৎপাদন\s*\(মেঃওঃ\)/,
  ],
  gas: [/\bgas\b/, /গ্যাস/],
  liquidFuel: [
    /liquid\s*fuel/,
    /\bliquid\b/,
    /\bfo\b|\bhfo\b|\bhsd\b/,
    /তরল\s*জ্বালানি/,
  ],
  coal: [/\bcoal\b/, /কয়লা|কয়লা/],
  hydro: [/\bhydro\b/, /জলবিদ্যুৎ/],
  solar: [/\bsolar\b/, /সৌর/],
  wind: [/\bwind\b/, /বায়ু|বায়ু/],
  nuclear: [/\bnuclear\b/, /পারমাণবিক/],
  bheramaraHvdc: [/bheramara/, /\bhvdc\b/, /ভেড়ামারা|ভেড়ামারা/],
  tripura: [/tripura/, /ত্রিপুরা/],
  adani: [/adani/, /আদানি/],
  nepal: [/nepal/, /নেপাল/],
  remarks: [/remark/, /মন্তব্য/],
};

type LoadShedColumnKey =
  "date" | "time" | "demand" | "supply" | "loadShedding" | "remarks";

const REQUIRED_LOADSHED_COLUMNS: readonly LoadShedColumnKey[] = [
  "date",
  "time",
  "demand",
  "supply",
  "loadShedding",
];

const LOADSHED_MATCHERS: Record<LoadShedColumnKey, RegExp[]> = {
  date: [/\bdate\b/, /তারিখ/],
  time: [/\btime\b/, /সময়|সময়/],
  demand: [/\bdemand\b/, /চাহিদা/],
  supply: [/\bsupply\b/, /\bgeneration\b/, /সরবরাহ|উৎপাদন/],
  loadShedding: [/load[\s-]*shed/, /লোড[\s-]*শেড(?:িং)?/],
  remarks: [/remark/, /মন্তব্য/],
};

function mapColumns<K extends string>(
  flattenedHeaders: string[],
  matchers: Record<K, RegExp[]>,
): Partial<Record<K, number>> {
  const normalized = flattenedHeaders.map(normalizeHeaderText);
  const mapped: Partial<Record<K, number>> = {};

  for (const key of Object.keys(matchers) as K[]) {
    const patterns = matchers[key];
    const index = normalized.findIndex((header) =>
      patterns.some((pattern) => pattern.test(header)),
    );
    if (index !== -1) {
      mapped[key] = index;
    }
  }
  return mapped;
}

function cleanRemarks(raw: string | undefined): string | null {
  if (!raw) return null;
  const text = stripHtmlTags(raw);
  if (!text || /^[-–—]+$/.test(text)) return null;
  return text;
}

function sumValues(values: Array<number | null>): number {
  let total = 0;
  for (const value of values) {
    if (value !== null) total += value;
  }
  return Math.round(total * 100) / 100;
}

/**
 * Adapter A: Parses PGCB hourly/half-hourly generation HTML table
 * (`https://erp.powergrid.gov.bd/w/generations/view_generations`).
 */
export function parseGenerationHtml(
  html: string,
  options: PgcbParseOptions = {},
): PgcbParseResult<GridGenerationSnapshot> {
  const tables = parseHtmlTables(html);
  let bestTable = tables[0];
  let bestMapping: Partial<Record<GenerationColumnKey, number>> = {};
  let bestScore = -1;

  for (const table of tables) {
    const mapping = mapColumns(table.flattenedHeaders, GENERATION_MATCHERS);
    const score = REQUIRED_GENERATION_COLUMNS.filter(
      (col) => mapping[col] !== undefined,
    ).length;
    if (score > bestScore) {
      bestScore = score;
      bestTable = table;
      bestMapping = mapping;
    }
  }

  const observedHeaders = bestTable?.flattenedHeaders ?? [];
  const missingColumns = REQUIRED_GENERATION_COLUMNS.filter(
    (col) => bestMapping[col] === undefined,
  );
  if (!bestTable || missingColumns.length > 0) {
    throw new PgcbStructureDriftError({
      source: "generation",
      expectedColumns: REQUIRED_GENERATION_COLUMNS,
      missingColumns,
      observedHeaders,
    });
  }

  const records: GridGenerationSnapshot[] = [];
  const warnings: PgcbDataQualityWarning[] = [];
  let carriedDate: string | null = null;

  bestTable.bodyRows.forEach((row, rowIndex) => {
    const rawDate = row[bestMapping.date!] ?? "";
    const parsedDate = parsePgcbDate(rawDate) ?? carriedDate;
    const parsedTime = sanitizePgcbTime(row[bestMapping.time!] ?? "");
    if (!parsedDate || !parsedTime) {
      return;
    }
    carriedDate = parsedDate;

    const timestamp = buildDhakaIsoTimestamp(parsedDate, parsedTime.timeBst);
    const generationMw = parseNullableNumber(row[bestMapping.generation!]);
    const gasMw = parseNullableNumber(row[bestMapping.gas!]);
    const liquidFuelMw = parseNullableNumber(row[bestMapping.liquidFuel!]);
    const coalMw = parseNullableNumber(row[bestMapping.coal!]);
    const hydroMw = parseNullableNumber(row[bestMapping.hydro!]);
    const solarMw = parseNullableNumber(row[bestMapping.solar!]);
    const windMw = parseNullableNumber(row[bestMapping.wind!]);
    const nuclearMw = parseNullableNumber(row[bestMapping.nuclear!]);
    const bheramaraHvdc = parseNullableNumber(row[bestMapping.bheramaraHvdc!]);
    const tripura = parseNullableNumber(row[bestMapping.tripura!]);
    const adani = parseNullableNumber(row[bestMapping.adani!]);
    const nepalMw = parseNullableNumber(row[bestMapping.nepal!]);
    const remarks =
      bestMapping.remarks !== undefined
        ? cleanRemarks(row[bestMapping.remarks])
        : null;

    const indiaParts = [bheramaraHvdc, tripura, adani];
    const hasAnyIndia = indiaParts.some((v) => v !== null);
    const indiaTotal = hasAnyIndia ? sumValues(indiaParts) : null;

    const domesticSumMw = sumValues([
      gasMw,
      liquidFuelMw,
      coalMw,
      hydroMw,
      solarMw,
      windMw,
      nuclearMw,
    ]);
    const importSumMw = sumValues([bheramaraHvdc, tripura, adani, nepalMw]);
    const computedTotalMw = sumValues([domesticSumMw, importSumMw]);

    // Verify whether reported total already includes cross-border imports
    // (avoiding double-counting imports on top of Generation(MW)).
    const discrepancyWithImports =
      generationMw !== null
        ? Math.round(Math.abs(generationMw - computedTotalMw) * 100) / 100
        : null;
    const discrepancyDomesticOnly =
      generationMw !== null
        ? Math.round(Math.abs(generationMw - domesticSumMw) * 100) / 100
        : null;
    const includesImports =
      discrepancyWithImports !== null && discrepancyDomesticOnly !== null
        ? discrepancyWithImports <= discrepancyDomesticOnly
        : true;

    let reconciliationWarning: string | null = null;
    if (
      discrepancyWithImports !== null &&
      discrepancyWithImports > RECONCILIATION_TOLERANCE_MW
    ) {
      reconciliationWarning =
        `Generation reconciliation discrepancy of ${discrepancyWithImports} MW at ${timestamp} ` +
        `(reported=${generationMw} MW, domestic=${domesticSumMw} MW, imports=${importSumMw} MW, sum=${computedTotalMw} MW)`;
      warnings.push({
        code: "reconciliation_mismatch",
        source: "generation",
        rowIndex,
        timestamp,
        discrepancyMw: discrepancyWithImports,
        message: reconciliationWarning,
      });
      options.logger?.warn?.(reconciliationWarning);
    }

    const candidate = {
      date: parsedDate,
      timeBst: parsedTime.timeBst,
      timestamp,
      generationMw,
      gasMw,
      liquidFuelMw,
      coalMw,
      hydroMw,
      solarMw,
      windMw,
      nuclearMw,
      indiaImports: {
        bheramaraHvdc,
        tripura,
        adani,
        total: indiaTotal,
      },
      nepalMw,
      remarks,
      reconciliation: {
        domesticSumMw,
        importSumMw,
        computedTotalMw,
        reportedTotalMw: generationMw,
        discrepancyMw: discrepancyWithImports,
        includesImports,
        warning: reconciliationWarning,
      },
    };

    const validated = GridGenerationSnapshotSchema.safeParse(candidate);
    if (!validated.success) {
      warnings.push({
        code: "row_validation_skipped",
        source: "generation",
        rowIndex,
        timestamp,
        message: validated.error.issues.map((i) => i.message).join("; "),
      });
      return;
    }
    records.push(validated.data);
  });

  return {
    sourceUrl: PGCB_GENERATION_URL,
    records,
    warnings,
    observedHeaders,
  };
}

/**
 * Adapter B: Parses PGCB Bengali/English demand, supply, and load-shedding HTML
 * (`https://erp.powergrid.gov.bd/web/generations/view_demand_supply_loadshed_bn`).
 */
export function parseLoadSheddingHtml(
  html: string,
): PgcbParseResult<LoadSheddingSnapshot> {
  const tables = parseHtmlTables(html);
  let bestTable = tables[0];
  let bestMapping: Partial<Record<LoadShedColumnKey, number>> = {};
  let bestScore = -1;

  for (const table of tables) {
    const mapping = mapColumns(table.flattenedHeaders, LOADSHED_MATCHERS);
    const score = REQUIRED_LOADSHED_COLUMNS.filter(
      (col) => mapping[col] !== undefined,
    ).length;
    if (score > bestScore) {
      bestScore = score;
      bestTable = table;
      bestMapping = mapping;
    }
  }

  const observedHeaders = bestTable?.flattenedHeaders ?? [];
  const missingColumns = REQUIRED_LOADSHED_COLUMNS.filter(
    (col) => bestMapping[col] === undefined,
  );
  if (!bestTable || missingColumns.length > 0) {
    throw new PgcbStructureDriftError({
      source: "loadshed",
      expectedColumns: REQUIRED_LOADSHED_COLUMNS,
      missingColumns,
      observedHeaders,
    });
  }

  const records: LoadSheddingSnapshot[] = [];
  const warnings: PgcbDataQualityWarning[] = [];
  let carriedDate: string | null = null;

  bestTable.bodyRows.forEach((row, rowIndex) => {
    const rawDate = row[bestMapping.date!] ?? "";
    const parsedDate = parsePgcbDate(rawDate) ?? carriedDate;
    const parsedTime = sanitizePgcbTime(row[bestMapping.time!] ?? "");
    if (!parsedDate || !parsedTime) {
      return;
    }
    carriedDate = parsedDate;

    const timestamp = buildDhakaIsoTimestamp(parsedDate, parsedTime.timeBst);
    const candidate = {
      date: parsedDate,
      timeBst: parsedTime.timeBst,
      timestamp,
      demandMw: parseNullableNumber(row[bestMapping.demand!]),
      supplyMw: parseNullableNumber(row[bestMapping.supply!]),
      loadSheddingMw: parseNullableNumber(row[bestMapping.loadShedding!]),
      remarks:
        bestMapping.remarks !== undefined
          ? cleanRemarks(row[bestMapping.remarks])
          : null,
    };

    const validated = LoadSheddingSnapshotSchema.safeParse(candidate);
    if (!validated.success) {
      warnings.push({
        code: "row_validation_skipped",
        source: "loadshed",
        rowIndex,
        timestamp,
        message: validated.error.issues.map((i) => i.message).join("; "),
      });
      return;
    }
    records.push(validated.data);
  });

  return {
    sourceUrl: PGCB_LOADSHED_BN_URL,
    records,
    warnings,
    observedHeaders,
  };
}

export async function fetchGenerationSnapshots(
  options: PgcbFetchOptions & PgcbParseOptions = {},
): Promise<PgcbParseResult<GridGenerationSnapshot>> {
  const html = await fetchPgcbHtml(PGCB_GENERATION_URL, options);
  return parseGenerationHtml(html, options);
}

export async function fetchLoadSheddingSnapshots(
  options: PgcbFetchOptions = {},
): Promise<PgcbParseResult<LoadSheddingSnapshot>> {
  const html = await fetchPgcbHtml(PGCB_LOADSHED_BN_URL, options);
  return parseLoadSheddingHtml(html);
}
