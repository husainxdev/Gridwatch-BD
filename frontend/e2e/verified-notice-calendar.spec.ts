import { readFile } from "node:fs/promises";
import { expect, test, type Download, type Page } from "@playwright/test";

const areaId = "c85d0c7b-821d-4401-b461-90fb0edbe56a";
const noticeId = "859db4a2-a4fa-45d8-bafa-cc9f33df8c49";
const scheduleId = "9c7c59eb-b7e8-4ebf-a20a-f7a473c6203b";
const noticeTitle = "Fictional verified calendar notice";
const sourceUrl = "https://example.test/fictional-utility/notice";
const instant = "2026-12-20T10:00:00Z";
const verifiedAt = "2026-12-20T08:00:00Z";
const startsAt = "2026-12-21T09:30:00+06:00";
const endsAt = "2026-12-21T12:00:00+06:00";
const buttonName = "Download calendar file (.ics)";
const disclaimer =
  "Planned time only. This file does not update automatically.";
type Variant = "eligible" | "stale" | "unverified" | "cancelled" | "demo";

test.use({ serviceWorkers: "block", acceptDownloads: true });

async function loadNotice(page: Page, baseURL: string, variant: Variant) {
  await page
    .context()
    .addCookies([{ name: "gridwatch-language", value: "en", url: baseURL }]);
  await page.clock.setFixedTime(new Date(instant));
  const requests: URLSearchParams[] = [];
  const downloads: Download[] = [];
  page.on("download", (download) => downloads.push(download));

  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === `/api/locations/${areaId}`) {
      return route.fulfill({
        json: {
          id: areaId,
          kind: "district",
          name_bn: "কাল্পনিক ক্যালেন্ডার পরীক্ষার এলাকা",
          name_en: "Fictional calendar test area",
          slug: "fictional-calendar-test-area",
          verification_status: "verified",
          source_url: "https://example.test/area",
          parent_id: null,
          aliases: [],
          version: 1,
          updated_at: verifiedAt,
        },
      });
    }
    if (url.pathname === "/api/notices") {
      requests.push(url.searchParams);
      const checkedAt =
        variant === "stale" ? "2026-12-12T10:00:00Z" : verifiedAt;
      return route.fulfill({
        json: {
          items: [
            {
              id: noticeId,
              title: noticeTitle,
              body: "Fictional browser fixture, not an actual outage.",
              publisher: "Fictional utility",
              source_name: "Fictional utility",
              source_url: sourceUrl,
              published_at: verifiedAt,
              published_at_source: verifiedAt,
              fetched_at: checkedAt,
              valid_from: null,
              valid_to: null,
              verified_at: variant === "unverified" ? null : verifiedAt,
              verified: variant !== "unverified",
              verification_status:
                variant === "unverified" ? "unverified" : "verified",
              status: "published",
              lifecycle: "published",
              is_demo: variant === "demo",
              version: 1,
              created_at: verifiedAt,
              updated_at: verifiedAt,
              schedule: {
                id: scheduleId,
                location_name: "Fictional calendar test area",
                coverage: [],
                scope_confirmed: true,
                category: "maintenance",
                category_label: "Maintenance",
                starts_at: startsAt,
                ends_at: endsAt,
                effective_starts_at: startsAt,
                effective_ends_at: endsAt,
                // Keep the time itself upcoming even in the cancellation
                // fixture: cancellation must suppress the action on its own.
                status: variant === "cancelled" ? "cancelled" : "announced",
                window_state: "upcoming",
                status_label:
                  variant === "cancelled" ? "Cancelled" : "Upcoming",
                status_badge: null,
                history: [],
              },
            },
          ],
          total: 1,
          page: 1,
          page_size: 10,
          source_status: {
            state: variant === "stale" ? "stale" : "verified_notice",
            checked_at: checkedAt,
            last_successful_check_at: checkedAt,
          },
        },
      });
    }
    return route.fulfill({
      status: 404,
      json: { detail: "Not part of the calendar fixture" },
    });
  });
  await page.goto(`/notices?location_id=${areaId}`);
  const card = page
    .locator(".notice-result-card")
    .filter({ hasText: noticeTitle });
  // Wait for the loaded record before asserting absence of an export action.
  await expect(card).toBeVisible();
  expect(
    requests.some(
      (query) =>
        query.get("location_id") === areaId &&
        query.get("include_schedule") === "true",
    ),
  ).toBe(true);
  return { card, downloads };
}

