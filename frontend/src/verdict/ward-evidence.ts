export type Ward = { id: string; name_bn: string; name_en: string | null };
export type Reading = {
  id: string;
  available: boolean;
  checked?: number | null;
  on?: number | null;
  off?: number | null;
  lowConfidence?: boolean;
  next?: { start: string; end: string; title: string; url: string } | null;
};

function text(v: unknown) {
  return typeof v === "string" && !!v.trim();
}
export function parseWards(value: unknown): Ward[] {
  const wards = (value as { wards?: Ward[] } | null)?.wards;
  if (
    !Array.isArray(wards) ||
    !wards.length ||
    !wards.every(
      (w) =>
        w &&
        text(w.id) &&
        text(w.name_bn) &&
        (w.name_en == null || typeof w.name_en === "string"),
    ) ||
    new Set(wards.map((w) => w.id)).size !== wards.length
  )
    throw new Error("Invalid wards");
  return wards;
}

function validReading(row: Reading, id: string) {
  if (!row || row.id !== id || typeof row.available !== "boolean") return false;
  if (!row.available) return true;
  const { checked, on, off, next } = row;
  const counts =
    (checked === null && on === null && off === null) ||
    (Number.isFinite(checked) &&
      typeof on === "number" &&
      Number.isSafeInteger(on) &&
      on >= 0 &&
      typeof off === "number" &&
      Number.isSafeInteger(off) &&
      off >= 0);
  return (
    counts &&
    typeof row.lowConfidence === "boolean" &&
    (next === null ||
      (!!next &&
        text(next.title) &&
        typeof next.url === "string" &&
        /^https?:\/\//i.test(next.url) &&
        Date.parse(next.start) < Date.parse(next.end)))
  );
}

export function parseReadings(value: unknown, ids: string[]): Reading[] {
  const rows = (value as { evidence?: Reading[] } | null)?.evidence;
  if (
    !Array.isArray(rows) ||
    rows.length !== ids.length ||
    !rows.every((row, i) => validReading(row, ids[i]))
  )
    throw new Error("Invalid comparison");
  return rows;
}
