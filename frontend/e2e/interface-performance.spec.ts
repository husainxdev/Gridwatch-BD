import { test, expect } from "@playwright/test";
import { openArea } from "./area-drawer";

test.use({ serviceWorkers: "block" });
test("notice placeholders hold the layout while the connection is slow", async ({
  page,
  request,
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
    const shifts: { value: number; time: number; elements: string[] }[] = [];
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
            time: entry.startTime,
            elements: entry.sources.map(({ node }) =>
              node instanceof Element
                ? `${node.tagName}.${node.className}`
                : (node?.parentElement?.tagName ?? "text"),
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
  const locations = await request.get(
    "/api/locations?kind=ward&status=verified&page_size=1",
  );
  const area = (await locations.json()).items[0];
  // The server-rendered skeleton can appear before the throttled browser
  // has downloaded the scripts that request the notices.
  const pendingNotices = page.waitForRequest("**/api/notices?**", {
    timeout: 60_000,
  });
  await page.goto(`/notices?location_id=${area.id}`, {
    waitUntil: "domcontentloaded",
  });
  const notices = page.getByRole("region", { name: "নোটিশের তালিকা" });
  await expect(notices).toHaveAttribute("aria-busy", "true", {
    timeout: 20000,
  });
  await pendingNotices;
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const before = await notices.boundingBox();
  const swapStart = await page.evaluate(() => performance.now());

  release();
  await expect(
    notices.getByRole("heading", { name: "নমুনা বিদ্যুৎ নোটিশ" }),
  ).toBeVisible();
  await expect(notices).not.toHaveAttribute("aria-busy", "true");
  expect(await notices.boundingBox()).toEqual(before);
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
          noticeShifts: { value: number; time: number; elements: string[] }[];
        }
      ).noticeShifts,
  );
  // Slow font substitution can move glyphs inside a stationary control.
  // Budget the entire load separately from the skeleton-to-results swap.
  const cls = shifts.reduce((sum, entry) => sum + entry.value, 0);
  expect(cls, JSON.stringify(shifts)).toBeLessThan(0.001);
  expect(
    shifts.filter((entry) => entry.time >= swapStart),
    JSON.stringify(shifts),
  ).toEqual([]);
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
    await page.route(pattern, async (route) => {
      await gate;
      await route.continue();
    });
    return release;
  };
  const dashboardGate = await hold("**/api/dashboard?**");
  await page.goto("/login");
  await page.getByLabel("ইমেইল", { exact: true }).fill("qa-many@example.com");
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill(process.env.BROWSER_TEST_PASSWORD!);
  await page.getByRole("button", { name: "লগইন করুন", exact: true }).click();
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

  const areasGate = await hold("**/api/saved-areas?page=1");
  const tasksGate = await hold("**/api/activities?**");
  await page.goto("/activities");
  const tasks = page.getByRole("region", { name: "সংরক্ষিত কাজের তালিকা" });
  await expect(tasks).toHaveAttribute("aria-busy", "true");
  const tasksBounds = await tasks.boundingBox();
  tasksGate();
  await expect(tasks).not.toHaveAttribute("aria-busy", "true");
  expect(await tasks.boundingBox()).toEqual(tasksBounds);

  const drawer = await openArea(page);
  const chips = drawer.getByRole("region", { name: "সংরক্ষিত এলাকার চিপ" });
  await expect(chips).toHaveAttribute("aria-busy", "true");
  const chipsBounds = await chips.boundingBox();
  areasGate();
  await expect(chips.locator(".saved-area-chip").first()).toBeVisible();
  expect(await chips.boundingBox()).toEqual(chipsBounds);
});