async function expectCalendarFile(download: Download) {
  expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toBe(`gridwatch-${scheduleId}.ics`);
  const localPath = await download.path();
  if (!localPath) throw new Error("Browser did not save an .ics file");
  const raw = await readFile(localPath, "utf8");
  expect(raw).toMatch(/^BEGIN:VCALENDAR\r\n/);
  expect(raw).toMatch(/\r\nEND:VCALENDAR\r\n$/);
  expect(raw.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  const unfolded = raw.replaceAll("\r\n ", "");
  const lines = unfolded.split("\r\n");
  expect(lines).toEqual(
    expect.arrayContaining([
      "VERSION:2.0",
      "BEGIN:VEVENT",
      `UID:${scheduleId}@gridwatch-bd.vercel.app`,
      "DTSTAMP:20261220T100000Z",
      "DTSTART:20261221T033000Z",
      "DTEND:20261221T060000Z",
      `URL:${sourceUrl}`,
      "STATUS:TENTATIVE",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]),
  );
  const description = lines.find((line) => line.startsWith("DESCRIPTION:"));
  expect(description).toContain("Source: Fictional utility");
  expect(description).toContain(sourceUrl);
  expect(description).toContain("not live power status");
  expect(description).toContain("does not update automatically");
  expect(description).toContain("Bangladesh time");
  expect(lines).not.toContain("BEGIN:VALARM");
}

test("downloads a real static .ics containing UTC times and the original source", async ({
  page,
  baseURL,
}) => {
  const { card } = await loadNotice(page, baseURL!, "eligible");
  const button = card.getByRole("button", { name: buttonName });
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleDescription(disclaimer);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button.click(),
  ]);
  await expectCalendarFile(download);
});

for (const variant of ["stale", "unverified", "cancelled", "demo"] as const) {
  test(`${variant} notice remains readable but does not export`, async ({
    page,
    baseURL,
  }) => {
    const { card, downloads } = await loadNotice(page, baseURL!, variant);
    await expect(card.getByRole("button", { name: buttonName })).toHaveCount(0);
    await expect(card.getByText(disclaimer)).toHaveCount(0);
    expect(downloads).toHaveLength(0);
  });
}

test.describe("375px mobile", () => {
  test.use({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });

  test("taps the visible calendar action and downloads the same static file", async ({
    page,
    baseURL,
  }) => {
    const { card } = await loadNotice(page, baseURL!, "eligible");
    const button = card.getByRole("button", { name: buttonName });
    await expect(button).toBeVisible();
    const fits = await button.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return left >= 0 && right <= document.documentElement.clientWidth + 1;
    });
    expect(fits).toBe(true);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button.tap(),
    ]);
    await expectCalendarFile(download);
  });
});

for (const minutes of [15, 30])
  test("opt-in calendar alarm " + minutes, async ({ page, baseURL }) => {
    const { card } = await loadNotice(page, baseURL!, "eligible");
    await card.getByLabel("Calendar reminder").selectOption(String(minutes));
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      card.getByRole("button", { name: buttonName }).click(),
    ]);
    const content = await readFile(await download.path(), "utf8");
    expect(content).toContain(
      "BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT" + minutes + "M\r\n",
    );
    expect(content).toContain("URL:" + sourceUrl);
  });

test("an empty issuer filter can be cleared without losing the selected area", async ({
  page,
  baseURL,
}) => {
  const { card } = await loadNotice(page, baseURL!, "eligible");
  await page.route("**/api/notices?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (!params.has("office")) return route.fallback();
    return route.fulfill({
      json: {
        items: [],
        page: 1,
        page_size: 10,
        total: 0,
        source_status: {
          state: "no_notices",
          checked_at: instant,
          last_successful_check_at: instant,
        },
      },
    });
  });
  const office = page.getByLabel("Issuer / office");
  await office.selectOption("Fictional utility");
  await page
    .getByRole("button", { name: "View all notices", exact: true })
    .click();
  await expect(office).toHaveValue("");
  await expect(card).toBeVisible();
  await expect(page).toHaveURL(new RegExp(areaId));
  if (process.env.GW5_CAPTURE)
    await page.screenshot({ path: "/tmp/gw5-notice.png" });
});
