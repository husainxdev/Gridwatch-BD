import { openSettings } from "./site-menu";
import { chooseArea, openArea } from "./area-drawer";
import { test, expect, request } from "@playwright/test";
test.use({ serviceWorkers: "block" });

async function signup(page, suffix: string) {
  await page.goto("/register");
  await page.locator("input[name=name]").fill("Dashboard " + suffix);
  await page
    .locator("input[name=email]")
    .fill(`dash-${suffix}-${Date.now()}@example.com`);
  await page.locator("input[name=password]").fill("dashboard-test-password");
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
  await expect(
    page.getByRole("heading", { name: /, Dashboard$/ }),
  ).toBeVisible();
}
async function select(page, alias = "Browser district alias") {
  await chooseArea(
    page,
    alias,
    alias.startsWith("Alternate")
      ? /^দ্বিতীয় পরীক্ষামূলক জেলা/
      : /^পরীক্ষামূলক জেলা/,
  );
  await expect(page.getByText("দেখছেন:", { exact: false })).toBeVisible();
}
for (const width of [1440, 390]) {
  test(`saved default, mixed evidence and persisted personal timer ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signup(page, String(width));
    await select(page);
    await expect(
      page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }),
    ).toBeEnabled();
    const saved = await openArea(page);
    await saved
      .getByRole("button", { name: "সংরক্ষণ করুন", exact: true })
      .click();
    await saved.getByText("সংরক্ষিত এলাকার সেটিংস", { exact: true }).click();
    await saved.getByLabel("এলাকার সংক্ষিপ্ত নাম").fill("বাসা");
    await saved.getByRole("button", { name: "লেবেল সংরক্ষণ" }).click();
    await expect(saved.locator(".saved-area-chip")).toContainText("বাসা");
    await saved
      .getByRole("button", { name: "ডিফল্ট করুন", exact: true })
      .click();
    await expect(saved.locator(".saved-area-chip")).toContainText("ডিফল্ট");
    await page.goto("/dashboard");
    await expect(
      page.getByText("দেখছেন: পরীক্ষামূলক জেলা", { exact: true }),
    ).toBeVisible();
    const area = await page.evaluate(async () => {
      const { api } = window.__gridwatchTest!;
      const a = (await api("/api/saved-areas")).items[0];
      await api("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          location_id: a.id,
          kind: "power_off",
          observed_at: new Date(Date.now() - 20 * 60000).toISOString(),
          idempotency_key: crypto.randomUUID(),
        }),
      });
      return a.id;
    });
    const other = await request.newContext({
      baseURL: new URL(page.url()).origin,
    });
    const registration = await other.post("/api/auth/register", {
      data: {
        email: `other-${width}-${Date.now()}@example.com`,
        password: "independent-password",
        display_name: "Other observer",
      },
    });
    expect(registration.status()).toBe(201);
    const token = (await registration.json()).access_token;
    const restoration = await other.post("/api/reports", {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        location_id: area,
        kind: "power_back",
        observed_at: new Date().toISOString(),
        idempotency_key: crypto.randomUUID(),
      },
    });
    expect(restoration.status()).toBe(201);
    await page.getByRole("button", { name: "আবার দেখুন" }).click();
    await expect(
      page.getByRole("heading", {
        name: "মিশ্র রিপোর্ট — কারও ফিরেছে, কারও নেই",
      }),
    ).toBeVisible();
    await expect(page.getByTestId("episode-duration")).toContainText(
      "২০ মিনিট",
    );
    await page.evaluate(async (location) => {
      await window.__gridwatchTest!.api("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          location_id: location,
          kind: "still_off",
          idempotency_key: crypto.randomUUID(),
        }),
      });
    }, area);
    const identity = await page.evaluate(async () => {
      const { api } = window.__gridwatchTest!;
      return (await api("/api/me/episodes")).items[0];
    });
    await page.reload();
    await expect(page.getByTestId("episode-duration")).toContainText(
      "২০ মিনিট",
    );
    await expect(
      page.getByText("আপনার বিভ্রাট এখনো বন্ধ করা হয়নি", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "বিদ্যুৎ আছে", exact: true })
      .click();
    await expect(
      page.getByText("আপনার বিদ্যুৎ ফেরার খবর সেভ হয়েছে"),
    ).toBeVisible();
    const closed = await page.evaluate(async () => {
      const { api } = window.__gridwatchTest!;
      return (await api("/api/me/episodes")).items[0];
    });
    expect(closed.id).toBe(identity.id);
    expect(closed.started_at).toBe(identity.started_at);
    expect(closed.is_open).toBe(false);
    const others = (
      await (
        await other.get("/api/me/episodes", {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).json()
    ).items;
    expect(others).toHaveLength(1);
    expect(others[0].started_at).toBeNull();
    await other.dispose();
    await page.screenshot({
      path: `/tmp/gridwatch-dashboard-7-8-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    // Native controls remain keyboard-operable.
    await page.getByRole("button", { name: "আবার দেখুন" }).focus();
    await expect(
      page.getByRole("button", { name: "আবার দেখুন" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await openArea(page);
    await saved.getByText("সংরক্ষিত এলাকার সেটিংস", { exact: true }).click();
    await saved.getByRole("button", { name: "সরান", exact: true }).click();
    await expect(saved.getByText("সংরক্ষিত এলাকা সরানো হয়েছে।")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByText("দেখছেন: পরীক্ষামূলক জেলা", { exact: true }),
    ).toBeVisible();
  });
}

test("rapid area switch, stale failure, refresh expiry and logout isolate private data", async ({
  page,
}) => {
  await signup(page, "network");
  const firstRead = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/dashboard" && response.ok(),
  );
  await select(page);
  const original = new URL((await firstRead).url()).searchParams.get(
    "location_id",
  );
  expect(original).toBeTruthy();
  await expect(
    page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }),
  ).toBeEnabled();
  // Keep a previous area's response in flight while the next area is selected.
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let completed!: () => void;
  const handled = new Promise<void>((resolve) => (completed = resolve));
  let observed!: () => void;
  const arrived = new Promise<void>((resolve) => (observed = resolve));
  await page.route("**/api/dashboard?**", async (route) => {
    if (
      new URL(route.request().url()).searchParams.get("location_id") ===
      original
    ) {
      const response = await route.fetch();
      observed();
      await gate;
      try {
        await route.fulfill({ response });
      } finally {
        completed();
      }
    } else await route.continue();
  });
  await page.getByRole("button", { name: "আবার দেখুন" }).click();
  await arrived;
  const nextRead = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/dashboard" &&
      url.searchParams.get("location_id") !== original &&
      response.ok()
    );
  });
  await select(page, "Alternate area alias");
  await expect(
    page.getByText("দেখছেন: দ্বিতীয় পরীক্ষামূলক জেলা", { exact: true }),
  ).toBeVisible();
  await (await nextRead).finished();
  await expect(
    page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }),
  ).toBeEnabled();
  release();
  await handled;
  await page.unroute("**/api/dashboard?**");
  await expect(
    page.getByText("দেখছেন: পরীক্ষামূলক জেলা", { exact: true }),
  ).toHaveCount(0);
  await page.route("**/api/dashboard?**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Test network unavailable" }),
    }),
  );
  await page.getByRole("button", { name: "আবার দেখুন" }).click();
  await expect(page.locator(".dashboard-view > .alert")).toContainText(
    "সেবাটি এখন সাময়িকভাবে বন্ধ আছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  );
  await expect(
    page.getByText("দেখছেন: দ্বিতীয় পরীক্ষামূলক জেলা", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("নতুন তথ্য আসেনি — আগের তথ্য দেখানো হচ্ছে।").first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }),
  ).toBeDisabled();
  await page.unroute("**/api/dashboard?**");
  await page.getByRole("button", { name: "আবার দেখুন" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  // A failed startup refresh must clear all private query entries.
  await page.route("**/api/auth/refresh", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Revoked session test" }),
    }),
  );
  await page.route("**/api/dashboard?**", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Expired access test" }),
    }),
  );
  await page.getByRole("button", { name: "আবার দেখুন" }).click();
  await expect(
    page.getByRole("heading", { name: "লগইন", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("দেখছেন: দ্বিতীয় পরীক্ষামূলক জেলা", { exact: true }),
  ).toHaveCount(0);
  await page.unroute("**/api/auth/refresh");
  await page.unroute("**/api/dashboard?**");
  // The mocked 401 did not revoke the server cookie; finish that real session
  // before creating a new account, so a startup refresh cannot restore it.
  await page.evaluate(async () => {
    const { api } = window.__gridwatchTest!;
    await api("/api/auth/logout", { method: "POST" }, false);
  });
  await signup(page, "fresh-user");
  await expect(page.getByText("দেখছেন:", { exact: false })).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "আগে এলাকা বেছে নিন" }),
  ).toBeVisible();
  await select(page);
  await page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }).click();
  await expect(page.getByTestId("episode-duration")).toHaveText(
    "০ ঘণ্টা ০ মিনিট",
  );
  await openSettings(page);
  await page.getByRole("button", { name: "লগআউট", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "লগইন", exact: true }),
  ).toBeVisible();
});

