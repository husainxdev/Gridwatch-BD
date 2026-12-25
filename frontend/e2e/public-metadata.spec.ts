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

test("mobile loads compact local lantern and skyline without the legacy photograph", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const legacy: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("gridwatch-neighborhood.webp")) legacy.push(r.url());
  });
  const lantern = page.waitForResponse((r) =>
    r.url().endsWith("/art/lantern-idle.svg"),
  );
  await page.goto("/");
  expect((await lantern).ok()).toBe(true);
  await expect(page.locator(".lamp-art")).toHaveCSS("width", "140px");
  await expect(page.locator(".night-sky")).toHaveCSS(
    "background-image",
    /skyline-quiet/,
  );
  await page.evaluate(() => localStorage.setItem("gridwatch-low-data", "1"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-low-data", "true");
  await expect(
    page.locator('link[rel="preload"][as="image"]:not([href^="/art/"])'),
  ).toHaveCount(0);
  expect(legacy).toHaveLength(0);
});
