import { test } from "node:test";
import assert from "node:assert/strict";
import { transition, monthDays } from "./area-tools.ts";
test("calendar uses civil dates including leap and year boundaries", () => {
  assert.equal(monthDays("2028-02").length, 29);
  assert.equal(monthDays("2027-02").length, 28);
  assert.equal(monthDays("2027-12").at(-1), "2027-12-31");
  assert.deepEqual(monthDays("invalid"), []);
});
test("unknown, invalid and replayed observations cannot trigger restoration", () => {
  const first = transition(undefined, "off", "2026-01-01T10:00:00Z");
  assert.ok(first);
  for (const at of [first.at, null, "bad", "2026-01-01T09:00:00Z"])
    assert.equal(transition(first, "on", at), undefined);
  assert.equal(transition(first, "unknown", "2026-01-01T10:01:00Z"), undefined);
  assert.equal(transition(first, "on", "2026-01-01T10:01:00Z")?.state, "on");
});
