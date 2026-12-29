import { test, expect } from "@playwright/test";
const id = "12345678-1234-4123-8123-123456789abc";
const wards = [0, 1, 2].map((i) => ({
  id: id.slice(0, -1) + i,
  kind: "ward",
  verification_status: "verified",
  name_bn: "Test " + i,
  name_en: "Test " + i,
  aliases: [],
}));
test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (r) =>
    r.fulfill({ status: 503, json: { detail: "Fixture unavailable" } }),
  );
  await page.route("**/api/locations/" + wards[0].id, (r) =>
    r.fulfill({ json: wards[0] }),
  );
  await page.route("**/nearby-evidence**", (r) =>
    r.fulfill({
      json: {
        wards,
        items: [],
        catalogTotal: 0,
        page: 1,
        pageSize: 7,
        total: 0,
        evidence: new URL(r.request().url()).searchParams
          .getAll("id")
          .map((id) => ({ id, available: false })),
      },
    }),
  );
});
test("three distinct wards and public draft without private query", async ({
  page,
}) => {
  await page.goto("/services?section=find");
  const form = page.locator(".nearby-ward-compare form");
  for (let i = 0; i < 3; i++)
    await form.locator("select").nth(i).selectOption(wards[i].id);
  await expect(
    form.locator("select").last().locator("option").nth(1),
  ).toHaveJSProperty("disabled", true);
  await form.locator("button").click();
  await expect(page.locator(".nearby-ward-results h4")).toHaveCount(3);
  await form.locator("select").last().selectOption("");
  await expect(page.locator(".nearby-ward-results")).toHaveCount(0);
  await form.locator("button").click();
  await expect(page.locator(".nearby-ward-results h4")).toHaveCount(2);
  await expect(page.locator('a[href*="issues/new"]')).not.toHaveAttribute(
    "href",
    /12345678/,
  );
});
test("district map and list have matching destinations; install help fits phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/services?section=map");
  const links = page.locator(".district-options a");
  await expect(links).toHaveCount(14);
  for (const href of await links.evaluateAll((els) =>
    els.map((el) => el.getAttribute("href")),
  ))
    await expect(
      page.locator('.verdict-sylhet-outline a[href="' + href + '"]').first(),
    ).toBeAttached();
  await page.goto("/services?section=help");
  await page
    .locator("summary")
    .filter({ hasText: "GridWatch BD" })
    .first()
    .click();
  await expect(
    page.getByText("iPhone · Safari", { exact: false }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
test("calendar preserves selected area, leap day and BST", async ({ page }) => {
  await page.goto(
    "/notices?location_id=" + wards[0].id + "&schedule_day=2028-02-01",
  );
  const picker = page.locator(".gw-month");
  await picker.locator("summary").click();
  await picker.getByRole("button", { name: /^(29|২৯)$/ }).click();
  await expect(page).toHaveURL(/schedule_day=2028-02-29/);
  await expect(picker.getByRole("button", { name: /^(29|২৯)$/ })).toBeFocused();
  expect(new URL(page.url()).searchParams.get("location_id")).toBe(wards[0].id);
});
test("fresh majority shift triggers opted-in page message with optional feeds disabled", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("gridwatch-low-data", "1"),
  );
  let on = false;
  let later = false;
  const feeds: string[] = [];
  page.on("request", (req) => {
    if (/sylhet-weather|pgcb-live/.test(req.url())) feeds.push(req.url());
  });
  await page.route("**/api/area-overview?**", (r) =>
    r.fulfill({
      json: {
        area: wards[0],
        available: true,
        instance_mode: "pilot",
        retrieved_at: new Date().toISOString(),
        community: {
          retrieved_at: new Date().toISOString(),
          next_report_expiry_at: new Date(Date.now() + 180000).toISOString(),
          with_power: on ? 5 : 0,
          without_power: on ? 0 : 5,
          unique_reporters: 5,
          low_confidence: false,
          latest_observed_at: new Date(
            Date.now() - (later ? 5000 : on ? 20000 : 60000),
          ).toISOString(),
          window_minutes: 30,
        },
        schedules: { items: [] },
      },
    }),
  );
  await page.goto("/?location_id=" + wards[0].id);
  const log = page
    .locator("#area-status-view details")
    .filter({ hasText: /Community signal history|স্থানীয় রিপোর্টের ইতিহাস/ });
  await log.locator("summary").click();
  await expect(log.locator("li")).toHaveCount(1);
  await log
    .getByRole("checkbox", { name: /mostly off to mostly on|অধিকাংশ রিপোর্ট/ })
    .check();
  await page.locator("#btn-alert").click();
  const toggles = page.locator(".alert-backdrop").getByRole("switch");
  await expect(toggles.first()).toBeChecked();
  await toggles.last().check();
  await expect(toggles.last()).toBeChecked();
  await page.keyboard.press("Escape");
  on = true;
  await page.locator("#area-status-view .btn-refresh").click();
  await expect(log.locator("li")).toHaveCount(2);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /Most reports now|নিজের সংযোগ যাচাই/ }),
  ).toBeVisible();
  later = true;
  on = false;
  await page.locator("#area-status-view .btn-refresh").click();
  await expect(log.locator("li")).toHaveCount(3);
  await expect(page.locator(".gw-signals [role=status]")).toContainText(
    /no power|বিদ্যুৎ নেই/,
  );
  const storage = log.getByRole("checkbox", {
    name: /Keep up to 30 days|সর্বোচ্চ ৩০ দিনের/,
  });
  await storage.check();
  await log.locator(".gw-trends button").last().click();
  await expect(log.locator(".gw-trends button").last()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).some(
          (k) =>
            k.startsWith("gw-history:") &&
            JSON.parse(localStorage.getItem(k)!).length === 1,
        ),
      ),
    )
    .toBe(true);
  await storage.uncheck();
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).some((k) => k.startsWith("gw-history:")),
    ),
  ).toBe(false);
  expect(feeds).toEqual([]);
});
test("full report correction waits for confirmation and supports cancel", async ({
  page,
}) => {
  const reports: string[] = [];
  await page.route("**/api/reports/guest", (r) => {
    const { kind, location_id } = r.request().postDataJSON();
    reports.push(kind);
    return r.fulfill({
      json: {
        kind,
        location_id,
        kind_label: kind,
        observed_at: new Date().toISOString(),
      },
    });
  });
  await page.goto("/services?section=reports&location_id=" + wards[0].id);
  const form = page.locator("#quick-report");
  await form.locator(".quick-report-off").click();
  const fix = form.getByRole("button", {
    name: /Correct report|রিপোর্ট সংশোধন/,
  });
  await fix.click();
  await form.getByRole("button", { name: /Cancel|বাতিল/ }).click();
  expect(reports).toEqual(["power_off"]);
  await fix.click();
  await form
    .getByRole("button", { name: /Confirm & send|নিশ্চিত করে পাঠান/ })
    .click();
  await expect.poll(() => reports).toEqual(["power_off", "power_back"]);
});
test("cancelled notice keeps its previous window and cancellation in share text", async ({
  page,
}) => {
  const starts_at = "2028-02-02T05:00:00Z",
    ends_at = "2028-02-02T06:00:00Z";
  await page.route("**/api/notices?page=1&**", (r) =>
    r.fulfill({
      json: {
        page: 1,
        page_size: 10,
        total: 1,
        source_status: { state: "unchecked" },
        items: [
          {
            id,
            title: "Fixture notice",
            publisher: "Test",
            source_url: "https://example.org/notice",
            schedule: {
              location_name: "Test",
              coverage: [],
              category_label: "Test",
              starts_at,
              ends_at,
              status: "cancelled",
              history: [
                {
                  change_type: "cancelled",
                  changed_at: "2028-02-01T03:00:00Z",
                  previous_starts_at: starts_at,
                  previous_ends_at: ends_at,
                  new_starts_at: null,
                  new_ends_at: null,
                },
              ],
            },
          },
        ],
      },
    }),
  );
  await page.goto("/notices?location_id=" + wards[0].id);
  const card = page
    .locator(".notice-result-card")
    .filter({ hasText: "Fixture notice" });
  await card.locator("details summary").first().click();
  await expect(card.locator("details del")).toContainText("—");
  const url = await card.locator(".verdict-whatsapp-link").getAttribute("href");
  expect(new URL(url!).searchParams.get("text")).toMatch(
    /Cancelled schedule|বাতিল সময়সূচি/,
  );
});

test("a partial comparison offers retry and keeps both selections", async ({
  page,
}) => {
  let hits = 0;
  await page.route("**/nearby-evidence?id=*", (route) => {
    const ids = new URL(route.request().url()).searchParams.getAll("id");
    return route.fulfill({
      json: {
        evidence: (++hits === 1 ? ids.slice(1) : ids).map((id) => ({
          id,
          available: false,
        })),
      },
    });
  });
  await page.goto("/services?section=find");
  const panel = page.locator(".nearby-ward-compare");
  for (let i = 0; i < 2; i++)
    await panel.locator("select").nth(i).selectOption(wards[i].id);
  await panel.locator("form button").click();
  const retry = panel.getByRole("button", { name: "আবার চেষ্টা করুন" });
  await expect(retry).toBeVisible();
  await expect(panel.locator(".nearby-ward-results")).toHaveCount(0);
  await retry.click();
  await expect(panel.locator(".nearby-ward-results h4")).toHaveText([
    "Test 0",
    "Test 1",
  ]);
  expect(hits).toBe(2);
});
