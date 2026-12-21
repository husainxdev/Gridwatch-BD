import { expect, test } from "@playwright/test";
import { chooseArea } from "./area-drawer";

test("site inbox, read state, notice link and per-area preferences", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 360, height: 850 });
  await page.goto("/register");
  await page.locator("input[name=name]").fill("বার্তা পরীক্ষক");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill(`inbox-${crypto.randomUUID()}@example.com`);
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill("notification-test-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(page.getByRole("heading", { name: /, বার্তা$/ })).toBeVisible();
  await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);
  const area = await page.evaluate(async () => {
    const result = await window.__gridwatchTest!.api<{ area: { id: string } }>(
      "/api/me/selected-area",
    );
    return result.area.id;
  });

  const login = await request.post("/api/auth/login", {
    data: {
      email: "phase-admin@example.com",
      password: process.env.BROWSER_TEST_PASSWORD,
    },
  });
  expect(login.ok()).toBeTruthy();
  const headers = {
    Authorization: `Bearer ${(await login.json()).access_token}`,
  };
  const title = "পরীক্ষামূলক নোটিফিকেশন নোটিশ";
  const draft = await request.post("/api/admin/notices", {
    headers,
    data: {
      title,
      body: "শুধু পরীক্ষার জন্য তৈরি একটি বিজ্ঞপ্তি",
      publisher: "পরীক্ষার উৎস",
      source_url: "https://example.com/inbox-test",
    },
  });
  expect(draft.ok()).toBeTruthy();
  const notice = (await draft.json()).id;
  for (const [action, version] of [
    ["verify", 1],
    ["publish", 2],
  ] as const) {
    expect(
      (
        await request.post(`/api/admin/notices/${notice}/${action}`, {
          headers,
          data: { version },
        })
      ).ok(),
    ).toBeTruthy();
  }
  const created = await request.post("/api/admin/schedules", {
    headers,
    data: {
      location_id: area,
      notice_id: notice,
      starts_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      ends_at: new Date(Date.now() + 120 * 60 * 1000).toISOString(),
    },
  });
  expect(created.ok()).toBeTruthy();
  expect(
    (
      await request.post(
        `/api/admin/schedules/${(await created.json()).id}/publish`,
        {
          headers,
          data: { version: 1 },
        },
      )
    ).ok(),
  ).toBeTruthy();

  async function openSettings() {
    const banner = page.getByRole("banner");
    await banner.getByRole("button", { name: "মেনু খুলুন" }).click();
    const settings = banner.locator("details.site-menu-more");
    if ((await settings.getAttribute("open")) === null)
      await settings.locator("summary").click();
  }
  await page.reload();
  await openSettings();
  const bell = page
    .getByRole("banner")
    .getByRole("link", { name: "নোটিফিকেশন, ১টি অপঠিত" });
  await bell.click();
  await expect(
    page.getByRole("heading", { name: "নোটিফিকেশন", exact: true }),
  ).toBeVisible();
  const item = page.getByRole("article").filter({ hasText: title });
  await expect(item.getByText("নতুন যাচাইকৃত নোটিশ")).toBeVisible();
  await expect(item.getByText("পরীক্ষামূলক জেলা")).toBeVisible();
  await expect(item.locator("time")).toHaveAttribute("datetime", /T/);
  await item.getByRole("button", { name: "পড়া হিসেবে চিহ্নিত করুন" }).click();
  await openSettings();
  await expect(
    page
      .getByRole("banner")
      .getByRole("link", { name: "নোটিফিকেশন", exact: true }),
  ).toBeVisible();
  await expect(bell).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(item.getByText("অপঠিত", { exact: true })).toHaveCount(0);
  await item.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "মূল উৎস", exact: true }),
  ).toHaveAttribute("href", "https://example.com/inbox-test");
  await openSettings();
  await page
    .getByRole("banner")
    .getByRole("link", { name: "নোটিফিকেশন", exact: true })
    .click();
  await page.getByRole("link", { name: "এলাকার নোটিফিকেশন সেটিংস" }).click();
  const toggle = page.getByRole("switch", { name: "ঘোষিত সময় বদলেছে" });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await page.getByRole("button", { name: "সেটিংস সংরক্ষণ করুন" }).click();
  await expect(
    page.getByText("এই এলাকার সেটিংস সংরক্ষিত হয়েছে।"),
  ).toBeVisible();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
