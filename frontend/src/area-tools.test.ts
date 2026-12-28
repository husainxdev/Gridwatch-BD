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
import { samples, newerBuild } from "./area-tools.ts";
test("sample history ignores missing, future, invalid, duplicate and expired observations", () => {
  const now = Date.parse("2026-01-31T10:00Z"),
    a = { at: "2026-01-31T09:59Z", state: "off" },
    b = { at: "2026-01-10T10:00Z", state: "on" };
  const raw = [
    a,
    b,
    null,
    a,
    { ...a, state: "unknown" },
    { ...a, at: "invalid" },
    { ...a, at: "2026-02-01T01:00Z" },
    { ...b, at: "2025-12-12T00:00Z" },
  ];
  assert.deepEqual(samples(raw, now, 7), [a]);
  assert.deepEqual(samples(raw, now, 30), [a, b]);
  assert.deepEqual(samples(null, now, 30), []);
});
test("release check needs two distinct commit identifiers", () => {
  const current = "a".repeat(40);
  assert.ok(newerBuild(current, "f".repeat(40)));
  for (const other of [current, null, "unversioned", "abc"])
    assert.ok(!newerBuild(current, other));
  assert.ok(!newerBuild("unversioned", current));
});
