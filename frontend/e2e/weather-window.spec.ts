import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "block" });
test("weather keeps usable intervals on failed refresh and retries", async ({
  page,
  baseURL,
}) => {
  await page
    .context()
    .addCookies([{ name: "gridwatch-language", value: "en", url: baseURL! }]);
  const start = Date.parse("2026-01-01T17:00:00Z");
  await page.clock.setFixedTime(new Date(start + 1800000));
  let request = 0;
  await page.route("**/sylhet-weather", (route) => {
    request++;
    return route.fulfill({
      json:
        request === 2
          ? [null]
          : [
              { time: start, rain: 90, storm: true },
              {
                time: start + 3600000,
                rain: request === 1 ? 25 : 40,
                storm: null,
              },
            ],
    });
  });
  await page.goto("/weather");
  const table = page.locator("table.forecast");
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(table).toContainText("25%");
  await expect(table).toContainText("Unknown");
  await expect(table.locator("time")).toHaveAttribute(
    "datetime",
    "2026-01-01T18:00:00.000Z",
  );
  await page.evaluate(() =>
    window.dispatchEvent(new Event("gridwatch-refresh")),
  );
  await expect(
    page.getByRole("status").filter({ hasText: "Stale" }),
  ).toBeVisible();
  await expect(table).toContainText("25%");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(table).toContainText("40%");
  await expect(page.getByText("Stale", { exact: false })).toHaveCount(0);
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 880 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (process.env.GW5_CAPTURE)
      await page.screenshot({ path: "/tmp/gw5-weather-" + width + ".png" });
  }
});

test("offline weather marks retained data stale and reconnects without manual retry", async ({
  page,
  baseURL,
}) => {
  await page
    .context()
    .addCookies([{ name: "gridwatch-language", value: "en", url: baseURL! }]);
  let attempts = 0;
  await page.route("**/sylhet-weather", (route) =>
    route.fulfill({
      json: [
        {
          time: (Math.floor(Date.now() / 3600000) + 1) * 3600000,
          rain: ++attempts === 1 ? 17 : 31,
          storm: false,
        },
      ],
    }),
  );
  await page.goto("/weather");
  const table = page.locator("table.forecast");
  await expect(table).toContainText("17%");
  const stale = page.getByRole("status").filter({ hasText: "Stale" });
  try {
    await page.context().setOffline(true);
    await expect(stale).toBeVisible();
    await expect(table).toContainText("17%");
  } finally {
    await page.context().setOffline(false);
  }
  await expect(table).toContainText("31%");
  await expect(stale).toHaveCount(0);
});
