import { openArea } from "./area-drawer";
import { test, expect } from "@playwright/test";
test("large saved collection pages preserve selection and activity picker access", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/login");
  await page.getByLabel("ইমেইল", { exact: true }).fill("qa-many@example.com");
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill(process.env.BROWSER_TEST_PASSWORD!);
  await page.getByRole("button", { name: "প্রবেশ করুন", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /, Fictional$/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }),
  ).toBeEnabled();
  const drawer = await openArea(page);
  const chips = drawer.locator(".saved-area-chip");
  await expect(chips).toHaveCount(100);
  await drawer
    .getByRole("button", { name: "আরও সংরক্ষিত এলাকা", exact: true })
    .click();
  await expect(chips).toHaveCount(5);
  await chips.filter({ hasText: "কাল্পনিক QA এলাকা ১০০" }).click();
  await drawer
    .getByRole("button", { name: "ডিফল্ট করুন", exact: true })
    .click();
  await expect(chips).toHaveCount(100);
  await drawer
    .getByRole("button", { name: "আরও সংরক্ষিত এলাকা", exact: true })
    .click();
  await chips.filter({ hasText: "কাল্পনিক QA এলাকা ১০১" }).click();
  await drawer.getByRole("button", { name: "এলাকা নিশ্চিত করুন" }).click();
  await expect(
    page.locator(".selected-area .dashboard-area-copy strong"),
  ).toHaveText("দেখছেন: কাল্পনিক QA এলাকা ১০১");
  await page.goto("/activities");
  await expect(
    page.locator(".selected-area .dashboard-area-copy strong"),
  ).toHaveText("দেখছেন: কাল্পনিক QA এলাকা ১০১");
  await openArea(page);
  await drawer
    .getByRole("button", { name: "আরও সংরক্ষিত এলাকা", exact: true })
    .click();
  await expect(chips).toHaveCount(5);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
