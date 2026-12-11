import { expect, test } from "@playwright/test";
import { chooseArea } from "./area-drawer";

test("offline schedule remains available without network and does not cache account data", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);
  const id = new URL(page.url()).searchParams.get("location_id");
  expect(id).toBeTruthy();
  await page.evaluate(async (area) => {
    const response = await fetch("/api/area-overview?location_id=" + area + "&page=1");
    if (!response.ok) throw new Error("overview failed");
    await response.json();
  }, id);
  await expect.poll(() => page.evaluate(async () => {
    const response = await caches.match("/offline-schedule-snapshot.json", { cacheName: "gridwatch-public-v3" });
    return response ? (await response.json()).area : null;
  })).toMatch(/^পরীক্ষামূলক জেলা/);
  await context.setOffline(true);
  await page.goto("/offline.html");
  await expect(page.getByRole("heading", { name: "সর্বশেষ সংরক্ষিত সময়সূচি" })).toBeVisible();
  await expect(page.getByText(/সর্বশেষ সংরক্ষিত এলাকা: পরীক্ষামূলক জেলা/)).toBeVisible();
  await expect(page.getByText(/পুরোনো সংরক্ষিত তথ্য/)).toBeVisible();
  const keys = await page.evaluate(async () => (await (await caches.open("gridwatch-public-v3")).keys()).map((key) => new URL(key.url).pathname));
  expect(keys.some((key) => /^\/api\/(auth|me|activities|notifications|history)/.test(key))).toBe(false);
  await context.setOffline(false);
});
