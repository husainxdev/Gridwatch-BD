import { openSettings } from "./site-menu";
import { expect, test } from "@playwright/test";

test("neighborhood selection updates status and keeps report controls visible", async ({
  page,
}) => {
  await page.route("**/api/home-summary", (route) =>
    route.fulfill({ json: { verified_areas: 1, verified_notices: null } }),
  );
  await page.route("**/api/notices?**", (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );
  await page.goto("/");
  const tilagor = /টিলাগ|Tilag/i;
  const chip = page
    .getByRole("navigation", { name: /এলাকা নির্বাচন|Choose area/ })
    .getByRole("button", { name: tilagor });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");

  const hero = page.locator(".hero-card");
  await expect(
    hero.getByRole("status").getByRole("heading", { name: tilagor }),
  ).toBeVisible();
  await expect(hero.locator(".report-actions .btn-report")).toHaveCount(3);

  await expect(
    page.locator('main a[href="/notices?neighborhood=Tilagor"]'),
  ).toHaveCount(1);
  await expect(
    page.locator(
      'main a[href="/services?section=reports&neighborhood=Tilagor"]',
    ),
  ).toBeVisible();
  const panels = page.locator(".bottom-grid");
  for (const width of [320, 375, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 920 });
    const sections = panels.locator(":scope > *");
    await expect(sections).toHaveCount(3);
    await expect(
      panels.locator("#schedule-panel, .nearby-place-columns"),
    ).toHaveCount(0);
    await expect(
      panels.locator('a[href="/notices?neighborhood=Tilagor"]'),
    ).toBeVisible();
    await expect(panels.locator('a[href="/areas"]')).toBeVisible();
    for (const section of await sections.all())
      await expect(section).toBeVisible();
    const columns = panels.locator(".coverage-metrics");
    await expect(columns.locator(":scope > *")).toHaveCount(2);
    expect(
      await columns.evaluate((el) => {
        const [a, b] = Array.from(el.children, (n) =>
          n.getBoundingClientRect(),
        );
        return a.right <= b.left && a.top === b.top
          ? "columns"
          : a.bottom <= b.top
            ? "rows"
            : "overlap";
      }),
    ).toBe(width >= 760 ? "columns" : "rows");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("services displays both community status and office notices for the selected area", async ({
  page,
  request,
}) => {
  const response = await request.get(
    "/api/locations?search=Browser%20district%20alias",
  );
  expect(response.ok()).toBeTruthy();
  const locations = await response.json();
  const area = locations.items.find(
    (item: { name_en: string }) => item.name_en === "Browser test district",
  );
  expect(area).toBeDefined();
  await page.goto(
    `/services?section=reports&location_id=${encodeURIComponent(area.id)}`,
  );

  const pair = page.locator(".area-at-a-glance .area-pair");
  await expect(pair.locator(".summary-place")).toContainText(area.name_bn);
  await expect(
    pair.locator(".resident-summary .live-area-status"),
  ).toBeVisible();
  await expect(pair.locator(".office-summary")).toBeVisible();
});

test("admin account table loads protected, paginated data only for an admin", async ({
  page,
  request,
}) => {
  const denied = await request.get("/api/admin/users");
  expect([401, 403]).toContain(denied.status());
  await page.goto("/login?next=%2Fadmin");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill("phase-admin@example.com");
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill(process.env.BROWSER_TEST_PASSWORD!);
  const response = page.waitForResponse((r) =>
    r.url().includes("/api/admin/users?"),
  );
  await page.getByRole("button", { name: "লগইন করুন", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBeTruthy();
  const { items } = await result.json();
  const rows = page.locator(".account-directory tbody tr");
  await expect(rows).toHaveCount(items.length);
  await expect(rows.first()).toContainText(items[0].email);
  await page.setViewportSize({ width: 320, height: 850 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("earlier intervals remain visible without a recent report and map choices follow the hero", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 850 });
  await page.route("**/api/reports/pulse?**", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      response,
      json: {
        ...body,
        recent: { ...body.recent, unique_reporters: 0 },
        without_power_by_interval: [2, 0, 1, 0, 0, 0],
      },
    });
  });
  await page.goto("/services?section=reports");
  const choices = page.locator(".ward-shortcuts button");
  await choices.nth(1).click();
  await expect(page.locator(".ward-shortcuts button").nth(1)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("details.area-pulse-details summary").click();
  await expect(page.locator(".pulse-columns strong")).toHaveText([
    "২",
    "০",
    "১",
    "০",
    "০",
    "০",
  ]);
  await expect(page.locator(".pulse-columns i").first()).toHaveCSS(
    "height",
    "48px",
  );
  await expect(page.locator(".pulse-columns i").last()).toHaveCSS(
    "height",
    "0px",
  );
});

test("the shared desktop location control opens from each page and returns keyboard focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of ["/areas", "/notices", "/help", "/login", "/tools"]) {
    await page.goto(path);
    await openSettings(page);
    const picker = page.locator(".area-ribbon .header-area");
    await expect(picker).toBeEnabled();
    await picker.focus();
    await picker.press("Enter");
    const dialog = page.getByRole("dialog", { name: "এলাকা বদলান" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(picker).toBeFocused();
    await expect(
      page.locator("#emergency-contact a[href^='tel:']"),
    ).toHaveCount(2);
  }
});

test("area directory panels stay separate and account forms stay centered", async ({
  page,
}) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/areas");
    const heading = await page.locator(".explorer-hero").boundingBox();
    const search = await page.locator(".explorer-search-panel").boundingBox();
    expect(search!.y - heading!.y - heading!.height).toBeGreaterThanOrEqual(15);
    await page.goto("/login");
    const card = await page.locator(".auth-wrap > .panel").boundingBox();
    const main = await page.locator("#main").boundingBox();
    expect(card!.width).toBeLessThanOrEqual(550);
    const portal = (await page.locator(".auth-wrap").boundingBox())!;
    expect(
      Math.abs(portal.x + portal.width / 2 - main!.x - main!.width / 2),
    ).toBeLessThan(2);
    if (width > 860) {
      const showcase = (await page.locator(".auth-showcase").boundingBox())!;
      expect(showcase.x + showcase.width).toBeLessThan(card!.x);
      const portalRight = portal.x + portal.width + 1;
      expect(card!.x + card!.width).toBeLessThanOrEqual(portalRight);
    } else {
      expect(
        Math.abs(card!.x + card!.width / 2 - portal.x - portal.width / 2),
      ).toBeLessThan(2);
    }
  }
});

test("notice access survives a failed summary and notice refresh", async ({
  page,
}) => {
  for (const path of ["home-summary", "notices?**"])
    await page.route("**/api/" + path, (route) =>
      route.fulfill({ status: 503, json: {} }),
    );
  await page.goto("/");
  await page
    .getByRole("navigation", { name: /এলাকা নির্বাচন|Choose area/ })
    .getByRole("button", { name: /টিলাগ|Tilag/i })
    .click();
  await expect(
    page
      .locator(".coverage-summary")
      .getByRole("button", { name: /আবার চেষ্টা করুন|Retry/ }),
  ).toBeVisible();
  await expect(
    page.locator('main a[href="/notices?neighborhood=Tilagor"]'),
  ).toBeVisible();
});
