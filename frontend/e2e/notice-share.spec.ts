import { expect, test, type Page } from "@playwright/test";

const area = "c85d0c7b-821d-4401-b461-90fb0edbe56a";
const day = "2026-12-21";
const clock = "2026-12-20T17:30:00Z";
const areaName = "Fictional share-link test area";

test.use({ serviceWorkers: "block" });

async function setup(page: Page, origin: string) {
  await page
    .context()
    .addCookies([{ name: "gridwatch-language", value: "en", url: origin }]);
  await page.clock.setFixedTime(new Date(clock));
  const selectedQueries: URLSearchParams[] = [];
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === `/api/locations/${area}`) {
      return route.fulfill({
        json: {
          id: area,
          name_bn: "কাল্পনিক পরীক্ষার এলাকা",
          name_en: areaName,
          kind: "district",
          slug: "fictional-notice-share-area",
          verification_status: "verified",
          source_url: "https://example.test/area",
          parent_id: null,
          aliases: [],
          version: 1,
          updated_at: clock,
        },
      });
    }
    if (url.pathname === "/api/notices/planned-week") {
      return route.fulfill({
        json: {
          location_id: area,
          retrieved_at: clock,
          limited: false,
          days: [{ date: day, announced_minutes: 60 }],
        },
      });
    }
    if (url.pathname === "/api/notices") {
      if (url.searchParams.get("schedule_day")) {
        selectedQueries.push(url.searchParams);
      }
      return route.fulfill({
        json: {
          items: [],
          total: 0,
          page: 1,
          page_size: 10,
          source_status: {
            state: "no_notices",
            checked_at: clock,
            last_successful_check_at: clock,
          },
        },
      });
    }
    return route.fulfill({ status: 404, json: { detail: "Not in fixture" } });
  });
  return selectedQueries;
}

const button = (page: Page) =>
  page.getByRole("button", { name: "Copy notice link" });
const dayButton = (page: Page) => page.locator(".notice-week-day").first();

for (const width of [375, 1440]) {
  test.describe(width + "px", () => {
    const viewport = { width, height: 850 };
    test.use({ viewport });
    test("copied URL restores the date and exact area in a fresh page", async ({
      page,
      baseURL,
      browser,
    }) => {
      await setup(page, baseURL!);
      let actuallyCopied: string | undefined;
      await page.exposeFunction("recordClipboardFixture", (value: string) => {
        actuallyCopied = value;
      });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: (value: string) =>
              (
                window as unknown as {
                  recordClipboardFixture(value: string): Promise<void>;
                }
              ).recordClipboardFixture(value),
          },
        });
      });
      await page.goto(
        `/notices?location_id=${area}&irrelevant=not-for-sharing`,
      );
      await dayButton(page).click();
      await expect(dayButton(page)).toHaveAttribute("aria-pressed", "true");
      await button(page).click();
      await expect(page.getByText("Notice link copied.")).toBeVisible();
      expect(actuallyCopied).toBeTruthy();

      const destination = new URL(actuallyCopied!);
      expect([...destination.searchParams.keys()].sort()).toEqual([
        "location_id",
        "schedule_day",
        "schedule_view",
      ]);

      const receiver = await browser.newPage({
        serviceWorkers: "block",
        viewport,
      });
      try {
        const queries = await setup(receiver, baseURL!);
        await receiver.goto(destination.href);
        await expect(dayButton(receiver)).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        await expect(receiver.locator(".selected-area")).toContainText(
          areaName,
        );
        await expect
          .poll(() =>
            queries.some(
              (q) =>
                q.get("location_id") === area &&
                q.get("schedule_day") === day &&
                q.get("schedule_view") === "announced",
            ),
          )
          .toBe(true);
      } finally {
        await receiver.close();
      }
    });
  });
}
test("denied clipboard offers a selectable link, cleared when filtering changes", async ({
  page,
  baseURL,
}) => {
  await setup(page, baseURL!);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("Fixture: denied")) },
    });
  });
  await page.goto(`/notices?location_id=${area}`);
  await dayButton(page).click();
  await expect(dayButton(page)).toHaveAttribute("aria-pressed", "true");
  await button(page).click();
  await expect(
    page.getByText("Could not copy automatically. Copy the link below."),
  ).toBeVisible();
  const manual = page.getByRole("textbox", { name: "Notice link to copy" });
  await expect(manual).toHaveAttribute("readonly", "");
  const destination = new URL(await manual.inputValue());
  expect(destination.searchParams.get("location_id")).toBe(area);
  expect(destination.searchParams.get("schedule_day")).toBe(day);
  await page.getByRole("button", { name: /Clear selected date/ }).click();
  await expect(manual).toHaveCount(0);
});
