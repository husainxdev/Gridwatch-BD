import { expect, type Page } from "@playwright/test";

export async function openArea(page: Page) {
  await page.getByRole("button", { name: "এলাকা বদলান", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "এলাকা বদলান" });
  await expect(drawer).toBeVisible();
  return drawer;
}

export async function chooseArea(page: Page, query: string, area: RegExp) {
  const drawer = await openArea(page);
  await drawer.getByLabel("এলাকার নাম খুঁজুন").fill(query);
  await drawer.getByRole("listbox").getByRole("option", { name: area }).click();
  await drawer.getByRole("button", { name: "এলাকা নিশ্চিত করুন" }).click();
  await expect(drawer).toHaveCount(0);
}
