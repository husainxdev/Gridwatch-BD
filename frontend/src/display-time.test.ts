import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarLabels, dhakaTime } from "./display-time.ts";
test("civil dates stay in UTC and Sunday starts the localized week", () => {
  for (const en of [false, true]) {
    const locale = en ? "en-GB" : "bn-BD";
    const labels = calendarLabels(en);
    assert.equal(labels.weekdays.length, 7);
    assert.equal(
      labels.weekdays[0],
      new Date("2024-01-07").toLocaleDateString(locale, {
        weekday: "short",
        timeZone: "UTC",
      }),
    );
    const leap = new Date("2028-02-29T23:00:00Z");
    assert.equal(
      labels.full(leap),
      leap.toLocaleDateString(locale, { timeZone: "UTC", dateStyle: "full" }),
    );
    assert.equal(
      labels.month(leap),
      leap.toLocaleDateString(locale, {
        timeZone: "UTC",
        year: "numeric",
        month: "long",
      }),
    );
    assert.equal(labels.number(29), en ? "29" : "২৯");
  }
});
test("numeric and ISO Dhaka times keep their language across midnight", () => {
  const t = "2026-12-31T18:05:00Z";
  assert.equal(dhakaTime(t, true), "00:05");
  assert.equal(dhakaTime(Date.parse(t), false), "০০:০৫");
  assert.equal(dhakaTime(Date.parse(t), true), "00:05");
  assert.equal(dhakaTime("invalid", true), "—");
});
