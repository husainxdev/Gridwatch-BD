import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(
  new URL("../src/notice-share.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
});
const { buildNoticeShareUrl, parseNoticeScheduleDay, parseNoticeScheduleView } =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );

const origin = "https://example.test";
const area = "c85d0c7b-821d-4401-b461-90fb0edbe56a";

test("recipient receives exactly the selected area, Dhaka date and schedule filter", () => {
  const result = new URL(
    buildNoticeShareUrl(origin, { area, day: "2026-12-21", view: "announced" }),
  );
  assert.equal(result.pathname, "/notices");
  assert.equal(result.searchParams.get("location_id"), area);
  assert.equal(
    parseNoticeScheduleDay(result.searchParams.get("schedule_day")),
    "2026-12-21",
  );
  assert.equal(
    parseNoticeScheduleView(result.searchParams.get("schedule_view")),
    "announced",
  );
});

test("only allowlisted filters survive; unrelated source-tab state is not shared", () => {
  const result = new URL(
    buildNoticeShareUrl(
      `${origin}/dashboard?token=private&search=not-shared&page=9#old`,
      { area, day: "2026-12-21", view: "cancelled" },
    ),
  );
  assert.deepEqual(Array.from(result.searchParams.keys()).sort(), [
    "location_id",
    "schedule_day",
    "schedule_view",
  ]);
  assert.equal(result.searchParams.get("schedule_view"), "cancelled");
  assert.equal(result.hash, "");
});

test("an area-only link has no fabricated date or schedule choice", () => {
  const result = new URL(
    buildNoticeShareUrl("http://localhost:15173", { area, day: "", view: "" }),
  );
  assert.deepEqual([...result.searchParams], [["location_id", area]]);
  assert.equal(result.hostname, "localhost");
});

test("rejects invalid dates and area IDs instead of sharing a different selection", () => {
  for (const day of [
    "2026-02-30",
    "2026-12-21T00:00:00Z",
    "1999-12-31",
    "2101-01-01",
  ]) {
    assert.equal(
      buildNoticeShareUrl(origin, { area, day, view: "announced" }),
      null,
    );
  }
  assert.equal(parseNoticeScheduleDay("2028-02-29"), "2028-02-29");
  assert.equal(
    buildNoticeShareUrl(origin, {
      area: "not-a-public-area-id",
      day: "",
      view: "",
    }),
    null,
  );
});

test("invalid or credential-bearing origin cannot appear in a share link", () => {
  for (const value of [
    "junk",
    "file:///tmp",
    "https://user:pass@example.test",
  ]) {
    assert.equal(buildNoticeShareUrl(value, { area, day: "", view: "" }), null);
  }
  assert.equal(parseNoticeScheduleView("arbitrary-value"), "");
});
