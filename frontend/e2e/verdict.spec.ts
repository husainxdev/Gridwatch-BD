import { test, expect } from "@playwright/test";
test("Area search, alerts, theme, vote, refresh and map", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  const search = page.locator("#area-search");
  await search.fill("Browser district alias");
  await expect(page.getByRole("option").first()).toBeVisible();
  await search.press("Enter");
  await expect(page.locator(".hero-headline")).toContainText(
    "পরীক্ষামূলক জেলা",
  );
  await page.locator("#btn-pin").click();
  await page.locator("#btn-alert").click();
  await page.locator(".switch-slider").first().click();
  await page.keyboard.press("Escape");
  await page.locator("#theme-toggle").click();
  await page.reload();
  await expect(page.locator("#gw")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".area-pill").first()).toContainText("📌");
  await page.locator("#btn-alert").click();
  await expect(page.getByRole("switch").first()).toBeChecked();
  await page.keyboard.press("Escape");
  const submission = page.waitForResponse(
    (r) =>
      r.url().includes("/reports/guest") && r.request().method() === "POST",
  );
  await page.locator(".btn-report.on").click();
  expect((await submission).ok()).toBeTruthy();
  await expect(page.locator(".arc-val")).toHaveText("১০০%");
  const update = page.waitForResponse((r) =>
    r.url().includes("/area-overview?"),
  );
  await page.locator(".btn-refresh").click();
  expect((await update).ok()).toBeTruthy();
  await page.locator(".seg-btn").last().click();
  await expect(
    page.locator('img[src*="World_Dark_Gray_Base"]').first(),
  ).toBeAttached();
  await page.locator("#theme-toggle").click();
  await expect(
    page.locator('img[src*="World_Light_Gray_Base"]').first(),
  ).toBeAttached();
  await page.locator("#lang-toggle").click();
  await expect(page.locator(".page-title")).toHaveText(
    "Electricity supply status",
  );
  expect(errors).toEqual([]);
});
test("Light and night layouts", async ({ page }) => {
  await page.goto("/");
  const svg = page.locator(".diagram-svg");
  await expect(svg).toBeVisible();
  await svg.locator(".hour-hit").first().click();
  await svg.press("ArrowRight");
  await expect(svg).toHaveAttribute("aria-valuenow", "1");
  if (process.env.GW_SHOTS)
    await expect(svg.locator("path").first()).toBeAttached({ timeout: 12000 });
  await page.locator(".area-pill").first().click();
  await expect(page.locator(".area-pill.active")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const mode of ["light", "dark"]) {
    if (mode === "dark") await page.locator("#theme-toggle").click();
    for (const width of [1996, 1280, 860, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      if (width === 1996) {
        const size = async (selector: string) =>
          page
            .locator(selector)
            .first()
            .evaluate((el) => [el.offsetWidth, el.offsetHeight]);
        expect.soft(await size(".hero-card")).toEqual([1080, 354]);
        expect.soft(await size(".arc-meter-box")).toEqual([198, 155]);
        expect.soft(await size(".nearby-row")).toEqual([447, 71]);
        expect.soft(await size(".panel")).toEqual([573, 519]);
        expect.soft(await size(".diagram-wrap")).toEqual([531, 220]);
      }
      const brand = await page.locator(".brand").boundingBox();
      expect.soft(brand?.y).toBeGreaterThanOrEqual(0);
      expect
        .soft(await page.locator(".topbar").evaluate((el) => el.clientHeight))
        .toBeLessThanOrEqual(62);
      if (process.env.GW_SHOTS)
        await page.screenshot({
          path: process.env.GW_SHOTS + "/" + mode + width + ".png",
          fullPage: true,
          animations: "disabled",
        });
      expect
        .soft(
          await page
            .locator("#gw")
            .evaluate((e) => e.scrollWidth - e.clientWidth),
        )
        .toBe(0);
    }
  }
});
test("Weather outage leaves area selection and all services available", async ({
  page,
}) => {
  await page.route("**/sylhet-weather", (route) =>
    route.fulfill({ status: 503, json: [] }),
  );
  await page.goto("/");
  await expect(page.locator(".diagram-svg")).toContainText(
    "আবহাওয়ার তথ্য পাওয়া যায়নি",
  );
  await page.locator(".area-pill").first().click();
  await expect(page.locator(".area-pill.active")).toBeVisible();
  await page.getByRole("link", { name: "সব সেবা" }).click();
  await expect(page).toHaveURL(/\/services/);
  await expect(page.locator(".service-directory .area-finder")).toBeVisible();
  await expect(page.locator(".civic-home,.civic-hero")).toHaveCount(0);
  await expect(page.locator(".site-header")).toBeVisible();
});

test("Design preview starts at the search header and keeps the meter beside the verdict", async ({
  page,
}) => {
  await page.setViewportSize({ width: 956, height: 980 });
  await page.goto("/design-preview");
  await expect(page.locator(".arc-val")).toHaveText("৮৭%");
  await expect(page.locator(".city-pill")).toContainText("নমুনা");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [956, 480, 375, 320]) {
    await page.setViewportSize({ width, height: 980 });
    await expect(page.locator(".page-head")).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    const headline = await page.locator(".hero-headline").boundingBox();
    const arc = await page.locator(".arc-meter-box").boundingBox();
    expect(arc!.x).toBeGreaterThanOrEqual(headline!.x + headline!.width - 1);
    expect(arc!.y).toBeLessThan(headline!.y + headline!.height);
  }
  await page.locator("#theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
