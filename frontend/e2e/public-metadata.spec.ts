import { expect, test } from "@playwright/test";
test("sitemap and public sharing metadata agree on the Vercel origin", async ({
  request,
}) => {
  const origin = "https://gridwatch-bd.vercel.app";
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(await (await request.get("/robots.txt")).text()).toContain(
    origin + "/sitemap.xml",
  );
  for (const path of [
    "/",
    "/notices",
    "/sources",
    "/help",
    "/privacy",
    "/tools",
    "/areas",
  ]) {
    const url = origin + path;
    expect(sitemap).toContain("<loc>" + url + "</loc>");
    const response = await request.get(path);
    expect(response.ok()).toBeTruthy();
    const html = await response.text();
    const canonical = path === "/" ? origin : url;
    expect(html).toContain('rel="canonical" href="' + canonical + '"');
    expect(html).toContain('property="og:url" content="' + canonical + '"');
    expect(html).toContain(origin + "/share-image");
  }
});

test("editorial homepage does not preload the unused original photograph", async ({
  page,
}) => {
  const photo = 'link[rel="preload"][href="/gridwatch-neighborhood.webp"]';
  await page.goto("/");
  await expect(page.locator(photo)).toHaveCount(0);
  await page.goto("/help");
  await expect(page.locator(photo)).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("gridwatch-low-data", "1"));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-low-data", "true");
  await expect(page.locator(photo)).toHaveCount(0);
  await expect(page.locator(".civic-hero-photo")).toBeHidden();
});

test("mobile hero uses inline artwork without photo downloads or image preloads, including low data", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const photos: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    const asset = url.searchParams.get("url") ?? url.pathname;
    if (
      asset.includes("gridwatch-neighborhood.webp") ||
      (request.resourceType() === "image" &&
        /\.(avif|webp|jpe?g|png)(?:\?|$)/i.test(asset))
    )
      photos.push(url.href);
  });

  for (const lowData of [false, true]) {
    if (lowData) {
      await page.evaluate(() =>
        localStorage.setItem("gridwatch-low-data", "1"),
      );
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute(
        "data-low-data",
        "true",
      );
    } else {
      await page.goto("/");
    }
    const hero = page.locator("#area-status-view");
    await expect(hero.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(hero.locator("img, picture, svg image, video")).toHaveCount(0);
    await expect(hero.locator(".civic-hero-photo")).toHaveCount(0);
    if (!lowData) {
      const bridge = hero.locator("svg.verdict-bridge-backdrop");
      await expect(bridge).toBeVisible();
      await expect(bridge.locator("path").first()).toBeAttached();
    }
    await expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(
      0,
    );
    expect(photos).toEqual([]);
  }
});
