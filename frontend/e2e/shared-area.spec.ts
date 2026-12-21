import { openSettings } from "./site-menu";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openArea, chooseArea } from "./area-drawer";

test("guest confirms a ward at mobile width, cancels a draft, and restores selection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/notices");
  const drawer = await openArea(page);
  const search = drawer.getByLabel("এলাকার নাম খুঁজুন");
  const confirm = drawer.getByRole("button", { name: "এই এলাকা বেছে নিন" });
  await expect(search).toBeFocused();
  await expect(drawer.getByLabel("জেলা", { exact: true })).toBeDisabled();
  await expect(
    drawer.getByLabel("উপজেলা / ওয়ার্ড", { exact: true }),
  ).toBeDisabled();
  await expect(confirm).toBeDisabled();
  await drawer
    .getByLabel("বিভাগ", { exact: true })
    .selectOption({ label: "সিলেট বিভাগ" });
  await drawer
    .getByLabel("জেলা", { exact: true })
    .selectOption({ label: "সিলেট জেলা" });
  const locality = drawer.getByLabel("উপজেলা / ওয়ার্ড", { exact: true });
  await locality.selectOption({ label: "সিলেট সিটি কর্পোরেশন" });
  await locality.selectOption({ label: "১ নম্বর ওয়ার্ড" });
  await expect(page.locator(".shared-area")).toContainText(
    "এখনো এলাকা বেছে নেওয়া হয়নি",
  );
  await expect
    .poll(async () => {
      const box = await drawer.boundingBox();
      return box ? Math.abs(box.y + box.height - 850) : Infinity;
    })
    .toBeLessThanOrEqual(1);
  expect((await search.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  expect(
    (
      await new AxeBuilder({ page })
        .include(".area-drawer")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await confirm.focus();
  await page.keyboard.press("Tab");
  await expect(
    drawer.getByRole("button", { name: "এলাকা নির্বাচন বন্ধ করুন" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(confirm).toBeFocused();
  const filtered = page.waitForRequest(
    (req) =>
      new URL(req.url()).pathname === "/api/notices" &&
      new URL(req.url()).searchParams.has("location_id"),
  );
  await confirm.click();
  await filtered;
  await expect(page.locator(".shared-area")).toContainText("১ নম্বর ওয়ার্ড");
  await expect(page.getByRole("button", { name: "এলাকা বদলান" })).toBeFocused();
  await openArea(page);
  await search.fill("Ward 2");
  await drawer.getByRole("listbox").getByRole("option").first().click();
  await expect(drawer.getByText("বাছাই: ২ নম্বর ওয়ার্ড")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(page.locator(".shared-area")).toContainText("১ নম্বর ওয়ার্ড");
  await page.goto("/notices");
  await expect(page.locator(".shared-area")).toContainText("১ নম্বর ওয়ার্ড");
});

test("account selection is reused across notices, work schedule, and dashboard", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("নাম", { exact: true }).fill("Shared area test");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill(`shared-${crypto.randomUUID()}@example.com`);
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill("shared-area-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(page.getByRole("heading", { name: /, Shared$/ })).toBeVisible();
  await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);
  const dashboard = page.locator(".shared-area");
  await expect(dashboard).toContainText("পরীক্ষামূলক জেলা");
  const drawer = await openArea(page);
  await drawer
    .getByRole("button", { name: "সংরক্ষণ করুন", exact: true })
    .click();
  await drawer
    .getByRole("button", { name: "ডিফল্ট করুন", exact: true })
    .click();
  await expect(drawer.locator(".saved-area-chip")).toContainText("ডিফল্ট");
  await page.keyboard.press("Escape");
  await openSettings(page);
  await page.getByRole("link", { name: "কাজের সময়", exact: true }).click();
  await expect(dashboard).toContainText("পরীক্ষামূলক জেলা");
  await expect(page.getByLabel("এলাকার নাম খুঁজুন")).toHaveCount(0);
  await chooseArea(page, "Alternate area alias", /^দ্বিতীয় পরীক্ষামূলক জেলা/);
  await openSettings(page);
  await page
    .getByRole("banner")
    .getByRole("link", { name: "বিজ্ঞপ্তি", exact: true })
    .click();
  await expect(dashboard).toContainText("দ্বিতীয় পরীক্ষামূলক জেলা");
  expect(
    await page.evaluate(() => localStorage.getItem("gridwatch-selected-area")),
  ).toBeNull();
  await page.reload();
  await expect(dashboard).toContainText("দ্বিতীয় পরীক্ষামূলক জেলা");
  await openSettings(page);
  await page.getByRole("link", { name: "ড্যাশবোর্ড", exact: true }).click();
  await expect(dashboard).toContainText("দ্বিতীয় পরীক্ষামূলক জেলা");
  await expect(page.getByLabel("এলাকার নাম খুঁজুন")).toHaveCount(0);
});
