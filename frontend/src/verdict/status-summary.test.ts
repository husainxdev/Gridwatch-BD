import test from "node:test";
import assert from "node:assert/strict";
import {
  shareText,
  pulseVerdict,
  provenance,
  observation,
  deriveAreaVerdict as verdict,
  tier,
  planned,
  summarizeSchedule,
  bst,
} from "./status-summary.ts";
test("separate sources and sample", () => {
  assert.equal(provenance(false, true, true, true).length, 2);
  assert.match(provenance(true, true, true, true)[0], /Sample/);
  assert.match(provenance(false, false, false, true)[0], /No verified/);
});
const now = Date.parse("2026-01-01T18:00Z"),
  c = { latest_observed_at: new Date(now).toISOString() };
test("Dhaka clock and expiry", () => {
  assert.match(bst(c.latest_observed_at), /00:00 BST/);
  assert.equal(observation(c, now, true), "current");
  assert.equal(observation(c, now + 1800000, true), "stale");
  assert.equal(observation(c, now, false), "stale");
  assert.equal(
    observation(
      { ...c, next_report_expiry_at: c.latest_observed_at },
      now,
      true,
    ),
    "stale",
  );
  assert.equal(observation(undefined, now, true), "unverified");
});
const r = { on: 3, off: 2, current: true, unique: 5, lowConfidence: false };
test("reject weak signals", () => {
  for (const change of [
    { unique: 2 },
    { on: 0 },
    { on: 2 },
    { current: false },
    { lowConfidence: true },
    { on: 5, off: 4 },
  ])
    assert.equal(verdict({ ...r, ...change }), "unknown");
  assert.equal(verdict(r), "on");
  assert.equal(verdict({ ...r, off: 6 }), "off");
});
test("tiers", () =>
  assert.deepEqual(
    [tier(2, 1), tier(3, 0.6), tier(5, 0.6), tier(10, 0.75)],
    ["unknown", "low", "medium", "high"],
  ));
test("schedule fallback is independent", () => {
  assert.equal(
    planned(null, {
      notice: { title: "planned", source_url: "" },
      starts_at: "",
      ends_at: "",
      coverage_label: "",
    })?.title,
    "planned",
  );
  assert.equal(verdict(), "unknown");
});

test("share separates stale and unknown time", () => {
  assert.match(
    shareText("Area", "on", false, true, "", "", true),
    /Area · Stale · time unconfirmed/,
  );
  assert.match(
    shareText("Area", "off", false, false, "10 BST", "", true),
    /Unofficial.*Observed 10 BST/,
  );
});
test("missing and future observations never qualify", () => {
  for (const latest_observed_at of [
    null,
    "bad",
    new Date(now + 1000).toISOString(),
  ])
    assert.equal(observation({ latest_observed_at }, now, true), "unverified");
});
test("custom windows override default", () =>
  assert.equal(
    observation({ ...c, window_minutes: 5 }, now + 300001, true),
    "stale",
  ));
test("confidence needs distinct people and sufficient agreement", () => {
  assert.equal(verdict({ ...r, on: 60, off: 40, unique: 2 }), "unknown");
  assert.equal(verdict({ ...r, on: 59, off: 41, unique: 100 }), "unknown");
  assert.equal(verdict({ ...r, on: 2, off: 1, unique: 3 }), "on");
  assert.equal(verdict({ ...r, on: 4, off: -1 }), "unknown");
});
test("Bangla official notice cannot assert power", () =>
  assert.match(provenance(false, false, true, false)[0], /অনিশ্চিত/));
test("sample share cannot claim an outage", () =>
  assert.match(
    shareText("Area", "off", true, false, "", "", true),
    /Sample · not live/,
  ));
test("last check is distinct from observation", () =>
  assert.match(
    shareText("Area", "unknown", false, false, "", "12 BST", true),
    /unverified · Last checked 12 BST/,
  ));

test("the report skyline and current hour require the same signal as the home page", () => {
  const summary = {
    ...c,
    window_minutes: 30,
    with_power: 5,
    without_power: 4,
    unique_reporters: 9,
    low_confidence: false,
  };
  assert.equal(pulseVerdict(summary, true, now), "unknown");
  const strong = { ...summary, with_power: 6, unique_reporters: 10 };
  assert.equal(pulseVerdict(strong, true, now), "on");
  assert.equal(
    pulseVerdict({ ...strong, with_power: 4, without_power: 6 }, true, now),
    "off",
  );
  for (const change of [
    { unique_reporters: 2 },
    { low_confidence: true },
    { latest_observed_at: null },
    { next_report_expiry_at: new Date(now).toISOString() },
  ])
    assert.equal(pulseVerdict({ ...strong, ...change }, true, now), "unknown");
  assert.equal(pulseVerdict(strong, false, now), "unknown");
  assert.equal(pulseVerdict(strong, true, now + 1800000), "unknown");
});

const upcoming = {
  title: "Test maintenance",
  starts_at: "2026-01-02T01:00:00Z",
  ends_at: "2026-01-02T02:00:00Z",
  source_url: "https://example.org/test",
  coverage_label: "Test area",
};
const schedule = {
  available: true,
  next_notice: upcoming,
  notice_source_status: {
    state: "verified_notice",
    checked_at: c.latest_observed_at,
  },
};
test("upcoming requires verification, availability and a valid future window", () => {
  const result = summarizeSchedule(schedule, now, false);
  assert.equal(result.state, "upcoming");
  assert.equal(result.checkedAt, c.latest_observed_at);
  for (const changes of [
    { available: false },
    { notice_source_status: { state: "stale", checked_at: null } },
    { next_notice: { ...upcoming, ends_at: upcoming.starts_at } },
    { next_notice: { ...upcoming, starts_at: "invalid" } },
  ])
    assert.equal(
      summarizeSchedule({ ...schedule, ...changes }, now, false).state,
      "unconfirmed",
    );
  assert.equal(
    summarizeSchedule(schedule, Date.parse(upcoming.starts_at), false).state,
    "unconfirmed",
  );
});
test("unavailable data and fallback records never become upcoming or confirmed empty", () => {
  const cached = summarizeSchedule(schedule, now, true);
  assert.equal(cached.state, "unconfirmed");
  assert.equal(cached.notice?.title, upcoming.title);
  const empty = { ...schedule, next_notice: null };
  assert.equal(summarizeSchedule(empty, now, false).state, "empty");
  assert.equal(summarizeSchedule(empty, now, true).state, "unconfirmed");
  assert.equal(summarizeSchedule(null, now, false).state, "unconfirmed");
  const record = summarizeSchedule(
    {
      ...empty,
      schedules: {
        items: [{ ...upcoming, notice: upcoming, status_label: "Cancelled" }],
      },
    },
    now,
    false,
  );
  assert.equal(record.state, "unconfirmed");
  assert.equal(record.notice?.title, upcoming.title);
});
