import test from "node:test";
import assert from "node:assert/strict";
import { filterInbox } from "./inbox-filter.ts";
test("page filters never change read state or reorder the inbox", () => {
  const original = [
    { read_at: null },
    { read_at: "2026-01-01T00:00:00Z" },
    { read_at: null },
  ];
  assert.deepEqual(filterInbox(original, "unread"), [original[0], original[2]]);
  assert.deepEqual(filterInbox(original, "read"), [original[1]]);
  assert.deepEqual(filterInbox(original, "all"), original);
  assert.deepEqual(filterInbox([], "read"), []);
});
