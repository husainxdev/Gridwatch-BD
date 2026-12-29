import { test, expect } from "@playwright/test";

for (const large of [false, true]) {
  test(`public cards and filters fit at ${large ? "125%" : "100%"} text size`, async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (large) {
      await page
        .context()
        .addCookies([
          { name: "gridwatch-language", value: "en", url: baseURL! },
        ]);
      await page.addInitScript(() => {
        localStorage.setItem("gridwatch-font-size", "larger");
        localStorage.setItem("gw_v2_theme", "dark");
      });
    }
    for (const path of [
      "/areas",
      "/help",
      "/sources",
      "/tools",
      "/services?section=reports",
      "/weather",
      "/notices",
    ]) {
      await page.goto(path);
      await expect(page.locator("main h1").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await expect(page.locator("html")).toHaveCSS(
        "font-size",
        large ? "20px" : "16px",
      );
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        const context = path + " at " + width;
        expect
          .soft(
            await page.evaluate(() => document.documentElement.scrollWidth),
            context,
          )
          .toBeLessThanOrEqual(width);
        const menu = page.locator("header [aria-controls=site-navigation]");
        const box = await menu.boundingBox();
        expect.soft(box!.x + box!.width, context).toBeLessThanOrEqual(width);
        const cards = page.locator(
          "main :is(.panel,.explorer-search-panel,.notice-overview):visible",
        );
        const clipped = await cards.evaluateAll((items) =>
          items
            .filter((n) => n.scrollWidth > n.clientWidth + 1)
            .map((n) => n.className),
        );
        expect.soft(clipped, context).toEqual([]);
        if (
          process.env.SIZE_CAPTURE &&
          [320, 390, 768, 1440].includes(width) &&
          ["/areas", "/help"].includes(path)
        ) {
          await page.screenshot({
            path:
              "/tmp/sized-" +
              path.slice(1) +
              "-" +
              width +
              (large ? "-dark" : "") +
              ".png",
          });
        }
        if (path === "/areas") {
          const tabs = page.locator(".explorer-tabs button");
          await expect(tabs).toHaveCount(3);
          const heights = await tabs.evaluateAll((items) =>
            items.map((n) => n.getBoundingClientRect().height),
          );
          expect.soft(Math.min(...heights), context).toBeGreaterThanOrEqual(44);
          if (width <= 390) expect.soft(new Set(heights).size, context).toBe(1);
        }
        if (path === "/help") {
          const steps = await page
            .locator(".help-steps .help-step")
            .evaluateAll((items) =>
              items.map((n) => n.getBoundingClientRect().top),
            );
          expect.soft(steps, context).toHaveLength(3);
          expect.soft(new Set(steps).size, context).toBe(width >= 736 ? 1 : 3);
        }
      }
    }
  });
}
