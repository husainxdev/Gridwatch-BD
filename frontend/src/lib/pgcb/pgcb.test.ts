import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GridGenerationSnapshotSchema,
  LoadSheddingSnapshotSchema,
  PGCB_GENERATION_URL,
  PgcbFetchError,
  PgcbStructureDriftError,
  buildDhakaIsoTimestamp,
  fetchPgcbHtml,
  normalizeBengaliDigits,
  normalizeHeaderText,
  parseGenerationHtml,
  parseLoadSheddingHtml,
  parseNullableNumber,
  parsePgcbDate,
  sanitizePgcbTime,
} from "./index.ts";

test("normalizeBengaliDigits converts Bengali numerals while preserving ASCII", () => {
  assert.equal(normalizeBengaliDigits("১১২৯২"), "11292");
  assert.equal(normalizeBengaliDigits("০১২৩৪৫৬৭৮৯"), "0123456789");
  assert.equal(normalizeBengaliDigits("0"), "0");
  assert.equal(normalizeBengaliDigits("২০:০০:০০ 20:00"), "20:00:00 20:00");
});

test("sanitizePgcbTime deduplicates side-by-side timestamps and preserves half-hour peaks", () => {
  const repeated = sanitizePgcbTime("২০:০০:০০      ২০:০০");
  assert.deepEqual(repeated, { timeBst: "20:00:00", hhmm: "20:00" });
  assert.equal(
    buildDhakaIsoTimestamp("2026-12-30", repeated.timeBst),
    "2026-12-30T20:00:00+06:00",
  );

  const peak1830 = sanitizePgcbTime("১৮:৩০");
  assert.deepEqual(peak1830, { timeBst: "18:30:00", hhmm: "18:30" });

  const peak1930 = sanitizePgcbTime("১৯:৩০:০০   ১৯:৩০");
  assert.deepEqual(peak1930, { timeBst: "19:30:00", hhmm: "19:30" });
});

test("parseNullableNumber maps em-dash and blanks to null and handles mixed ASCII/Bengali", () => {
  assert.equal(parseNullableNumber("—"), null);
  assert.equal(parseNullableNumber("&mdash;"), null);
  assert.equal(parseNullableNumber("–"), null);
  assert.equal(parseNullableNumber(""), null);
  assert.equal(parseNullableNumber("0"), 0);
  assert.equal(parseNullableNumber("১১২৯২"), 11292);
  assert.equal(parseNullableNumber("১,২৩৪.৫"), 1234.5);
});

test("normalizeHeaderText reconciles inconsistent Bengali unit whitespace", () => {
  assert.equal(
    normalizeHeaderText("চাহিদা (মেঃওঃ)"),
    normalizeHeaderText("চাহিদা   (মেঃ ওঃ)"),
  );
  assert.equal(
    normalizeHeaderText("সরবরাহ (মে.ও.)"),
    normalizeHeaderText("সরবরাহ (মেঃ ওঃ)"),
  );
  assert.equal(parsePgcbDate("৩০-১২-২০২৬"), "2026-12-30");
});

