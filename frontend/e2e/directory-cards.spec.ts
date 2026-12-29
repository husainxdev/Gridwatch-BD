import { test, expect } from "@playwright/test";

test("area cards fit each viewport and keep independent keyboard disclosures", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/areas");
  const cards = page.locator(".explorer-cards > li");
  await expect(cards).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const width of [320, 390, 768, 1024, 1280, 1536]) {
    await page.setViewportSize({ width, height: 950 });
    const boxes = await cards.evaluateAll((items) =>
      items.map((x) => {
        const { x: left, y, width, height } = x.getBoundingClientRect();
        return {
          left,
          y,
          width,
          height,
          overflow: x.scrollWidth - x.clientWidth,
        };
      }),
    );
    if (process.env.CARD_CAPTURE) {
      await page.setViewportSize({ width, height: 1900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page
        .locator(width >= 1280 ? ".explorer-content" : ".explorer-cards")
        .screenshot({
          path: "/tmp/gw-cards-" + width + ".png",
          animations: "disabled",
        });
    }
    expect(boxes.filter((b) => b.y === boxes[0].y)).toHaveLength(
      width < 600 ? 1 : 2,
    );
    expect(boxes.every((b) => b.height < 390 && b.overflow <= 1)).toBeTruthy();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    expect(
      await cards
        .first()
        .locator("summary,.explorer-card-actions > *")
        .evaluateAll((nodes) =>
          nodes.every((n) => n.getBoundingClientRect().height >= 44),
        ),
    ).toBe(true);
  }
  const first = cards.first(),
    peer = cards.nth(1);
  const height = await peer.evaluate((el) => el.clientHeight);
  for (const disclosure of await first.locator("summary").all()) {
    await disclosure.focus();
    await disclosure.press("Enter");
    await expect(first.locator("details[open]")).toHaveCount(1);
    expect(await peer.evaluate((el) => el.clientHeight)).toBe(height);
    await disclosure.press("Space");
    await expect(first.locator("details[open]")).toHaveCount(0);
  }

  await page
    .context()
    .addCookies([{ name: "gridwatch-language", value: "en", url: baseURL! }]);
  await page.addInitScript(() => localStorage.setItem("gw_v2_theme", "dark"));
  await page.goto("/areas");
  await expect(cards).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await expect(cards.first().locator(".explorer-path")).toHaveText("Sylhet");
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 950 });
    expect(
      await cards.evaluateAll((nodes) =>
        nodes.every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
    ).toBe(true);
    if (process.env.CARD_CAPTURE && width === 768)
      await page
        .locator(".explorer-cards")
        .screenshot({ path: "/tmp/gw-cards-dark.png", animations: "disabled" });
  }
});

test("IME composition owns Escape and clearing text keeps active directory filters", async ({
  page,
}) => {
  await page.goto("/areas?branch=portal&kind=district&search=Sylhet");
  const input = page.locator("#directory-query");
  await expect(page.locator(".explorer-card").first()).toBeVisible();
  await input.focus();
  await input.dispatchEvent("compositionstart");
  await input.dispatchEvent("keydown", { key: "Escape", isComposing: true });
  await input.dispatchEvent("compositionend");
  await expect(input).toHaveValue("Sylhet");
  for (const clear of ["escape", "button"]) {
    await input.fill("Sylhet");
    if (clear === "escape") await input.press("Escape");
    else await page.locator(".explorer-clear").click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(page.locator(".explorer-card")).toHaveCount(4);
    await expect(page.locator(".explorer-kind select")).toHaveValue("district");
    await expect(page).toHaveURL(/branch=portal&kind=district$/);
  }
});
