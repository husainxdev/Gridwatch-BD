import { expect, test } from "@playwright/test";
import { openArea } from "./area-drawer";

test.use({ viewport: { width: 375, height: 812 }, serviceWorkers: "block" });

test("first-character suggestions, exact ward, parent labels and keyboard selection", async ({
  page,
}) => {
  await page.goto("/notices");
  let drawer = await openArea(page);
  let input = drawer.getByRole("combobox", { name: "এলাকার নাম খুঁজুন" });
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("placeholder", "যেমন: সিলেট, ওয়ার্ড ১");
  const request = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname === "/api/areas/suggest" && url.searchParams.get("q") === "স"
    );
  });
  await input.fill("স");
  await request;
  const options = drawer.getByRole("listbox").getByRole("option");
  await expect(options.first()).toBeVisible();
  expect(await options.count()).toBeLessThanOrEqual(8);
  await expect(drawer.getByRole("listbox")).toBeVisible();

  await input.fill("ওয়ার্ড ০০১");
  const exact = options.first();
  await expect(exact).toContainText("১ নম্বর ওয়ার্ড");
  await expect(exact).toContainText("সিলেট সিটি কর্পোরেশন");
  await expect(exact.locator("strong")).toContainText("১");
  const height = (await exact.boundingBox())?.height ?? 0;
  expect(height).toBeGreaterThanOrEqual(48);
  await expect(exact).not.toContainText("১১ নম্বর ওয়ার্ড");
  await input.press("ArrowDown");
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute(
    "aria-activedescendant",
    (await exact.getAttribute("id"))!,
  );
  await expect(exact).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await expect(
    drawer.getByLabel("বিভাগ", { exact: true }).locator("option:checked"),
  ).toHaveText("সিলেট বিভাগ");
  await expect(
    drawer.getByLabel("জেলা", { exact: true }).locator("option:checked"),
  ).toHaveText("সিলেট জেলা");
  await expect(
    drawer
      .getByLabel("উপজেলা / ওয়ার্ড", { exact: true })
      .locator("option:checked"),
  ).toHaveText("১ নম্বর ওয়ার্ড");
  const confirm = drawer.getByRole("button", { name: "এলাকা নিশ্চিত করুন" });
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(drawer).toBeHidden();

  drawer = await openArea(page);
  input = drawer.getByRole("combobox", { name: "এলাকার নাম খুঁজুন" });
  await expect(
    drawer.getByRole("region", { name: "সাম্প্রতিক এলাকা" }),
  ).toContainText("১ নম্বর ওয়ার্ড");
  await expect(
    drawer.getByRole("heading", { name: "সংরক্ষিত এলাকা" }),
  ).toBeVisible();
  await input.fill("Ward 11");
  await expect(
    drawer.getByRole("listbox").getByRole("option").first(),
  ).toContainText("১১ নম্বর ওয়ার্ড");
  await input.press("Escape");
  await expect(drawer.getByRole("listbox")).toBeHidden();
  await expect(drawer).toBeVisible();
  await expect(input).toBeFocused();
  await input.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(
    page.getByRole("button", { name: "এলাকা বদলান", exact: true }),
  ).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});

test("suggestion failure stays inline and the cascading lists remain usable", async ({
  page,
}) => {
  await page.route(
    "**/api/areas/suggest?**",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await page.goto("/notices");
  const drawer = await openArea(page);
  const input = drawer.getByRole("combobox", { name: "এলাকার নাম খুঁজুন" });
  await input.fill("Ward 1");
  await expect(
    drawer.getByRole("status").filter({ hasText: "এলাকার সাজেশন লোড হয়নি।" }),
  ).toBeVisible();
  await expect(drawer.locator(".alert-error")).toHaveCount(0);
  await drawer
    .getByLabel("বিভাগ", { exact: true })
    .selectOption({ label: "সিলেট বিভাগ" });
  await drawer
    .getByLabel("জেলা", { exact: true })
    .selectOption({ label: "সিলেট জেলা" });
  const locality = drawer.getByLabel("উপজেলা / ওয়ার্ড", { exact: true });
  await locality.selectOption({ label: "সিলেট সিটি কর্পোরেশন" });
  await locality.selectOption({ label: "২ নম্বর ওয়ার্ড" });
  await expect(
    drawer.getByRole("button", { name: "এলাকা নিশ্চিত করুন" }),
  ).toBeEnabled();

  await input.fill("zzzxxy-not-available");
  await expect(
    drawer.getByText(
      "কোনো এলাকা পাওয়া যায়নি। নাম বা নম্বর বদলে দেখুন, অথবা নিচের তালিকা থেকে বাছুন।",
    ),
  ).toBeVisible();
  await page.route(
    "**/api/areas/suggest?**",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await input.fill("Ward 1");
  await drawer
    .getByRole("button", { name: "আবার চেষ্টা করুন", exact: true })
    .click();
  await expect(
    drawer.getByRole("listbox").getByRole("option").first(),
  ).toContainText("১ নম্বর ওয়ার্ড");
});

test("a failed division request can be retried while suggestions stay available", async ({
  page,
}) => {
  await page.route(
    "**/api/locations?roots_only=true**",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await page.goto("/notices");
  const drawer = await openArea(page);
  const retry = drawer.getByRole("button", { name: "তালিকা আবার লোড করুন" });
  await expect(retry).toBeVisible();
  await expect(drawer.locator(".alert-error")).toHaveCount(0);
  await retry.click();
  await expect(drawer.getByLabel("বিভাগ", { exact: true })).toBeEnabled();
  await drawer
    .getByRole("combobox", { name: "এলাকার নাম খুঁজুন" })
    .fill("Ward 1");
  await expect(
    drawer.getByRole("listbox").getByRole("option").first(),
  ).toContainText("১ নম্বর ওয়ার্ড");
});

test("a newer query cancels a stale suggestion request", async ({ page }) => {
  let finishPrevious: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    finishPrevious = resolve;
  });
  await page.route("**/api/areas/suggest?**", async (route) => {
    if (new URL(route.request().url()).searchParams.get("q") === "Ward 1") {
      await held;
    }
    await route.continue().catch(() => {});
  });
  await page.goto("/notices");
  const drawer = await openArea(page);
  const input = drawer.getByRole("combobox", { name: "এলাকার নাম খুঁজুন" });
  const started = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get("q") === "Ward 1",
  );
  const cancelled = page.waitForEvent("requestfailed", {
    predicate: (request) =>
      new URL(request.url()).searchParams.get("q") === "Ward 1",
  });
  await input.fill("Ward 1");
  await started;
  try {
    await input.fill("Ward 11");
    const option = drawer.getByRole("listbox").getByRole("option").first();
    await expect(option).toContainText("১১ নম্বর ওয়ার্ড");
    await cancelled;
  } finally {
    finishPrevious();
  }
});

test("no results link moves keyboard focus to the cascading list", async ({
  page,
}) => {
  await page.route("**/api/areas/suggest?**", (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.goto("/notices");
  const drawer = await openArea(page);
  await drawer
    .getByRole("combobox", { name: "এলাকার নাম খুঁজুন" })
    .fill("অমিল");
  const chooseFromList = drawer.getByRole("link", {
    name: "তালিকা থেকে বাছুন",
  });
  await chooseFromList.focus();
  await page.keyboard.press("Enter");
  await expect(drawer.getByLabel("বিভাগ", { exact: true })).toBeFocused();
});
