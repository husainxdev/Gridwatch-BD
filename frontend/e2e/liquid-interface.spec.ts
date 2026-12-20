import { expect, test } from "@playwright/test";

test("the responsive overview keeps navigation and reading preferences usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?preview=sample");
  await expect(page.locator(".topbar-inner > nav")).toHaveCount(0);
  await expect(page.locator(".hero-headline")).toContainText("জিন্দাবাজার");
  await expect(page.locator(".hero-consensus")).toContainText(
    "নির্ভরযোগ্যতা উচ্চ",
  );
  await expect(page.locator(".hero-card .btn-share")).toBeVisible();
  await expect(page.locator(".verdict-status-line")).toHaveText("বিদ্যুৎ আছে");
  await expect(page.locator(".search-icon")).toBeVisible();
  await expect(page.locator(".nearby-votes").first()).toHaveText("১৩/১৫ একমত");
  await expect(page.locator(".progress-bar")).toHaveCSS(
    "background-image",
    "linear-gradient(90deg, rgb(219, 52, 120), rgb(8, 125, 157))",
  );
  await page.locator("#theme-toggle").click();
  await expect(page.locator(".progress-bar")).toHaveCSS(
    "background-image",
    "linear-gradient(90deg, rgb(255, 114, 181), rgb(89, 213, 237))",
  );
  await expect(page.locator(".area-pill.active")).toHaveCSS(
    "background-color",
    "rgb(248, 250, 252)",
  );
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "মেনু খুলুন" }).click();
  await expect(page.locator("#site-navigation nav a")).toHaveCount(6);
  await expect(
    page.locator("#site-navigation nav a[aria-current=page]"),
  ).toHaveAttribute("href", "/");
  await expect(
    page.locator('#site-navigation a[href="tel:16200"]'),
  ).toBeVisible();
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
