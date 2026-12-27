import { expect, test, type Page } from "@playwright/test";

const areaId = "c85d0c7b-821d-4401-b461-90fb0edbe56a";
const instant = "2026-12-20T17:30:00Z";
const dates = Array.from({ length: 8 }, (_, i) => `2026-12-${20 + i}`);
const selectedDate = dates[1];
const areaName = "Fictional verified test area";
const noticeTitle = "Fictional selected-day notice";
const routePath = `/notices?location_id=${areaId}`;
const noNotice = "No verified notice";
const error = "The schedule could not be refreshed.";
const panel = (page: Page) => page.locator(".notice-week");
const dayButtons = (page: Page) =>
  panel(page).getByRole("button", {
    name: /\d{1,2} Dec/,
  });

test.use({ serviceWorkers: "block" });

async function fixtures(
  page: Page,
  baseURL: string,
  options: { mode?: "empty" | "error" | "limited"; dark?: boolean } = {},
) {
  let mode = options.mode;
  const noticeQueries: URLSearchParams[] = [];
  const weekQueries: URLSearchParams[] = [];
  await page
    .context()
    .addCookies([{ name: "gridwatch-language", value: "en", url: baseURL }]);
  await page.clock.setFixedTime(new Date(instant));
  if (options.dark) {
    await page.addInitScript(() => {
      localStorage.setItem("gw_v2_theme", "dark");
    });
  }
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === `/api/locations/${areaId}`) {
      return route.fulfill({
        json: {
          id: areaId,
          kind: "district",
          name_bn: "কাল্পনিক যাচাই করা পরীক্ষার এলাকা",
          name_en: areaName,
          slug: "fictional-verified-test-area",
          verification_status: "verified",
          source_url: "https://example.test/area",
          parent_id: null,
          aliases: [],
          version: 1,
          updated_at: instant,
        },
      });
    }
    if (url.pathname === "/api/notices/planned-week") {
      weekQueries.push(url.searchParams);
      if (mode === "error") {
        return route.fulfill({
          status: 503,
          json: { detail: "Fictional upstream failure" },
        });
      }
      return route.fulfill({
        json: {
          location_id: areaId,
          retrieved_at: instant,
          limited: mode === "limited",
          days:
            mode === "limited"
              ? []
              : dates.map((date) => ({
                  date,
                  announced_minutes:
                    mode !== "empty" && date === selectedDate ? 60 : null,
                })),
        },
      });
    }
    if (url.pathname === "/api/notices") {
      noticeQueries.push(url.searchParams);
      const selected =
        url.searchParams.get("schedule_day") === selectedDate &&
        url.searchParams.get("schedule_view") === "announced";
      return route.fulfill({
        json: {
          total: selected ? 1 : 0,
          page: 1,
          page_size: 10,
          source_status: {
            state: selected ? "verified_notice" : "no_notices",
            checked_at: instant,
            last_successful_check_at: instant,
          },
          items: selected
            ? [
                {
                  id: "8e05588b-ea9b-48ba-b2d2-f0f165fcc40f",
                  title: noticeTitle,
                  publisher: "Fictional test utility",
                  source_name: "Fictional test utility",
                  source_url: "https://example.test/planned-notice",
                  published_at: instant,
                  published_at_source: instant,
                  verified_at: instant,
                  status: "published",
                  lifecycle: "published",
                  verification_status: "verified",
                  verified: true,
                  is_demo: false,
                  valid_from: null,
                  valid_to: null,
                  fetched_at: instant,
                  version: 1,
                  created_at: instant,
                  updated_at: instant,
                  schedule: {
                    location_name: areaName,
                    coverage: [],
                    category: "maintenance",
                    category_label: "Maintenance",
                    starts_at: "2026-12-21T02:00:00Z",
                    ends_at: "2026-12-21T03:00:00Z",
                    status: "announced",
                    status_label: "Upcoming",
                    status_badge: null,
                    history: [],
                  },
                },
              ]
            : [],
        },
      });
    }
    return route.fulfill({
      json: { detail: "Not in this fixture" },
      status: 404,
    });
  });
  await page.goto(routePath);
  return {
    noticeQueries,
    weekQueries,
    recover: () => {
      mode = undefined;
    },
  };
}