test("Adapter A parses multi-row India/Nuclear columns, half-hour peaks, and reconciles imports", () => {
  const html = `
    <html>
      <body>
        <table>
          <thead>
            <tr>
              <th rowspan="2">Date</th>
              <th rowspan="2">Time</th>
              <th rowspan="2">Generation (MW)</th>
              <th rowspan="2">Gas</th>
              <th rowspan="2">Liquid Fuel</th>
              <th rowspan="2">Coal</th>
              <th rowspan="2">Hydro</th>
              <th rowspan="2">Solar</th>
              <th rowspan="2">Wind</th>
              <th rowspan="2">Nuclear</th>
              <th colspan="3">India</th>
              <th rowspan="2">Nepal</th>
              <th rowspan="2">Remarks</th>
            </tr>
            <tr>
              <th>Bheramara HVDC</th>
              <th>Tripura</th>
              <th>Adani</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>৩০-১২-২০২৬</td>
              <td>১৮:৩০:০০      ১৮:৩০</td>
              <td>১৩৬৩০</td>
              <td>৫২০০</td>
              <td>১৮০০</td>
              <td>৪১০০</td>
              <td>১২০</td>
              <td>—</td>
              <td>৩০</td>
              <td>0</td>
              <td>৯০০</td>
              <td>১৩০</td>
              <td>১৩১০</td>
              <td>৪০</td>
              <td>Evening Peak</td>
            </tr>
            <tr>
              <td>৩০-১২-২০২৬</td>
              <td>১৯:৩০</td>
              <td>১৩৮০০</td>
              <td>৫২০০</td>
              <td>১৮০০</td>
              <td>৪১০০</td>
              <td>১২০</td>
              <td>—</td>
              <td>৩০</td>
              <td>—</td>
              <td>৯০০</td>
              <td>১৩০</td>
              <td>১৩১০</td>
              <td>৪০</td>
              <td>Day Peak</td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  `;

  const logged: string[] = [];
  const result = parseGenerationHtml(html, {
    logger: { warn: (msg: string) => logged.push(msg) },
  });

  assert.equal(result.records.length, 2);

  // Row 1: exact arithmetic match (5200+1800+4100+120+0+30+0 = 11250 domestic, 900+130+1310+40 = 2380 imports => 13630)
  const row1 = GridGenerationSnapshotSchema.parse(result.records[0]);
  assert.equal(row1.date, "2026-12-30");
  assert.equal(row1.timeBst, "18:30:00");
  assert.equal(row1.timestamp, "2026-12-30T18:30:00+06:00");
  assert.equal(row1.generationMw, 13630);
  assert.equal(row1.solarMw, null);
  assert.equal(row1.nuclearMw, 0);
  assert.deepEqual(row1.indiaImports, {
    bheramaraHvdc: 900,
    tripura: 130,
    adani: 1310,
    total: 2340,
  });
  assert.equal(row1.nepalMw, 40);
  assert.equal(row1.remarks, "Evening Peak");
  assert.equal(row1.reconciliation.domesticSumMw, 11250);
  assert.equal(row1.reconciliation.importSumMw, 2380);
  assert.equal(row1.reconciliation.computedTotalMw, 13630);
  assert.equal(row1.reconciliation.discrepancyMw, 0);
  assert.equal(row1.reconciliation.includesImports, true);
  assert.equal(row1.reconciliation.warning, null);

  // Row 2: 19:30 half-hour preserved & 170 MW discrepancy (> 5 MW) logged as non-fatal warning
  const row2 = result.records[1];
  assert.equal(row2.timestamp, "2026-12-30T19:30:00+06:00");
  assert.equal(row2.reconciliation.discrepancyMw, 170);
  assert.ok(row2.reconciliation.warning);
  assert.equal(result.warnings.length, 1);
  assert.equal(result.warnings[0].code, "reconciliation_mismatch");
  assert.equal(logged.length, 1);
});

test("Adapter A ignores PGCB commented-out Demand/Loadshed columns without shifting cells", () => {
  const html = `
    <table>
      <thead>
        <tr>
          <th rowspan="2">Date</th>
          <th rowspan="2">Time</th>
          <th rowspan="2">Generation(MW)</th>
          <!--th rowspan="2">Demand(MW)</th>
          <th rowspan="2">Loadshed</th-->
          <th rowspan="2">Gas</th>
          <th rowspan="2">Liquid Fuel</th>
          <th rowspan="2">Coal</th>
          <th rowspan="2">Hydro</th>
          <th rowspan="2">Solar</th>
          <th rowspan="2">Wind</th>
          <th rowspan="2">Nuclear</th>
          <th rowspan="1" colspan="3">India</th>
          <th rowspan="2">Nepal</th>
          <th rowspan="2">Remarks</th>
        </tr>
        <tr>
          <th>Bheramara HVDC</th>
          <th>Tripura</th>
          <th>Adani</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>30-12-2026</td>
          <td>20:00:00</td>
          <td>11714</td>
          <!--td></td-->
          <!--<td>-11714.00</td>
          <td>0</td>-->
          <td>4508</td>
          <td>177</td>
          <td>4421</td>
          <td>46</td>
          <td>0</td>
          <td>0</td>
          <td>270</td>
          <td>895</td>
          <td>118</td>
          <td>1279</td>
          <td>0</td>
          <td></td>
        </tr>
      </tbody>
    </table>
  `;

  const result = parseGenerationHtml(html);
  assert.equal(result.records.length, 1);
  assert.equal(result.warnings.length, 0);
  const row = result.records[0];
  assert.equal(row.generationMw, 11714);
  assert.equal(row.gasMw, 4508);
  assert.equal(row.liquidFuelMw, 177);
  assert.equal(row.coalMw, 4421);
  assert.equal(row.nuclearMw, 270);
  assert.deepEqual(row.indiaImports, {
    bheramaraHvdc: 895,
    tripura: 118,
    adani: 1279,
    total: 2292,
  });
  assert.equal(row.reconciliation.discrepancyMw, 0);
  assert.equal(row.reconciliation.includesImports, true);
});

