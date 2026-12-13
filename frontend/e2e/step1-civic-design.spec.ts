import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce", serviceWorkers: "block" });

for (const width of [320, 390, 768, 1440]) {
  test(`step 1 navigation and compact map at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/**", (route) =>
      route.fulfill({ status: 503, json: { detail: "Unavailable" } }),
    );
    await page.route(
      "https://www.openstreetmap.org/export/embed.html?**",
      (route) =>
        route.fulfill({ body: "Map provider blocked for isolated UI test" }),
    );
    await page.goto("/");
    await expect(page.locator(".emergency-header-link")).toBeVisible();
    await expect(page.locator("#quick-report")).toBeVisible();
    const mobile = page.locator(".civic-mobile-bottom");
    if (width <= 900) {
      await expect(mobile).toBeVisible();
      await expect(mobile.getByRole("link")).toHaveCount(4);
      await expect(
        mobile.getByRole("link", { name: "রিপোর্ট" }),
      ).toHaveAttribute("href", "/#quick-report");
    } else {
      await expect(mobile).toBeHidden();
    }
    const map = page.locator(".civic-city-map");
    const toggle = map.getByRole("button", { name: "মানচিত্র চালু করুন" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(map.locator("iframe")).toHaveCount(0);
    await toggle.click();
    await expect(map.locator("iframe")).toHaveCount(1);
    await map.getByRole("button", { name: "মানচিত্র বন্ধ করুন" }).click();
    await expect(map.locator("iframe")).toHaveCount(0);
    await expect(
      map.getByRole("link", { name: "সম্পূর্ণ মানচিত্র দেখুন" }),
    ).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/#map=13/24.8992/91.8685",
    );
    for (const step of await page.locator(".civic-how li").all()) {
      const circle = await step.locator(".civic-step-number").boundingBox();
      const title = await step.locator("h3").boundingBox();
      expect(circle!.x + circle!.width).toBeLessThanOrEqual(title!.x);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const number of ["999", "16200", "16899", "16999"]) {
      await expect(
        page.locator(`#emergency-contact a[href="tel:${number}"]`),
      ).toHaveCount(1);
    }
    if (process.env.GRIDWATCH_STEP1_SCREENSHOTS === "1") {
      await page.screenshot({
        path: `step1-preview/home-${width}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
  });
}

test("low-data visitors can still choose to open the map", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("gridwatch-low-data", "1"),
  );
  await page.route("**/api/**", (route) =>
    route.fulfill({ status: 503, json: { detail: "Unavailable" } }),
  );
  await page.route(
    "https://www.openstreetmap.org/export/embed.html?**",
    (route) => route.fulfill({ body: "Isolated map test" }),
  );
  await page.goto("/");
  const map = page.locator(".civic-city-map");
  await expect(page.locator("html")).toHaveAttribute("data-low-data", "true");
  await expect(map.locator("iframe")).toHaveCount(0);
  await map.getByRole("button", { name: "মানচিত্র চালু করুন" }).click();
  await expect(map.locator("iframe")).toHaveCount(1);
});
