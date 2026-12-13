import { expect, test, type Page } from "@playwright/test";

async function selectReportArea(page: Page) {
  const search = page.getByRole("search");
  await search
    .getByLabel("এলাকার নাম", { exact: true })
    .fill("Browser district alias");
  await search.getByRole("button", { name: "খুঁজুন", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "এলাকা বদলান" });
  await drawer
    .getByRole("listbox")
    .getByRole("option", { name: /^পরীক্ষামূলক জেলা/ })
    .click();
  await drawer.getByRole("button", { name: "এই এলাকা বেছে নিন" }).click();
  await expect(drawer).toHaveCount(0);
}

test("guest report retries are idempotent and rapid taps send only one request", async ({
  page,
}) => {
  await page.goto("/");
  await selectReportArea(page);
  const card = page.locator(".quick-report");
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
  await expect(card.getByRole("alert")).toBeVisible();
  expect(requests).toHaveLength(1);
  await off.click();
  await expect(
    card.getByText("ধন্যবাদ, আপনার সংযোগের রিপোর্ট জমা হয়েছে।"),
  ).toBeVisible();
  await expect(card.getByRole("status")).toContainText(
    /পরীক্ষামূলক জেলা.*বিদ্যুৎ নেই/,
  );
  expect(requests).toHaveLength(2);
  expect(requests[0]).toBe(requests[1]);
  await off.click();
  await expect(card.getByRole("alert")).toContainText(
    "আপনি ইতিমধ্যে রিপোর্ট করেছেন",
  );
  await on.click();
  await expect(
    card.getByText("ধন্যবাদ, আপনার সংযোগের রিপোর্ট জমা হয়েছে।"),
  ).toBeVisible();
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
  const card = page.locator(".quick-report");
  const response = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/reports" &&
      r.request().method() === "POST",
  );
  await card.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }).click();
  expect((await response).status()).toBe(201);
  await expect(
    card.getByText("ধন্যবাদ, আপনার সংযোগের রিপোর্ট জমা হয়েছে।"),
  ).toBeVisible();
});
