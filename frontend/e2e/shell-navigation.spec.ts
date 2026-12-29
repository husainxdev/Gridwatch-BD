import { expect, test } from "@playwright/test";
test.use({ serviceWorkers: "block" });
const toggle = '[aria-controls="site-navigation"]';
test("header, footer and dock agree on guest area and active service", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/services?section=reports&neighborhood=Tilagor");
  const reports = "/services?section=reports&neighborhood=Tilagor";
  const notices = "/notices?neighborhood=Tilagor";
  const current = '.grid-nav a[aria-current="page"]';
  await expect(page.locator(current)).toHaveAttribute("href", reports);
  await expect(page.locator(".grid-nav a[href^='/notices']")).toHaveAttribute(
    "href",
    notices,
  );
  const footer = page.locator(".footer-resource-grid");
  await expect(footer.locator("a[href^='/notices']")).toHaveAttribute(
    "href",
    notices,
  );
  await expect(footer.locator("a[href*='section=map']")).toHaveAttribute(
    "href",
    "/services?section=map&neighborhood=Tilagor",
  );
  await page.setViewportSize({ width: 390, height: 840 });
  await expect(
    page.locator(".mobile-dock a[aria-current=page]"),
  ).toHaveAttribute("href", reports);
  await page.locator(toggle).click();
  await page.locator("#site-navigation nav a[href^='/notices']").click();
  await expect(page).toHaveURL(notices);
  await expect(
    page.locator(".mobile-dock a[aria-current=page]"),
  ).toHaveAttribute("href", notices);
  await page.locator(".mobile-dock a[href*='section=map']").click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page).toHaveURL(/section=map/);
  await expect(page.locator(current)).toHaveCount(0);
});
test("keyboard can leave the mobile menu without leaving the popup open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/areas");
  const trigger = page.locator(toggle);
  await trigger.click();
  await page.keyboard.press("Tab");
  await expect(page.locator("#site-navigation nav a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await trigger.press("Shift+Tab");
  await expect(page.locator("#theme-toggle")).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".mobile-dock")).toBeVisible();
});

for (const width of [320, 390, 768, 1280]) {
  test("menu links fit and remain tappable at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/areas");
    if (width === 390 || width === 768)
      await page.locator("#theme-toggle").click();
    await page.locator(toggle).click();
    const menu = page.locator("#site-navigation");
    await expect(menu).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await expect(menu.locator("nav a[aria-current=page]")).toHaveAttribute(
      "href",
      "/areas",
    );
    const bounds = await menu.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    for (const link of await menu
      .locator("nav a, summary, .site-menu-emergency a")
      .all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    if (process.env.SHELL_CAPTURE)
      await page.screenshot({ path: "/tmp/nav3-" + width + ".png" });
    await page.keyboard.press("Escape");
    await expect(page.locator(toggle)).toBeFocused();
    if (process.env.SHELL_CAPTURE)
      await page
        .locator(".footer-columns")
        .screenshot({ path: "/tmp/footer3-" + width + ".png" });
  });
}
