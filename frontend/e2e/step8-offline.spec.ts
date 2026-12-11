import { expect, test } from "@playwright/test";
import { chooseArea } from "./area-drawer";

test("offline schedule remains available without network and does not cache account data", async ({ page, context, browser }) => {
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await admin.goto("/login");
  await admin.locator("input[name=email]").fill("phase-admin@example.com");
  await admin.locator("input[name=password]").fill(process.env.BROWSER_TEST_PASSWORD!);
  await admin.getByRole("button", { name: "প্রবেশ করুন", exact: true }).click();
  await expect(admin.getByRole("heading", { name: /, Phase$/ })).toBeVisible();
  const title = await admin.evaluate(async () => {
    const { api } = window.__gridwatchTest!;
    const area = (await api("/api/locations?search=Browser%20district%20alias")).items[0];
    const title = "Offline test announcement " + crypto.randomUUID();
    const notice = await api("/api/admin/notices", {
      method: "POST",
      body: JSON.stringify({
        title,
        body: "Fictional isolated test only",
        publisher: "Fictional office",
        source_url: "https://example.com/offline.pdf",
        published_at: null,
      }),
    });
    for (const [action, version] of [["verify", 1], ["publish", 2]] as const) {
      await api("/api/admin/notices/" + notice.id + "/" + action, {
        method: "POST", body: JSON.stringify({ version }),
      });
    }
    const start = new Date(Date.now() + 3600000);
    const schedule = await api("/api/admin/schedules", {
      method: "POST",
      body: JSON.stringify({
        notice_id: notice.id, location_id: area.id,
        starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + 3600000).toISOString(),
      }),
    });
    await api("/api/admin/schedules/" + schedule.id + "/publish", {
      method: "POST", body: JSON.stringify({ version: 1 }),
    });
    return title;
  });
  await adminContext.close();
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
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("link", { name: "মূল উৎস (ইন্টারনেট প্রয়োজন)" }).first()).toHaveAttribute("href", "https://example.com/offline.pdf");
  const keys = await page.evaluate(async () => (await (await caches.open("gridwatch-public-v3")).keys()).map((key) => new URL(key.url).pathname));
  expect(keys.some((key) => /^\/api\/(auth|me|activities|notifications|history)/.test(key))).toBe(false);
  await context.setOffline(false);
});
