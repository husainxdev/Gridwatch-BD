import {
  expect as baseExpect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

test.describe.configure({ mode: "parallel" });
test.use({ serviceWorkers: "block" });

const expect = baseExpect.configure({ timeout: 25_000 });
const modes = [
  "baseline",
  "slow-3g",
  "keyboard",
  "source-down",
  "reduced-motion",
  "no-data",
] as const;
type Mode = (typeof modes)[number];
type Ward = { id: string; name_bn: string; slug: string };
type AuditWindow = Window & { journeyShifts: number[] };
const publishedAt = (minutes: number) =>
  new Date(
    Math.ceil(Date.now() / 60_000) * 60_000 + minutes * 60_000,
  ).toISOString();
const originalSource = "https://example.com/fictional-launch-notice";
const checkedSource = "https://example.com/fictional-launch-feed";
const taskTitle = "পরীক্ষার অনলাইন ক্লাস";

function dhakaInput(iso: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const part = (key: string) =>
    parts.find((value) => value.type === key)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

class Controls {
  constructor(
    readonly page: Page,
    readonly keyboard: boolean,
  ) {}

  async focus(target: Locator) {
    await expect(target).toBeVisible();
    for (let step = 0; step < 140; step++) {
      if (await target.evaluate((node) => node === document.activeElement)) {
        const focus = await target.evaluate((node) => ({
          visible: node.matches(":focus-visible"),
          width: Number.parseFloat(getComputedStyle(node).outlineWidth),
        }));
        expect(focus.visible).toBeTruthy();
        expect(focus.width).toBeGreaterThanOrEqual(2);
        return;
      }
      await this.page.keyboard.press("Tab");
    }
    throw Error("Could not reach the requested control with Tab");
  }

  async activate(target: Locator) {
    if (!this.keyboard) {
      await target.click();
      return;
    }
    await this.focus(target);
    await this.page.keyboard.press("Enter");
  }

  async enter(target: Locator, value: string) {
    if (!this.keyboard) {
      await target.fill(value);
      return;
    }
    await this.focus(target);
    await this.page.keyboard.press("Control+a");
    await this.page.keyboard.insertText(value);
  }

  async openMore() {
    const menu = this.page.locator("#site-navigation");
    if (!(await menu.isVisible()))
      await this.activate(
        this.page.getByRole("button", { name: "মেনু খুলুন" }),
      );
    const more = menu.locator(".site-menu-more");
    if ((await more.getAttribute("open")) === null)
      await this.activate(more.locator("summary"));
    return more;
  }

  async checkInbox(label: string) {
    const more = await this.openMore();
    await expect(
      more.getByRole("link", { name: label, exact: true }),
    ).toBeVisible();
    await this.page.keyboard.press("Escape");
    await expect(this.page.locator("#site-navigation")).toBeHidden();
  }

  async menu(
    label: "নোটিশ" | "কাজের সময়" | "ড্যাশবোর্ড" | "এলাকার তথ্য",
    wardId?: string,
  ) {
    await this.activate(this.page.getByRole("button", { name: "মেনু খুলুন" }));
    const menu = this.page.locator("#site-navigation");
    const paths = {
      নোটিশ: "/notices",
      "কাজের সময়": "/activities",
      ড্যাশবোর্ড: "/dashboard",
      "এলাকার তথ্য": "/",
    };
    if (label === "কাজের সময়" || label === "ড্যাশবোর্ড") await this.openMore();
    const target =
      label === "নোটিশ"
        ? menu.getByRole("link", { name: "বিজ্ঞপ্তি", exact: true })
        : menu.locator(`a[href="${paths[label]}"]`);
    if (label === "নোটিশ")
      await expect(target).toHaveAttribute(
        "href",
        wardId ? `/notices?location_id=${wardId}` : "/notices",
      );
    await this.activate(target);
    await expect(menu).toBeHidden();
    await expect(this.page).toHaveURL((url) => url.pathname === paths[label]);
  }
}

async function apiSetup(request: APIRequestContext, ordinal: number) {
  const login = await request.post("/api/auth/login", {
    data: {
      email: "phase-admin@example.com",
      password: process.env.BROWSER_TEST_PASSWORD,
    },
  });
  expect(login.ok()).toBeTruthy();
  const headers = {
    Authorization: `Bearer ${(await login.json()).access_token}`,
  };
  const padded = String(ordinal).padStart(2, "0");
  const response = await request.get("/api/locations", {
    params: { search: `Ward ${padded}`, page_size: 100 },
  });
  expect(response.ok()).toBeTruthy();
  const ward = ((await response.json()).items as Ward[]).find(
    (item) => item.slug === `sylhet-city-ward-${padded}`,
  );
  expect(ward, `Sylhet ward ${padded}`).toBeDefined();
  return { headers, ward: ward!, padded };
}

async function recordSource(
  request: APIRequestContext,
  headers: Record<string, string>,
  ward: Ward,
  succeeded: boolean,
) {
  const response = await request.post("/api/admin/notice-source-checks", {
    headers,
    data: {
      location_id: ward.id,
      source_url: checkedSource,
      checked_at: new Date(Date.now() - 200).toISOString(),
      succeeded,
    },
  });
  expect(response.status()).toBe(201);
}

async function postNotice(
  request: APIRequestContext,
  headers: Record<string, string>,
  ward: Ward,
  title: string,
  starts_at: string,
  ends_at: string,
) {
  const fields = {
    location_id: ward.id,
    title,
    body: "বিচ্ছিন্ন ব্রাউজার পরীক্ষার নোটিশ।",
    publisher: "পরীক্ষামূলক উৎস",
    source_url: originalSource,
    starts_at,
    ends_at,
    publication: "published",
    verified: true,
  };
  const response = await request.post("/api/admin/managed-notices", {
    headers,
    data: fields,
  });
  expect(response.status()).toBe(201);
  return { fields, notice: await response.json() };
}

async function revise(
  request: APIRequestContext,
  headers: Record<string, string>,
  notice: {
    id: string;
    version: number;
    managed_schedule: { version: number };
  },
  fields: Record<string, unknown>,
) {
  const response = await request.put(
    `/api/admin/managed-notices/${notice.id}`,
    {
      headers,
      data: {
        ...fields,
        version: notice.version,
        schedule_version: notice.managed_schedule.version,
      },
    },
  );
  expect(response.status()).toBe(200);
  return response.json();
}

async function configure(page: Page, mode: Mode) {
  if (mode === "reduced-motion")
    await page.emulateMedia({ reducedMotion: "reduce" });
  if (mode === "slow-3g") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 400,
      downloadThroughput: 50_000,
      uploadThroughput: 25_000,
    });
    await page.addInitScript(() => {
      const shifts: number[] = [];
      Object.assign(window, { journeyShifts: shifts });
      new PerformanceObserver((list) => {
        for (const item of list.getEntries() as (PerformanceEntry & {
          hadRecentInput: boolean;
          value: number;
        })[]) {
          if (!item.hadRecentInput) shifts.push(item.value);
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
  }
}

async function chooseWard(controls: Controls, padded: string) {
  const { page } = controls;
  const trigger = page.getByRole("button", {
    name: "এলাকা বদলান",
    exact: true,
  });
  await controls.activate(trigger);
  const drawer = page.getByRole("dialog", { name: "এলাকা বদলান" });
  const search = drawer.getByLabel("এলাকার নাম খুঁজুন");
  await expect(search).toBeFocused();
  if (
    await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    )
  ) {
    await expect(drawer).toHaveCSS("transition-duration", "0s");
  }
  if (controls.keyboard) {
    await page.keyboard.press("Shift+Tab");
    const close = drawer.getByRole("button", {
      name: "এলাকা নির্বাচন বন্ধ করুন",
    });
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(
      await drawer.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBeTruthy();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await controls.activate(trigger);
  }
  await controls.enter(search, `Ward ${padded}`);
  const result = drawer.getByRole("listbox").getByRole("option").first();
  await expect(result).toBeVisible();
  if (controls.keyboard) {
    await search.press("ArrowDown");
    await expect(search).toBeFocused();
    await expect(result).toHaveAttribute("aria-selected", "true");
    await search.press("Enter");
  } else {
    await result.click();
  }
  const confirm = drawer.getByRole("button", { name: "এই এলাকা বেছে নিন" });
  await controls.activate(confirm);
  await expect(drawer).toBeHidden();
}

async function verifyWard(page: Page, ward: Ward) {
  await expect(page.locator(".shared-area")).toContainText(ward.name_bn);
}

async function verifyNoticeState(
  page: Page,
  mode: Mode,
  savedTitle?: string,
  release?: () => void,
) {
  const panel = page.getByRole("region", { name: "নোটিশের তালিকা" });
  if (mode === "slow-3g") {
    await expect(panel).toHaveAttribute("aria-busy", "true");
    await expect(panel.locator(".skeleton-line").first()).toBeVisible();
  }
  const before = await panel.boundingBox();
  if (mode === "slow-3g") {
    await page.evaluate(() => {
      (window as AuditWindow).journeyShifts.length = 0;
    });
  }
  release?.();
  const label =
    mode === "source-down"
      ? "নোটিশ আনা যায়নি"
      : savedTitle
        ? "যাচাইকৃত নোটিশ আছে"
        : "নোটিশ নেই";
  await expect(panel.getByText(label, { exact: true })).toBeVisible();
  if (mode === "source-down")
    await expect(panel.getByText(/উৎসের আগের তথ্য দেখানো হচ্ছে/)).toBeVisible();
  if (savedTitle)
    await expect(
      panel.getByRole("heading", { name: savedTitle }),
    ).toBeVisible();
  if (mode === "no-data")
    await expect(
      panel.getByRole("heading", {
        name: "এই এলাকার জন্য এখনো কোনো ঘোষিত নোটিশ পাওয়া যায়নি।",
      }),
    ).toBeVisible();
  await expect(page.getByText(/লাইভ|এইমাত্র/)).toHaveCount(0);
  if (mode === "slow-3g") {
    const after = await panel.boundingBox();
    expect(after?.height).toBe(before?.height);
    expect(after?.width).toBe(before?.width);
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    const cls = await page.evaluate(() =>
      (window as AuditWindow).journeyShifts.reduce(
        (sum, value) => sum + value,
        0,
      ),
    );
    expect(cls).toBeLessThan(0.05);
  }
}

async function startJourney(
  page: Page,
  mode: Mode,
  ward: Ward,
  padded: string,
  savedTitle?: string,
) {
  await configure(page, mode);
  const controls = new Controls(page, mode === "keyboard");
  await page.goto("/");
  if (mode === "reduced-motion") {
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    ).toBeTruthy();
  }
  await controls.menu("নোটিশ");
  let release: (() => void) | undefined;
  if (mode === "slow-3g") {
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      "**/api/notices?**",
      async (route) => {
        await held;
        await route.continue();
      },
      { times: 1 },
    );
  }
  await chooseWard(controls, padded);
  await verifyWard(page, ward);
  try {
    await verifyNoticeState(page, mode, savedTitle, release);
  } finally {
    release?.();
  }
  const more = await controls.openMore();
  await controls.activate(
    more.getByRole("link", { name: "অ্যাকাউন্ট খুলুন", exact: true }),
  );
  await controls.enter(
    page.getByLabel("নাম", { exact: true }),
    "যাত্রা পরীক্ষক",
  );
  await controls.enter(
    page.getByLabel("ইমেইল", { exact: true }),
    `journey-${crypto.randomUUID()}@example.com`,
  );
  await controls.enter(
    page.getByLabel("পাসওয়ার্ড", { exact: true }),
    "journey-test-password",
  );
  await controls.activate(
    page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন", exact: true }),
  );
  await expect(page.getByRole("heading", { name: /যাত্রা/ })).toBeVisible();
  await verifyWard(page, ward);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  return controls;
}

for (const [index, mode] of modes.entries()) {
  test.describe(mode, () => {
    test.use({
      viewport: { width: 375, height: 850 },
      locale: "bn-BD",
      isMobile: true,
      hasTouch: true,
    });
    test.setTimeout(mode === "slow-3g" ? 180_000 : 70_000);

    test("A · task, verdict, reminder and shared ward", async ({
      page,
      request,
    }) => {
      const { ward, headers, padded } = await apiSetup(request, 1 + index * 3);
      const starts = publishedAt(9);
      const ends = publishedAt(60);
      const noticeTitle =
        mode === "no-data" ? undefined : `পরীক্ষার ঘোষণা ${padded}`;
      if (noticeTitle)
        await postNotice(request, headers, ward, noticeTitle, starts, ends);
      await recordSource(request, headers, ward, true);
      if (mode === "source-down")
        await recordSource(request, headers, ward, false);
      const ui = await startJourney(page, mode, ward, padded, noticeTitle);
      await ui.menu("কাজের সময়");
      await verifyWard(page, ward);
      await ui.enter(page.getByLabel("কাজের নাম", { exact: true }), taskTitle);
      await ui.activate(
        page.getByRole("button", { name: "এলাকা দেখুন", exact: true }),
      );
      if (ui.keyboard)
        await expect(
          page.getByRole("heading", {
            name: "এই এলাকা বেছে নিন",
            exact: true,
          }),
        ).toBeFocused();
      await ui.activate(
        page.getByRole("button", { name: "সময় বাছুন", exact: true }),
      );
      await ui.enter(
        page.getByLabel("শুরু", { exact: true }),
        dhakaInput(starts),
      );
      await ui.enter(page.getByLabel("শেষ", { exact: true }), dhakaInput(ends));
      await ui.activate(
        page.getByRole("button", {
          name: "সংরক্ষণ ও মিলিয়ে দেখুন",
          exact: true,
        }),
      );
      const verdict = page.getByRole("region", { name: "সময় মেলানোর ফল" });
      await expect(verdict).toContainText(
        noticeTitle
          ? "আপনার কাজ ঘোষিত বিদ্যুৎ-বিরতির সময়ের সঙ্গে মিলেছে"
          : "মিলে যায় এমন প্রকাশিত বিদ্যুৎ-বিরতির ঘোষণা পাওয়া যায়নি",
      );
      const saved = page.getByRole("region", { name: "সংরক্ষিত কাজের তালিকা" });
      const reminder = saved.getByRole("button", {
        name: `স্মরণিকা · ${taskTitle}`,
      });
      await expect(reminder).toHaveAttribute("aria-pressed", "false");
      await ui.activate(reminder);
      await expect(reminder).toHaveAttribute("aria-pressed", "true");
      await expect(
        saved.getByText("স্মরণিকা চালু", { exact: true }),
      ).toBeVisible();
      await ui.menu("ড্যাশবোর্ড");
      await verifyWard(page, ward);
      await expect(
        page.getByRole("heading", { name: "কাজের স্মরণিকা", exact: true }),
      ).toBeVisible();
      await ui.menu("নোটিশ", ward.id);
      await verifyWard(page, ward);
      await ui.menu("কাজের সময়");
      await verifyWard(page, ward);
      await expect(reminder).toHaveAttribute("aria-pressed", "true");
    });

    test("B · report is unofficial and duplicate is blocked", async ({
      page,
      request,
    }) => {
      const { ward, headers, padded } = await apiSetup(request, 2 + index * 3);
      const title =
        mode === "source-down" ? `আগের পরীক্ষার ঘোষণা ${padded}` : undefined;
      if (title)
        await postNotice(
          request,
          headers,
          ward,
          title,
          publishedAt(60),
          publishedAt(120),
        );
      await recordSource(request, headers, ward, true);
      if (mode === "source-down")
        await recordSource(request, headers, ward, false);
      const ui = await startJourney(page, mode, ward, padded, title);
      const report = page.getByRole("button", {
        name: "বিদ্যুৎ নেই",
        exact: true,
      });
      const sent = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/reports") &&
          response.request().method() === "POST",
      );
      await ui.activate(report);
      expect((await sent).status()).toBe(201);
      const community = page.locator(".community-report-history");
      await expect(
        community.getByText("এলাকার মানুষের দেওয়া খবর। সরকারি নোটিশ আলাদা।"),
      ).toBeVisible();
      await expect(
        community.getByText("বিদ্যুৎ নেই", { exact: true }),
      ).toHaveCount(1);
      await expect(community.getByText(new RegExp(ward.name_bn))).toBeVisible();
      await expect(report).toBeEnabled();
      const rejected = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/reports") &&
          response.request().method() === "POST",
      );
      await ui.activate(report);
      expect((await rejected).status()).toBe(429);
      const error = page.getByRole("main").getByRole("alert");
      await expect(error).toContainText("আপনি ইতিমধ্যে রিপোর্ট করেছেন");
      await expect(error).not.toContainText("পুরোনো তথ্য থাকতে পারে");
      await expect(
        community.getByText("বিদ্যুৎ নেই", { exact: true }),
      ).toHaveCount(1);
      const official = await request.get("/api/notices", {
        params: { location_id: ward.id },
      });
      expect((await official.json()).total).toBe(title ? 1 : 0);
    });

    test("C · new and changed notice each notify exactly once", async ({
      page,
      request,
    }) => {
      const { ward, headers, padded } = await apiSetup(request, 3 + index * 3);
      const older = mode === "source-down" ? `আগের নোটিশ ${padded}` : undefined;
      if (older)
        await postNotice(
          request,
          headers,
          ward,
          older,
          publishedAt(60),
          publishedAt(120),
        );
      await recordSource(request, headers, ward, true);
      if (mode === "source-down")
        await recordSource(request, headers, ward, false);
      const ui = await startJourney(page, mode, ward, padded, older);
      const title = `নোটিফিকেশন পরীক্ষা ${padded}`;
      const first = await postNotice(
        request,
        headers,
        ward,
        title,
        publishedAt(90),
        publishedAt(150),
      );
      let current = await revise(request, headers, first.notice, first.fields);
      await ui.activate(
        (await ui.openMore()).getByRole("link", { name: /^নোটিফিকেশন/ }),
      );
      let cards = page.getByRole("article").filter({ hasText: title });
      await expect(cards).toHaveCount(1);
      await expect(
        cards.getByText("নতুন যাচাইকৃত নোটিশ", { exact: true }),
      ).toBeVisible();
      await ui.checkInbox("নোটিফিকেশন, ১টি অপঠিত");
      const changed = { ...first.fields, ends_at: publishedAt(165) };
      current = await revise(request, headers, current, changed);
      await revise(request, headers, current, changed);
      await ui.menu("ড্যাশবোর্ড");
      await ui.activate(
        (await ui.openMore()).getByRole("link", { name: /^নোটিফিকেশন/ }),
      );
      cards = page.getByRole("article").filter({ hasText: title });
      await expect(cards).toHaveCount(2, { timeout: 45_000 });
      await expect(
        cards.getByText("ঘোষিত সময় বদলেছে", { exact: true }),
      ).toHaveCount(1);
      await expect(
        cards.getByText("নতুন যাচাইকৃত নোটিশ", { exact: true }),
      ).toHaveCount(1);
      await ui.checkInbox("নোটিফিকেশন, ২টি অপঠিত");
      await ui.activate(
        page.getByRole("button", { name: "সব নোটিফিকেশন পড়া হয়েছে দেখান" }),
      );
      await ui.checkInbox("নোটিফিকেশন");
    });
  });
}
