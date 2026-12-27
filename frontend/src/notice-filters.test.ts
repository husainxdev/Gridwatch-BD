import test from "node:test";
import assert from "node:assert/strict";
import { dhakaDays, noticeQuery } from "./notice-filters.ts";
test("Dhaka midnight and year rollover", () => {
  assert.deepEqual(dhakaDays(Date.parse("2026-12-31T17:59Z")), [
    "2026-12-31",
    "2027-01-01",
  ]);
  assert.equal(dhakaDays(Date.parse("2026-12-31T18:00Z"))[0], "2027-01-01");
});
test("issuer escaped, reset retains area", () => {
  assert.equal(
    new URLSearchParams(
      noticeQuery("a", "2026-01-01", "A & B", "x", "announced"),
    ).get("office"),
    "A & B",
  );
  assert.equal(noticeQuery("a", "", "", "", ""), "location_id=a");
});
