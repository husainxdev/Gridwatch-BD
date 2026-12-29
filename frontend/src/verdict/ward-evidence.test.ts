import test from "node:test";
import assert from "node:assert/strict";
import { parseWards, parseReadings } from "./ward-evidence.ts";

test("ward picker rejects incomplete, duplicate and unnamed entries", () => {
  const w = { id: "a", name_bn: "ক", name_en: null };
  assert.deepEqual(parseWards({ wards: [w] }), [w]);
  for (const wards of [[], [w, w], [null], [{ ...w, name_bn: " " }], "bad"])
    assert.throws(() => parseWards({ wards }));
});
test("the result order must match the requested wards, including unavailable rows", () => {
  const a = { id: "a", available: false };
  const b = {
    id: "b",
    available: true,
    checked: null,
    on: null,
    off: null,
    lowConfidence: true,
    next: null,
  };
  assert.deepEqual(parseReadings({ evidence: [a, b] }, ["a", "b"]), [a, b]);
  for (const evidence of [
    [a],
    [b, a],
    [a, a],
    [a, { ...b, on: -1 }],
    [a, { ...b, next: { url: "invalid" } }],
  ])
    assert.throws(() => parseReadings({ evidence }, ["a", "b"]));
});
