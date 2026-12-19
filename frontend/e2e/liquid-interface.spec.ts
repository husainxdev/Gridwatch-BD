import { expect, test } from "@playwright/test";

test("the responsive overview keeps navigation and reading preferences usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/?preview=sample");
  await expect(page.locator(".desktop-nav")).toBeVisible();
  await expect(page.locator(".hero-headline")).toContainText("জিন্দাবাজার");
  await expect(page.locator(".hero-consensus")).toContainText(
    "নির্ভরযোগ্যতা উচ্চ",
  );
  await expect(page.locator(".hero-card .btn-share")).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.locator(".desktop-nav")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await page.getByRole("button", { name: "মেনু খুলুন" }).click();
  await page.locator(".site-menu-more summary").click();
  await page.getByRole("button", { name: "পড়ার সুবিধা" }).click();
  await page.getByRole("switch", { name: "লাইট মোড" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-low-data", "true");
  expect(
    await page
      .locator(".hero-card")
      .evaluate((element) => getComputedStyle(element).backdropFilter),
  ).toBe("none");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-low-data", "true");
});

test("login shows the supported form and a guest link on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/login");
  await expect(page.locator("input[type=email]")).toBeVisible();
  await expect(page.locator(".auth-showcase")).toBeHidden();
  await expect(page.locator(".account-security")).toHaveCount(0);
  await page.getByRole("button", { name: "ফোন ও ওটিপি" }).click();
  await expect(
    page.getByRole("button", { name: "ওটিপি পাঠান" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("link", { name: "লগইন ছাড়াই দেখুন →" }),
  ).toHaveAttribute("href", "/");
  await page.getByRole("button", { name: "ইমেইল", exact: true }).click();
  await expect(page.locator("input[type=email]")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
});
