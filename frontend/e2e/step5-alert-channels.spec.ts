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

test("background push opt-in and opt-out use a device subscription", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["notifications"]);
  await page.addInitScript(() => {
    let active = localStorage.getItem("test-push-device") === "1";
    const endpoint = "https://fcm.googleapis.com/fcm/send/test-browser";
    const sub = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: "test", auth: "test" } }),
      unsubscribe: async () => {
        active = false;
        localStorage.removeItem("test-push-device");
        return true;
      },
    };
    Object.defineProperty(PushManager.prototype, "getSubscription", {
      value: async () => (active ? sub : null),
    });
    Object.defineProperty(PushManager.prototype, "subscribe", {
      value: async () => {
        active = true;
        localStorage.setItem("test-push-device", "1");
        return sub;
      },
    });
  });
  let subscribed = false;
  let subscribeCalls = 0;
  let unsubscribeCalls = 0;
  await page.route("**/api/alert-channels/push**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/subscribe")) {
      subscribed = true;
      subscribeCalls++;
    } else if (path.endsWith("/unsubscribe")) {
      subscribed = false;
      unsubscribeCalls++;
    }
    await route.fulfill({
      json: path.endsWith("/push")
        ? { configured: true, public_key: "BA" }
        : { enabled: subscribed },
    });
  });
  await page.goto("/register");
  await page.getByLabel("নাম", { exact: true }).fill("Push test");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill(`push-${crypto.randomUUID()}@example.com`);
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill("SecurePushTest123!");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(page.getByRole("heading", { name: /, Push$/ })).toBeVisible();
  await page.goto("/notifications/settings");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const push = page.getByRole("switch", {
    name: "ব্যাকগ্রাউন্ড পুশ নোটিফিকেশন",
  });
  await expect(push).not.toBeChecked();
  await push.click();
  await expect(push).toBeChecked();
  expect(subscribeCalls).toBe(1);
  await page.reload();
  await expect(push).toBeChecked();
  await push.click();
  await expect(push).not.toBeChecked();
  expect(unsubscribeCalls).toBe(1);
});
