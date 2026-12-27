import test from "node:test";
import assert from "node:assert/strict";
import { weatherStatus } from "./weather-status.ts";
test("missing, failed refresh and age cutoff", () => {
  assert.equal(weatherStatus(0, true, 5), "unavailable");
  assert.equal(weatherStatus(1, true, 5), "stale");
  assert.equal(weatherStatus(1, false, 1800001), "current");
  assert.equal(weatherStatus(1, false, 1800002), "stale");
});
