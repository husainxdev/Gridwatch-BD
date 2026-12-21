import { openSettings } from "./site-menu";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { chooseArea } from "./area-drawer";

const routes = [
  ["/", "আপনার এলাকায় বিদ্যুৎ আছে?"],
  ["/notices", "নোটিশ ও ঘোষণা"],
  ["/history", "আমার ইতিহাস"],
  ["/dashboard", /শুভ|স্বাগতম/],
  ["/activities", "কাজের সময় ও ঘোষণার মিল"],
  ["/help", "কীভাবে ব্যবহার করবেন"],
  ["/sources", "তথ্য কোথা থেকে আসে"],
] as const;

test.use({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });

test("seven civic pages use one selected area and fit a 375px viewport", async ({
  page,
}) => {
  test.setTimeout(75_000);
  await page.goto("/register");
  await page.locator("input[name=email]").fill(`ux-${Date.now()}@example.com`);
  await page.locator("input[name=password]").fill("StrongPass12345!");
  await page.getByLabel("নাম", { exact: true }).fill("হোসেন রহমান");
  await page
    .locator("form")
    .getByRole("button", { name: "অ্যাকাউন্ট খুলুন" })
    .click();
  await expect(page.getByRole("heading", { name: /, হোসেন$/ })).toBeVisible();
  await page.goto("/notices");
  await expect(
    page.getByRole("heading", { name: "আগে এলাকা বেছে নিন" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "নোটিশের তালিকা" }),
  ).toHaveCount(0);
  await chooseArea(page, "Ward 29", /২৯ নম্বর ওয়ার্ড|ওয়ার্ড ২৯/);
  let area = "";
  for (const [path, title] of routes) {
    const session = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/auth/refresh",
    );
    await page.goto(path);
    expect((await session).ok()).toBe(true);
    await expect(
      page.getByRole("heading", { name: title, level: 1 }),
    ).toBeVisible();
    const current = page.locator(
      path === "/"
        ? ".hero-headline"
        : ".shared-area .dashboard-area-copy strong",
    );
    await expect(current).toContainText(/২৯ নম্বর ওয়ার্ড|ওয়ার্ড ২৯/);
    if (!area) area = await current.innerText();
    await expect(current).toHaveText(path === "/" ? area : `দেখছেন: ${area}`);
    await expect(
      page.locator("input[type=date], input[type=datetime-local]"),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "এটি সরাসরি বিদ্যুৎ সরবরাহকারী বা জরুরি অভিযোগ গ্রহণের সেবা নয়।",
        { exact: true },
      ),
    ).toHaveCount(1);
    const viewport = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      view: document.documentElement.clientWidth,
    }));
    expect(viewport.page, path).toBeLessThanOrEqual(viewport.view);
    const shortControls = await page
      .locator(
        "main button:visible, main input:not([type=hidden]):visible, main select:visible",
      )
      .evaluateAll((elements) =>
        elements
          .filter((element) => element.getBoundingClientRect().height < 47.5)
          .map(
            (element) =>
              element.textContent || element.getAttribute("aria-label"),
          ),
      );
    expect(shortControls, path).toEqual([]);
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      accessibility.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map((node) => [node.target, node.failureSummary]),
      })),
      path,
    ).toEqual([]);
  }
  await openSettings(page);
  await page.locator(".reading-trigger").click();
  const numeralButton = page.getByRole("button", {
    name: "123",
    exact: true,
  });
  await numeralButton.click();
  await expect(numeralButton).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator(".shared-area .dashboard-area-copy strong"),
  ).toContainText("29");
  await page.getByRole("button", { name: "১২৩", exact: true }).click();
  await expect(
    page.locator(".shared-area .dashboard-area-copy strong"),
  ).toContainText("২৯");
  await page.goto("/history");
  await page.getByRole("button", { name: "কাস্টম", exact: true }).click();
  await page
    .getByRole("button", { name: "শেষ তারিখ (এই দিনসহ) ক্যালেন্ডার খুলুন" })
    .click();
  await expect(page.getByRole("button", { name: "পরের মাস" })).toBeVisible();
  await page.getByRole("button", { name: "পরের মাস" }).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "পরের মাস" })).toBeHidden();
  await expect(
    page.getByLabel("শেষ তারিখ (এই দিনসহ)", { exact: true }),
  ).toBeFocused();
  await page.goto("/help");
  const question = page.getByRole("button", {
    name: "এলাকা খুঁজে পাচ্ছি না কেন?",
  });
  await question.focus();
  await page.keyboard.press("Enter");
  await expect(question).toHaveAttribute("aria-expanded", "true");
});

test("a guest can report without creating a personal history", async ({
  page,
}) => {
  await page.goto("/services?section=find");
  const search = page.getByRole("search");
  await search.getByLabel("এলাকার নাম", { exact: true }).fill("Ward 35");
  await search.getByRole("button", { name: "খুঁজুন", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "এলাকা বদলান" });
  await expect(drawer.getByLabel("এলাকার নাম খুঁজুন")).toHaveValue("Ward 35");
  await drawer.getByRole("listbox").getByRole("option").first().click();
  await drawer.getByRole("button", { name: "এই এলাকা বেছে নিন" }).click();
  await expect(page).toHaveURL(/[?&]location_id=/);
  await page
    .getByRole("navigation", { name: "সেবা বাছুন" })
    .getByRole("link", { name: "রিপোর্ট", exact: true })
    .click();
  const card = page.locator(".quick-report");
  await card.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }).click();
  await expect(
    card.getByText("ধন্যবাদ, আপনার সংযোগের রিপোর্ট জমা হয়েছে।"),
  ).toBeVisible();
  const pulse = card.locator("details.area-pulse-details");
  await expect(pulse).not.toHaveAttribute("open");
  await pulse.locator("summary").click();
  await expect(pulse.getByText(/বিদ্যুৎ আছে: .*বিদ্যুৎ নেই:/)).toBeVisible();
  await expect(
    page
      .locator(".area-at-a-glance .live-area-status")
      .getByText("ব্যবহারকারীর রিপোর্ট, সরকারি নয়"),
  ).toBeVisible();
  await card.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }).click();
  await expect(card.getByRole("alert")).toContainText(
    "আপনি ইতিমধ্যে রিপোর্ট করেছেন",
  );
});

test("public pages show cached data when offline", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "আপনার এলাকায় বিদ্যুৎ আছে?", level: 1 }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        ),
      );
  });
  await page.reload();
  await expect(
    page.getByText("যাচাই করা এলাকা", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          !!(await (
            await caches.open("gridwatch-public-v2")
          ).match("/api/home-summary")),
      ),
    )
    .toBe(true);
  await context.setOffline(true);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "আপনার এলাকায় বিদ্যুৎ আছে?", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByText("অফলাইন, সর্বশেষ সংরক্ষিত তথ্য দেখানো হচ্ছে।"),
  ).toBeVisible();
  await expect(
    page.getByText("যাচাই করা এলাকা", { exact: true }),
  ).toBeVisible();
  const stored = await page.evaluate(async () =>
    (await (await caches.open("gridwatch-public-v2")).keys()).map(
      (request) => new URL(request.url).pathname,
    ),
  );
  expect(stored).not.toContain("/api/auth/refresh");
});
