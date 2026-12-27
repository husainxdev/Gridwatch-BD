import { test, expect } from "@playwright/test";

for (const width of [390, 1440]) {
  for (const lang of ["bn", "en"]) {
    test(`public search, typo recovery, navigation and emergency calls at ${width}px in ${lang}`, async ({
      page,
      baseURL,
    }) => {
      const bn = lang === "bn";
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.setViewportSize({ width, height: 840 });
      await page
        .context()
        .addCookies([
          { name: "gridwatch-language", value: lang, url: baseURL! },
        ]);
      await page.goto("/");
      const search = page.getByRole("combobox", {
        name: bn ? "এলাকা খুঁজুন" : "Search areas",
      });
      const name = bn ? "জিন্দাবাজার" : "Zindabazar";
      for (const term of [name, "Zindabazr"]) {
        await search.fill(term);
        const match = page.getByRole("option", {
          name: new RegExp("^" + name),
        });
        await expect(match).toBeVisible();
        if (term === name) {
          await search.fill("");
          await expect(match).toHaveCount(0);
        } else await match.click();
      }
      await expect(page).toHaveURL(/neighborhood=Zindabazar#area-status-view$/);
      await expect(page.locator(".hero-headline")).toContainText(name);
      const footer = page.getByRole("contentinfo");
      for (const number of ["999", "16200"])
        await expect(footer.locator(`a[href="tel:${number}"]`)).toBeVisible();
      await page
        .getByRole("button", { name: bn ? "মেনু খুলুন" : "Open menu" })
        .click();
      await page
        .getByRole("banner")
        .getByRole("link", { name: bn ? "লগইন" : "Log in", exact: true })
        .click();
      await page.waitForURL(/\/login/);
      await page
        .getByRole("main")
        .getByRole("link", { name: bn ? "নিবন্ধন" : "Register", exact: true })
        .click();
      await page.waitForURL(/\/register/);
      await expect(
        page.getByRole("main").locator("input[name=name]"),
      ).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
}

for (const width of [390, 1440]) {
  test(`guest reports against an isolated verified area at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.goto("/");
    const name = `রিপোর্ট পরীক্ষা ${width.toLocaleString("bn-BD", { useGrouping: false })}`;
    await page
      .getByRole("combobox", { name: "এলাকা খুঁজুন" })
      .fill(`Journey alias ${width}`);
    await page.getByRole("option", { name: new RegExp("^" + name) }).click();
    await expect(page.locator(".hero-headline")).toContainText(name);
    const response = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/reports/guest" &&
        r.request().method() === "POST",
    );
    await page
      .locator(".report-actions")
      .getByRole("button", { name: "বিদ্যুৎ আছে", exact: true })
      .click();
    await expect(page.locator(".report-result")).toContainText("BST");
    await page.getByRole("button", { name: "নিশ্চিত করে পাঠান" }).click();
    expect((await response).ok()).toBe(true);
    await expect(page.locator(".report-result")).toContainText(
      "রিপোর্ট জমা হয়েছে",
    );
  });
}
