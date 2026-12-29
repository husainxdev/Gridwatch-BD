import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "block" });
const id = "12345678-1234-4123-8123-123456789abc";
const area = {
  id,
  name_bn: "পরীক্ষা ওয়ার্ড",
  name_en: "Test ward",
  kind: "ward",
  verification_status: "verified",
  aliases: [],
};
for (const [width, lang, dark] of [
  [320, "bn", false],
  [390, "bn", true],
  [768, "en", true],
  [1280, "bn", false],
] as const) {
  test("selected area dashboard at " + width, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 920 });
    await page
      .context()
      .addCookies([{ name: "gridwatch-language", value: lang, url: baseURL! }]);
    await page.addInitScript((dark) => {
      if (dark) localStorage.setItem("gw_v2_theme", "dark");
    }, dark);
    await page.route("**/api/**", (r) =>
      r.fulfill({ status: 503, json: { detail: "Fixture unavailable" } }),
    );
    await page.route("**/api/locations/" + id, (r) =>
      r.fulfill({ json: area }),
    );
    let mixed = false;
    await page.route("**/api/area-overview?**", (r) => {
      const time = (minutes: number) =>
        new Date(Date.now() + minutes * 60000).toISOString();
      return r.fulfill({
        json: {
          area,
          instance_mode: "pilot",
          retrieved_at: time(0),
          available: true,
          community: {
            with_power: mixed ? 5 : 8,
            without_power: mixed ? 5 : 2,
            unique_reporters: 10,
            low_confidence: false,
            window_minutes: 30,
            retrieved_at: time(0),
            latest_observed_at: time(-2),
            next_report_expiry_at: time(12),
          },
          notice_source_status: {
            state: "verified_notice",
            checked_at: time(-5),
          },
          schedules: { items: [] },
          next_notice: {
            title: "পরীক্ষামূলক রক্ষণাবেক্ষণ",
            starts_at: time(90),
            ends_at: time(210),
            source_url: "https://example.org/test",
            coverage_label: "পরীক্ষা ওয়ার্ড",
          },
        },
      });
    });
    await page.goto("/?location_id=" + id);
    const hero = page.locator("#area-status-view");
    await expect(hero).toHaveAttribute("data-status", "on");
    const overview = hero.locator(".dashboard-overview");
    await expect(overview.locator(".report-breakdown dd")).toHaveText(
      lang === "en" ? ["8", "2"] : ["৮", "২"],
    );
    await expect(overview.locator(".report-breakdown a")).toHaveAttribute(
      "href",
      "/services?section=reports&location_id=" + id,
    );
    await expect(overview.locator(".schedule-brief time")).toHaveCount(2);
    await expect(overview.locator('a[target="_blank"]')).toHaveAttribute(
      "href",
      "https://example.org/test",
    );
    await expect(overview.locator(".local-days a")).toHaveCount(2);
    await expect(overview.locator(".schedule-action")).toHaveAttribute(
      "href",
      "/notices?location_id=" + id,
    );
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const card = overview.locator(".schedule-brief");
    await expect(page.locator("#schedule-title")).toHaveCount(1);
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    const links = card.getByRole("link");
    await expect(links).toHaveCount(4);
    for (const link of await links.all()) {
      expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    if (process.env.DASHBOARD_SHOTS)
      await hero.screenshot({
        path: "/tmp/dashboard-" + width + ".png",
        animations: "disabled",
      });
    mixed = true;
    await hero.locator(".btn-refresh").click();
    await expect(hero).toHaveAttribute("data-status", "unknown");
    await expect(overview).toContainText(
      lang === "en" ? "Mixed reports" : "মতভেদ",
    );
    await expect(overview.locator("[data-planned-notice]")).toBeVisible();
  });
}
test("empty and cached readings do not imply live power or a verified upcoming notice", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.route("**/api/**", (r) => r.fulfill({ status: 503, json: {} }));
  await page.route("**/api/locations/" + id, (r) => r.fulfill({ json: area }));
  let cached = false;
  await page.route("**/api/area-overview?**", (r) => {
    const time = (minutes: number) =>
      new Date(Date.now() + minutes * 60000).toISOString();
    return r.fulfill({
      headers: cached
        ? {
            "X-GridWatch-Offline-Cache": "1",
            "X-GridWatch-Cached-At": time(-300),
          }
        : {},
      json: {
        area,
        available: true,
        instance_mode: "pilot",
        retrieved_at: time(0),
        community: {
          with_power: cached ? 6 : 0,
          without_power: 0,
          unique_reporters: cached ? 6 : 0,
          window_minutes: 30,
          low_confidence: false,
          retrieved_at: time(0),
          latest_observed_at: cached ? time(-4) : null,
          next_report_expiry_at: time(15),
        },
        schedules: { items: [] },
        notice_source_status: {
          state: cached ? "verified_notice" : "no_notices",
          checked_at: time(-10),
        },
        next_notice: cached
          ? {
              title: "Stored maintenance",
              starts_at: time(60),
              ends_at: time(120),
              coverage_label: "Test",
              source_url: "https://example.org/stored",
            }
          : null,
      },
    });
  });
  await page.goto("/?location_id=" + id);
  const board = page.locator(".dashboard-overview");
  await expect(board).toContainText("সাম্প্রতিক রিপোর্ট পাওয়া যায়নি");
  await expect(board.locator(".report-split")).toHaveCount(0);
  await expect(board).toContainText("আসন্ন কোনো ঘোষণা পাওয়া যায়নি");
  cached = true;
  await page.locator(".btn-refresh").click();
  await expect(board.locator(".previous-notice")).toContainText(
    "Stored maintenance",
  );
  await expect(board).toContainText("আগের রিপোর্ট");
  await expect(page.locator("#area-status-view")).toHaveAttribute(
    "data-status",
    "unknown",
  );
  await expect(board.locator("time")).toHaveCount(0);
});
test("an unselected visitor can reach area search from the dashboard", async ({
  page,
}) => {
  await page.route("**/api/**", (r) => r.fulfill({ status: 503, json: {} }));
  await page.goto("/?preview=live");
  await expect(page.locator(".report-split")).toHaveCount(0);
  await page.locator(".dashboard-start").click();
  await expect(page.locator("#area-search")).toBeFocused();
});
