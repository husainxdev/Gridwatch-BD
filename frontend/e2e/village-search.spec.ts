import { expect, test } from "@playwright/test";

test("village search opens one site shell and returns to the filtered list", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const search = page.getByRole("search").getByRole("combobox");
  await search.fill("Nachharatpur");
  const match = page
    .getByRole("option")
    .filter({ hasText: "Nachharatpur" })
    .first();
  await expect(match).toBeVisible();
  await expect(match.locator("strong")).toHaveText("Nachharatpur");
  if (process.env.BLUE_CAPTURE)
    await page.screenshot({ path: "/tmp/blue-search.png" });
  await match.click();
  await expect(page).toHaveURL(/\/villages\//);
  const card = page.locator(".village-detail");
  await expect(card.getByRole("heading", { level: 1 })).toHaveText(
    "Nachharatpur",
  );
  await expect(card.getByRole("link").last()).toContainText("পৃষ্ঠা ২৪৭");
  await expect(card).toContainText("লাইভ বিদ্যুৎ তথ্য নেই");
  await expect(card.getByRole("link").last()).toHaveAttribute(
    "href",
    /#page=247$/,
  );
  for (const selector of ["main", ".site-header", ".site-footer"])
    await expect(page.locator(selector)).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    if (process.env.BLUE_CAPTURE)
      await page.screenshot({ path: "/tmp/blue-" + width + ".png" });
  }
  await card.getByRole("link").first().click();
  await expect(
    page.locator("#nearby-village-directory .village-entry-link").first(),
  ).toContainText("Nachharatpur");
});

test("English dark village results keep the name visible on small screens", async ({
  page,
  baseURL,
}) => {
  await page
    .context()
    .addCookies([{ name: "gridwatch-language", value: "en", url: baseURL! }]);
  await page.addInitScript(() => localStorage.setItem("gw_v2_theme", "dark"));
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/");
  const input = page.getByRole("search").getByRole("combobox");
  await input.fill("Nachharatpur");
  const result = page
    .getByRole("option")
    .filter({ hasText: "Nachharatpur" })
    .first();
  await expect(result).toContainText("Census fallback");
  await expect(result).toBeInViewport();
  expect(await result.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await result.click();
  await expect(page.locator(".village-detail")).toContainText(
    "There is no live power data for this village.",
  );
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".site-header")).toHaveCount(1);
  if (process.env.BLUE_CAPTURE)
    await page.screenshot({ path: "/tmp/blue-night.png" });
});
