import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "block" });
for (const lang of ["bn", "en"]) {
  test(
    "Release information fits narrow and wide screens in " + lang,
    async ({ page, baseURL, request }) => {
      const info = await (await request.get("/release-info")).json();
      await page
        .context()
        .addCookies([
          { name: "gridwatch-language", value: lang, url: baseURL! },
        ]);
      await page.addInitScript((dark) => {
        localStorage.setItem("gw_v2_theme", dark ? "dark" : "light");
        Object.defineProperty(navigator, "clipboard", {
          value: {
            writeText: async (text: string) => {
              document.body.dataset.copied = text;
            },
          },
        });
      }, lang === "en");
      await page.route("**/api/**", (r) =>
        r.fulfill({ status: 503, json: { detail: "Unavailable" } }),
      );
      await page.goto("/release-info/view");
      const card = page.locator(".release-card");
      await expect(card.getByRole("heading")).toHaveText(
        lang === "bn" ? "সংস্করণের তথ্য" : "Release information",
      );
      await expect(card).toContainText(info.service);
      await expect(page.locator("html")).toHaveAttribute(
        "data-theme",
        lang === "en" ? "dark" : "light",
      );
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 820 });
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        expect(
          await card.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBeTruthy();
      }
      if (info.revision === "unversioned") {
        await expect(card).toContainText(
          lang === "bn" ? "সংস্করণ জানা যায়নি" : "Revision unavailable",
        );
        await expect(card.getByRole("button")).toHaveCount(0);
      } else {
        await expect(card.locator("code")).toHaveText(info.revision);
        const button = card.getByRole("button", {
          name:
            lang === "bn" ? "পুরো কমিট আইডি কপি করুন" : "Copy full commit ID",
        });
        await button.focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("body")).toHaveAttribute(
          "data-copied",
          info.revision,
        );
        await expect(card.getByRole("status")).toHaveText(
          lang === "bn" ? "কপি হয়েছে" : "Copied",
        );
      }
    },
  );
}
