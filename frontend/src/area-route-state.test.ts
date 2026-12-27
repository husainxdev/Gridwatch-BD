import test from "node:test";
import assert from "node:assert/strict";
import { areaRoute } from "./area-route-state.ts";
test("guest never becomes an id", () =>
  assert.equal(
    areaRoute("/services?section=reports", "bad", "A B"),
    "/services?section=reports&neighborhood=A+B",
  ));
test("verified id wins", () => {
  const id = "01234567-1234-1234-1234-123456789abc";
  assert.equal(areaRoute("/notices", id, "A"), "/notices?location_id=" + id);
});
