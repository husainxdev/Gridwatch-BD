const key = "gw_v2_pinned";
export function pinnedAreas(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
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
export const pinKey = key;
