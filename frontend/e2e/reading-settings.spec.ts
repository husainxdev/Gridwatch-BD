import { expect, test, type Page } from "@playwright/test";

async function revealSettings(page: Page) {
  await page.getByRole("button", { name: "মেনু খুলুন" }).click();
  await page.locator("#site-navigation .site-menu-more summary").click();
}

for (const width of [320, 375]) {
  test(`reading settings fit and work by keyboard at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/");
    await revealSettings(page);
    const trigger = page.locator(".reading-trigger");
    const panel = page.getByRole("dialog", { name: "পড়ার সুবিধা" });
    const close = panel.getByRole("button", { name: "সেটিংস বন্ধ করুন" });
    await expect(trigger).toBeVisible();
    await expect(trigger).toBeEnabled();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(panel).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(close).toBeFocused();
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(12);
    expect(box.x + box.width).toBeLessThanOrEqual(width - 12);
    expect(720 - box.y - box.height).toBeCloseTo(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await expect(
      panel.getByRole("button", { name: "অ− লেখা ছোট করুন" }),
    ).toHaveAttribute("aria-disabled", "true");
    for (const button of await panel.getByRole("button").all()) {
      const control = (await button.boundingBox())!;
      expect(control.height).toBeGreaterThanOrEqual(48);
      expect(control.x).toBeGreaterThanOrEqual(box.x + 16);
      expect(control.x + control.width).toBeLessThanOrEqual(
        box.x + box.width - 16,
      );
    }
    await page.keyboard.press("Shift+Tab");
    await expect(
      panel.getByRole("button", { name: "123", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      panel.getByRole("button", { name: "123", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(
      panel.getByRole("button", { name: "অ+ লেখা বড় করুন" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute(
      "data-font-size",
      "large",
    );
    await page.keyboard.press("Tab");
    await expect(
      panel.getByRole("switch", { name: "লাইট মোড", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Space");
    await expect(
      panel.getByRole("switch", { name: "লাইট মোড", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await page.reload();
    await revealSettings(page);
    await expect(page.locator("html")).toHaveAttribute("data-low-data", "true");
    await expect(page.locator("html")).toHaveAttribute(
      "data-font-size",
      "large",
    );
    await expect(trigger).toBeVisible();
    await expect(trigger).toBeEnabled();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(
      panel.getByRole("button", { name: "123", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(close).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(trigger).toBeFocused();
  });
}

test("desktop settings fit beside the menu and dismiss on backdrop click", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 720 });
  await page.goto("/");
  await revealSettings(page);
  const trigger = page.locator(".reading-trigger");
  await trigger.click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  const anchor = (await trigger.boundingBox())!;
  const box = (await panel.boundingBox())!;
  expect(box.y).toBeLessThanOrEqual(anchor.y + anchor.height + 8);
  expect(box.y).toBeGreaterThanOrEqual(12);
  expect(box.y + box.height).toBeLessThanOrEqual(720);
  expect(box.x + box.width).toBeLessThanOrEqual(900 - 12);
  await page.mouse.click(5, 690);
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
});
