import { expect, test } from "@playwright/test";
import { chooseArea } from "./area-drawer";

test("dashboard displays a two-row plan and a chronological mobile view", async ({
  page,
  request,
}) => {
  const admin = await request.post("/api/auth/login", {
    data: {
      email: "phase-admin@example.com",
      password: process.env.BROWSER_TEST_PASSWORD,
    },
  });
  expect(admin.ok()).toBeTruthy();
  const adminHeaders = {
    Authorization: `Bearer ${(await admin.json()).access_token}`,
  };
  const location = await (
    await request.get("/api/locations?search=Browser%20district%20alias")
  ).json();
  const area = location.items[0].id;
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const at = (time: string) => `${day}T${time}:00+06:00`;
  const title = "পরীক্ষার বিদ্যুৎ-বিরতি";
  const draft = await request.post("/api/admin/notices", {
    headers: adminHeaders,
    data: {
      title,
      body: "শুধু পরীক্ষার জন্য তৈরি একটি বিজ্ঞপ্তি",
      publisher: "পরীক্ষার উৎস",
      source_url: "https://example.com/daily-plan-testing",
    },
  });
  expect(draft.status()).toBe(201);
  const notice = (await draft.json()).id;
  for (const [action, version] of [
    ["verify", 1],
    ["publish", 2],
  ] as const) {
    expect(
      (
        await request.post(`/api/admin/notices/${notice}/${action}`, {
          headers: adminHeaders,
          data: { version },
        })
      ).ok(),
    ).toBeTruthy();
  }
  const schedule = await request.post("/api/admin/schedules", {
    headers: adminHeaders,
    data: {
      notice_id: notice,
      location_id: area,
      starts_at: at("09:00"),
      ends_at: at("11:00"),
    },
  });
  expect(schedule.status()).toBe(201);
  expect(
    (
      await request.post(
        `/api/admin/schedules/${(await schedule.json()).id}/publish`,
        {
          headers: adminHeaders,
          data: { version: 1 },
        },
      )
    ).ok(),
  ).toBeTruthy();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/register");
  await page.locator("input[name=name]").fill("পরিকল্পনা পরীক্ষক");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill(`plan-${crypto.randomUUID()}@example.com`);
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill("plan-test-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(
    page.getByRole("heading", { name: /পরিকল্পনা পরীক্ষক/ }),
  ).toBeVisible();
  await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);

  const plan = page.getByRole("region", {
    name: "আজকের পরিকল্পনা",
    exact: true,
  });
  await expect(
    plan.getByText("আজ এই এলাকায় কোনো কাজ যোগ করা হয়নি।"),
  ).toBeVisible();
  await expect(
    plan.getByRole("link", { name: "কাজ যোগ করুন" }),
  ).toHaveAttribute("href", "/activities#task-form");
  await page.evaluate(
    async ({ area, starts, ends }) => {
      await window.__gridwatchTest!.api("/api/activities", {
        method: "POST",
        body: JSON.stringify({
          location_id: area,
          starts_at: starts,
          ends_at: ends,
          title: "অনলাইন ক্লাস",
        }),
      });
    },
    { area, starts: at("10:00"), ends: at("11:30") },
  );
  await page.getByRole("button", { name: "রিপোর্ট ও ইতিহাস রিফ্রেশ" }).click();

  const desktop = plan.getByRole("region", { name: "আজকের সময়রেখা" });
  await expect(
    desktop.getByRole("list", { name: "ঘোষিত বিরতি" }),
  ).toContainText(title);
  const task = desktop.getByRole("button", { name: /অনলাইন ক্লাস.*সংঘাত/ });
  await expect(task).toBeVisible();
  expect((await task.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await task.click();
  await expect(plan.locator(".plan-selected-detail")).toContainText(
    "কাজ: অনলাইন ক্লাস",
  );
  await expect(
    plan.getByRole("heading", { name: "বিকল্প সময়" }),
  ).toBeVisible();
  await expect(plan.getByText(/অন্তত ৩০ দিনের/)).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(desktop).toBeHidden();
  const mobile = plan.getByRole("list", {
    name: "সময়ের ক্রমে আজকের পরিকল্পনা",
  });
  await expect(mobile.getByRole("listitem").first()).toContainText(title);
  await expect(mobile.getByRole("listitem").last()).toContainText(
    /অনলাইন ক্লাস.*সংঘাত/,
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
