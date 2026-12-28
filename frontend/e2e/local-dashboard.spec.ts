import { test, expect } from "@playwright/test";
test.use({ viewport: { width: 360, height: 830 }, serviceWorkers: "block" });
const id = "12345678-1234-4123-8123-123456789abc";
const area = {
  id,
  name_bn: "পরীক্ষা",
  name_en: "Test Area",
  aliases: [],
  verification_status: "verified",
  kind: "ward",
};
test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (r) =>
    r.fulfill({ json: { items: [], total: 0 } }),
  );
  await page.route("**/nearby-evidence**", (r) =>
    r.fulfill({ json: { items: [], wards: [], total: 0 } }),
  );
  await page.route("**/api/area-overview?**", (r) =>
    r.fulfill({
      json: {
        area,
        available: false,
        schedules: { items: [] },
        community: {
          with_power: 0,
          without_power: 0,
          unique_reporters: 0,
          latest_observed_at: null,
          window_minutes: 30,
        },
      },
    }),
  );
  await page.route("**/api/locations/" + id, (r) => r.fulfill({ json: area }));
});
test("local dashboard shows stale cache, dated routes and reviewed office evidence", async ({
  page,
}) => {
  const at = "2025-01-01T12:00:00Z";
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/api/area-overview?**", async (r) => {
    await gate;
    await r.fulfill({
      headers: {
        "X-GridWatch-Offline-Cache": "1",
        "X-GridWatch-Cached-At": at,
      },
      json: {
        area,
        available: true,
        instance_mode: "pilot",
        retrieved_at: at,
        community: {
          with_power: 9,
          without_power: 0,
          unique_reporters: 9,
          low_confidence: false,
          latest_observed_at: at,
          window_minutes: 30,
        },
        schedules: { items: [] },
      },
    });
  });
  await page.route("**/api/locations/*/feeders", (r) =>
    r.fulfill({
      json: [
        {
          id: "test",
          office_name: "Test Office",
          feeder_name: "Test feeder",
          verified_at: at,
          coverage_description: "Fixture",
          source_url: "https://example.org/fixture",
        },
      ],
    }),
  );
  await page.goto("/?location_id=" + id, { waitUntil: "domcontentloaded" });
  try {
    await expect(page.locator(".home-skeleton").first()).toBeVisible();
  } finally {
    release();
  }
  await expect(page.locator(".offline-evidence")).toContainText("অফলাইন কপি");
  await expect(page.locator("#area-status-view")).toHaveAttribute(
    "data-status",
    "unknown",
  );
  await expect(page.locator(".schedule-brief .local-days a")).toHaveCount(2);
  await expect(page.locator(".mobile-dock a").nth(2)).toHaveAttribute(
    "href",
    "/services?section=reports&location_id=" + id,
  );
  await page.locator(".feeder-helper summary").click();
  await expect(page.locator(".feeder-helper")).toContainText("Test Office");
  await expect(
    page.locator('.feeder-helper a[href="tel:16200"]'),
  ).toBeVisible();
});
test("local place pins persist, reorder, switch and remove", async ({
  page,
}) => {
  await page.goto("/");
  for (const place of ["জিন্দাবাজার", "আম্বরখানা"]) {
    await page.locator(".neighborhood-pill").filter({ hasText: place }).click();
    await page.locator("#btn-pin").click();
  }
  await page.reload();
  const pins = page.locator(".local-pins");
  await pins.locator("summary").click();
  await pins.locator("div").first().locator("button").nth(2).click();
  await expect(pins.locator("div").first()).toContainText("জিন্দাবাজার");
  await pins.locator("div").first().locator("button").first().click();
  await expect(page.locator(".hero-headline")).toContainText("জিন্দাবাজার");
  await pins.locator("div").first().locator("button").last().click();
  await expect(pins.locator("div")).toHaveCount(1);
});
test("recent selected labels can be cleared without saving typed input", async ({
  page,
}) => {
  await page.route("**/api/areas/suggest?**", (r) =>
    r.fulfill({ json: { items: [{ area, ancestors: [] }] } }),
  );
  await page.goto("/");
  const search = page.locator("#area-search");
  await search.fill("DummyTypedQuery");
  await page.getByRole("option").filter({ hasText: "পরীক্ষা" }).click();
  await expect(page.locator(".hero-headline")).toHaveText("পরীক্ষা");
  await search.click();
  await expect(page.locator(".recent-areas")).toContainText("পরীক্ষা");
  await expect(page.locator(".recent-areas")).not.toContainText(
    "DummyTypedQuery",
  );
  await page.getByText("ইতিহাস মুছুন").click();
  await expect(page.locator(".recent-areas")).toHaveCount(0);
});
test("read-state filtering stays on this page", async ({ page, baseURL }) => {
  await page
    .context()
    .addCookies([{ name: "gridwatch_csrf", value: "dummy", url: baseURL! }]);
  await page.route("**/api/auth/refresh", (r) =>
    r.fulfill({
      json: {
        user: {
          id,
          display_name: "Fixture",
          email: "test@example.invalid",
          role: "user",
        },
        access_token: "dummy",
      },
    }),
  );
  await page.route("**/api/notifications?**", (r) =>
    r.fulfill({
      json: {
        items: ["A", "B"].map((x, i) => ({
          id: x,
          notice_title: "Message " + x,
          location_name: "Fixture",
          kinds: ["new_notice"],
          read_at: i ? "2025-01-02T00:00:00Z" : null,
          created_at: "2025-01-01T00:00:00Z",
        })),
        total: 2,
        unread: 1,
        page_size: 20,
        page: 1,
      },
    }),
  );
  await page.goto("/notifications");
  await page.locator(".inbox-filter button").nth(1).click();
  await expect(page.locator(".notification-list h2")).toHaveText(["Message A"]);
  await page.locator(".inbox-filter button").nth(2).click();
  await expect(page.locator(".notification-list h2")).toHaveText(["Message B"]);
});
test("verified local favourite order survives a fresh visit", async ({
  page,
}) => {
  const other = {
    ...area,
    id: "12345678-1234-4123-8123-123456789abd",
    name_bn: "অন্য পরীক্ষা",
  };
  await page.route("**/api/locations/" + other.id, (r) =>
    r.fulfill({ json: other }),
  );
  await page.goto("/?location_id=" + id);
  await expect(page.locator(".hero-headline")).toHaveText(area.name_bn);
  await page.locator("#btn-pin").click();
  await page.goto("/?location_id=" + other.id);
  await expect(page.locator(".hero-headline")).toHaveText(other.name_bn);
  await page.locator("#btn-pin").click();
  const pins = page.locator(".local-pins");
  await pins.locator("summary").click();
  await expect(pins.locator("div button:first-child")).toHaveText([
    other.name_bn,
    area.name_bn,
  ]);
  await pins.locator("div").first().locator("button").nth(2).click();
  await page.goto("/");
  await expect(page.locator(".hero-headline")).toHaveText(area.name_bn);
});
test("offline evidence without a cache timestamp never claims a new save", async ({
  page,
}) => {
  await page.route("**/api/area-overview?**", (r) =>
    r.fulfill({
      headers: { "X-GridWatch-Offline-Cache": "1" },
      json: {
        area,
        available: true,
        instance_mode: "pilot",
        retrieved_at: "2025-01-01T10:00:00Z",
        schedules: { items: [] },
        community: {
          with_power: 5,
          without_power: 0,
          unique_reporters: 5,
          low_confidence: false,
          latest_observed_at: "2025-01-01T09:57:00Z",
          window_minutes: 30,
        },
      },
    }),
  );
  await page.goto("/?location_id=" + id);
  const card = page.locator(".offline-evidence");
  await expect(card).toBeVisible();
  await expect(card).not.toContainText(/Last saved|শেষ সংরক্ষণ/);
  await expect(page.locator(".verdict-status-line")).toContainText(
    /not yet confirmed|নিশ্চিত নয়/,
  );
});