test("Adapter B parses Bengali demand/supply/loadshed with mixed digits, header whitespace, and em-dash", () => {
  const html = `
    <table>
      <thead>
        <tr>
          <th>তারিখ</th>
          <th>সময়</th>
          <th>চাহিদা (মেঃওঃ) সাব-স্টেশন প্রান্তে</th>
          <th>সরবরাহ (মেঃ ওঃ)</th>
          <th>লোডশেড (মেঃ ওঃ)</th>
          <th>মন্তব্য</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>৩০-১২-২০২৬</td>
          <td>২০:০০:০০      ২০:০০</td>
          <td>১১২৯২</td>
          <td>১১২৯২</td>
          <td>0</td>
          <td>—</td>
        </tr>
        <tr>
          <td>৩০-১২-২০২৬</td>
          <td>১৮:৩০</td>
          <td>১২৫০০</td>
          <td>১২৩৫০</td>
          <td>১৫০</td>
          <td>সন্ধ্যা পিক</td>
        </tr>
      </tbody>
    </table>
  `;

  const result = parseLoadSheddingHtml(html);
  assert.equal(result.records.length, 2);

  const first = LoadSheddingSnapshotSchema.parse(result.records[0]);
  assert.equal(first.date, "2026-12-30");
  assert.equal(first.timeBst, "20:00:00");
  assert.equal(first.timestamp, "2026-12-30T20:00:00+06:00");
  assert.equal(first.demandMw, 11292);
  assert.equal(first.supplyMw, 11292);
  assert.equal(first.loadSheddingMw, 0);
  assert.equal(first.remarks, null);

  const second = result.records[1];
  assert.equal(second.timestamp, "2026-12-30T18:30:00+06:00");
  assert.equal(second.loadSheddingMw, 150);
  assert.equal(second.remarks, "সন্ধ্যা পিক");
});

test("HTML structure drift throws PgcbStructureDriftError instead of returning NaN", () => {
  const driftedHtml = `
    <table>
      <thead>
        <tr><th>Date</th><th>Time</th><th>Renamed Total</th></tr>
      </thead>
      <tbody>
        <tr><td>30-12-2026</td><td>20:00</td><td>11000</td></tr>
      </tbody>
    </table>
  `;

  assert.throws(
    () => parseGenerationHtml(driftedHtml),
    (err: unknown) => {
      assert.ok(err instanceof PgcbStructureDriftError);
      assert.equal(err.source, "generation");
      assert.ok(err.missingColumns.includes("bheramaraHvdc"));
      assert.ok(err.missingColumns.includes("nuclear"));
      assert.deepEqual(err.observedHeaders, ["Date", "Time", "Renamed Total"]);
      return true;
    },
  );

  assert.throws(
    () => parseLoadSheddingHtml(driftedHtml),
    (err: unknown) => {
      assert.ok(err instanceof PgcbStructureDriftError);
      assert.equal(err.source, "loadshed");
      assert.ok(err.missingColumns.includes("loadShedding"));
      return true;
    },
  );
});

test("fetchPgcbHtml uses exponential backoff (max 2 retries) and enforces AbortController timeout", async () => {
  const sleeps: number[] = [];
  let calls = 0;

  const html = await fetchPgcbHtml(PGCB_GENERATION_URL, {
    baseBackoffMs: 100,
    maxRetries: 2,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    fetchImpl: async () => {
      calls += 1;
      if (calls < 3) {
        return new Response("Service Unavailable", { status: 503 });
      }
      return new Response("<table></table>", { status: 200 });
    },
  });

  assert.equal(html, "<table></table>");
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [100, 200]);

  // Timeout via AbortController
  await assert.rejects(
    () =>
      fetchPgcbHtml(PGCB_GENERATION_URL, {
        timeoutMs: 25,
        maxRetries: 0,
        fetchImpl: (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              const err = new Error("The operation was aborted");
              err.name = "AbortError";
              reject(err);
            });
          }),
      }),
    (err: unknown) => {
      assert.ok(err instanceof PgcbFetchError);
      assert.match(err.message, /timed out/i);
      return true;
    },
  );

  // Refuses non-official host
  await assert.rejects(
    () => fetchPgcbHtml("https://example.com/fake"),
    PgcbFetchError,
  );
});
