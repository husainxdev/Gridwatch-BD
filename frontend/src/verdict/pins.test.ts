import { test } from "node:test";
import assert from "node:assert/strict";
import { movePin, pinnedAreas, savePins } from "./pins.ts";
test("local pin reordering is bounded and immutable", () => {
  const ids = ["a", "b", "a"];
  assert.deepEqual(movePin(ids, "b", -1), ["b", "a"]);
  assert.deepEqual(movePin(ids, "b", 1), ["a", "b"]);
  assert.deepEqual(ids, ["a", "b", "a"]);
});
test("pins deduplicate, segregate identities and fail safely", () => {
  const db = new Map<string, string>(),
    id = "12345678-1234-4123-8123-123456789abc";
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => db.get(k),
      setItem: (k: string, v: string) => db.set(k, v),
    },
  });
  assert.ok(savePins([id, id], false));
  assert.deepEqual(pinnedAreas(), [id]);
  assert.deepEqual(pinnedAreas("another"), []);
  Object.defineProperty(globalThis, "localStorage", {
    get() {
      throw Error();
    },
  });
  assert.equal(savePins([], true), false);
  assert.deepEqual(pinnedAreas(), []);
});
