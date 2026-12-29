import { test } from "node:test";
import assert from "node:assert/strict";
import { transition, monthDays, moveCalendarDay } from "./area-tools.ts";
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

test("calendar crosses leap days and clamps month and year limits", () => {
  assert.equal(moveCalendarDay("2028-02-29", "ArrowRight", 7), "2028-03-01");
  assert.equal(moveCalendarDay("2028-03-31", "PageUp", 7), "2028-02-29");
  assert.equal(moveCalendarDay("2027-01-31", "PageDown", 7), "2027-02-28");
  assert.equal(moveCalendarDay("2000-01-01", "ArrowLeft", 7), "2000-01-01");
  assert.equal(moveCalendarDay("2100-12-31", "ArrowRight", 7), "2100-12-31");
  assert.equal(moveCalendarDay("2027-01-01", "Tab", 7), null);
});
test("row navigation follows compact and full calendar layouts", () => {
  assert.equal(moveCalendarDay("2028-02-01", "Home", 7), "2028-02-01");
  assert.equal(moveCalendarDay("2028-02-01", "End", 7), "2028-02-05");
  assert.equal(moveCalendarDay("2028-02-29", "End", 4), "2028-02-29");
  assert.equal(moveCalendarDay("2028-02-08", "Home", 4), "2028-02-05");
  assert.equal(moveCalendarDay("2028-02-28", "ArrowDown", 4), "2028-03-03");
  assert.equal(moveCalendarDay("2028-03-03", "ArrowUp", 4), "2028-02-28");
});
