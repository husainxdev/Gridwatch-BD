import test from "node:test";
import assert from "node:assert/strict";
import { parseVillagePage } from "./village-page.ts";
const row = { id: "test", name_en: "Example", name_bn: null, upazila: null };
const page = { items: [row], page: 1, pageSize: 8, total: 1, catalogTotal: 10 };
test("valid villages, genuine no-match and partial last pages", () => {
  assert.deepEqual(parseVillagePage(page, 1), page);
  assert.deepEqual(
    parseVillagePage({ ...page, items: [], total: 0 }, 1).items,
    [],
  );
  assert.equal(
    parseVillagePage({ ...page, page: 2, total: 9 }, 2).items.length,
    1,
  );
});
test("reject incomplete, stale or contradictory page metadata", () => {
  for (const value of [
    null,
    {},
    { error: "bad page" },
    { ...page, items: [] },
    { ...page, total: 11 },
    { ...page, pageSize: 0 },
    { ...page, page: 2 },
    { ...page, total: 1.5 },
  ])
    assert.throws(() => parseVillagePage(value, 1));
});
test("reject unreadable, unnamed or duplicate rows", () => {
  for (const items of [
    [null],
    [{ ...row, name_en: null }],
    [{ ...row, id: "" }],
    [{ ...row, upazila: 12 }],
    [row, row],
  ])
    assert.throws(() =>
      parseVillagePage({ ...page, items, total: items.length }, 1),
    );
});
