import { expectNoStoredSession } from "./session-storage";
import { chooseArea, openArea } from "./area-drawer";
import { test, expect } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`signup, cascade, saved ownership, session restore and logout at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const email = `browser-${width}-${Date.now()}@example.com`;
    const password = "browser-only-test-password";
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: "অ্যাকাউন্টে প্রবেশ" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "নিবন্ধন", exact: true }).click();
    await page.locator("input[name=name]").fill("Browser Test");
    await page.locator("input[name=email]").fill(email);
    await page.locator("input[name=password]").fill(password);
    await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
    await expect(
      page.getByRole("heading", { name: /, Browser$/ }),
    ).toBeVisible();
    const cascade = await openArea(page);
    await cascade
      .getByLabel("বিভাগ", { exact: true })
      .selectOption({ label: "পরীক্ষামূলক বিভাগ" });
    await expect(cascade.getByLabel("জেলা", { exact: true })).toBeEnabled();
    await cascade
      .getByLabel("জেলা", { exact: true })
      .selectOption({ label: "পরীক্ষামূলক জেলা" });
    await page.keyboard.press("Escape");
    await chooseArea(page, "Browser district alias", /^পরীক্ষামূলক জেলা/);
    const saved = await openArea(page);
    await saved
      .getByRole("button", { name: "সংরক্ষণ করুন", exact: true })
      .click();
    await expect(saved.locator(".saved-area-chip")).toContainText(
      "পরীক্ষামূলক জেলা",
    );
    await page.keyboard.press("Escape");
    await page.goto("/notices");
    await expect(page.locator(".shared-area")).toContainText(
      "পরীক্ষামূলক জেলা",
    );
    await page.goto("/dashboard");
    await expect(page.locator(".shared-area")).toContainText(
      "পরীক্ষামূলক জেলা",
    );
    // Force two expired responses, including one arriving after refresh completed.
    // Retried requests still go to the real authenticated backend.
    let refreshCount = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/api/auth/refresh")) refreshCount++;
    });
    const refreshResponse = page.waitForResponse(
      (r) => r.url().endsWith("/api/auth/refresh") && r.status() === 200,
    );
    let failures = 0;
    await page.route("**/api/auth/me", async (route) => {
      const attempt = ++failures;
      if (attempt <= 2) {
        if (attempt === 2) await refreshResponse;
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ detail: "Expired access test" }),
        });
      } else await route.continue();
    });
    const users = await page.evaluate(async () => {
      const { api } = window.__gridwatchTest!;
      return Promise.all([api("/api/auth/me"), api("/api/auth/me")]);
    });
    expect(users[0].email).toBe(email);
    expect(users[1].email).toBe(email);
    expect(refreshCount).toBe(1);
    await page.unroute("**/api/auth/me");
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /, Browser$/ }),
    ).toBeVisible();
    await expect(page.locator(".shared-area")).toContainText(
      "পরীক্ষামূলক জেলা",
    );
    await expectNoStoredSession(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    if (
      !(await page
        .getByRole("button", { name: "লগআউট", exact: true })
        .isVisible())
    ) {
      await page.getByRole("button", { name: "মেনু খুলুন" }).click();
    }
    await page.getByRole("button", { name: "লগআউট", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "অ্যাকাউন্টে প্রবেশ" }),
    ).toBeVisible();
    await page.locator("input[name=email]").fill(email);
    await page.locator("input[name=password]").fill(password);
    await page
      .getByRole("button", { name: "প্রবেশ করুন", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: /, Browser$/ }),
    ).toBeVisible();
    const settings = await openArea(page);
    await settings.getByText("সংরক্ষিত এলাকার সেটিংস", { exact: true }).click();
    await settings.getByRole("button", { name: "সরান", exact: true }).click();
    await expect(settings.locator(".saved-area-chip")).toHaveCount(0);
    await page.keyboard.press("Escape");
    if (
      !(await page
        .getByRole("button", { name: "লগআউট", exact: true })
        .isVisible())
    ) {
      await page.getByRole("button", { name: "মেনু খুলুন" }).click();
    }
    await page.getByRole("button", { name: "লগআউট", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "অ্যাকাউন্টে প্রবেশ" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
}
