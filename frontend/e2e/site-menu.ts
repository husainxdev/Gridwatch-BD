import type { Page } from "@playwright/test";

export async function openSettings(page: Page) {
  const banner = page.getByRole("banner");
  const settings = banner.locator("details.site-menu-more");
  if (!(await settings.isVisible()))
    await banner
      .getByRole("button", { name: /^(মেনু খুলুন|Open menu)$/ })
      .click();
  if ((await settings.getAttribute("open")) === null)
    await settings.locator("summary").click();
}
