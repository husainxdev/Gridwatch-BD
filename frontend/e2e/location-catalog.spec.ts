import { openSettings } from "./site-menu";
import { openArea } from "./area-drawer";
import { test, expect } from "@playwright/test";

test("source-reviewed Sylhet wards can be found, selected and saved through the real backend", async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/services?section=find");
  await page.getByRole("button", { name: "সিলেট", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "এলাকা বদলান" });
  const search = picker.getByRole("combobox", { name: "এলাকার নাম খুঁজুন" });
  const options = picker.getByRole("listbox").getByRole("option");
  await expect(search).toHaveValue("সিলেট");
  for (const term of [" Ward 1 ", "সিলেট ওয়ার্ড ১", "ওয়ার্ড ০১"]) {
    await search.fill(term);
    await expect(options.first()).toContainText("১ নম্বর ওয়ার্ড");
    await search.press("ArrowDown");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await search.press("Enter");
    await expect(
      picker
        .getByLabel("উপজেলা / ওয়ার্ড", { exact: true })
        .locator("option:checked"),
    ).toHaveText("১ নম্বর ওয়ার্ড");
  }
  await picker.getByRole("button", { name: "এই এলাকা বেছে নিন" }).click();
  await expect(page).toHaveURL(/[?&]location_id=[^&]+/);
  await page
    .getByRole("navigation", { name: "সেবা বাছুন" })
    .getByRole("link", { name: "রিপোর্ট", exact: true })
    .click();
  await expect(page.locator("#area-status-heading")).toHaveText(
    "১ নম্বর ওয়ার্ড",
  );
  const id = new URL(page.url()).searchParams.get("location_id");
  const response = await page.request.get("/api/locations/" + id);
  expect((await response.json()).source_url).toBe(
    "https://scc.gov.bd/pages/static-pages/6922dcfd933eb65569e1310d",
  );
  await expect(page.locator(".live-area-status")).toHaveAttribute(
    "data-state",
    "empty",
  );
  await page.getByRole("button", { name: "মেনু খুলুন" }).click();
  await page.getByRole("link", { name: "লগইন", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "লগইন", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "নিবন্ধন", exact: true }).click();
  await page
    .getByLabel("নাম", { exact: true })
    .fill("Fictional catalog journey user");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill(`catalog-${crypto.randomUUID()}@example.com`);
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill("isolated-browser-only-password");
  await page
    .getByRole("button", { name: "অ্যাকাউন্ট খুলুন", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: /, Fictional$/,
    }),
  ).toBeVisible();
  await expect(page.locator(".selected-area")).toContainText("১ নম্বর ওয়ার্ড");
  const savedDrawer = await openArea(page);
  await savedDrawer
    .getByRole("button", { name: "সংরক্ষণ করুন", exact: true })
    .click();
  await expect(savedDrawer.locator(".saved-area-chip")).toContainText(
    "১ নম্বর ওয়ার্ড",
  );
  await page.reload();
  await expect(page.locator(".selected-area")).toContainText("১ নম্বর ওয়ার্ড");
  const dashboardPicker = await openArea(page);
  await dashboardPicker.getByLabel("এলাকার নাম খুঁজুন").fill("Ward 2");
  await expect(
    dashboardPicker.getByRole("listbox").getByRole("option").first(),
  ).toContainText("২ নম্বর ওয়ার্ড");
  await dashboardPicker
    .getByRole("listbox")
    .getByRole("option")
    .first()
    .click();
  await dashboardPicker
    .getByRole("button", { name: "এই এলাকা বেছে নিন" })
    .click();
  await expect(page.locator(".selected-area")).toContainText("২ নম্বর ওয়ার্ড");
  const secondWardUrl = page.url();
  await page.goBack();
  await expect(page.locator(".selected-area")).toContainText("১ নম্বর ওয়ার্ড");
  expect(new URL(page.url()).searchParams.get("location_id")).toBe(id);
  await page.goForward();
  await expect(page).toHaveURL(secondWardUrl);
  await expect(page.locator(".selected-area")).toContainText("২ নম্বর ওয়ার্ড");
  await openSettings(page);
  await page.getByRole("button", { name: "লগআউট", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "লগইন", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("actual 42-ward selection list stays usable and accessible at four widths", async ({
  page,
}) => {
  test.setTimeout(90000);
  const AxeBuilder = (await import("@axe-core/playwright")).default;
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/services?section=find");
    await page.goto("/notices");
    const picker = await openArea(page);
    await picker
      .getByLabel("বিভাগ", { exact: true })
      .selectOption({ label: "সিলেট বিভাগ" });
    await picker
      .getByLabel("জেলা", { exact: true })
      .selectOption({ label: "সিলেট জেলা" });
    const ward = picker.getByLabel("উপজেলা / ওয়ার্ড", { exact: true });
    await ward.selectOption({ label: "সিলেট সিটি কর্পোরেশন" });
    await expect(
      ward.locator("option").filter({ hasText: /নম্বর ওয়ার্ড/ }),
    ).toHaveCount(42);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      results.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
    await ward.focus();
    await ward.press("End");
    await expect(ward.locator("option:checked")).toHaveText("৪২ নম্বর ওয়ার্ড");
  }
});