test("selects the verified area and shows eight Dhaka dates", async ({
  page,
  baseURL,
}) => {
  const { weekQueries } = await fixtures(page, baseURL!);
  await expect(page.locator(".selected-area")).toContainText(areaName);
  await expect(dayButtons(page)).toHaveCount(8);
  await expect(dayButtons(page).first()).toHaveAccessibleName(/20 Dec/);
  await expect(dayButtons(page).last()).toHaveAccessibleName(/27 Dec/);
  await expect(dayButtons(page).getByText("60 min")).toHaveCount(1);
  await expect(dayButtons(page).getByText(noNotice)).toHaveCount(7);
  await expect(panel(page)).toContainText("This is not actual downtime.");
  expect(weekQueries[0]?.get("location_id")).toBe(areaId);
});

test("empty data says no verified notice rather than zero downtime", async ({
  page,
  baseURL,
}) => {
  await fixtures(page, baseURL!, { mode: "empty" });
  await expect(dayButtons(page).getByText(noNotice)).toHaveCount(8);
  await expect(panel(page).getByText("0 min", { exact: true })).toHaveCount(0);
  await expect(panel(page).getByText(error)).toHaveCount(0);
});

test("HTTP failure hides totals and retry reloads the fixture", async ({
  page,
  baseURL,
}) => {
  const state = await fixtures(page, baseURL!, { mode: "error" });
  await expect(panel(page).getByText(error)).toBeVisible();
  await expect(dayButtons(page)).toHaveCount(0);
  state.recover();
  await panel(page).getByRole("button", { name: "Try again" }).click();
  await expect(dayButtons(page)).toHaveCount(8);
  await expect(panel(page).getByText(error)).toHaveCount(0);
  expect(state.weekQueries.length).toBeGreaterThanOrEqual(2);
});

test("a limit response warns instead of showing a partial total", async ({
  page,
  baseURL,
}) => {
  await fixtures(page, baseURL!, { mode: "limited" });
  await expect(panel(page)).toContainText(
    "without risking an incomplete total",
  );
  await expect(dayButtons(page)).toHaveCount(0);
});

test("day button sends the selected area, date and announced filter; clear removes date", async ({
  page,
  baseURL,
}) => {
  const { noticeQueries } = await fixtures(page, baseURL!);
  const secondDay = dayButtons(page).nth(1);
  await secondDay.press("Enter");
  await expect(secondDay).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(noticeTitle, { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/schedule_day=2026-12-21/);
  const selected = noticeQueries.find(
    (query) =>
      query.get("include_schedule") === "true" &&
      query.get("schedule_day") === selectedDate,
  );
  expect(selected?.get("schedule_view")).toBe("announced");
  expect(selected?.get("location_id")).toBe(areaId);
  expect(selected?.get("page")).toBe("1");
  await page.getByRole("button", { name: /Clear selected date/ }).click();
  await expect(secondDay).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText(noticeTitle, { exact: true })).toHaveCount(0);
  await expect(page).not.toHaveURL(/schedule_day=/);
});

for (const width of [320, 400]) {
  for (const dark of [false, true]) {
    test(`mobile ${width}px ${dark ? "dark" : "light"}: all day buttons fit and are tappable`, async ({
      page,
      baseURL,
    }) => {
      await page.setViewportSize({ width, height: 780 });
      await fixtures(page, baseURL!, { dark });
      await expect(page.locator("html")).toHaveAttribute(
        "data-theme",
        dark ? "dark" : "light",
      );
      await expect(dayButtons(page)).toHaveCount(8);
      const layout = await panel(page).evaluate((node) => ({
        viewport: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        bounds: [...node.querySelectorAll(".notice-week-day")].map((day) => {
          const box = day.getBoundingClientRect();
          return {
            left: box.left,
            right: box.right,
            width: box.width,
            height: box.height,
          };
        }),
      }));
      expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewport);
      expect(layout.bounds).toHaveLength(8);
      for (const rect of layout.bounds) {
        expect(rect.left).toBeGreaterThanOrEqual(0);
        expect(rect.right).toBeLessThanOrEqual(layout.viewport + 1);
        expect(rect.width).toBeGreaterThanOrEqual(44);
        expect(rect.height).toBeGreaterThanOrEqual(44);
      }
      await dayButtons(page).nth(1).click();
      await expect(page.getByText(noticeTitle, { exact: true })).toBeVisible();
    });
  }
}
