import { expect, test } from "@playwright/test";

for (const width of [320, 1440]) {
  test(`account navigation, profile and logout at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/login?next=%2Fdashboard");
    if (width === 320) await page.locator("#theme-toggle").click();
    const access = page.locator(".guest-access");
    await expect(access.getByRole("link")).toHaveCount(2);
    await access.locator('a[href^="/register"]').click();
    await expect(page).toHaveURL(/register\?next=%2Fdashboard/);
    await page.locator('.auth-links a[href^="/login"]').click();
    await expect(page).toHaveURL(/login\?next=%2Fdashboard/);
    await page.locator('.auth-links a[href^="/register"]').click();
    const email = `ui-${crypto.randomUUID()}@example.com`;
    await page.locator("input[name=name]").fill("GridWatch Tester");
    await page.locator("input[name=email]").fill(email);
    await page.locator("input[name=password]").fill(crypto.randomUUID());
    await page.locator("form .btn-primary").click();
    await expect(page).toHaveURL(/\/dashboard/);
    const avatar = page.getByRole("button", { name: "আমার অ্যাকাউন্ট" });
    await avatar.focus();
    await page.keyboard.press("Enter");
    const menu = page.locator("#account-popup");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(menu.getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "আমার প্রোফাইল" });
    await expect(dialog).toContainText(email);
    await expect(dialog).toContainText("GridWatch Tester");
    await expect(dialog).toContainText("ব্যবহারকারী");
    const box = (await dialog.boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - 425)).toBeLessThan(2);
    await page.keyboard.press("Escape");
    await expect(avatar).toBeFocused();
    await avatar.click();
    await menu.getByRole("button", { name: "লগআউট" }).click();
    await expect(avatar).toHaveCount(0);
    await expect(page.locator("input[name=email]")).toBeVisible();
  });
}
