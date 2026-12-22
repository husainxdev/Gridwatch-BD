import { openSettings } from "./site-menu";
import { expect, test } from "@playwright/test";
import { chooseArea } from "./area-drawer";

test("saved areas switch with one click and retain selection after reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/register");
  await page.getByLabel("নাম", { exact: true }).fill("Saved area test");
  await page
    .getByLabel("ইমেইল", { exact: true })
    .fill(`step4-${crypto.randomUUID()}@example.com`);
  await page
    .getByLabel("পাসওয়ার্ড", { exact: true })
    .fill("step4-test-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(page.getByRole("heading", { name: /, Saved$/ })).toBeVisible();
  await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);
  const switcher = page.getByRole("region", {
    name: "দ্রুত সংরক্ষিত এলাকা বদল",
  });
  await switcher
    .getByRole("button", { name: "বর্তমান এলাকা সংরক্ষণ করুন" })
    .click();
  const first = switcher.getByRole("button", { name: /^পরীক্ষামূলক জেলা/ });
  await expect(first).toHaveAttribute("aria-pressed", "true");
  const firstId = new URL(page.url()).searchParams.get("location_id");
  await chooseArea(page, "Alternate area alias", /^দ্বিতীয় পরীক্ষামূলক জেলা/);
  await switcher
    .getByRole("button", { name: "বর্তমান এলাকা সংরক্ষণ করুন" })
    .click();
  const second = switcher.getByRole("button", {
    name: /^দ্বিতীয় পরীক্ষামূলক জেলা/,
  });
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await first.click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(second).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("location_id"))
    .toBe(firstId);
  await page.reload();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await openSettings(page);
  await page
    .getByRole("banner")
    .getByRole("link", { name: "বিজ্ঞপ্তি", exact: true })
    .click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
});

test("guest does not see account saved locations", async ({ page }) => {
  await page.goto("/notices");
  await expect(page.locator(".shared-area")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "দ্রুত সংরক্ষিত এলাকা বদল" }),
  ).toHaveCount(0);
});
