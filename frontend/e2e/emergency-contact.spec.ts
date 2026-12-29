import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 1024, 1440]) {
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
    const [first, second] = await calls.evaluateAll((links) =>
      links.map((link) => {
        const { x, y, width, height } = link.getBoundingClientRect();
        return { x, y, width, height };
      }),
    );
    expect(first.x + first.width).toBeLessThanOrEqual(second.x);
    expect(first.y).toBeCloseTo(second.y);
    expect(first.width).toBeCloseTo(second.width, 1);
    expect(first.height).toBeCloseTo(second.height);
    for (const number of await calls.locator("strong").all()) {
      const fits = await number.evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const text = range.getBoundingClientRect();
        const card = node.parentElement!.getBoundingClientRect();
        return (
          range.getClientRects().length === 1 &&
          text.left >= card.left &&
          text.right <= card.right
        );
      });
      expect(fits).toBe(true);
    }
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
