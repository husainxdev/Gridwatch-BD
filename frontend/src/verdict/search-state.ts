export function searchState(
  areasReady: boolean,
  villagesReady: boolean,
  error: boolean,
  count: number,
) {
  return !areasReady || !villagesReady
    ? "loading"
    : error
      ? "error"
      : count
        ? "ready"
        : "no_match";
}
export function aliasKey(value?: string | null) {
  return (value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "")
    .replace(/bazaar/g, "bazar")
    .replace(/ph/g, "f")
    .replace(/([sgrk])h/g, "$1")
    .replace(/z/g, "j")
    .replace(/[শষ]/g, "স")
    .replace(/ঘ/g, "গ")
    .replace(/খ/g, "ক");
}
export function hierarchy(
  nodes: { name_en: string | null; name_bn: string }[],
  en: boolean,
) {
  return nodes
    .map((n) => (en ? n.name_en || n.name_bn : n.name_bn || n.name_en))
    .filter(Boolean)
    .join(" › ");
}

export function recentLabels(raw: string | null, selected?: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "[]");
  } catch {
    parsed = [];
  }
  const labels = Array.isArray(parsed) ? parsed : [];
  return [
    ...new Set(
      [selected, ...labels].filter(
        (x): x is string =>
          typeof x === "string" && x.trim().length > 0 && x.length <= 150,
      ),
    ),
  ].slice(0, 5);
}
