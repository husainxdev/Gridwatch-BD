import { expect, test, type Page } from "@playwright/test";

async function selectReportArea(page: Page) {
  const search = page.locator("#area-search");
  await search.fill("Browser district alias");
  await page.getByRole("option", { name: /^পরীক্ষামূলক জেলা/ }).click();
  await expect(page.locator(".hero-headline")).toHaveText("পরীক্ষামূলক জেলা");
}

test("guest report retries are idempotent and rapid taps send only one request", async ({
  page,
}) => {
  await page.goto("/");
  await selectReportArea(page);
  const card = page.locator(".report-actions");
  const off = card.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true });
  const on = card.getByRole("button", { name: "বিদ্যুৎ আছে", exact: true });
  await expect(off).toBeEnabled();
  const requests: string[] = [];
  await page.route("**/api/reports/guest", async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body.idempotency_key);
    if (requests.length === 1) {
      await route.abort("failed");
    } else {
      await route.continue();
    }
  });
  await off.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  const confirm = card.getByRole("button", { name: "নিশ্চিত করে পাঠান" });
  await expect(confirm).toBeVisible();
  expect(requests).toHaveLength(0);
  await card.getByRole("button", { name: "বাতিল" }).click();
  expect(requests).toHaveLength(0);
  await off.click();
  await confirm.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(card.getByRole("status")).toBeVisible();
  expect(requests).toHaveLength(1);
  await off.click();
  await confirm.click();
  await expect(card.getByText("রিপোর্ট জমা হয়েছে")).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[0]).toBe(requests[1]);
  await off.click();
  await confirm.click();
  await expect(card.getByRole("status")).toContainText(
    "আপনি ইতিমধ্যে রিপোর্ট করেছেন",
  );
  await on.click();
  await confirm.click();
  await expect(card.getByText("রিপোর্ট জমা হয়েছে")).toBeVisible();
});

test("signed-in home reports use the personal endpoint", async ({ page }) => {
  await page.goto("/register");
  await page.locator("input[name=name]").fill("পরীক্ষামূলক রিপোর্টকারী");
  await page
    .locator("input[name=email]")
    .fill(`step2-${crypto.randomUUID()}@example.com`);
  await page.locator("input[name=password]").fill("step2-test-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
  await page.goto("/");
  await selectReportArea(page);
  const card = page.locator(".report-actions");
  const response = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/reports" &&
      r.request().method() === "POST",
  );
  await card.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }).click();
  await card.getByRole("button", { name: "নিশ্চিত করে পাঠান" }).click();
  expect((await response).status()).toBe(201);
  await expect(card.getByText("রিপোর্ট জমা হয়েছে")).toBeVisible();
});

test("changing area and coming back discards an unconfirmed report", async ({
  page,
}) => {
  await page.goto("/");
  await selectReportArea(page);
  const card = page.locator(".report-actions");
  await card.locator('[data-report="off"]').click();
  const confirm = card.getByRole("button", { name: "নিশ্চিত করে পাঠান" });
  await expect(confirm).toBeVisible();
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const preview = card.locator(".report-preview");
    expect(
      await preview.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    for (const button of await preview.getByRole("button").all())
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (process.env.GW5_CAPTURE)
      await card.screenshot({ path: "/tmp/gw5-report-" + width + ".png" });
  }
  await page.locator(".area-pill").first().click();
  await expect(confirm).toHaveCount(0);
  await selectReportArea(page);
  await expect(confirm).toHaveCount(0);
});
