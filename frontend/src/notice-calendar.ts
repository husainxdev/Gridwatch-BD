import type { Notice } from "./evidence-types";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const zonedIso =
  /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const encoder = new TextEncoder();
const crlf = "\r\n";

function parseInstant(value: string): number {
  const local = zonedIso.exec(value)?.[1];
  if (!local) return NaN;
  const asUtc = new Date(local + "Z");
  if (!Number.isFinite(+asUtc) || !asUtc.toISOString().startsWith(local)) {
    return NaN;
  }
  return Date.parse(value);
}

function utc(value: number): string {
  return new Date(value).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
}

function escapeText(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[\x00-\x1f\x7f]/g, " ")
    .replaceAll(",", "\\,")
    .replaceAll(";", "\\;");
}

// RFC 5545 folds physical lines at 75 octets, not 75 JS characters.
function fold(line: string): string {
  let bytes = 0;
  let output = "";
  for (const codePoint of line) {
    const size = encoder.encode(codePoint).length;
    if (bytes + size > 75) {
      output += crlf + " ";
      bytes = 1;
    }
    output += codePoint;
    bytes += size;
  }
  return output;
}

export function buildNoticeCalendar(
  notice: Notice,
  now: number,
  locale: "bn" | "en",
  reminder: 0 | 15 | 30 = 0,
) {
  const schedule = notice.schedule;
  if (
    !Number.isFinite(now) ||
    !notice.verified ||
    notice.verification_status !== "verified" ||
    notice.status !== "published" ||
    notice.lifecycle !== "published" ||
    notice.is_demo ||
    !schedule?.id ||
    !schedule.scope_confirmed ||
    !notice.verified_at ||
    !(parseInstant(notice.verified_at) <= now) ||
    !notice.published_at_source ||
    !(parseInstant(notice.published_at_source) <= now) ||
    !uuid.test(schedule.id) ||
    schedule.status !== "announced" ||
    schedule.window_state !== "upcoming" ||
    !notice.source_name.trim()
  ) {
    return null;
  }

  const start = parseInstant(schedule.starts_at);
  const end = parseInstant(schedule.ends_at);
  const validFrom = notice.valid_from
    ? parseInstant(notice.valid_from)
    : -Infinity;
  const validTo = notice.valid_to ? parseInstant(notice.valid_to) : Infinity;
  if (
    ![0, 15, 30].includes(reminder) ||
    !(
      start > now + reminder * 60000 &&
      end > start &&
      validFrom <= start &&
      validTo >= end
    ) ||
    !schedule.effective_starts_at ||
    !schedule.effective_ends_at ||
    parseInstant(schedule.effective_starts_at) !== start ||
    parseInstant(schedule.effective_ends_at) !== end ||
    utc(start) === utc(end)
  ) {
    return null;
  }

  let source: URL;
  try {
    source = new URL(notice.source_url);
  } catch {
    return null;
  }
  if (source.protocol !== "https:" || source.username || source.password) {
    return null;
  }

  const area = schedule.coverage.length
    ? schedule.coverage
        .map((entry) => entry.name_bn.trim())
        .filter(Boolean)
        .join(" / ")
    : schedule.location_name.trim();
  if (!area || !notice.title.trim()) return null;

  const en = locale === "en";
  const summary = en ? "Planned power interruption" : "ঘোষিত বিদ্যুৎ বন্ধ";
  const disclaimer = en
    ? "This is an announced window, not live power status. This calendar file does not update automatically. Check the original notice for changes."
    : "এটি ঘোষিত সময়সূচি, লাইভ বিদ্যুৎ পরিস্থিতি নয়। এই ক্যালেন্ডার ফাইল নিজে থেকে হালনাগাদ হবে না। পরিবর্তনের জন্য মূল নোটিশ দেখুন।";
  const description = [
    disclaimer,
    (en ? "Source: " : "উৎস: ") + notice.source_name,
    source.href,
    en
      ? "Source schedule uses Bangladesh time; your calendar may display local time."
      : "মূল সূচি বাংলাদেশ সময়ে। ক্যালেন্ডারে ডিভাইসের স্থানীয় সময় দেখা যেতে পারে।",
  ].join("\n");
  const id = schedule.id.toLowerCase();
  const content =
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//GridWatch BD//Planned outages//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      `UID:${id}@gridwatch-bd.vercel.app`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART:${utc(start)}`,
      `DTEND:${utc(end)}`,
      `SUMMARY:${escapeText(`${summary}: ${notice.title}`)}`,
      `LOCATION:${escapeText(area)}`,
      `DESCRIPTION:${escapeText(description)}`,
      `URL:${source.href}`,
      "STATUS:TENTATIVE",
      "TRANSP:TRANSPARENT",
      ...(reminder
        ? [
            "BEGIN:VALARM",
            "ACTION:DISPLAY",
            `TRIGGER:-PT${reminder}M`,
            `DESCRIPTION:${escapeText(summary)}`,
            "END:VALARM",
          ]
        : []),
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join(crlf) + crlf;

  return { content, filename: `gridwatch-${id}.ics` };
}
