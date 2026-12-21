import { expect, test } from "@playwright/test";
test.use({ serviceWorkers: "block" });
test("dated national facts survive API failure, verified ward shortcuts persist without a guest refresh", async ({
  page,
  request,
}) => {
  const data = await request.get("/national-electricity");
  expect(data.ok()).toBeTruthy();
  const rows = await data.json();
  expect(rows[0].year).toBeGreaterThanOrEqual(2024);
  expect(rows[0].access).toBeGreaterThan(0);
  expect(rows[0].access).toBeLessThanOrEqual(100);
  expect(rows[0].kwh).toBeGreaterThan(0);
  let refreshes = 0;
  page.on("request", (req) => {
    if (req.url().endsWith("/api/auth/refresh")) refreshes++;
  });
  await page.route("**/national-electricity", (r) => r.abort());
  await page.goto("/sources");
  const facts = page.locator(".national-facts");
  await expect(facts).toContainText("২০২৪");
  await expect(facts).toContainText("৯৯.৫%");
  await expect(facts).toContainText("৬৩২ ইউনিট");
  await facts.locator("summary").click();
  await expect(facts.locator("tbody tr")).toHaveCount(5);
  await page.goto("/");
  await expect(
    page.locator("#electricity-overview .national-facts"),
  ).toHaveCount(1);
  await page.goto("/services?section=reports");
  const first = page.locator(".ward-shortcuts button").first();
  await expect(first).toHaveText("১ নম্বর ওয়ার্ড");
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await first.click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  const glance = page.getByRole("region", { name: "এলাকার খবর এক নজরে" });
  await expect(glance).toContainText("এই এলাকার পরের কোনো ঘোষণা পাওয়া যায়নি।");
  await expect(glance.locator(".live-area-status")).toHaveAttribute(
    "data-state",
    "empty",
  );
  await expect(
    page
      .locator("#quick-report")
      .getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }),
  ).toBeEnabled();
  await page.goto("/notices");
  await expect(page.locator(".shared-area")).toContainText("১ নম্বর ওয়ার্ড");
  await expect(page.locator(".notice-result-region")).toContainText(
    "এই এলাকার নোটিশ এখনো যাচাই করা হয়নি",
  );
  await expect(page.locator(".notice-result-region")).not.toContainText(
    "সর্বশেষ খোঁজা হয়েছে",
  );
  expect(refreshes).toBe(0);
});

test("the area drawer can reopen immediately after Escape restores focus", async ({
  page,
}) => {
  await page.goto("/notices");
  const trigger = page.getByRole("button", {
    name: "এলাকা বদলান",
    exact: true,
  });
  const search = page
    .getByRole("dialog", { name: "এলাকা বদলান" })
    .getByLabel("এলাকার নাম খুঁজুন");
  await trigger.click();
  for (let i = 0; i < 4; i++) {
    await expect(search).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(search).toBeFocused();
});

test("homepage search waits for JavaScript before taking a query", async ({
  page,
}) => {
  let unblock!: () => void;
  const held = new Promise<void>((resolve) => {
    unblock = resolve;
  });
  await page.route("**/_next/static/**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "commit" });
    const search = page.getByRole("search");
    await expect(
      search.getByRole("combobox", { name: "এলাকা খুঁজুন" }),
    ).toBeDisabled();
    await expect(
      search.getByRole("button", { name: "খুঁজুন", exact: true }),
    ).toBeDisabled();
    await expect(search).toHaveAttribute("aria-busy", "true");
  } finally {
    unblock();
  }
  const search = page.getByRole("search");
  await search
    .getByRole("combobox", { name: "এলাকা খুঁজুন" })
    .fill("sylht WaDr 01");
  await search.getByRole("button", { name: "খুঁজুন", exact: true }).click();
  await expect(
    page.getByRole("listbox").getByRole("option").first(),
  ).toContainText("১ নম্বর ওয়ার্ড");
});
