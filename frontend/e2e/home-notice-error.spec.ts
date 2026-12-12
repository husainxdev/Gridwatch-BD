import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, serviceWorkers: "block" });

test("homepage shows one localized retry state on notice failure", async ({
  page,
}) => {
  await page.route("**/api/notices?**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ detail: "The request could not be completed." }),
    }),
  );
  await page.goto("/");
  const board = page.locator("#area-overview");
  await expect(board.getByRole("status")).toHaveCount(1);
  await expect(
    board.getByRole("button", { name: "আবার চেষ্টা করুন" }),
  ).toBeVisible();
  await expect(board).toContainText("এখনো কোনো উৎস থেকে তথ্য আনা হয়নি।");
  await expect(board).not.toContainText("The request");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});

test("missing homepage data produces one retry card in place of statistics", async ({
  page,
}) => {
  for (const path of ["**/api/home-summary", "**/api/notices?**"]) {
    await page.route(path, (route) =>
      route.fulfill({
        status: 503,
        json: { detail: "Private upstream error" },
      }),
    );
  }
  await page.goto("/");
  await expect(page.locator(".notice-source-state")).toHaveCount(1);
  await expect(page.locator(".notice-source-state button")).toHaveText(
    "আবার চেষ্টা করুন",
  );
  await expect(page.locator(".civic-trust-stats, .civic-daily")).toHaveCount(0);
  await expect(
    page.getByText("আগের হিসাব দেখানো হচ্ছে।", { exact: false }),
  ).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(
    "Private upstream error",
  );
});

test("a failed refresh labels retained homepage statistics with their retrieval time", async ({
  page,
}) => {
  let failed = false;
  await page.route("**/api/home-summary", (route) =>
    failed
      ? route.fulfill({ status: 503, json: { detail: "Unavailable" } })
      : route.fulfill({
          json: {
            verified_areas: 10,
            verified_notices: 0,
            scheduled_load_shedding_areas: null,
            scheduled_area_names: [],
            quick_cities: ["সিলেট"],
          },
        }),
  );
  await page.route("**/api/notices?**", (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: "sample",
            title: "নমুনা নোটিশ",
            source_name: "নমুনা প্রকাশক",
            is_demo: true,
            schedule: null,
          },
        ],
        total: 1,
        page: 1,
        page_size: 3,
      },
    }),
  );
  await page.goto("/");
  await expect(page.locator(".civic-trust-stats")).toContainText("১০টি");
  await expect(page.locator(".civic-daily")).toContainText("এখনো তথ্য নেই");
  await expect(page.locator(".civic-cached-summary")).toHaveCount(0);
  await expect(page.locator(".home-notices")).toContainText("নমুনা নোটিশ");
  const stats = await page.locator(".civic-trust-stats").boundingBox();
  const daily = await page.locator(".civic-daily").boundingBox();
  const features = await page.locator(".home-section-nav").boundingBox();
  const notices = await page.locator("#area-overview").boundingBox();
  expect(daily!.y - stats!.y - stats!.height).toBeCloseTo(24, 0);
  expect(features!.y).toBeGreaterThanOrEqual(notices!.y + notices!.height);
  expect(stats!.y).toBeGreaterThanOrEqual(features!.y + features!.height);
  failed = true;
  await page
    .locator("#area-overview")
    .getByRole("button", { name: "হালনাগাদ করুন" })
    .click();
  await expect(page.locator(".civic-cached-summary")).toContainText(
    /শেষ দেখা হয়েছে:\s*[০-৯]/,
  );
  await expect(page.locator(".civic-trust-stats")).toContainText("১০টি");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  expect(
    (await page.locator(".reading-trigger").boundingBox())?.height,
  ).toBeGreaterThanOrEqual(48);
});
