const key = "gw_v2_pinned";
export const pinKey = (account?: string) =>
  account ? key + ":" + account : key;
export const placePinKey = (account?: string) =>
  account ? "gridwatch-place-pins:" + account : "gridwatch-place-pins";
export function pinnedAreas(account?: string): string[] {
  try {
    const ids: unknown = JSON.parse(
      localStorage.getItem(pinKey(account)) ?? "[]",
    );
    return Array.isArray(ids)
      ? [
          ...new Set(
            ids.filter(
              (id): id is string =>
                typeof id === "string" &&
                /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id),
            ),
          ),
        ]
      : [];
  } catch {
    return [];
  }
}

export function movePin(ids: string[], id: string, direction: -1 | 1) {
  const next = [...new Set(ids)];
  const at = next.indexOf(id),
    to = at + direction;
  if (at >= 0 && to >= 0 && to < next.length)
    [next[at], next[to]] = [next[to], next[at]];
  return next;
}
export function savePins(ids: string[], places: boolean, account?: string) {
  try {
    localStorage.setItem(
      places ? placePinKey(account) : pinKey(account),
      JSON.stringify([...new Set(ids)]),
    );
    return true;
  } catch {
    return false;
  }
}
