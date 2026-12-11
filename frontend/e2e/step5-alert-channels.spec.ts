import { test, expect } from "@playwright/test";

test("browser alerts require consent and email stays off without provider", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["notifications"]);
  await page.goto("/register");
  await page.getByLabel("নাম", { exact: true }).fill("Alert test");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill(`alerts-${crypto.randomUUID()}@example.com`);
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill("SecureAlertTest123!");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(page.getByRole("heading", { name: /, Alert$/ })).toBeVisible();
  await page.goto("/notifications/settings");
  const browser = page.getByRole("switch", { name: "ব্রাউজার নোটিফিকেশন" });
  const email = page.getByRole("switch", { name: "ইমেইল নোটিফিকেশন" });
  await expect(browser).not.toBeChecked();
  await expect(email).toBeDisabled();
  await expect(page.getByText("ইমেইল সেবা এখনো চালু করা হয়নি।")).toBeVisible();
  await browser.click();
  await expect(browser).toBeChecked();
  await page.reload();
  await expect(browser).toBeChecked();
  await browser.click();
  await expect(browser).not.toBeChecked();
  await page.reload();
  await expect(browser).not.toBeChecked();
});
