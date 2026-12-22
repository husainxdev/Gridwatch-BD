import { openSettings } from "./site-menu";
import { chooseArea } from "./area-drawer";
import { test, expect } from "@playwright/test";
test("admin publication and personal outage restoration use real backend", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/login");
  await page.locator("input[name=email]").fill("phase-admin@example.com");
  await page
    .locator("input[name=password]")
    .fill(process.env.BROWSER_TEST_PASSWORD!);
  await page.getByRole("button", { name: "লগইন করুন", exact: true }).click();
  await expect(page.getByRole("heading", { name: /, Phase$/ })).toBeVisible();
  const ids = await page.evaluate(async () => {
    const { api } = window.__gridwatchTest!;
    const areas = await api("/api/locations?search=Browser%20test%20district");
    const title = "Fictional browser notice " + crypto.randomUUID();
    const n = await api("/api/admin/notices", {
      method: "POST",
      body: JSON.stringify({
        title,
        body: "Fictional automated integration notice only",
        publisher: "Fictional office",
        source_url: "https://example.com/browser.pdf",
        published_at: null,
      }),
    });
    await api(`/api/admin/notices/${n.id}/verify`, {
      method: "POST",
      body: JSON.stringify({ version: 1 }),
    });
    return { title, notice: n.id, area: areas.items[0].id };
  });
  await page.goto("/admin");
  await page.getByRole("button", { name: "নোটিশ", exact: true }).click();
  const noticeRow = page.locator(".record").filter({ hasText: ids.title });
  await test.step("Publish the verified notice in the admin UI", async () => {
    await expect(noticeRow.getByText("খসড়া · সংস্করণ ২")).toBeVisible();
    await noticeRow
      .getByRole("button", { name: "প্রকাশ", exact: true })
      .click({ timeout: 10_000 });
    await expect(noticeRow.getByText("প্রকাশিত · সংস্করণ ৩")).toBeVisible();
  });
  const schedule = await page.evaluate(async ({ notice, area }) => {
    const { api } = window.__gridwatchTest!;
    const start = new Date(Date.now() + 3600000).toISOString(),
      end = new Date(Date.now() + 7200000).toISOString();
    return api("/api/admin/schedules", {
      method: "POST",
      body: JSON.stringify({
        notice_id: notice,
        location_id: area,
        starts_at: start,
        ends_at: end,
      }),
    });
  }, ids);
  await page.getByRole("button", { name: "সময়সূচি", exact: true }).click();
  const row = page.locator(`[data-schedule-id="${schedule.id}"]`);
  const confirmation = page
    .waitForEvent("dialog", { timeout: 10_000 })
    .then(async (dialog) => {
      await dialog.accept();
      expect(dialog.type()).toBe("confirm");
    });
  await Promise.all([
    confirmation,
    row.getByRole("button", { name: "প্রকাশ", exact: true }).click(),
  ]);
  await expect(row.getByText("প্রকাশিত · সংস্করণ ২")).toBeVisible();
  await openSettings(page);
  const logout = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/auth/logout" &&
      r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "লগআউট", exact: true }).click();
  expect((await logout).ok()).toBe(true);
  await expect(page.getByText("লগআউট হয়েছে", { exact: true })).toBeVisible();
  await openSettings(page);
  await expect(
    page.getByRole("banner").getByRole("link", { name: "লগইন", exact: true }),
  ).toBeVisible();
  await page.goto("/register");
  await page.locator("input[name=name]").fill("Observation tester");
  await page
    .locator("input[name=email]")
    .fill(`observation-${Date.now()}@example.com`);
  await page.locator("input[name=password]").fill("test-user-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(
    page.getByRole("heading", { name: /, Observation$/ }),
  ).toBeVisible();
  const restored = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/auth/refresh",
  );
  await page.goto(`/notices?location_id=${ids.area}`);
  // Notices no longer displays the account greeting. Check the restored identity directly.
  const session = await restored;
  expect(session.ok()).toBe(true);
  expect((await session.json()).user.display_name).toBe("Observation tester");
  await expect(
    page.getByRole("heading", { name: ids.title, exact: true }),
  ).toBeVisible();

  const sourceRecord = page.locator(".notice-result-card").filter({
    has: page.getByRole("heading", { name: ids.title, exact: true }),
  });
  await expect(sourceRecord).toContainText("পরীক্ষামূলক জেলা");
  await expect(
    sourceRecord.getByRole("link", { name: "মূল নোটিশ খুলুন" }),
  ).toHaveAttribute("href", "https://example.com/browser.pdf");
  await expect(
    sourceRecord.getByRole("link", { name: "মূল নোটিশ খুলুন" }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    sourceRecord.getByRole("link", { name: "মূল নোটিশ খুলুন" }),
  ).toHaveAttribute("rel", /noopener/);
  await page.goto("/dashboard");
  await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);
  await page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }).click();
  await expect(
    page.getByText("আপনার সংযোগের রিপোর্ট জমা হয়েছে"),
  ).toBeVisible();
  await page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "আপনি ইতিমধ্যে রিপোর্ট করেছেন, ১০ মিনিট পরে আবার চেষ্টা করুন",
  );
  // Replaying exactly the same request returns the existing report.
  await page.evaluate(async () => {
    const { api } = window.__gridwatchTest!;
    const r = (await api("/api/me/reports")).items[0];
    const replay = await api("/api/reports", {
      method: "POST",
      body: JSON.stringify({
        location_id: r.location_id,
        kind: r.kind,
        observed_at: r.observed_at,
        idempotency_key: r.idempotency_key,
        note: r.note,
      }),
    });
    if (replay.id !== r.id) throw Error("Retry created another observation");
  });
  await page.getByRole("button", { name: "বিদ্যুৎ আছে", exact: true }).click();
  await page.getByRole("button", { name: "আবার দেখুন" }).click();
  await expect(
    page.getByRole("heading", { name: "আমার বিদ্যুৎ যাওয়ার হিসাব" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { api } = window.__gridwatchTest!;
        const r = await api("/api/me/episodes");
        return r.items.length === 1 && !r.items[0].is_open;
      }),
    )
    .toBe(true);
});
