import { expect, test } from "@playwright/test";

test.describe("GridWatch BD National Grid Telemetry (/grid)", () => {
  test("renders KPIs, toggles BN/EN, persists URL filter state, and supports keyboard chart focus", async ({
    page,
  }) => {
    await page.goto("/grid?compare=peak&q=DESCO");

    // 1. KPIs render
    await expect(
      page.getByRole("region", { name: "Key Grid Indicators" }),
    ).toBeVisible();

    // 2. URL filter state persists across reload
    await expect(page.locator("#gw-distributor-search")).toHaveValue("DESCO");
    await page.reload();
    await expect(page).toHaveURL(/compare=peak/);
    await expect(page).toHaveURL(/q=DESCO/);
    await expect(page.locator("#gw-distributor-search")).toHaveValue("DESCO");

    // 3. BN/EN toggle updates document language
    const initialLang = await page.locator("html").getAttribute("lang");
    const langBtn = page.getByRole("button", {
      name: initialLang === "bn" ? "Switch to English" : "বাংলায় দেখুন",
    });
    await langBtn.click();
    const nextLang = await page.locator("html").getAttribute("lang");
    expect(nextLang).not.toBe(initialLang);

    // 4. Keyboard navigation reaches chart controls
    const chartSvg = page.locator("svg[role='img']").first();
    if (await chartSvg.isVisible()) {
      await chartSvg.focus();
      await expect(chartSvg).toBeFocused();
      await page.keyboard.press("ArrowRight");
    }
  });

  test("mobile viewport has zero horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/grid");
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
  });
});
