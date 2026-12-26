import { openSettings } from "./site-menu";
import { test, expect } from "@playwright/test";
import { chooseArea } from "./area-drawer";
import AxeBuilder from "@axe-core/playwright";

test.use({ serviceWorkers: "block" });
test("public home renders real area evidence, preserves stale facts and changes area safely", async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const admin = await (
    await request.post("/api/auth/login", {
      data: {
        email: "phase-admin@example.com",
        password: process.env.BROWSER_TEST_PASSWORD!,
      },
    })
  ).json();
  const headers = { Authorization: "Bearer " + admin.access_token };
  const suffix = crypto
    .randomUUID()
    .replace(/\d/g, (d) => String.fromCharCode(97 + Number(d)));
  const locations: { id: string; name_bn: string }[] = [];
  for (const letter of ["A", "B"]) {
    const response = await request.post("/api/admin/locations", {
      headers,
      data: {
        name_bn: `কাল্পনিক public ${letter} ${suffix}`,
        name_en: `Fictional public ${letter} ${suffix}`,
        slug: `public-${letter.toLowerCase()}-${suffix}`,
        kind: "division",
        aliases: [`Public ${letter} ${suffix}`],
      },
    });
    expect(response.status()).toBe(201);
    const item = await response.json();
    expect(
      (
        await request.post(`/api/admin/locations/${item.id}/verify`, {
          headers,
          data: {
            version: 1,
            source_url: "https://example.com/fictional-public-location",
          },
        })
      ).status(),
    ).toBe(200);
    locations.push(item);
  }
  const area = locations[0].id;
  const title = `Fictional public notice ${suffix}`;
  const notice = await (
    await request.post("/api/admin/notices", {
      headers,
      data: {
        title,
        body: "Fictional QA announcement, not real electricity data",
        source_url: "https://example.com/fictional-public-notice",
        publisher: "Fictional public QA",
        published_at: null,
      },
    })
  ).json();
  expect(
    (
      await request.post(`/api/admin/notices/${notice.id}/verify`, {
        headers,
        data: { version: 1 },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.post(`/api/admin/notices/${notice.id}/publish`, {
        headers,
        data: { version: 2 },
      })
    ).status(),
  ).toBe(200);
  const instant = Date.now();
  const schedule = await (
    await request.post("/api/admin/schedules", {
      headers,
      data: {
        notice_id: notice.id,
        location_id: area,
        starts_at: new Date(instant + 3600000).toISOString(),
        ends_at: new Date(instant + 7200000).toISOString(),
      },
    })
  ).json();
  expect(
    (
      await request.post(`/api/admin/schedules/${schedule.id}/publish`, {
        headers,
        data: { version: 1 },
      })
    ).status(),
  ).toBe(200);
  for (const [kind, minutes] of [
    ["still_off", 2],
    ["power_back", 1],
    ["power_off", 65],
  ] as const) {
    const person = await (
      await request.post("/api/auth/register", {
        data: {
          email: `fictional-public-${crypto.randomUUID()}@example.com`,
          password: "public-test-only-password",
          display_name: "Fictional public reporter",
        },
      })
    ).json();
    expect(
      (
        await request.post("/api/reports", {
          headers: { Authorization: "Bearer " + person.access_token },
          data: {
            location_id: area,
            kind,
            observed_at: new Date(instant - minutes * 60000).toISOString(),
            idempotency_key: crypto.randomUUID(),
            note: "PRIVATE PUBLIC TEST NOTE",
          },
        })
      ).status(),
    ).toBe(201);
  }
  await page.goto(`/?location_id=${area}`);
  await expect(
    page.getByRole("heading", { name: locations[0].name_bn }),
  ).toBeVisible();
  const brief = page.locator(".schedule-brief");
  await expect(brief.getByText(title)).toBeVisible();
  await expect(brief.locator("time")).toHaveCount(2);
  await expect(brief.locator("a[target=_blank]")).toHaveAttribute(
    "href",
    "https://example.com/fictional-public-notice",
  );
  await expect(brief.locator(".schedule-action")).toHaveAttribute(
    "href",
    "/notices?location_id=" + area,
  );
  await openSettings(page);
  await page.getByRole("banner").getByRole("link", { name: "সব সেবা" }).click();
  const switcher = page.getByRole("navigation", { name: "সেবা বাছুন" });
  await expect(switcher).toBeVisible();
  await switcher.getByRole("link", { name: "নোটিশ", exact: true }).click();
  const noticeDetails = page.locator("details.official-notice-evidence");
  const reportDetails = page.locator("details.community-evidence");
  await expect(noticeDetails.locator("summary")).toBeVisible();
  await expect(noticeDetails).not.toHaveAttribute("open");
  await noticeDetails.locator("summary").click();
  await expect(
    page.locator(".official-notice-evidence").getByText(title),
  ).toBeVisible();
  await switcher.getByRole("link", { name: "রিপোর্ট", exact: true }).click();
  await expect(reportDetails).not.toHaveAttribute("open");
  await reportDetails.locator("summary").click();
  await expect(
    page.getByRole("region", { name: "এলাকার খবর এক নজরে" }),
  ).toContainText(title);
  const reports = page.locator(".community-report-history");
  await expect(
    reports.getByText("এলাকার মানুষের দেওয়া খবর। সরকারি নোটিশ আলাদা।"),
  ).toBeVisible();
  await expect(
    reports.getByRole("heading", { name: "পুরোনো রিপোর্ট" }),
  ).toBeVisible();
  await expect(reports.locator(".home-report-list").last()).toContainText(
    "বিদ্যুৎ নেই",
  );
  await expect(reports.locator(".home-report-list").last()).toContainText(
    locations[0].name_bn,
  );
  await expect(page.locator(".home-counts dd")).toHaveText(["১", "১", "২"]);
  await expect(page.getByText("বিদ্যুতের অবস্থা: নিশ্চিত নয়")).toBeVisible();
  await expect(page.getByText("PRIVATE PUBLIC TEST NOTE")).toHaveCount(0);
  // The same cleanup event is emitted when anonymous session restore gets 401.
  // Public evidence survives; separate account-switch tests enforce private clearing.
  await page.evaluate(() =>
    window.dispatchEvent(new Event("gridwatch-session-ended")),
  );
  await expect(page.locator(".home-counts dd")).toHaveText(["১", "১", "২"]);
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() =>
      Array.from(document.querySelectorAll("main *"))
        .filter((element) => {
          const r = element.getBoundingClientRect();
          return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1);
        })
        .map((element) => ({
          tag: element.tagName,
          classes: element.className,
        })),
    );
    expect(overflow).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      result.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
  }
  const observed = await page
    .locator(".home-report-list li span")
    .first()
    .textContent();
  await switcher.getByRole("link", { name: "নোটিশ", exact: true }).click();
  let fail = true;
  await page.route("**/api/area-overview?**", (route) =>
    fail
      ? route.fulfill({
          status: 503,
          json: { detail: "Controlled unavailable" },
        })
      : route.continue(),
  );
  await page
    .locator("#area-overview")
    .getByRole("button", { name: "আবার দেখুন" })
    .click();
  await expect(
    page.locator("#area-overview .notice-source-fetch_failed"),
  ).toContainText("নোটিশ আনা যায়নি");
  await switcher.getByRole("link", { name: "রিপোর্ট", exact: true }).click();
  await reportDetails.locator("summary").click();
  await expect(page.locator(".home-counts dd")).toHaveText(["১", "১", "২"]);
  await switcher.getByRole("link", { name: "নোটিশ", exact: true }).click();
  fail = false;
  await page
    .getByRole("button", { name: "আবার চেষ্টা করুন", exact: true })
    .click();
  await expect(
    page.locator("#area-overview .notice-source-fetch_failed"),
  ).toHaveCount(0);
  await switcher.getByRole("link", { name: "রিপোর্ট", exact: true }).click();
  await reportDetails.locator("summary").click();
  expect(
    await page.locator(".home-report-list li span").first().textContent(),
  ).toBe(observed);
  await switcher
    .getByRole("link", { name: "এলাকা খুঁজুন", exact: true })
    .click();
  await page.locator("#home-area-search").fill(`Public B ${suffix}`);
  await page.locator("#home-area-search").press("Enter");
  await page
    .getByRole("listbox")
    .getByRole("option")
    .filter({ hasText: locations[1].name_bn })
    .click();
  await page.getByRole("button", { name: "এই এলাকা বেছে নিন" }).click();
  await switcher.getByRole("link", { name: "রিপোর্ট", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: locations[1].name_bn }),
  ).toBeVisible();
  await expect(page.locator(".live-area-status")).toHaveAttribute(
    "data-state",
    "empty",
  );
  await expect(page.getByText(title)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("login/signup preserve the intended route and reject external or looping returns", async ({
  page,
}) => {
  await page.goto("/activities?search=return-check");
  await expect(
    page.getByRole("heading", { name: "লগইন", exact: true }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get("next")).toBe(
    "/activities?search=return-check",
  );
  await page.getByRole("link", { name: "নিবন্ধন", exact: true }).click();
  await page.locator("input[name=name]").fill("Fictional return path user");
  await page
    .locator("input[name=email]")
    .fill(`return-${crypto.randomUUID()}@example.com`);
  await page.locator("input[name=password]").fill("return-test-only-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(page).toHaveURL(/\/activities\?search=return-check$/);
  await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);
  await expect(page.getByLabel("কাজ খুঁজুন")).toHaveValue("return-check");
  for (const unsafe of [
    "https://escape.invalid/path",
    "//escape.invalid/path",
    "/\\escape.invalid",
    "/login",
    "/reset#token=never-use",
    "/dashboard\n",
  ]) {
    await page.goto(`/login?next=${encodeURIComponent(unsafe)}`);
    await expect(page).toHaveURL(/\/dashboard$/);
  }
  await page.goto(
    `/login?next=${encodeURIComponent("/history?status=completed")}`,
  );
  await expect(page).toHaveURL(/\/history\?status=completed$/);
  await expect(
    page.getByRole("heading", { name: "আমার ইতিহাস" }),
  ).toBeVisible();
});
