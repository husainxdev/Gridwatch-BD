import { openSettings } from "./site-menu";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { chooseArea } from "./area-drawer";

test.use({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });

test("switches the site to English and back without losing the selected area or draft", async ({
  page,
  request,
}) => {
  test.setTimeout(75_000);
  await page.goto("/register");
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await page.locator("input[name=name]").fill("Alex Rahman");
  await page
    .locator("input[name=email]")
    .fill(`language-${crypto.randomUUID()}@example.com`);
  await page
    .locator("input[name=password]")
    .fill("language-demo-test-password");
  await page
    .locator("form")
    .getByRole("button", { name: "অ্যাকাউন্ট খুলুন", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: /, Alex$/ })).toBeVisible();
  // Finish session rotation before the next full document navigation.
  async function visitSignedIn(path: string) {
    const restored = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/auth/refresh",
    );
    await page.goto(path);
    expect((await restored).ok()).toBe(true);
  }
  await visitSignedIn("/notices");
  await chooseArea(page, "Ward 29", /২৯ নম্বর ওয়ার্ড|ওয়ার্ড ২৯/);
  await openSettings(page);
  await page.locator(".reading-trigger").click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".shared-area")).toContainText("Ward 29");
  await expect(
    page.getByRole("heading", {
      name: "Notices and announcements",
      exact: true,
    }),
  ).toBeVisible();

  const routes = [
    ["/", /Is there power in your area/],
    ["/notices", /Notices and announcements/],
    ["/activities", /Task planner/],
    ["/dashboard", /, Alex/],
    ["/history", /My history/],
    ["/help", /Help guide/],
    ["/sources", /Sources and limitations/],
    ["/areas", /Find your area/],
    ["/tools", /power|electricity/i],
    ["/notifications", /notification/i],
  ] as const;
  for (const [route, title] of routes) {
    await visitSignedIn(route);
    await expect(page.locator("html"), route).toHaveAttribute("lang", "en");
    await expect(
      page.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();
    await openSettings(page);
    await page.locator(".reading-trigger").click();
    await expect(
      page.getByRole("button", { name: "English", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    const width = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    );
    expect(width, `Mobile width on ${route}`).toBe(true);
  }

  await visitSignedIn("/areas");
  await expect(
    page.getByRole("option", { name: "Division", exact: true }),
  ).toBeAttached();
  await visitSignedIn("/dashboard");
  await expect(
    page.getByText("You have no accepted reports", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Power off", exact: true }),
  ).toBeVisible();
  const response = await request.get("/notices", {
    headers: { Cookie: "gridwatch-language=en" },
  });
  expect(await response.text()).toContain('<html lang="en"');

  await visitSignedIn("/activities");
  const task = page.getByRole("textbox", { name: "Task name" });
  await task.fill("Keep this draft");
  await openSettings(page);
  await page.locator(".reading-trigger").click();
  await page.getByRole("button", { name: "বাংলা", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await expect(page.getByRole("textbox", { name: "কাজের নাম" })).toHaveValue(
    "Keep this draft",
  );
  await expect(page.locator(".shared-area")).toContainText(
    /২৯ নম্বর ওয়ার্ড|ওয়ার্ড ২৯/,
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
});

test("the public English homepage passes automated accessibility checks", async ({
  page,
}) => {
  await page.goto("/");
  await openSettings(page);
  await page.locator(".reading-trigger").click();
  await page.getByRole("button", { name: "English", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "English", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: /Is there power in your area/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  const emergency = page.locator("#emergency-contact");
  await expect(
    emergency.getByRole("heading", { name: "Emergency contacts" }),
  ).toBeVisible();
  await expect(emergency.locator('a[href="tel:999"]')).toContainText("999");
  await expect(emergency.locator('a[href="tel:16200"]')).toContainText("BPDB");
  await emergency.locator(".footer-safety summary").click();
  for (const host of [
    "powerdivision.gov.bd",
    "pbs1.sylhet.gov.bd",
    "pbs2.sylhet.gov.bd",
  ]) {
    await expect(
      emergency.locator('a[href^="https://' + host + '/"]'),
    ).toBeVisible();
  }
  for (const [mode, number] of [
    ["১২৩", "২০২৪"],
    ["123", "2024"],
  ] as const) {
    await openSettings(page);
    await page.locator(".reading-trigger").click();
    await page.getByRole("button", { name: mode, exact: true }).click();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.locator(".national-facts")).toContainText(number);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    report.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map(({ target }) => target),
    })),
  ).toEqual([]);
});
