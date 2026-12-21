import { openSettings } from "./site-menu";
import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test.beforeEach(async ({ page }) => {
  // Deterministic unavailable-source state; no fabricated public records.
  await page.route("**/api/**", (route) =>
    route.fulfill({ status: 503, json: { detail: "Unavailable" } }),
  );
});

for (const width of [320, 375, 768, 1440]) {
  test(`section navigation and cards fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const banner = page.getByRole("banner");
    await openSettings(page);
    const index = banner.getByRole("navigation");
    await expect(index).toBeVisible();
    const links = index.getByRole("link");
    await expect(links).toHaveCount(6);
    for (const link of await links.all()) {
      await expect(link).toBeVisible();
      const box = (await link.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
    await expect(
      banner.getByRole("link", { name: "অ্যাকাউন্ট খুলুন" }),
    ).toBeVisible();
    await expect(
      banner.getByRole("link", { name: "লগইন", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      banner.getByRole("button", { name: "মেনু খুলুন" }),
    ).toBeFocused();
    const brand = (await banner.locator(".brand").boundingBox())!;
    expect(brand.x + brand.width).toBeLessThanOrEqual(
      (await banner.locator("#lang-toggle").boundingBox())!.x,
    );
    await page.goto("/services?section=help");
    await expect(page.locator(".civic-faq details").first()).toHaveAttribute(
      "open",
      "",
    );
    const question = page.locator(".civic-faq summary").nth(1);
    await question.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".civic-faq details").nth(1)).toHaveAttribute(
      "open",
      "",
    );
    await question.press("Home");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await expect(page.locator(".civic-how li")).toHaveCount(3);
    for (const step of await page.locator(".civic-how li").all())
      expect((await step.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  });
}

test("homepage heading enters once and keyboard planning shortcut opens the sign-in return route", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toBeVisible();
  await expect(title).toHaveCSS("animation-name", "gridwatch-heading-in");
  await expect(title).toHaveCSS("animation-duration", "0.42s");
  await title.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  await expect(title).toHaveCSS("opacity", "1");
  await openSettings(page);
  await page
    .getByRole("banner")
    .getByRole("link", { name: "কাজের সময়" })
    .press("Enter");
  await expect(page).toHaveURL(/\/login\?/);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/activities");
});

test("scroll reveals are finite and do not move the document layout", async ({
  page,
}) => {
  await page.goto("/services?section=help");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".civic-how li")).toHaveCount(3);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.evaluate(() => {
    Object.assign(window, { motionShifts: 0 });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        };
        if (!shift.hadRecentInput)
          (window as Window & { motionShifts: number }).motionShifts +=
            shift.value;
      }
    }).observe({ type: "layout-shift" });
  });
  const steps = page.locator(".civic-how li");
  await steps.first().scrollIntoViewIfNeeded();
  await expect(steps.first()).toBeInViewport();
  await expect(steps.first()).toBeVisible();
  await expect(page.getByRole("banner")).toBeInViewport();
  await steps.first().evaluate(async (element) => {
    await Promise.all(
      element.getAnimations().map((animation) => animation.finished),
    );
  });
  expect(
    await steps
      .first()
      .evaluate((element) => getComputedStyle(element).animationIterationCount),
  ).toBe("1");
  expect(
    await page.evaluate(
      () => (window as Window & { motionShifts: number }).motionShifts,
    ),
  ).toBe(0);
});

for (const mode of ["reduced", "low-data"] as const) {
  test(`${mode} disables motion while keyboard navigation still works`, async ({
    page,
  }) => {
    if (mode === "reduced")
      await page.emulateMedia({ reducedMotion: "reduce" });
    else
      await page.addInitScript(() =>
        localStorage.setItem("gridwatch-low-data", "1"),
      );
    await page.goto("/");
    if (mode === "low-data")
      await expect(page.locator("html")).toHaveAttribute(
        "data-low-data",
        "true",
      );
    for (const selector of [
      ".page-title",
      ".verdict-bridge-backdrop",
      ".hero-headline",
    ])
      await expect(page.locator(selector).first()).toHaveCSS(
        "animation-name",
        "none",
      );
    await openSettings(page);
    await page
      .getByRole("banner")
      .getByRole("link", { name: "সব সেবা" })
      .press("Enter");
    const nav = page.getByRole("navigation", { name: "সেবা বাছুন" });
    await nav.getByRole("link", { name: "মানচিত্র" }).press("Enter");
    await expect(page.locator(".civic-city-map")).toBeVisible();
    await nav.getByRole("link", { name: "সহায়তা" }).press("Enter");
    const style = await page
      .locator(".civic-how li")
      .first()
      .evaluate((element) => ({
        animation: getComputedStyle(element).animationName,
        opacity: getComputedStyle(element).opacity,
        scroll: getComputedStyle(document.documentElement).scrollBehavior,
      }));
    expect(style).toEqual({ animation: "none", opacity: "1", scroll: "auto" });
    await openSettings(page);
    await page.locator(".reading-trigger").click();
    await expect(
      page.getByRole("dialog", { name: "পড়ার সুবিধা" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".reading-trigger")).toBeFocused();
  });
}

test("signed-in mobile header preserves the bell and exposes account actions in the menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.context().addCookies([
    {
      name: "gridwatch_csrf",
      value: "ui-fixture",
      url: new URL("/", test.info().project.use.baseURL).href,
    },
  ]);
  await page.route("**/api/auth/refresh", (route) =>
    route.fulfill({
      json: {
        access_token: "test-ui-session",
        user: {
          id: "ui-user",
          display_name: "নমুনা ব্যবহারকারী",
          role: "user",
          email: "ui@example.test",
        },
      },
    }),
  );
  await page.route("**/api/notifications/unread", (route) =>
    route.fulfill({ json: { unread: 2 } }),
  );
  await page.goto("/");
  await openSettings(page);
  const menu = page.getByRole("banner");
  const bell = menu.getByRole("link", { name: "নোটিফিকেশন, ২টি অপঠিত" });
  await expect(bell).toBeVisible();
  const controls = menu.locator(".top-actions > button, .site-menu > button");
  await expect(controls).toHaveCount(3);
  let right =
    (await menu.locator(".brand").boundingBox())!.x +
    (await menu.locator(".brand").boundingBox())!.width;
  for (const control of await controls.all()) {
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(right);
    right = box.x + box.width;
  }
  expect(right).toBeLessThanOrEqual(320);
  await expect(menu.locator('a[href="tel:999"]')).toBeVisible();
  await expect(menu.locator(".reading-trigger")).toBeVisible();
  await expect(menu.locator('a[href="/dashboard"]')).toBeVisible();
  await expect(
    menu.getByRole("button", { name: "লগআউট", exact: true }),
  ).toBeVisible();
});
