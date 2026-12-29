export type Village = {
  id: string;
  name_bn: string | null;
  name_en: string | null;
  upazila: string | null;
};

export type VillagePage = {
  items: Village[];
  total: number;
  page: number;
  pageSize: number;
  catalogTotal: number;
};

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function text(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function isVillage(row: unknown): row is Village {
  if (!row || typeof row !== "object") return false;
  const { id, name_bn, name_en, upazila } = row as Partial<Village>;
  return (
    text(id) &&
    (name_bn === null || text(name_bn)) &&
    (name_en === null || text(name_en)) &&
    (text(name_en) || text(name_bn)) &&
    (upazila === null || typeof upazila === "string")
  );
}

// A malformed response must never be presented as a successful empty search.
export function parseVillagePage(raw: unknown, page: number): VillagePage {
  const data = (raw ?? {}) as Partial<VillagePage>;
  const { items, total, pageSize, catalogTotal } = data;
  if (
    !count(page) ||
    !page ||
    data.page !== page ||
    !count(pageSize) ||
    !pageSize ||
    !count(total) ||
    !count(catalogTotal) ||
    total > catalogTotal ||
    !Array.isArray(items) ||
    !items.every(isVillage) ||
    items.length !==
      Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize)) ||
    new Set(items.map((row) => row.id)).size !== items.length
  )
    throw new Error("Invalid village directory response");
  return { items, total, page, pageSize, catalogTotal };
}
