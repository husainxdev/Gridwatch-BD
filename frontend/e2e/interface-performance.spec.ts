import { test, expect } from "@playwright/test";
import { openArea } from "./area-drawer";

test("notice placeholders hold the layout while the connection is slow", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 850 });
  const session = await page.context().newCDPSession(page);
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: 50_000,
    uploadThroughput: 25_000,
  });
  await page.addInitScript(() => {
    const shifts: { value: number; elements: string[] }[] = [];
    Object.assign(window, { noticeShifts: shifts });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        hadRecentInput: boolean;
        value: number;
        sources: { node: Node | null }[];
      })[])
        if (!entry.hadRecentInput) {
          shifts.push({
            value: entry.value,
            elements: entry.sources.map(({ node }) =>
              node instanceof Element
                ? `${node.tagName}.${node.className}`
                : "",
            ),
          });
        }
    }).observe({ type: "layout-shift", buffered: true });
  });

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/notices?**", async (route) => {
    await gate;
    await route.fulfill({
      json: {
        page: 1,
        page_size: 10,
        total: 1,
        items: [
          {
            id: "sample",
            title: "নমুনা বিদ্যুৎ নোটিশ",
            verified: true,
            status: "published",
            source_name: "নমুনা বিদ্যুৎ অফিস",
            source_url: "https://example.test/notice",
            published_at_source: null,
            updated_at: "2026-12-07T04:00:00Z",
            body: "এটি লোডিং অবস্থার অবস্থান যাচাই করার নমুনা নোটিশ।",
          },
        ],
      },
    });
  });
  await page.route("**/api/schedules?**", async (route) => {
    await gate;
    await route.fulfill({
      json: { page: 1, page_size: 20, total: 0, items: [] },
    });
  });
  await page.goto("/notices", { waitUntil: "domcontentloaded" });
  const areaDrawer = await openArea(page);
  await areaDrawer.getByLabel("এলাকার নাম খুঁজুন").fill("Browser district alias");
  await areaDrawer.getByRole("option", { name: /^পরীক্ষামূলক জেলা/ }).click();
  await areaDrawer.getByRole("button", { name: "এলাকা নিশ্চিত করুন" }).click();
  const notices = page.getByRole("region", { name: "নোটিশের তালিকা" });
  const schedules = page.getByRole("region", {
    name: "ঘোষিত সময়সূচির তালিকা",
  });
  await expect(notices).toHaveAttribute("aria-busy", "true", {
    timeout: 20000,
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const before = await notices.boundingBox();
  const schedulesBefore = await schedules.boundingBox();
  release();
  await expect(
    notices.getByRole("heading", { name: "নমুনা বিদ্যুৎ নোটিশ" }),
  ).toBeVisible();
  await expect(
    schedules.getByText(/কোনো প্রকাশিত সময়সূচি পাওয়া যায়নি/),
  ).toBeVisible();
  expect(await notices.boundingBox()).toEqual(before);
  expect(await schedules.boundingBox()).toEqual(schedulesBefore);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  const shifts = await page.evaluate(
    () =>
      (
        window as Window & {
          noticeShifts: { value: number; elements: string[] }[];
        }
      ).noticeShifts,
  );
  expect(shifts, JSON.stringify(shifts)).toEqual([]);
});

test("mobile drawer keeps 48-pixel targets and keyboard focus with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/notices");
  const drawer = await openArea(page);
  const input = drawer.getByLabel("এলাকার নাম খুঁজুন");
  await expect(input).toBeFocused();
  expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await input.press("Shift+Tab");
  const close = drawer.getByRole("button", {
    name: "এলাকা নির্বাচন বন্ধ করুন",
  });
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("outline-width", "2px");
  expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await expect(drawer).toHaveCSS("transition-duration", "0s");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "এলাকা বদলান", exact: true }),
  ).toBeFocused();
});

test("dashboard timeline, saved tasks and area chips keep their loading dimensions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const hold = async (pattern: string) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      pattern,
      async (route) => {
        await gate;
        await route.continue();
      },
      { times: 1 },
    );
    return release;
  };
  const dashboardGate = await hold("**/api/dashboard?**");
  await page.goto("/login");
  await page.getByLabel("ইমেইল", { exact: true }).fill("qa-many@example.com");
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill(process.env.BROWSER_TEST_PASSWORD!);
  await page.getByRole("button", { name: "প্রবেশ করুন", exact: true }).click();
  const timeline = page.getByRole("region", { name: "সাম্প্রতিক রিপোর্ট" });
  await expect(timeline).toHaveAttribute("aria-busy", "true");
  const status = page
    .locator(".dashboard-evidence-grid > .evidence-card")
    .first();
  const statusHeight = (await status.boundingBox())!.height;
  const timelineHeight = (await timeline.boundingBox())!.height;
  dashboardGate();
  await expect(timeline).not.toHaveAttribute("aria-busy", "true");
  expect((await timeline.boundingBox())!.height).toBe(timelineHeight);
  expect((await status.boundingBox())!.height).toBe(statusHeight);

  const tasksGate = await hold("**/api/activities?**");
  await page.goto("/activities");
  const tasks = page.getByRole("region", { name: "সংরক্ষিত কাজের তালিকা" });
  await expect(tasks).toHaveAttribute("aria-busy", "true");
  const tasksBounds = await tasks.boundingBox();
  tasksGate();
  await expect(tasks).not.toHaveAttribute("aria-busy", "true");
  expect(await tasks.boundingBox()).toEqual(tasksBounds);

  const areasGate = await hold("**/api/saved-areas?page=1");
  const drawer = await openArea(page);
  const chips = drawer.getByRole("region", { name: "সংরক্ষিত এলাকার চিপ" });
  await expect(chips).toHaveAttribute("aria-busy", "true");
  const chipsBounds = await chips.boundingBox();
  areasGate();
  await expect(chips.locator(".saved-area-chip").first()).toBeVisible();
  expect(await chips.boundingBox()).toEqual(chipsBounds);
});
