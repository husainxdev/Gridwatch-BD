import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, serviceWorkers: "block" });

test("homepage shows one localized retry state on notice failure", async ({
  page,
}) => {
  await page.route("**/api/notices?**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ detail: "The request could not be completed." }),
    }),
  );
  await page.goto("/");
  const board = page.locator("#area-overview");
  await expect(board.getByRole("status")).toHaveCount(1);
  await expect(
    board.getByRole("button", { name: "আবার চেষ্টা করুন" }),
  ).toBeVisible();
  await expect(board).toContainText("এখনো কোনো উৎস থেকে তথ্য আনা হয়নি।");
  await expect(board).not.toContainText("The request");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
