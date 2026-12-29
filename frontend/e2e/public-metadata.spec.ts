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
    "/services",
    "/weather",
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

const village = "/villages/bbs22%3A91-60-784-525-268";
const site = "https://gridwatch-bd.vercel.app";
test("village metadata uses the census identity and excludes arbitrary query data", async ({
  request,
}) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const urls = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g), (m) => m[1]);
  expect(new Set(urls).size).toBe(urls.length);
  expect(urls).toContain(site + village);
  expect(urls.every((url) => !url.includes("?"))).toBeTruthy();
  for (const locale of ["en", "bn"]) {
    const response = await request.get(village + "?search=privatefixture", {
      headers: {
        cookie: "gridwatch-language=" + locale,
        "user-agent": "Twitterbot/1.0",
      },
    });
    expect(response.ok()).toBeTruthy();
    const head = (await response.text()).split("</head>")[0];
    expect(head).toContain('rel="canonical" href="' + site + village + '"');
    expect(head).toContain(
      'property="og:url" content="' + site + village + '"',
    );
    expect(head).toContain('name="twitter:title" content="Nachharatpur');
    expect(head).toContain(
      locale === "en" ? "No live power data" : "লাইভ বিদ্যুৎ তথ্য নেই",
    );
    expect(head).not.toContain("privatefixture");
  }
});
test("sample preview, private indexing headers and share image", async ({
  request,
}) => {
  const sample = await (
    await request.get("/?preview=sample", {
      headers: { "user-agent": "Twitterbot/1.0" },
    })
  ).text();
  expect(sample).toContain('property="og:title" content="নমুনা');
  expect(sample).toContain('name="robots" content="noindex');
  for (const path of [
    "/login",
    "/reset",
    "/dashboard",
    "/admin",
    "/history",
    "/notifications",
  ]) {
    const response = await request.get(path);
    expect(response.headers()["x-robots-tag"], path).toContain("noindex");
  }
  const png = await (await request.get("/share-image")).body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});
test("manifest shortcuts, language and install icons", async ({ request }) => {
  for (const locale of ["en", "bn"]) {
    const manifest = await (
      await request.get("/manifest.webmanifest", {
        headers: { cookie: "gridwatch-language=" + locale },
      })
    ).json();
    expect(manifest.lang).toBe(locale);
    expect(manifest.shortcuts.map((s: { url: string }) => s.url)).toEqual([
      "/areas",
      "/notices",
      "/weather",
    ]);
    expect(manifest.shortcuts[0].name).toBe(
      locale === "en" ? "Find an area" : "এলাকা খুঁজুন",
    );
    for (const icon of manifest.icons) {
      const png = await (await request.get(icon.src)).body();
      expect(png.readUInt32BE(16) + "x" + png.readUInt32BE(20)).toBe(
        icon.sizes,
      );
    }
  }
});
test("offline fallback retries the same village after reconnecting", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await page.reload();
  await context.setOffline(true);
  try {
    await page.goto(village);
    const retry = page.getByRole("button", { name: "আবার চেষ্টা করুন" });
    await expect(retry).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    if (process.env.GW9_CAPTURE)
      await page.screenshot({ path: "/tmp/gw9-offline.png" });
  } finally {
    await context.setOffline(false);
  }
  await page.getByRole("button", { name: "আবার চেষ্টা করুন" }).click();
  await expect(page.locator("#village-name")).toHaveText("Nachharatpur");
  await expect(page).toHaveURL(village);
});
