import { expect, test } from "@playwright/test";

for (const locale of ["bn", "en"]) {
  test(`public pages fit phone, tablet and desktop in ${locale}`, async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page
      .context()
      .addCookies([
        { name: "gridwatch-language", value: locale, url: baseURL! },
      ]);
    for (const path of [
      "/",
      "/notices",
      "/areas",
      "/services",
      "/weather",
      "/login",
      "/register",
      "/sources",
    ]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("main")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 860 });
        await expect
          .poll(
            () => page.evaluate(() => document.documentElement.scrollWidth),
            { message: `${path} overflows at ${width}px` },
          )
          .toBeLessThanOrEqual(width);
        if (path === "/") {
          const search = page.getByRole("search").getByRole("combobox");
          await expect(search).toBeEnabled();
          await expect(page.locator(".report-actions > button")).toHaveCount(3);
          for (const button of await page
            .locator(".report-actions > button")
            .all()) {
            await expect(button).toBeVisible();
            const box = await button.boundingBox();
            expect(box!.x).toBeGreaterThanOrEqual(0);
            expect(box!.x + box!.width).toBeLessThanOrEqual(width);
            expect(box!.height).toBeGreaterThanOrEqual(44);
          }
        }
      }
    }
    expect(errors).toEqual([]);
  });
}

test("home shows verified coverage and keeps village search and ward comparison in services", async ({
  page,
}) => {
  await page.route("**/api/home-summary", (route) =>
    route.fulfill({
      json: {
        verified_areas: 42,
        verified_notices: 7,
        quick_cities: [],
        scheduled_area_names: [],
        scheduled_load_shedding_areas: null,
      },
    }),
  );
  await page.goto("/");
  await expect(page.locator(".coverage-metrics strong")).toHaveText([
    "৪২",
    "৭",
  ]);
  await expect(
    page.locator(
      "#schedule-panel, #nearby-compare, #nearby-village-directory, #nearby-compare-title",
    ),
  ).toHaveCount(0);
  await expect(page.locator("#sylhet-neighborhood-map")).toBeVisible();
  await page.goto(
    "/services?section=find&village=Abakrapur#nearby-village-directory",
  );
  await expect(page.locator("#nearby-compare-title")).toBeVisible();
  await expect(page.locator("#nearby-village-directory")).toContainText(
    "Abakrapur",
  );
});
