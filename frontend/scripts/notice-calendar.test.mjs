import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

const mod = readFileSync(
  new URL("../src/notice-calendar.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(mod, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
});
const { buildNoticeCalendar } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

const now = Date.parse("2026-12-20T10:00:00Z");
const start = "2026-12-21T09:30:00+06:00";
const end = "2026-12-21T12:00:00+06:00";

const fixture = () => ({
  id: "859db4a2-a4fa-45d8-bafa-cc9f33df8c49",
  title: "পরীক্ষার নোটিশ",
  source_name: "পরীক্ষার উৎস",
  source_url: "https://example.test/notice",
  verified: true,
  verification_status: "verified",
  status: "published",
  lifecycle: "published",
  is_demo: false,
  verified_at: "2026-12-19T12:00:00Z",
  published_at_source: "2026-12-19T12:00:00Z",
  valid_from: null,
  valid_to: "2026-12-21T23:00:00+06:00",
  schedule: {
    id: "9c7c59eb-b7e8-4ebf-a20a-f7a473c6203b",
    location_name: "সিলেট",
    coverage: [{ id: "test", name_bn: "সিলেট ওয়ার্ড ১" }],
    status: "announced",
    scope_confirmed: true,
    window_state: "upcoming",
    starts_at: start,
    ends_at: end,
    effective_starts_at: "2026-12-21T03:30:00Z",
    effective_ends_at: end,
  },
});

const unfold = (value) => value.replaceAll("\r\n ", "");

test("exports the real window in UTC as tentative, transparent, with source", () => {
  const notice = fixture();
  const file = buildNoticeCalendar(notice, now, "en");
  const lines = unfold(file.content).trimEnd().split("\r\n");
  assert.equal(file.filename, `gridwatch-${notice.schedule.id}.ics`);
  assert.ok(lines.includes("DTSTAMP:20261220T100000Z"));
  assert.ok(lines.includes("DTSTART:20261221T033000Z"));
  assert.ok(lines.includes("DTEND:20261221T060000Z"));
  assert.ok(lines.includes("LOCATION:সিলেট ওয়ার্ড ১"));
  assert.ok(
    lines.includes(`UID:${notice.schedule.id}@gridwatch-bd.vercel.app`),
  );
  assert.ok(lines.includes("STATUS:TENTATIVE"));
  assert.ok(lines.includes("TRANSP:TRANSPARENT"));
  assert.ok(lines.includes("URL:https://example.test/notice"));
  assert.match(unfold(file.content), /Bangladesh time/);
  assert.match(unfold(file.content), /does not update automatically/);
  assert.match(unfold(file.content), /https:\/\/example.test\/notice/);
  assert.ok(file.content.endsWith("END:VCALENDAR\r\n"));
});

test("escapes malicious content lines and folds multibyte Bangla by octets", () => {
  const notice = fixture();
  notice.title = "বিদ্যালয়".repeat(15) + "\r\nBEGIN:VALARM;ATTENDEE:all,\\";
  notice.source_name = "প্রকাশক\rCATEGORIES:should not escape";
  const { content } = buildNoticeCalendar(notice, now, "bn");
  assert.ok(
    content.split("\r\n").every((line) => Buffer.byteLength(line) <= 75),
  );
  const logical = unfold(content);
  assert.ok(!logical.split("\r\n").includes("BEGIN:VALARM"));
  assert.match(logical, /\\nBEGIN:VALARM\\;ATTENDEE:all\\,\\\\/);
  assert.ok(!logical.includes("\r\nCATEGORIES:"));
  assert.match(logical, /প্রকাশক\\nCATEGORIES:/);
  assert.match(logical, /ক্যালেন্ডার ফাইল নিজে থেকে হালনাগাদ হবে না/);
});

test("rejects incomplete, ambiguous, already-started, stale and non-source windows", () => {
  for (const change of [
    (n) => (n.verified = false),
    (n) => (n.verified_at = null),
    (n) => (n.verified_at = "2026-12-21T09:00:00Z"),
    (n) => (n.published_at_source = null),
    (n) => (n.schedule.scope_confirmed = false),
    (n) => (n.source_url = "http://example.test/notice"),
    (n) => (n.verification_status = "unverified"),
    (n) => (n.status = "expired"),
    (n) => (n.lifecycle = "withdrawn"),
    (n) => (n.is_demo = true),
    (n) => (n.source_url = "javascript:alert(1)"),
    (n) => (n.source_url = "https://user:secret@example.test/notice"),
    (n) => (n.schedule = null),
    (n) => (n.schedule.id = n.id + "\nINJECT"),
    (n) => (n.schedule.status = "cancelled"),
    (n) => (n.schedule.status = "superseded"),
    (n) => (n.schedule.window_state = "within_announced_window"),
    (n) => (n.schedule.starts_at = "2026-12-20T09:30:00Z"),
    (n) => (n.schedule.ends_at = "2026-12-20T09:00:00Z"),
    (n) => (n.schedule.starts_at = "2026-12-21T09:30:00"),
    (n) => (n.schedule.starts_at = "2026-02-31T10:00:00Z"),
    (n) => (n.schedule.effective_starts_at = null),
    (n) => (n.schedule.effective_ends_at = "2026-12-21T11:00:00+06:00"),
    (n) => (n.valid_to = "2026-12-21T11:00:00+06:00"),
    (n) => (n.schedule.coverage = [{ id: "test", name_bn: " " }]),
  ]) {
    const notice = fixture();
    change(notice);
    assert.equal(buildNoticeCalendar(notice, now, "bn"), null);
  }
  assert.equal(buildNoticeCalendar(fixture(), Date.parse(start), "bn"), null);
});

test("different schedules from a single notice have distinct stable event IDs", () => {
  const first = fixture();
  const second = fixture();
  second.schedule.id = "2c0d2b78-609a-4595-8798-a5464e24a9da";
  assert.notEqual(
    buildNoticeCalendar(first, now, "en").filename,
    buildNoticeCalendar(second, now, "en").filename,
  );
  assert.equal(
    buildNoticeCalendar(first, now, "en").filename,
    buildNoticeCalendar(first, now + 3000, "bn").filename,
  );
});
