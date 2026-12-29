import { openSettings } from "./site-menu";
import { test, expect } from "@playwright/test";
test("Area search, alerts, theme, vote, refresh and map", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  const search = page.locator("#area-search");
  await search.fill("Ward 29");
  await expect(page.getByRole("option").first()).toBeVisible();
  await search.press("Enter");
  await expect(page.locator(".hero-headline")).toContainText(
    "২৯ নম্বর ওয়ার্ড",
  );
  await page.locator("#btn-pin").click();
  await page.locator("#btn-alert").click();
  const restoration = page.getByRole("switch", {
    name: "বিদ্যুৎ এলে জানান",
    exact: true,
  });
  await expect(restoration).not.toBeChecked();
  await restoration.click();
  await expect(restoration).toBeChecked();
  await page.keyboard.press("Escape");
  await page.locator("#theme-toggle").click();
  await page.reload();
  await expect(page.locator("#gw")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#btn-pin")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#btn-alert").click();
  await expect(restoration).toBeChecked();
  await page.keyboard.press("Escape");
  const submission = page.waitForResponse(
    (r) =>
      r.url().includes("/reports/guest") && r.request().method() === "POST",
  );
  await page
    .locator(".report-actions")
    .getByRole("button", { name: "বিদ্যুৎ আছে", exact: true })
    .click();
  await expect(page.locator(".report-result")).toContainText("BST");
  await page.getByRole("button", { name: "নিশ্চিত করে পাঠান" }).click();
  expect((await submission).ok()).toBeTruthy();
  await expect(page.locator(".report-result")).toContainText(
    "রিপোর্ট জমা হয়েছে",
  );
  const update = page.waitForResponse((r) =>
    r.url().includes("/area-overview?"),
  );
  await page.locator(".btn-refresh").click();
  expect((await update).ok()).toBeTruthy();
  const map = page.locator("#sylhet-neighborhood-map");
  await expect(map.locator("a[data-region]")).toHaveCount(14);
  const dark = await map.evaluate((el) => getComputedStyle(el).color);
  await page.locator("#theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect
    .poll(() => map.evaluate((el) => getComputedStyle(el).color))
    .not.toBe(dark);
  await page.locator("#lang-toggle").click();
  await expect(page.locator(".page-title")).toHaveText(
    "Is there power in your area?",
  );
  expect(errors).toEqual([]);
});
test("Light and night layouts", async ({ page }) => {
  await page.goto("/");
  const chart = page.locator("#electricity-overview .national-facts");
  await expect(chart).toBeVisible();
  const metric = chart.getByRole("button").nth(1);
  await metric.focus();
  await page.keyboard.press("Enter");
  await expect(metric).toHaveAttribute("aria-pressed", "true");
  await page.locator(".neighborhood-pill").first().click();
  await expect(page.locator(".neighborhood-pill").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const mode of ["light", "dark"]) {
    if (mode === "dark") await page.locator("#theme-toggle").click();
    for (const width of [1996, 1280, 860, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      const hero = await page.locator(".hero-card").boundingBox();
      await expect(page.locator(".verdict-status-line")).toBeVisible();
      await expect(page.locator(".report-actions .btn-report")).toHaveCount(3);
      await expect(page.locator(".hero-live-bar .live-pill")).toBeVisible();
      await page.getByRole("button", { name: "মেনু খুলুন" }).click();
      await expect(page.locator("#site-navigation nav a")).toHaveCount(6);
      await page.keyboard.press("Escape");
      await expect(page.locator("#site-navigation")).toBeHidden();
      expect(hero!.width).toBeLessThanOrEqual(Math.min(width, 1200));
      expect(await page.locator(".neighborhood-pill").count()).toBe(6);
      const brand = await page.locator(".brand").boundingBox();
      expect.soft(brand?.y).toBeGreaterThanOrEqual(0);
      expect
        .soft(await page.locator(".topbar").evaluate((el) => el.clientHeight))
        .toBeLessThanOrEqual(64);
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
  await page.goto("/weather");
  await expect(page.getByRole("main")).toContainText(
    "আবহাওয়ার তথ্য পাওয়া যায়নি",
  );
  await expect(
    page.getByRole("button", { name: "আবার চেষ্টা করুন" }),
  ).toBeEnabled();
  await page.goto("/");
  await page.locator(".area-pill").first().click();
  await expect(page.locator(".area-pill.active")).toBeVisible();
  await openSettings(page);
  await page.getByRole("link", { name: "সব সেবা" }).click();
  await expect(page).toHaveURL(/\/services/);
  await expect(page.locator(".service-directory .area-finder")).toBeVisible();
  await expect(page.locator(".civic-home,.civic-hero")).toHaveCount(0);
  await expect(page.locator(".site-header")).toBeVisible();
});

test("Design preview uses the shared status layout", async ({ page }) => {
  await page.setViewportSize({ width: 956, height: 980 });
  await page.goto("/design-preview");
  await expect(page.locator(".hero-meta-row")).toContainText(
    "১৫ জনের মধ্যে ১৩ জন একমত",
  );
  await expect(page.locator(".city-pill")).toContainText("নমুনা");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [956, 480, 375, 320]) {
    await page.setViewportSize({ width, height: 980 });
    await expect(page.locator(".page-head")).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await expect(page.locator(".hero-metadata > div")).toHaveCount(2);
    await expect(page.locator(".hero-live-bar .live-pill")).toBeVisible();
  }
  await page.locator("#theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("Neighborhood names work by touch and keyboard without assigning a ward", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 840 });
  await page.goto("/");
  await page.getByRole("button", { name: "জিন্দাবাজার", exact: true }).click();
  await expect(page.locator(".hero-headline")).toContainText("জিন্দাবাজার");
  await expect(page.locator(".area-pills button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".neighborhood-pill")).toHaveText([
    "জিন্দাবাজার",
    "আম্বরখানা",
    "উপশহর",
    "শিবগঞ্জ",
    "মদিনা মার্কেট",
    "টিলাগড়",
  ]);
  await expect(page.locator(".hero-card .btn-report")).toHaveCount(3);
  await expect(page.locator(".hero-card")).toHaveAttribute(
    "data-status",
    "unknown",
  );
  const search = page.locator("#area-search");
  await search.fill("TILAGARH");
  await expect(page.getByRole("option", { name: "টিলাগড়" })).toBeVisible();
  await search.press("Enter");
  await expect(page.locator(".hero-headline")).toContainText("টিলাগড়");
  await page
    .locator(".report-actions")
    .getByRole("button", { name: "বিদ্যুৎ নেই", exact: true })
    .click();
  await expect(search).toBeFocused();
  expect(new URL(page.url()).searchParams.has("location_id")).toBe(false);
});

test("District map links work by keyboard without external tiles", async ({
  page,
}) => {
  const tiles: string[] = [];
  await page.route(/tile\.openstreetmap|arcgisonline/, (route) => {
    tiles.push(route.request().url());
    return route.abort();
  });
  await page.goto("/");
  const regions = page.locator("#sylhet-neighborhood-map a[data-region]");
  await expect(regions).toHaveCount(14);
  const urls = await regions.evaluateAll((els) =>
    els.map((el) => el.getAttribute("href")),
  );
  expect(new Set(urls).size).toBe(14);
  for (const link of await regions.all()) {
    await expect(link).toHaveAccessibleName(/.+/);
    await expect(link).toHaveAttribute("href", /^\/\?location_id=[a-z0-9-]+$/i);
  }
  await regions.first().focus();
  await expect(regions.first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new URL(urls[0]!, page.url()).href);
  expect(tiles).toEqual([]);
});

test("Public sample link opens the populated dashboard without submitting real reports", async ({
  page,
}) => {
  const submissions: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/reports")) {
      submissions.push(request.url());
    }
  });
  await page.goto("/?preview=live");
  await expect(page.locator(".hero-card")).toHaveAttribute(
    "data-sample",
    "false",
  );
  await page.goto("/?preview=sample");
  await expect(page).toHaveURL(/preview=sample/);
  await expect(page.locator(".hero-card")).toHaveAttribute(
    "data-sample",
    "true",
  );
  await expect(page.locator(".hero-card")).toHaveAttribute("data-status", "on");
  await expect(page.locator(".hero-headline")).toContainText("জিন্দাবাজার");
  await expect(page.locator(".hero-weather")).toContainText("নমুনা");
  await expect(page.locator(".hero-weather")).toHaveAttribute(
    "href",
    /^https:\/\/www.bmd.gov.bd/,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );

  await expect(page.locator(".btn-share")).toBeVisible();
  const reports = page.locator(".report-actions");
  await reports
    .getByRole("button", { name: "বিদ্যুৎ আছে", exact: true })
    .click();
  await expect(page.locator(".report-result")).toContainText("নমুনা রিপোর্ট");
  await expect(page.locator(".hero-consensus")).toContainText(
    "১৬ জনের মধ্যে ১৪ জন একমত",
  );
  await reports.getByRole("button", { name: "বারবার যাচ্ছে-আসছে" }).click();
  await expect(page.locator(".hero-consensus")).toContainText(
    "১৬ জনের মধ্যে ১৪ জন একমত",
  );
  await page
    .locator(".area-pills")
    .getByRole("button", { name: "আম্বরখানা" })
    .click();
  await expect(page.locator(".hero-card")).toHaveAttribute(
    "data-status",
    "off",
  );
  await expect(
    reports.getByRole("button", { name: "এখনো আসেনি" }),
  ).toBeVisible();
  expect(submissions).toEqual([]);

  await page.getByRole("link", { name: "বাস্তব তথ্য দেখুন" }).click();
  await expect(page.locator(".hero-card")).toHaveAttribute(
    "data-sample",
    "false",
  );
});
