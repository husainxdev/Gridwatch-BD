import { expect, test, type Page } from "@playwright/test";
async function layout(page: Page, path: string) {
  await page.goto(path);
  if (/^\/(dashboard|history|activities|notifications|admin)/.test(path)) {
    await expect(page.locator(".session-loading-shape")).toHaveCount(0);
    await page.locator("[aria-controls=site-navigation]").click();
    const more = page.locator(".site-menu-more");
    if ((await more.getAttribute("open")) === null)
      await more.locator("summary").click();
    await expect(page.locator(".notification-bell")).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await expect(page.locator(".topbar")).toHaveCount(1);
  await expect(page.locator(".site-footer a[href='tel:16200']")).toBeVisible();
  await expect(page.locator(".site-footer a[href='tel:999']")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [390, 768, 1060, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    expect
      .soft(
        await page.evaluate(() => document.documentElement.scrollWidth),
        path + " at " + width,
      )
      .toBe(width);
    expect
      .soft(
        await page.locator(".topbar").evaluate((el) => el.clientHeight),
        path + " header " + width,
      )
      .toBe(64);
  }
}
test("Shared shell, mobile navigation, night theme and public route widths", async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto("/");
  await page.locator("#theme-toggle").click();
  await page.locator("[aria-controls=site-navigation]").click();
  await page.locator("#site-navigation a[href='/areas']").click();
  await expect(page.locator(".explorer-search")).toBeVisible();
  await expect(page.locator("#gw")).toHaveAttribute("data-theme", "dark");
  await page.locator("#lang-toggle").click();
  await expect(page.locator("#gw")).toHaveAttribute("lang", "en");
  for (const path of [
    "/",
    "/areas",
    "/notices",
    "/tools",
    "/weather",
    "/services",
    "/help",
    "/privacy",
    "/sources",
    "/progress",
    "/login",
    "/register",
    "/forgot",
    "/reset",
    "/?view=full",
    "/missing-page",
  ])
    await layout(page, path);
});
test("Signed in dashboard, planning, notifications and administrative routes", async ({
  page,
}) => {
  test.slow();
  await page.goto("/login");
  await page.locator("input[name=email]").fill("phase-admin@example.com");
  await page
    .locator("input[name=password]")
    .fill(process.env.BROWSER_TEST_PASSWORD!);
  await page.locator("form .btn-primary").click();
  await expect(page.locator(".dashboard-view")).toBeVisible();
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await page.locator("#theme-toggle").click();
    for (const path of [
      "/dashboard",
      "/history",
      "/activities",
      "/notifications",
      "/notifications/settings",
      "/admin",
      "/admin?tab=notices",
      "/admin?tab=offices",
    ]) {
      await layout(page, path);
      await expect(page.locator("#gw")).toHaveAttribute("data-theme", theme);
      await expect(page).not.toHaveURL(/login/);
    }
  }
});
test("Opening the homepage restores a verified pin without overriding a direct area link", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.locator("#area-search");
  await expect(async () => {
    await page.keyboard.press("/");
    await expect(search).toBeFocused({ timeout: 400 });
  }).toPass({ timeout: 5000 });
  await search.fill("Browser district alias");
  await page.getByRole("option").first().click();
  await expect(page.locator(".hero-headline")).toContainText(
    "পরীক্ষামূলক জেলা",
  );
  await page.locator("#btn-pin").click();
  await search.fill("Alternate");
  await page.getByRole("option").first().click();
  await expect(page.locator(".hero-headline")).toContainText("দ্বিতীয়");
  const link = page.url();
  await page.goto("/");
  await expect(page.locator(".hero-headline")).toContainText(
    "পরীক্ষামূলক জেলা",
  );
  await page.goto(link);
  await expect(page.locator(".hero-headline")).toContainText("দ্বিতীয়");
});
test("Weather failures can be retried and desktop preferences keep keyboard focus", async ({
  page,
}) => {
  await page.route("**/sylhet-weather", (route) =>
    route.fulfill({ status: 503, json: [] }),
  );
  await page.goto("/weather");
  const retry = page.getByRole("button", { name: "আবার চেষ্টা করুন" });
  await expect(retry).toBeVisible();
  const request = page.waitForRequest((r) =>
    r.url().endsWith("/sylhet-weather"),
  );
  await retry.click();
  await request;
  await page.locator("[aria-controls=site-navigation]").click();
  await page.locator(".site-menu-more summary").click();
  await page.locator("#site-navigation .reading-trigger").click();
  await expect(page.locator(".reading-panel[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#site-navigation .reading-trigger")).toBeFocused();
});

test("Old full-view URLs show the verdict and all service panels use the civic shell", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 840 });
  await page.goto("/?view=full");
  await expect(page.locator(".hero-card")).toBeVisible();
  await expect(page.locator(".civic-home,.civic-hero")).toHaveCount(0);
  await page.locator('.site-footer a[href="/sources"]').click();
  await expect(page).toHaveURL(/\/sources$/);
  await expect(
    page.getByRole("heading", { name: "তথ্য কোথা থেকে আসে" }),
  ).toBeVisible();
  await page.locator(".site-footer a[href*='section=map']").click();
  for (const [key, selector] of Object.entries({
    find: ".area-finder",
    reports: ".service-directory .panel",
    notices: "#area-overview",
    map: ".civic-city-map",
    help: ".civic-faq",
  })) {
    await page
      .locator('.service-switch a[href*="section=' + key + '"]')
      .click();
    await expect(page.locator(selector).first()).toBeVisible();
    await expect(
      page.locator(".service-switch a[aria-current=page]"),
    ).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(375);
  }
  await page.locator("#theme-toggle").click();
  await page.goto("/offline.html");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