test("signed-in transfer keeps device pins and only sends explicit verified IDs", async ({
  page,
  baseURL,
}) => {
  await page.context().addCookies([
    { name: "gridwatch_csrf", value: "dummy", url: baseURL! },
    { name: "gridwatch-language", value: "en", url: baseURL! },
  ]);
  await page.route("**/api/auth/refresh", (r) =>
    r.fulfill({
      json: {
        user: {
          id,
          display_name: "Test",
          email: "dummy@example.invalid",
          role: "user",
        },
        access_token: "dummy",
      },
    }),
  );
  let writes = 0;
  await page.route("**/api/saved-areas?page=*", (r) =>
    r.fulfill({
      json: {
        items: [
          { ...area, available: true },
          {
            ...area,
            available: false,
            id: "12345678-1234-4123-8123-123456789abd",
          },
        ],
        page_size: 100,
        total: 2,
      },
    }),
  );
  await page.route("**/api/saved-areas/" + id, (r) => {
    if (r.request().method() === "POST") writes++;
    return r.fulfill({ json: { saved: true } });
  });
  await page.goto("/?location_id=" + id);
  const panel = page
    .locator(".local-pins")
    .filter({ has: page.locator(".gw-transfer") });
  await panel.locator("summary").click();
  await panel.getByRole("button", { name: "Import from account" }).click();
  await expect(panel.locator("fieldset div")).toHaveCount(1);
  expect(writes).toBe(0);
  await panel.getByRole("button", { name: "Copy to account" }).click();
  await expect.poll(() => writes).toBe(1);
  await page.route("**/api/areas/feedback", (r) =>
    r.fulfill({ status: 201, json: { received: true } }),
  );
  await page.goto("/services?section=help");
  await page
    .locator("details")
    .filter({ has: page.locator(".gw-review") })
    .locator("summary")
    .click();
  const review = page.locator(".gw-review");
  await review.getByLabel("Area or ward").fill("Test ward");
  await review.getByLabel("District").fill("Test district");
  const request = page.waitForRequest("**/api/areas/feedback");
  await review.getByRole("button", { name: "Send for review" }).click();
  expect((await request).postDataJSON()).toEqual({
    district: "Test district",
    area: "Test ward",
    reason: "missing",
  });
  await expect(review.getByRole("status")).toContainText(
    "Submitted for review",
  );
});
