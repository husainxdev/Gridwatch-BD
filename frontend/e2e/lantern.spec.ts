import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "block" });
test("Lantern, guest report, saved area, uncertainty and storm warning", async ({
  page,
}) => {
  let on = 2,
    off = 0,
    submissions = 0;
  await page.route("**/weather", (route) =>
    route.fulfill({
      json: {
        code: 95,
        at: Date.now(),
        hours: [{ code: 95, time: Date.now() + 3600000 }],
      },
    }),
  );
  await page.route("**/api/area-overview?*", async (route) => {
    const response = await route.fetch(),
      data = await response.json();
    Object.assign(data.community, {
      with_power: on,
      without_power: off,
      unique_reporters: on + off,
      low_confidence: on + off < 3,
      retrieved_at: new Date().toISOString(),
      latest_observed_at: new Date().toISOString(),
      next_report_expiry_at: new Date(Date.now() + 600000).toISOString(),
    });
    await route.fulfill({ response, json: data });
  });
  await page.route("**/api/reports/guest", (route) => {
    submissions++;
    on++;
    return route.fulfill({
      status: 201,
      json: {
        ...route.request().postDataJSON(),
        observed_at: new Date().toISOString(),
      },
    });
  });
  await page.goto("/");
  const hero = page.locator(".night-hero:visible");
  await expect(page.locator(".storm-strip")).toBeVisible();
  await page.locator(".local-chip").first().click();
  await expect(hero).toContainText("আছে ২");
  await expect(hero).toHaveAttribute("data-power", "idle");
  await expect(hero.locator(".rain-chip")).toBeVisible();
  await hero.locator(".quick-report-on").click();
  await expect(hero).toHaveAttribute("data-power", "on");
  await expect(hero.locator(".report-feedback")).toContainText(
    "রিপোর্ট জমা হয়েছে",
  );
  expect(submissions).toBe(1);
  await expect(page.locator(".pulse-row").first()).toHaveAttribute(
    "data-power",
    "on",
  );
  on = 0;
  off = 3;
  await page.reload();
  await expect(hero).toHaveAttribute("data-power", "off");
  on = 3;
  await page.reload();
  await expect(hero).toContainText("আছে ৩");
  await expect(hero).toHaveAttribute("data-power", "idle");
});
for (const width of [360, 768, 1200])
  test("Responsive navigation and fallback at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route("**/weather", (r) => r.abort());
    await page.route("**/api/notices?*", (r) =>
      r.fulfill({ status: 503, json: { detail: "unavailable" } }),
    );
    await page.goto("/");
    await expect(page.locator(".header-area")).toBeVisible();
    await expect(page.locator(".notice-failure button")).toBeVisible();
    await expect(page.locator(".storm-strip")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    if (width < 1200) {
      await page
        .locator(
          width < 768 ? ".civic-mobile-bottom button" : ".civic-mobile-toggle",
        )
        .click();
      await expect(page.locator(".civic-drawer")).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await page.locator(".pulse-row").first().click();
    await expect(page.locator(".night-place")).toContainText("ওয়ার্ড");
  });
