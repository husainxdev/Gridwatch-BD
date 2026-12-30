const BENGALI_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

const BENGALI_DIGIT_RE = /[০-৯]/g;
const HTML_ENTITY_MAP: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&mdash;": "—",
  "&#8212;": "—",
  "&#x2014;": "—",
  "&ndash;": "–",
  "&#8211;": "–",
  "&#x2013;": "–",
};

/**
 * Deterministically converts all Bengali Unicode numerals (০-৯) to ASCII (0-9)
 * while preserving existing ASCII digits, signs, and punctuation.
 */
export function normalizeBengaliDigits(input: string): string {
  return input.replace(
    BENGALI_DIGIT_RE,
    (digit) => BENGALI_DIGITS[digit] ?? digit,
  );
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(
      /&(?:nbsp|amp|lt|gt|quot|apos|mdash|ndash|#39|#8212|#x2014|#8211|#x2013);/gi,
      (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] ?? entity,
    )
    .replace(/&#(\d+);/g, (_, code: string) => {
      const parsed = Number.parseInt(code, 10);
      return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const parsed = Number.parseInt(hex, 16);
      return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : "";
    });
}

export function stripHtmlTags(input: string): string {
  return decodeHtmlEntities(input.replace(/<[^>]*>/g, " "))
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes inconsistent PGCB header spacing & punctuation, including
 * Bengali unit variants such as `(মেঃওঃ)` vs `(মেঃ ওঃ)` vs `(মে.ও.)`.
 */
export function normalizeHeaderText(raw: string): string {
  const cleaned = normalizeBengaliDigits(stripHtmlTags(raw))
    .toLowerCase()
    .replace(/\(\s*মে[ঃ:.]?\s*ও[ঃ:.]?\s*\)/g, "(মেঃওঃ)")
    .replace(/\(\s*mw\s*\)/g, "(mw)")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned;
}

const NULL_PLACEHOLDERS = new Set([
  "",
  "—",
  "–",
  "-",
  "--",
  "n/a",
  "na",
  "nil",
  "null",
  "none",
]);

/**
 * Parses a numeric PGCB cell into a finite number or null.
 * Handles Bengali digits, mixed ASCII cells (e.g. `0`), thousand commas,
 * and em-dash / empty placeholders cleanly without ever returning NaN.
 */
export function parseNullableNumber(
  raw: string | null | undefined,
): number | null {
  if (raw == null) return null;
  const normalized = normalizeBengaliDigits(stripHtmlTags(raw)).trim();
  if (NULL_PLACEHOLDERS.has(normalized.toLowerCase())) {
    return null;
  }
  const compact = normalized.replace(/,/g, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(compact)) {
    return null;
  }
  const parsed = Number(compact);
  return Number.isFinite(parsed) ? parsed : null;
}

function isValidCalendarDate(
  year: number,
  month: number,
  day: number,
): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Parses PGCB dates in DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD (Bengali or ASCII)
 * into canonical YYYY-MM-DD.
 */
export function parsePgcbDate(raw: string): string | null {
  const normalized = normalizeBengaliDigits(stripHtmlTags(raw));
  const dmy = normalized.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
  if (dmy) {
    const day = Number.parseInt(dmy[1], 10);
    const month = Number.parseInt(dmy[2], 10);
    const year = Number.parseInt(dmy[3], 10);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const ymd = normalized.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (ymd) {
    const year = Number.parseInt(ymd[1], 10);
    const month = Number.parseInt(ymd[2], 10);
    const day = Number.parseInt(ymd[3], 10);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

/**
 * Sanitizes redundant side-by-side PGCB timestamps (e.g. `২০:০০:০০      ২০:০০`)
 * into a single canonical HH:mm:ss string in BST, preserving exact half-hour
 * evening peak intervals (18:30, 19:30) without snapping or dropping rows.
 */
export function sanitizePgcbTime(
  raw: string,
): { timeBst: string; hhmm: string } | null {
  const normalized = normalizeBengaliDigits(stripHtmlTags(raw));
  const matches = Array.from(
    normalized.matchAll(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap]m))?\b/gi),
  );
  if (matches.length === 0) return null;

  // Prefer the most specific (HH:mm:ss) token if duplicated side by side.
  const chosen = matches.find((m) => m[3] !== undefined) ?? matches[0];
  let hours = Number.parseInt(chosen[1], 10);
  const minutes = Number.parseInt(chosen[2], 10);
  const seconds = chosen[3] !== undefined ? Number.parseInt(chosen[3], 10) : 0;
  const meridiem = chosen[4]?.toLowerCase();

  if (meridiem === "pm" && hours >= 1 && hours <= 11) {
    hours += 12;
  } else if (meridiem === "am" && hours === 12) {
    hours = 0;
  }

  // Some PGCB tables represent midnight as 24:00:00; normalize to 00:00:00?
  // Reject out-of-range hours/minutes/seconds instead of silently corrupting.
  if (
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return {
    timeBst: `${hh}:${mm}:${ss}`,
    hhmm: `${hh}:${mm}`,
  };
}

/**
 * Anchors a civil date (YYYY-MM-DD) and BST time (HH:mm:ss) to Asia/Dhaka (+06:00).
 */
export function buildDhakaIsoTimestamp(
  dateIso: string,
  timeBst: string,
): string {
  return `${dateIso}T${timeBst}+06:00`;
}

export interface ParsedTableCell {
  text: string;
  isHeader: boolean;
  colspan: number;
  rowspan: number;
}

export interface ParsedHtmlTable {
  headerRows: string[][];
  bodyRows: string[][];
  flattenedHeaders: string[];
}

function parseSpanAttr(attrs: string, name: "colspan" | "rowspan"): number {
  const match = attrs.match(
    new RegExp(`\\b${name}\\s*=\\s*(?:"(\\d+)"|'(\\d+)'|(\\d+))`, "i"),
  );
  const raw = match?.[1] ?? match?.[2] ?? match?.[3];
  const parsed = raw ? Number.parseInt(raw, 10) : 1;
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 50 ? parsed : 1;
}

/**
 * Expands HTML table rows with rowspan/colspan into a rectangular grid of text cells.
 */
function expandRowGrid(rawRows: ParsedTableCell[][]): string[][] {
  const grid: string[][] = [];
  const activeSpans: Array<{ text: string; remaining: number } | undefined> =
    [];

  for (const row of rawRows) {
    const out: string[] = [];
    let col = 0;

    const fillPending = () => {
      while (activeSpans[col] && activeSpans[col]!.remaining > 0) {
        out[col] = activeSpans[col]!.text;
        activeSpans[col]!.remaining -= 1;
        if (activeSpans[col]!.remaining === 0) {
          activeSpans[col] = undefined;
        }
        col += 1;
      }
    };

    fillPending();
    for (const cell of row) {
      fillPending();
      for (let c = 0; c < cell.colspan; c += 1) {
        out[col + c] = cell.text;
        if (cell.rowspan > 1) {
          activeSpans[col + c] = {
            text: cell.text,
            remaining: cell.rowspan - 1,
          };
        }
      }
      col += cell.colspan;
    }
    fillPending();
    grid.push(out);
  }
  return grid;
}

/**
 * Extracts all `<table>` elements from raw HTML, resolving multi-row grouped headers
 * (`rowspan`/`colspan`, e.g., `India` spanning `Bheramara HVDC | Tripura | Adani`).
 */
export function parseHtmlTables(html: string): ParsedHtmlTable[] {
  const tables: ParsedHtmlTable[] = [];
  const withoutScripts = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

  const tableMatches = withoutScripts.matchAll(
    /<table\b[^>]*>([\s\S]*?)<\/table>/gi,
  );
  for (const tableMatch of tableMatches) {
    const tableHtml = tableMatch[1];
    const parsedHeaderRows: ParsedTableCell[][] = [];
    const parsedBodyRows: ParsedTableCell[][] = [];

    const rowMatches = tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi);
    let seenDataRow = false;

    for (const rowMatch of rowMatches) {
      const rowHtml = rowMatch[1];
      const cells: ParsedTableCell[] = [];
      const cellMatches = rowHtml.matchAll(
        /<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/gi,
      );
      for (const cellMatch of cellMatches) {
        const tag = cellMatch[1].toLowerCase();
        const attrs = cellMatch[2] ?? "";
        const text = stripHtmlTags(cellMatch[3] ?? "");
        cells.push({
          text,
          isHeader: tag === "th",
          colspan: parseSpanAttr(attrs, "colspan"),
          rowspan: parseSpanAttr(attrs, "rowspan"),
        });
      }
      if (cells.length === 0) continue;

      const allHeaders = cells.every((c) => c.isHeader);
      if (!seenDataRow && allHeaders) {
        parsedHeaderRows.push(cells);
      } else {
        seenDataRow = true;
        parsedBodyRows.push(cells);
      }
    }

    if (parsedHeaderRows.length === 0 && parsedBodyRows.length > 0) {
      // Fallback when PGCB uses <td> inside the first header row instead of <th>.
      const firstRowText = parsedBodyRows[0].map((c) => c.text).join(" ");
      if (!parsePgcbDate(firstRowText)) {
        parsedHeaderRows.push(parsedBodyRows.shift()!);
      }
    }

    const headerGrid = expandRowGrid(parsedHeaderRows);
    const bodyGrid = expandRowGrid(parsedBodyRows);

    const colCount = Math.max(
      0,
      ...headerGrid.map((r) => r.length),
      ...bodyGrid.map((r) => r.length),
    );
    const flattenedHeaders: string[] = [];
    for (let c = 0; c < colCount; c += 1) {
      const parts: string[] = [];
      for (const hRow of headerGrid) {
        const value = (hRow[c] ?? "").trim();
        if (value && parts[parts.length - 1] !== value) {
          parts.push(value);
        }
      }
      flattenedHeaders.push(parts.join(" ").trim());
    }

    tables.push({
      headerRows: headerGrid,
      bodyRows: bodyGrid,
      flattenedHeaders,
    });
  }

  return tables;
}
