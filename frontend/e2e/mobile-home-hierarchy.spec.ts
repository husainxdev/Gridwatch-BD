import { expect, test, type Locator } from "@playwright/test";

test.use({ serviceWorkers: "block" });

async function boxes(locators: Locator[]) {
  return Promise.all(
    locators.map(async (loc) => {
      const box = await loc.boundingBox();
      expect(box).not.toBeNull();
      return box!;
    }),
  );
}

test.beforeEach(async ({ page }) => {
  // Local preview only. No real community submissions or upstream data.
  await page.route("**/api/**", (route) =>
    route.fulfill({ status: 503, json: { detail: "Test source unavailable" } }),
  );
});

for (const width of [360, 375, 390, 430]) {
  for (const theme of ["light", "dark"] as const) {
    test(`home reporting fits at ${width}px in ${theme} mode`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.goto("/?preview=live");
      if (theme === "dark") {
        const toggle = page.getByRole("button", {
          name: "রাতের মোড",
          exact: true,
        });
        await expect(async () => {
          if (
            (await page.locator("html").getAttribute("data-theme")) === "light"
          ) {
            await toggle.click({ timeout: 1500 });
          }
          await expect(page.locator("#gw")).toHaveAttribute(
            "data-theme",
            "dark",
            {
              timeout: 1000,
            },
          );
        }).toPass({ timeout: 10000 });
      }
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.locator("#gw")).toHaveAttribute("data-theme", theme);
      await page.evaluate(() => document.fonts.ready);
      const card = page.locator("#area-status-view");
      const report = card.locator(".report-actions > button");
      const utility = card.locator(".home-status-utilities > button");
      await expect(card.getByText("LIVE", { exact: true })).toHaveCount(0);
      await expect(card.locator(".verdict-live-badge")).toHaveText(
        "যাচাই হয়নি",
      );
      await expect(card.locator("[data-provenance]")).toContainText(
        "রিপোর্ট ও নোটিশ যাচাই করা যায়নি",
      );
      await expect(card.locator(".verdict-sylhet-clock")).toBeVisible();
      await expect(card.locator(".verdict-bridge-silhouette")).toBeAttached();
      await expect(page.locator(".verdict-divider-orbit")).toHaveCount(0);
      await expect(page.locator(".area-status-legend li")).toHaveCount(3);
      await expect(page.locator(".neighborhood-pill").first()).toHaveAttribute(
        "aria-describedby",
        /^home-chip-status-/,
      );
      await expect(report).toHaveCount(3);
      await expect(utility).toHaveCount(3);
      await expect(report.nth(0)).toHaveText("বিদ্যুৎ আছে");
      await expect(report.nth(1)).toHaveText("বিদ্যুৎ নেই");
      await expect(report.nth(2)).toHaveText("এখনো আসেনি");
      const [prompt, live, refresh] = await boxes([
        card.locator(".report-prompt"),
        card.locator(".verdict-live-badge"),
        card.locator(".btn-refresh"),
      ]);
      const headline = page.locator(".verdict-page-head .page-title");
      const textBox = await headline.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = [...range.getClientRects()];
        return {
          rows: new Set(lines.map((r) => r.y)).size,
          right: Math.max(...lines.map((r) => r.right)),
          gradient: getComputedStyle(el).backgroundImage,
        };
      });
      expect(textBox.rows).toBe(1);
      expect(textBox.right).toBeLessThan(width);
      if (theme === "light")
        expect(textBox.gradient).toContain("linear-gradient");
      const refreshButton = card.locator(".btn-refresh");
      expect(refresh.height).toBeGreaterThanOrEqual(44);
      await expect(refreshButton).toHaveCSS("border-radius", "999px");
      await expect(refreshButton.locator("svg")).toHaveCSS("width", "14px");
      await expect(card).toHaveCSS("border-top-width", "1px");
      await expect(card).toHaveCSS("border-right-width", "1px");
      await expect(card).not.toHaveCSS("box-shadow", "none");
      await expect(card).toHaveCSS(
        "background-color",
        theme === "dark" ? "rgb(17, 36, 68)" : "rgb(255, 255, 255)",
      );
      await expect(card).not.toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
      for (const button of await report.all()) {
        const label = await button.evaluate((el) => {
          const text = [...el.childNodes].find(
            (node) =>
              node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
          );
          if (!text) throw new Error("Missing report label");
          const range = document.createRange();
          range.selectNodeContents(text);
          const lines = [...range.getClientRects()];
          const outer = el.getBoundingClientRect();
          return {
            rows: new Set(lines.map((r) => r.y)).size,
            left: Math.min(...lines.map((r) => r.left)) - outer.left,
            right: outer.right - Math.max(...lines.map((r) => r.right)),
          };
        });
        expect(label.rows).toBe(1);
        expect(label.left).toBeGreaterThanOrEqual(8);
        expect(label.right).toBeGreaterThanOrEqual(8);
      }
      const primary = await boxes(await report.all());
      const secondary = await boxes(await utility.all());
      const gap = primary[0].y - prompt.y - prompt.height;
      expect(gap).toBeGreaterThanOrEqual(8);
      expect(gap).toBeLessThanOrEqual(12);
      expect(
        Math.abs(live.y + live.height / 2 - refresh.y - refresh.height / 2),
      ).toBeLessThanOrEqual(1);
      for (const b of primary) {
        expect(b.height).toBeGreaterThanOrEqual(68);
        expect(Math.abs(b.width - primary[0].width)).toBeLessThan(1);
        expect(Math.abs(b.y - primary[0].y)).toBeLessThan(1);
      }
      for (const b of secondary) {
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(b.width - secondary[0].width)).toBeLessThan(1);
      }
      expect(secondary[0].y).toBeGreaterThan(primary[0].y + primary[0].height);
      expect(
        Math.abs(
          secondary[2].x + secondary[2].width - primary[2].x - primary[2].width,
        ),
      ).toBeLessThan(1);
      const colors = await report.evaluateAll((buttons) =>
        buttons.map((button) => getComputedStyle(button).backgroundColor),
      );
      expect(new Set(colors).size).toBe(3);
      await expect(card).toHaveCSS("backdrop-filter", "blur(12px)");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    });
  }
}

