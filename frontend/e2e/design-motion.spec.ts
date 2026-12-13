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
    const nav = page.getByRole("navigation", { name: "এই পাতায় দ্রুত যান" });
    await expect(nav).toBeVisible();
    for (const link of await nav.getByRole("link").all()) {
      expect(
        await link.evaluate((element) => element.offsetHeight),
      ).toBeGreaterThanOrEqual(48);
    }
    const faqLink = nav.getByRole("link", { name: "সাধারণ প্রশ্ন" });
    await faqLink.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#civic-faq-title")).toBeFocused();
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
    await page.getByRole("link", { name: "উপরে ফিরুন" }).click();
    await expect(page.locator("#main")).toBeFocused();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeLessThan(120);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width < 640) {
      const brand = (await page.locator(".brand").boundingBox())!;
      const settings = (await page.locator(".reading-trigger").boundingBox())!;
      expect(brand.x + brand.width).toBeLessThanOrEqual(settings.x);
      await page.getByRole("button", { name: "মেনু খুলুন" }).click();
      const menu = page.getByRole("dialog", { name: "মেনু", exact: true });
      await expect(
        menu.getByRole("link", { name: "অ্যাকাউন্ট খুলুন" }),
      ).toBeVisible();
      await expect(
        menu.getByRole("link", { name: "প্রবেশ", exact: true }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "মেনু খুলুন" }),
      ).toBeFocused();
    }
    if (width >= 768) {
      const [first, second] = await page
        .locator(".home-section-nav > a")
        .evaluateAll((cards) =>
          cards.map((card) => {
            const { height, top } = card.getBoundingClientRect();
            return { height, top };
          }),
        );
      expect(first.height).toBeCloseTo(second.height);
      expect(first.top).toBeCloseTo(second.top);
    }
  });
}

test("hero plays a visible staged entrance and its planning shortcut works", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const stages = await page.locator(".civic-hero").evaluate((hero) => {
    return [
      ".civic-hero-photo",
      "#home-title > span:first-child",
      "#home-title > span:last-child",
      ".home-area-search",
    ].map((selector) => {
      const element = hero.querySelector(selector)!;
      const style = getComputedStyle(element);
      return {
        name: style.animationName,
        delay: parseFloat(style.animationDelay),
        duration: parseFloat(style.animationDuration),
        frames: (
          element.getAnimations()[0]?.effect as KeyframeEffect | undefined
        )
          ?.getKeyframes()
          .map(({ opacity, transform }) => ({ opacity, transform })),
      };
    });
  });
  expect(stages[0].name).toBe("civic-hero-photo-in");
  expect(stages[0].duration).toBeGreaterThanOrEqual(1);
  for (let i = 1; i < stages.length; i++) {
    expect(stages[i].name).toBe("civic-hero-title-in");
    expect(stages[i].duration).toBeGreaterThanOrEqual(0.5);
    expect(stages[i].delay).toBeGreaterThanOrEqual(stages[i - 1].delay);
    // The animation may have finished while the browser loaded other resources.
    if (stages[i].frames) {
      expect(stages[i].frames?.[0].transform).toBe("translateY(28px)");
      expect(stages[i].frames?.[0].opacity).toBe("0.25");
    }
  }
  await page
    .locator(".home-section-nav")
    .getByRole("link", { name: "কাজের পরিকল্পনা" })
    .click();
  await expect(page).toHaveURL(/\/activities(?:\?|$)/);
  await expect(
    page.getByRole("heading", { name: "অ্যাকাউন্টে প্রবেশ" }),
  ).toBeVisible();
  await page.goto("/notices");
  await expect(page.locator(".ui-page-banner .ui-page-title")).toHaveCSS(
    "animation-name",
    "civic-enter",
  );
});

test("scroll reveals are finite and do not move the document layout", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".notice-source-state")).toBeVisible();
  // Measure the scroll animation after async session/area placeholders settle.
  await expect(
    page.locator(".home-area-search-form .btn-primary"),
  ).toBeEnabled();
  await expect(page.locator(".quick-report .skeleton-line")).toHaveCount(0);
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
  await expect(steps.first()).toHaveAttribute("data-motion", "entered");
  if (await page.evaluate(() => CSS.supports("animation-timeline: scroll()"))) {
    await expect
      .poll(() =>
        page.locator(".civic-header").evaluate((header) => {
          const transform = getComputedStyle(header, "::after").transform;
          return transform === "none" ? 0 : new DOMMatrixReadOnly(transform).a;
        }),
      )
      .toBeGreaterThan(0);
  }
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
      ".civic-hero-photo",
      "#home-title span",
      ".home-section-nav",
    ]) {
      await expect(page.locator(selector).first()).toHaveCSS(
        "animation-name",
        "none",
      );
    }
    const link = page
      .getByRole("navigation", { name: "এই পাতায় দ্রুত যান" })
      .getByRole("link", { name: "কীভাবে কাজ করে" });
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#civic-how-title")).toBeFocused();
    const style = await page
      .locator(".civic-how li")
      .first()
      .evaluate((element) => ({
        animation: getComputedStyle(element).animationName,
        opacity: getComputedStyle(element).opacity,
        scroll: getComputedStyle(document.documentElement).scrollBehavior,
      }));
    expect(style).toEqual({ animation: "none", opacity: "1", scroll: "auto" });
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
  await page
    .context()
    .addCookies([
      {
        name: "gridwatch_csrf",
        value: "ui-fixture",
        url: "http://localhost:15173",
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
  const bell = page.getByRole("link", { name: "নোটিফিকেশন, ২টি অপঠিত" });
  await expect(bell).toBeVisible();
  const boxes = await Promise.all(
    [
      ".brand",
      ".reading-trigger",
      ".notification-bell",
      ".civic-mobile-toggle",
    ].map((selector) => page.locator(selector).boundingBox()),
  );
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i - 1]!.x + boxes[i - 1]!.width).toBeLessThanOrEqual(
      boxes[i]!.x,
    );
  }
  await page.getByRole("button", { name: "মেনু খুলুন" }).click();
  const menu = page.getByRole("dialog", { name: "মেনু", exact: true });
  await expect(
    menu.getByText("নমুনা ব্যবহারকারী", { exact: true }),
  ).toBeVisible();
  await expect(
    menu.getByRole("button", { name: "লগআউট", exact: true }),
  ).toBeVisible();
});
