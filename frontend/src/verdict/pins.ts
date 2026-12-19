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