test("shared polling deduplicates, backs off, and pauses while hidden or offline", async ({
  page,
}) => {
  await signup(page, "polling");
  await select(page);
  const start = Date.now();
  await page.clock.install({ time: new Date(start - 60_000) });
  await page.clock.pauseAt(new Date(start));
  const interval = await page.evaluate(async () => {
    return window.__gridwatchTest!.pollInterval;
  });
  let calls = 0;
  let fail = false;
  let release!: () => void;
  let arrived!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve)),
    waiting = new Promise<void>((resolve) => (arrived = resolve));
  await page.route("**/api/dashboard?**", async (route) => {
    calls++;
    if (calls === 1) {
      arrived();
      await gate;
    }
    if (fail)
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Controlled polling failure" }),
      });
    else await route.continue();
  });
  await page.getByRole("button", { name: "আবার দেখুন" }).click();
  await waiting;
  await page.getByRole("button", { name: "আবার দেখুন" }).click();
  expect(calls).toBe(1);
  const first = page.waitForResponse(
    (r) => r.url().includes("/api/dashboard?") && r.status() === 200,
  );
  release();
  await first;
  fail = true;
  await page.getByRole("button", { name: "আবার দেখুন" }).click();
  await expect(page.locator(".dashboard-view > .alert")).toContainText(
    "সেবাটি এখন সাময়িকভাবে বন্ধ আছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  );
  expect(calls).toBe(2);
  await page.clock.fastForward(interval * 2 - 1000);
  expect(calls).toBe(2);
  await page.clock.fastForward(2000);
  await expect.poll(() => calls).toBe(3);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.fastForward(300000);
  expect(calls).toBe(3);
  fail = false;
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => calls).toBe(4);
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: false,
    });
    window.dispatchEvent(new Event("offline"));
  });
  await expect(page.locator(".dashboard-view > .alert")).toContainText(
    "ইন্টারনেট সংযোগ নেই",
  );
  await page.clock.fastForward(interval * 5);
  expect(calls).toBe(4);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: true,
    });
    window.dispatchEvent(new Event("online"));
  });
  await expect.poll(() => calls).toBe(5);
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  await expect(
    page.getByText("দেখছেন: পরীক্ষামূলক জেলা", { exact: true }),
  ).toBeVisible();
});

