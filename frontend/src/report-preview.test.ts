import test from "node:test";
import assert from "node:assert/strict";
import { preview, correction } from "./report-preview.ts";
test("draft binds local time, area and choice", () =>
  assert.deepEqual(preview("a", "power_off", 0), {
    area: "a",
    kind: "power_off",
    time: "1970-01-01T00:00:00.000Z",
  }));
test("correction proposes an opposite report only", () => {
  assert.equal(correction("power_off"), "power_back");
  assert.equal(correction("power_back"), "power_off");
  assert.equal(correction("unknown"), null);
});
