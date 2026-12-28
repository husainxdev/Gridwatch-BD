import { expect, test } from "@playwright/test";

test("the responsive overview keeps navigation and reading preferences usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?preview=sample");
  const quick = page.getByRole("navigation", { name: "দ্রুত লিংক" });
  await expect(quick).toBeVisible();
  await expect(quick.getByRole("link")).toHaveCount(4);
  await expect(page.locator(".hero-headline")).toContainText("জিন্দাবাজার");
  await expect(page.locator(".hero-consensus")).toContainText(
    "নির্ভরযোগ্যতা উচ্চ",
  );
  await expect(page.locator(".hero-card .btn-share")).toBeVisible();
  await expect(page.locator(".verdict-status-line")).toHaveText(
    "রিপোর্ট অনুযায়ী বিদ্যুৎ আছে",
  );
  await expect(page.locator(".search-icon")).toBeVisible();
  await expect(page.locator(".hero-consensus")).toContainText(
    "১৫ জনের মধ্যে ১৩ জন একমত",
  );
  const hero = page.locator(".hero-card");
  const light = await hero.evaluate((el) => getComputedStyle(el).background);
  await page.locator("#theme-toggle").click();
  await expect
    .poll(() => hero.evaluate((el) => getComputedStyle(el).background))
    .not.toBe(light);
  await expect(page.locator(".area-pill.active")).toHaveCSS(
    "background-color",
    "rgb(145, 188, 255)",
  );
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(quick).toBeHidden();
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
  await expect(page.locator(".hero-card")).toHaveCSS("backdrop-filter", "none");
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