test("unavailable saved default has an explicit fallback without choosing another area", async ({
  page,
}) => {
  await signup(page, "unavailable");
  await select(page);
  const drawer = await openArea(page);
  await drawer
    .getByRole("button", { name: "সংরক্ষণ করুন", exact: true })
    .click();
  await drawer
    .getByRole("button", { name: "ডিফল্ট করুন", exact: true })
    .click();
  await expect(
    drawer.getByRole("button", { name: "ডিফল্ট সরান", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  const other = await request.newContext({
    baseURL: new URL(page.url()).origin,
  });
  const login = await other.post("/api/auth/login", {
    data: {
      email: "phase-admin@example.com",
      password: process.env.BROWSER_TEST_PASSWORD!,
    },
  });
  expect(login.status()).toBe(200);
  const token = (await login.json()).access_token;
  const area = (
    await (
      await other.get("/api/locations?search=Browser%20test%20district")
    ).json()
  ).items[0];
  const body = {
    version: area.version,
    name_bn: area.name_bn,
    name_en: area.name_en,
    slug: area.slug,
    kind: area.kind,
    parent_id: area.parent_id,
    aliases: area.aliases,
  };
  try {
    expect(
      (
        await other.put("/api/admin/locations/" + area.id, {
          headers: { Authorization: `Bearer ${token}` },
          data: body,
        })
      ).status(),
    ).toBe(200);
    await page.goto("/dashboard");
    await expect(
      page.getByText("নির্বাচিত এলাকাটি এখন উপলব্ধ নয়। অন্য এলাকা বাছুন।"),
    ).toBeVisible();
    await expect(page.getByText("দেখছেন:", { exact: false })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "বিদ্যুৎ নেই", exact: true }),
    ).toHaveCount(0);
    await openArea(page);
    await drawer.locator(".saved-area-chip").click();
    await drawer.getByText("সংরক্ষিত এলাকার সেটিংস", { exact: true }).click();
    await drawer.getByRole("button", { name: "সরান", exact: true }).click();
    await expect(
      drawer.getByText(/এখনো কোনো এলাকা সংরক্ষণ করা হয়নি/),
    ).toBeVisible();
  } finally {
    expect(
      (
        await other.post("/api/admin/locations/" + area.id + "/verify", {
          headers: { Authorization: `Bearer ${token}` },
          data: {
            source_url: "https://example.com/fictional-test-only",
            version: area.version + 1,
          },
        })
      ).status(),
    ).toBe(200);
    await other.dispose();
  }
});
