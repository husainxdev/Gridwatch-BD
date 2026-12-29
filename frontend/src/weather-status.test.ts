import test from "node:test";
import assert from "node:assert/strict";
import {
  weatherStatus,
  hour,
  forecastWindow,
  validForecast,
} from "./weather-status.ts";
test("missing, failed refresh and age cutoff", () => {
  assert.equal(weatherStatus(0, true, 5), "unavailable");
  assert.equal(weatherStatus(1, true, 5), "stale");
  assert.equal(weatherStatus(1, false, 1800001), "current");
  assert.equal(weatherStatus(1, false, 1800002), "stale");
});
const rows = Array.from({ length: 26 }, (_, i) => ({
  time: i * hour,
  rain: i,
  storm: false,
}));
test("the current interval ends next hour, including at midnight", () => {
  assert.deepEqual(forecastWindow(rows, 0, 24), rows.slice(1, 25));
  assert.deepEqual(forecastWindow(rows, hour - 1, 2), rows.slice(1, 3));
  assert.deepEqual(forecastWindow(rows, hour, 2), rows.slice(2, 4));
});
test("invalid and expired forecasts cannot replace usable data", () => {
  const row = rows[1];
  assert.ok(validForecast([{ ...row, rain: null, storm: null }], 0));
  for (const data of [
    null,
    [],
    [null],
    [row, row],
    [row, rows[0]],
    [{ ...row, rain: 101 }],
    [{ ...row, time: NaN }],
    [{ ...row, storm: "no" }],
    [rows[0]],
  ])
    assert.equal(validForecast(data, 0), false);
});
