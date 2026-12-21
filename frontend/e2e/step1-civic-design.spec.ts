import { openSettings } from "./site-menu";
import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce", serviceWorkers: "block" });

for (const width of [320, 390, 768, 1440]) {
  test(`step 1 navigation and compact map at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/**", (route) =>
      route.fulfill({ status: 503, json: { detail: "Unavailable" } }),
    );
    await page.route(
      "https://www.openstreetmap.org/export/embed.html?**",
      (route) =>
        route.fulfill({ body: "Map provider blocked for isolated UI test" }),
    );
    await page.goto("/");
    const header = page.getByRole("banner");
    await expect(page.locator(".report-actions .btn-report")).toHaveCount(3);
    if (width <= 900)
      expect((await header.boundingBox())!.height).toBeLessThanOrEqual(76);
    await openSettings(page);
    await expect(header.locator('a[href="tel:999"]')).toBeVisible();
    await expect(header.locator('a[href="tel:16200"]')).toBeVisible();
    await expect(header.getByRole("navigation").getByRole("link")).toHaveCount(
      6,
    );
    await header.getByRole("link", { name: "সব সেবা" }).click();
    const services = page.getByRole("navigation", { name: "সেবা বাছুন" });
    await expect(
      services.getByRole("link", { name: "রিপোর্ট", exact: true }),
    ).toHaveAttribute("href", /section=reports/);
    await services.getByRole("link", { name: "মানচিত্র" }).click();
    const map = page.locator(".civic-city-map");
    const toggle = map.getByRole("button", { name: "মানচিত্র চালু করুন" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(map.locator("iframe")).toHaveCount(0);
    await toggle.click();
    await expect(map.locator("iframe")).toHaveCount(1);
    await map.getByRole("button", { name: "মানচিত্র বন্ধ করুন" }).click();
    await expect(map.locator("iframe")).toHaveCount(0);
    await expect(
      map.getByRole("link", { name: "সম্পূর্ণ মানচিত্র দেখুন" }),
    ).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/#map=13/24.8992/91.8685",
    );
    await services.getByRole("link", { name: "সহায়তা" }).click();
    await expect(page.locator(".civic-how li")).toHaveCount(3);
    for (const step of await page.locator(".civic-how li").all()) {
      const circle = await step.locator(".civic-step-number").boundingBox();
      const title = await step.locator("h3").boundingBox();
      expect(circle!.x + circle!.width).toBeLessThanOrEqual(title!.x);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const number of ["999", "16200"]) {
      await expect(
        page.locator(`#emergency-contact a[href="tel:${number}"]`),
      ).toHaveCount(1);
    }
    if (process.env.GRIDWATCH_STEP1_SCREENSHOTS === "1") {
      await page.screenshot({
        path: `step1-preview/home-${width}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
  });
}

test("low-data visitors can still choose to open the map", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("gridwatch-low-data", "1"),
  );
  await page.route("**/api/**", (route) =>
    route.fulfill({ status: 503, json: { detail: "Unavailable" } }),
  );
  await page.route(
    "https://www.openstreetmap.org/export/embed.html?**",
    (route) => route.fulfill({ body: "Isolated map test" }),
  );
  await page.goto("/services?section=map");
  const map = page.locator(".civic-city-map");
  await expect(page.locator("html")).toHaveAttribute("data-low-data", "true");
  await expect(map.locator("iframe")).toHaveCount(0);
  await map.getByRole("button", { name: "মানচিত্র চালু করুন" }).click();
  await expect(map.locator("iframe")).toHaveCount(1);
});

test("map uses the shared ward without sending a private area to the provider", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  let embeds = 0;
  await page.route(
    "https://www.openstreetmap.org/export/embed.html?**",
    (route) => {
      embeds++;
      return route.fulfill({ body: "Map test" });
    },
  );
  await page.goto("/services?section=map");
  const map = page.locator(".civic-city-map");
  expect(embeds).toBe(0);
  await map.getByRole("button", { name: "মানচিত্র চালু করুন" }).click();
  const frame = map.locator("iframe");
  await frame.scrollIntoViewIfNeeded();
  await expect.poll(() => embeds).toBe(1);
  const url = await frame.getAttribute("src");
  await openSettings(page);
  await page.locator(".area-ribbon .header-area").click();
  const drawer = page.getByRole("dialog", { name: "এলাকা বদলান" });
  await drawer.getByLabel("এলাকার নাম খুঁজুন").fill("sylht WaDr 01");
  await drawer
    .getByRole("listbox")
    .getByRole("option", { name: /১ নম্বর ওয়ার্ড.*সিলেট সিটি/ })
    .click();
  await drawer.getByRole("button", { name: "এই এলাকা বেছে নিন" }).click();
  await expect(map.locator(".map-selection")).toContainText("১ নম্বর ওয়ার্ড");
  await expect(frame).toHaveAttribute("src", url!);
  await map.getByLabel("মানচিত্রে দেখুন").selectOption("sylhet_div");
  await expect(frame).not.toHaveAttribute("src", url!);
  expect(
    new URL((await frame.getAttribute("src"))!).searchParams.has("marker"),
  ).toBe(false);
  await expect(map.locator(".map-selection")).toContainText("১ নম্বর ওয়ার্ড");
  await expect(
    map.getByRole("link", { name: "এলাকার খবর দেখুন" }),
  ).toHaveAttribute("href", "?section=notices#area-overview");
});
