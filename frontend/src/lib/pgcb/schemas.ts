import { z } from "zod";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BST_TIME_RE = /^\d{2}:\d{2}:\d{2}$/;
const DHAKA_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+06:00$/;

const NonNegativeNullableMw = z.number().finite().nonnegative().nullable();

export const IndiaImportsSchema = z.object({
  bheramaraHvdc: NonNegativeNullableMw,
  tripura: NonNegativeNullableMw,
  adani: NonNegativeNullableMw,
  total: NonNegativeNullableMw,
});

export const GenerationReconciliationSchema = z.object({
  domesticSumMw: z.number().finite().nonnegative(),
  importSumMw: z.number().finite().nonnegative(),
  computedTotalMw: z.number().finite().nonnegative(),
  reportedTotalMw: NonNegativeNullableMw,
  discrepancyMw: z.number().finite().nonnegative().nullable(),
  includesImports: z.boolean(),
  warning: z.string().nullable(),
});

export const GridGenerationSnapshotSchema = z.object({
  date: z.string().regex(ISO_DATE_RE, "Expected YYYY-MM-DD date"),
  timeBst: z.string().regex(BST_TIME_RE, "Expected HH:mm:ss BST time"),
  timestamp: z
    .string()
    .regex(DHAKA_ISO_RE, "Expected Asia/Dhaka (+06:00) ISO-8601 timestamp"),
  generationMw: NonNegativeNullableMw,
  gasMw: NonNegativeNullableMw,
  liquidFuelMw: NonNegativeNullableMw,
  coalMw: NonNegativeNullableMw,
  hydroMw: NonNegativeNullableMw,
  solarMw: NonNegativeNullableMw,
  windMw: NonNegativeNullableMw,
  nuclearMw: NonNegativeNullableMw,
  indiaImports: IndiaImportsSchema,
  nepalMw: NonNegativeNullableMw,
  remarks: z.string().min(1).nullable(),
  reconciliation: GenerationReconciliationSchema,
});

export type GridGenerationSnapshot = z.infer<
  typeof GridGenerationSnapshotSchema
>;

export const LoadSheddingSnapshotSchema = z.object({
  date: z.string().regex(ISO_DATE_RE, "Expected YYYY-MM-DD date"),
  timeBst: z.string().regex(BST_TIME_RE, "Expected HH:mm:ss BST time"),
  timestamp: z
    .string()
    .regex(DHAKA_ISO_RE, "Expected Asia/Dhaka (+06:00) ISO-8601 timestamp"),
  demandMw: NonNegativeNullableMw,
  supplyMw: NonNegativeNullableMw,
  loadSheddingMw: NonNegativeNullableMw,
  remarks: z.string().min(1).nullable(),
});

export type LoadSheddingSnapshot = z.infer<typeof LoadSheddingSnapshotSchema>;

export interface PgcbDataQualityWarning {
  code: "reconciliation_mismatch" | "row_validation_skipped";
  source: "generation" | "loadshed";
  rowIndex: number;
  timestamp?: string;
  message: string;
  discrepancyMw?: number;
}

export class PgcbStructureDriftError extends Error {
  readonly source: "generation" | "loadshed";
  readonly expectedColumns: readonly string[];
  readonly missingColumns: readonly string[];
  readonly observedHeaders: readonly string[];

  constructor(params: {
    source: "generation" | "loadshed";
    expectedColumns: readonly string[];
    missingColumns: readonly string[];
    observedHeaders: readonly string[];
  }) {
    super(
      `PGCB ${params.source} HTML structure drift detected: missing columns [${params.missingColumns.join(", ")}]`,
    );
    this.name = "PgcbStructureDriftError";
    this.source = params.source;
    this.expectedColumns = params.expectedColumns;
    this.missingColumns = params.missingColumns;
    this.observedHeaders = params.observedHeaders;
  }
}

export class PgcbFetchError extends Error {
  readonly url: string;
  readonly attempts: number;
  readonly statusCode?: number;

  constructor(
    message: string,
    params: {
      url: string;
      attempts: number;
      statusCode?: number;
      cause?: unknown;
    },
  ) {
    super(message, { cause: params.cause });
    this.name = "PgcbFetchError";
    this.url = params.url;
    this.attempts = params.attempts;
    this.statusCode = params.statusCode;
  }
}
