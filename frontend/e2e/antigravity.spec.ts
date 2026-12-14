import { expect, test } from "@playwright/test";

test("ward chip, office and report panels share the selected area", async ({
  page,
}) => {
  await page.goto("/");
  const chip = page.locator(".civic-hero .ward-shortcuts button").first();
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator(".resident-summary .live-area-status"),
  ).toBeVisible();
  const pair = page.locator(".area-pair");
  await expect(pair.locator(".office-summary")).toBeVisible();
  for (const width of [320, 375, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 920 });
    expect(
      await pair.evaluate((el) => {
        const [a, b] = Array.from(el.children, (n) =>
          n.getBoundingClientRect(),
        );
        return a.right <= b.left && a.top === b.top;
      }),
    ).toBe(width >= 920);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("admin account table loads protected, paginated data only for an admin", async ({
  page,
  request,
}) => {
  const denied = await request.get("/api/admin/users");
  expect([401, 403]).toContain(denied.status());
  await page.goto("/login?next=%2Fadmin");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill("phase-admin@example.com");
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill(process.env.BROWSER_TEST_PASSWORD!);
  const response = page.waitForResponse((r) =>
    r.url().includes("/api/admin/users?"),
  );
  await page.getByRole("button", { name: "লগইন করুন", exact: true }).click();
  const result = await response;
  expect(result.ok()).toBeTruthy();
  const { items } = await result.json();
  const rows = page.locator(".account-directory tbody tr");
  await expect(rows).toHaveCount(items.length);
  await expect(rows.first()).toContainText(items[0].email);
  await page.setViewportSize({ width: 320, height: 850 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
