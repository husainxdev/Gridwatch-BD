import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1440]) {
  test(`emergency contact links and layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const section = page.locator("#emergency-contact");
    await expect(section).toBeVisible();
    await expect(section.getByRole("heading", { level: 2 })).toHaveText(
      /জরুরি যোগাযোগ/,
    );
    await expect(section.locator(".emergency-hero")).toHaveCount(0);
    await expect(section.locator(".emergency-floating-panel")).toHaveCount(0);
    const calls = section.locator(".emergency-nums a");
    await expect(calls).toHaveCount(2);
    const first = (await calls.first().boundingBox())!;
    const second = (await calls.last().boundingBox())!;
    expect(
      first.x + first.width <= second.x || first.y + first.height <= second.y,
    ).toBe(true);
    await section.locator(".footer-safety summary").click();
    for (const number of ["999", "16200"]) {
      const link = section.locator(`a[href="tel:${number}"]`);
      await expect(link).toHaveCount(1);
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(48);
    }
    await expect(section.locator(".emergency-official a")).toHaveCount(3);
    const layout = await section.evaluate((element) => ({
      width: element.clientWidth,
      scroll: element.scrollWidth,
    }));
    expect(layout.scroll).toBeLessThanOrEqual(layout.width);
  });
}
