import { expect, test } from "@playwright/test";
import { chooseArea } from "./area-drawer";

test("weekly chart uses personal recorded duration and distinguishes missing days", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/register");
  await page.getByLabel("নাম", { exact: true }).fill("Weekly test");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill(`weekly-${crypto.randomUUID()}@example.com`);
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill("weekly-test-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(page.getByRole("heading", { name: /, Weekly$/ })).toBeVisible();
  await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);
  const area = new URL(page.url()).searchParams.get("location_id")!;
  await page.goto(`/history?location_id=${area}`);
  const chart = page.getByRole("region", { name: "সাপ্তাহিক বিভ্রাটের চার্ট" });
  await expect(chart.locator("[data-known-minutes=unknown]")).toHaveCount(7);
  await expect(chart.locator(".weekly-history-total strong")).toHaveText(
    "এখনো তথ্য নেই",
  );
  await page.evaluate(async (id) => {
    const { api } = window.__gridwatchTest!;
    const start = Date.now() - 7200000;
    for (const [kind, offset] of [
      ["power_off", 0],
      ["power_back", 30],
    ] as const) {
      await api("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          location_id: id,
          kind,
          observed_at: new Date(start + offset * 60000).toISOString(),
          idempotency_key: crypto.randomUUID(),
        }),
      });
    }
  }, area);
  await chart.getByRole("button", { name: "হালনাগাদ করুন" }).click();
  await expect(chart.locator(".weekly-history-total strong")).toHaveText(
    "৩০ মিনিট",
  );
  await expect(chart.locator("li")).toHaveCount(7);
  await expect
    .poll(async () =>
      chart
        .locator("li")
        .evaluateAll((rows) =>
          rows.reduce(
            (sum, row) =>
              sum + (Number(row.getAttribute("data-known-minutes")) || 0),
            0,
          ),
        ),
    )
    .toBe(30);
  await page.evaluate(async (id) => {
    await window.__gridwatchTest!.api("/api/reports", {
      method: "POST",
      body: JSON.stringify({
        location_id: id,
        kind: "power_off",
        observed_at: new Date(Date.now() - 600000).toISOString(),
        idempotency_key: crypto.randomUUID(),
      }),
    });
  }, area);
  await chart.getByRole("button", { name: "হালনাগাদ করুন" }).click();
  await expect(
    chart.getByText(
      "খোলা, অসম্পূর্ণ বা অসঙ্গত রেকর্ডের অজানা সময় চার্টে যোগ করা হয়নি।",
    ),
  ).toBeVisible();
  await expect(chart.locator(".weekly-history-total strong")).toHaveText(
    "৩০ মিনিট",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await chooseArea(page, "Alternate area alias", /^দ্বিতীয় পরীক্ষামূলক জেলা/);
  await expect(chart.locator("[data-known-minutes=unknown]")).toHaveCount(7);
});