test("report, pin, alert, refresh and share still work in the sample", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.route("**/api/notices?**", (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, page_size: 3 } }),
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
  });
  await page.goto("/?preview=sample&neighborhood=Zindabazar");
  const card = page.locator("#area-status-view");
  await expect(card).toHaveAttribute("data-sample", "true");
  await expect(
    page.locator(".neighborhood-pill[aria-pressed=true]"),
  ).toHaveCount(1);
  const button = card.locator(".btn-report[data-report=off]");
  await button.hover();
  await expect(button).toHaveCSS("background-color", "rgb(252, 225, 231)");
  await button.click();
  await expect(card.locator(".report-result")).toContainText("নমুনা রিপোর্ট");
  const pin = card.locator("#btn-pin");
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await card.locator("#btn-alert").click();
  await expect(page.locator(".alert-backdrop")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".alert-backdrop")).toBeHidden();
  await card.locator(".btn-share").click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("preview=sample");
  await card.locator(".btn-refresh").click();
  await expect(card.locator(".btn-refresh")).toContainText("এইমাত্র");
});

test("live refresh still refetches data without submitting a report", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  let noticeRequests = 0;
  await page.route("**/api/notices?**", (route) => {
    noticeRequests++;
    return route.fulfill({
      json: { items: [], total: 0, page: 1, page_size: 3 },
    });
  });
  await page.goto("/?preview=live");
  await expect.poll(() => noticeRequests).toBeGreaterThanOrEqual(1);
  const before = noticeRequests;
  await page.locator("#area-status-view .btn-refresh").click();
  await expect.poll(() => noticeRequests).toBeGreaterThan(before);
});

test("district list and map lead to the same areas with keyboard access", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  const map = page.locator("#sylhet-neighborhood-map");
  const toggle = map.locator("summary");
  await toggle.focus();
  await page.keyboard.press("Enter");
  const links = map.locator("li a");
  await expect(links).toHaveCount(14);
  await page.keyboard.press("Tab");
  await expect(links.first()).toBeFocused();
  const destinations = await map
    .locator("a[data-region]")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("href")));
  expect(
    await links.evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute("href")),
    ),
  ).toEqual(destinations);
  expect(
    await links.evaluateAll((nodes) =>
      nodes.every((n) => n.getBoundingClientRect().height >= 44),
    ),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
