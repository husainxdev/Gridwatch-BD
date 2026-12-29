import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "block" });

test("late verified suggestions do not change the highlighted census village", async ({
  page,
}) => {
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/areas/suggest?**", async (route) => {
    await delayed;
    await route.fulfill({
      json: {
        items: [
          {
            area: {
              id: "00000000-0000-4000-8000-000000000001",
              kind: "ward",
              name_en: "Test ward",
              name_bn: "টেস্ট ওয়ার্ড",
              aliases: [],
            },
          },
        ],
      },
    });
  });
  await page.goto("/");
  const input = page.locator("#area-search");
  const village = page.getByRole("option").filter({ hasText: "Nachharatpur" });
  try {
    await input.fill("Nachharatpur");
    await expect(village).toBeVisible();
    await input.press("ArrowDown");
    await expect(village).toHaveAttribute("aria-selected", "true");
  } finally {
    release();
  }
  await expect(page.locator("#matches [role=option]")).toHaveCount(2);
  await expect(village).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute(
    "aria-activedescendant",
    (await village.getAttribute("id")) ?? "",
  );
  await input.press("Enter");
  await expect(page).toHaveURL(/\/villages\//);
  await expect(page.locator("#village-name")).toHaveText("Nachharatpur");
});
test("malformed village pages offer recovery instead of a false empty directory", async ({
  page,
}) => {
  let broken = true;
  await page.route("**/nearby-evidence?view=villages*", (route) =>
    broken ? route.fulfill({ json: { error: "bad page" } }) : route.continue(),
  );
  await page.goto("/services?section=find&village=Nachharatpur");
  const directory = page.locator("#nearby-village-directory");
  const retry = directory.getByRole("button", { name: "আবার চেষ্টা করুন" });
  await expect(retry).toBeVisible();
  broken = false;
  await retry.click();
  await expect(directory.locator(".village-entry-link")).toHaveText(
    /Nachharatpur/,
  );
});

test("clearing the village filter updates the URL and Back restores the list", async ({
  page,
}) => {
  const directory = page.locator("#nearby-village-directory");
  const filtered =
    "/services?section=find&village=Nachharatpur#nearby-village-directory";
  await page.goto(filtered);
  await expect(directory.locator(".village-entry-link")).toHaveText(
    /Nachharatpur/,
  );
  await directory.getByRole("button", { name: "সব গ্রাম" }).click();
  await expect(directory.locator(".village-entry-link")).toHaveCount(8);
  await expect(page).toHaveURL(
    /\/services\?section=find#nearby-village-directory$/,
  );
  await page.goBack();
  await expect(page).toHaveURL(filtered);
  await expect(directory.locator(".village-entry-link")).toHaveText(
    /Nachharatpur/,
  );
});

test("area search respects composition and reopens from the keyboard", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.locator("#area-search");
  const icon = page.locator(".search-input-box button.search-icon");
  await expect(icon).toBeEnabled();
  expect((await icon.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  expect((await icon.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await input.fill("Nachharatpur");
  const option = page
    .getByRole("option")
    .filter({ hasText: "Nachharatpur" })
    .first();
  await expect(option).toBeVisible();
  await input.dispatchEvent("keydown", { key: "Escape", isComposing: true });
  await expect(input).toHaveAttribute("aria-expanded", "true", {
    timeout: 2000,
  });
  await input.press("Escape");
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await input.press("ArrowDown");
  await expect(option).toBeVisible();
  await expect(input).toBeFocused();
  await expect(
    page.getByRole("listbox", { name: "এলাকার ফলাফল" }),
  ).toBeVisible();
});
