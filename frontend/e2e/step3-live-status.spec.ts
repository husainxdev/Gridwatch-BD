import { expect, test } from "@playwright/test";

test("public area observation expires without a successful network refresh", async ({
  page,
  request,
}) => {
  const registration = await request.post("/api/auth/register", {
    data: {
      email: `step3-${crypto.randomUUID()}@example.com`,
      password: "step3-test-password",
      display_name: "Step 3 test observer",
    },
  });
  expect(registration.status()).toBe(201);
  const token = (await registration.json()).access_token;
  await page.clock.install();
  await page.goto("/services?section=find");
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
  await expect(page).toHaveURL(/[?&]location_id=[^&]+/);
  const area = new URL(page.url()).searchParams.get("location_id");
  expect(area).toBeTruthy();
  expect(
    (
      await request.post("/api/reports", {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          location_id: area,
          kind: "power_off",
          observed_at: new Date(Date.now() - 59 * 60000).toISOString(),
          idempotency_key: crypto.randomUUID(),
        },
      })
    ).status(),
  ).toBe(201);
  await page.goto("/services?section=reports&location_id=" + area);
  const status = page.locator(".live-area-status");
  await expect(status).toBeVisible();
  await expect(status).toHaveAttribute(
    "data-state",
    /^(on|off|mixed|uncertain)$/,
  );
  await expect(status).toContainText("ব্যবহারকারীর রিপোর্ট, সরকারি নয়");
  await page.route("**/api/area-overview?**", (route) => route.abort());
  await page.clock.fastForward(125000);
  await expect(status).toHaveAttribute("data-state", "stale");
  await expect(page.locator(".power-ribbon-cell").last()).toHaveAttribute(
    "data-kind",
    "unknown",
  );
  await expect(page.locator(".skyline-stage")).toHaveAttribute(
    "data-state",
    "quiet",
  );
  await expect(status).toContainText("লাইভ অবস্থা এখন নিশ্চিত নয়");
});
