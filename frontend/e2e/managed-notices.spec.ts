import { expect, test } from "@playwright/test";

test("admin creates a scoped draft, publishes it, copies it and stops publication", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/login?next=%2Fadmin%3Ftab%3Dnotices");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill("phase-admin@example.com");
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill(process.env.BROWSER_TEST_PASSWORD!);
  await page.getByRole("button", { name: "প্রবেশ করুন", exact: true }).click();
  const form = page.locator("#admin-notice-form");
  await form.getByRole("button", { name: /নোটিশের এলাকা বেছে নিন/ }).click();
  const drawer = page.getByRole("dialog", { name: "এলাকা বদলান" });
  await drawer.getByLabel("এলাকার নাম খুঁজুন").fill("Browser district alias");
  await drawer
    .getByRole("listbox")
    .getByRole("option", { name: /^পরীক্ষামূলক জেলা/ })
    .click();
  await drawer.getByRole("button", { name: "এলাকা নিশ্চিত করুন" }).click();
  await expect(drawer).toHaveCount(0);
  const title = "এক ফর্মের পরীক্ষামূলক নোটিশ";
  await form.getByLabel("শিরোনাম").fill(title);
  await form.getByLabel("উৎসের নাম").fill("পরীক্ষামূলক উৎস");
  const verify = form.getByRole("checkbox", {
    name: "মূল উৎস যাচাই করা হয়েছে",
  });
  await expect(verify).toBeDisabled();
  await form
    .getByLabel("উৎসের লিংক")
    .fill("https://example.com/isolated-notice");
  await verify.check();
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(tomorrow);
  await form
    .getByLabel("শুরুর সময় · বাংলাদেশ", { exact: true })
    .fill(`${day} 10:00`);
  await form
    .getByLabel("শেষের সময় · বাংলাদেশ", { exact: true })
    .fill(`${day} 11:00`);
  await form.getByRole("button", { name: "সংরক্ষণ", exact: true }).click();
  const row = page.locator(".record").filter({ hasText: title });
  await expect(row.getByText(/খসড়া · সংস্করণ/)).toBeVisible();
  await row.getByRole("button", { name: "প্রকাশ", exact: true }).click();
  await expect(row.getByText(/প্রকাশিত · সংস্করণ/)).toBeVisible();
  const notices = await request.get("/api/notices", {
    params: { search: title },
  });
  const publicNotice = (await notices.json()).items[0];
  expect(publicNotice.title).toBe(title);
  const publicSchedules = await request.get("/api/schedules");
  expect(
    (await publicSchedules.json()).items.some(
      (item: { notice_id: string }) => item.notice_id === publicNotice.id,
    ),
  ).toBeTruthy();
  await row.getByText("পরিবর্তনের ইতিহাস", { exact: true }).click();
  await expect(
    row.getByText(/পরিবর্তনকারী Phase test admin/).first(),
  ).toBeVisible();
  await row.getByRole("button", { name: "অনুলিপি করুন" }).click();
  await expect(
    page.getByRole("heading", { name: "নোটিশ সম্পাদনা" }),
  ).toBeVisible();
  await expect(form.getByRole("checkbox")).not.toBeChecked();
  const published = page
    .locator(".record")
    .filter({ has: page.getByRole("button", { name: "প্রকাশ বন্ধ করুন" }) })
    .filter({ hasText: title });
  await published.getByRole("button", { name: "প্রকাশ বন্ধ করুন" }).click();
  await expect(row.getByText(/প্রত্যাহৃত · সংস্করণ/)).toBeVisible();
  expect((await request.get(`/api/notices/${publicNotice.id}`)).status()).toBe(
    404,
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
