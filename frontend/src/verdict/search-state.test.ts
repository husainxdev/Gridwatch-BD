import test from "node:test";
import assert from "node:assert/strict";
import { searchState, hierarchy, aliasKey } from "./search-state.ts";
test("both requests must settle", () => {
  for (const a of [false, true])
    assert.equal(searchState(a, !a, false, 0), "loading");
});
test("partial failures and empty results", () => {
  assert.equal(searchState(true, true, true, 1), "error");
  assert.equal(searchState(true, true, false, 0), "no_match");
  assert.equal(searchState(true, true, false, 1), "ready");
});
test("search aliases", () => {
  for (const [a, b] of [
    ["Shah Bazaar", "Sah Bajar"],
    ["gh rh kh ph", "grkf"],
    ["শহর", "সহর"],
  ])
    assert.equal(aliasKey(a), aliasKey(b));
});
test("ordered parents", () =>
  assert.equal(
    hierarchy(
      [
        { name_en: "Division", name_bn: "ক" },
        { name_en: null, name_bn: "খ" },
      ],
      true,
    ),
    "Division › খ",
  ));

import { recentLabels } from "./search-state.ts";
test("recent selected labels are bounded, unique and safe on malformed storage", () => {
  assert.deepEqual(recentLabels("broken", "সিলেট"), ["সিলেট"]);
  assert.deepEqual(recentLabels('[null,5,"a","b","c","d","e","f"]', "c"), [
    "c",
    "a",
    "b",
    "d",
    "e",
  ]);
});
