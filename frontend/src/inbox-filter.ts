export type ReadFilter = "all" | "read" | "unread";
export function filterInbox<T extends { read_at: string | null }>(
  items: T[],
  filter: ReadFilter,
) {
  return items.filter(
    (item) =>
      filter === "all" ||
      (filter === "read" ? item.read_at !== null : item.read_at === null),
  );
}
