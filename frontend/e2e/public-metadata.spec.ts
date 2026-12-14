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

test("only the standard homepage preloads the original photograph", async ({
  page,
}) => {
  const photo = 'link[rel="preload"][href="/gridwatch-neighborhood.webp"]';
  await page.goto("/");
  await expect(page.locator(photo)).toHaveAttribute("fetchpriority", "high");
  await page.goto("/help");
  await expect(page.locator(photo)).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("gridwatch-low-data", "1"));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-low-data", "true");
  await expect(page.locator(photo)).toHaveCount(0);
  await expect(page.locator(".civic-hero-photo")).toBeHidden();
});
