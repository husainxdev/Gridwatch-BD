// Acceptance verification for Vercel-to-Render API reliability:
// 1. 6s delay -> loading -> waking_backend (>4s) -> success
// 2. HTTP 504 -> max 2 GET retries (3 attempts), error_timeout, UI role="alert" + Retry, NEVER empty-state
// 3. POST /api/reports -> 0 auto-retries
// 4. GET /api/version -> Node.js route returning VERCEL_GIT_COMMIT_SHA + backend /healthz parity
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "..");

function loadTsModuleGroup() {
  const enJson = JSON.parse(
    readFileSync(path.join(frontendDir, "src/locales/en.json"), "utf8"),
  );
  const bnJson = JSON.parse(
    readFileSync(path.join(frontendDir, "src/locales/bn.json"), "utf8"),
  );
  const transpile = (relPath) =>
    ts.transpileModule(readFileSync(path.join(frontendDir, relPath), "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;

  const cache = new Map();
  const stubs = {
    "./locales/en.json": enJson,
    "./locales/bn.json": bnJson,
  };

  function requireLocal(id) {
    if (id in stubs) return stubs[id];
    const rel =
      id === "./locale"
        ? "src/locale.ts"
        : id === "./bangla"
          ? "src/bangla.ts"
          : id === "./client"
            ? "src/client.ts"
            : null;
    if (!rel) throw new Error(`Unexpected import ${id}`);
    if (cache.has(rel)) return cache.get(rel).exports;
    const mod = { exports: {} };
    cache.set(rel, mod);
    const fn = new Function("exports", "require", "module", transpile(rel));
    fn(mod.exports, requireLocal, mod);
    return mod.exports;
  }

  return requireLocal("./client");
}

async function runFetchWrapperUnitTests() {
  const client = loadTsModuleGroup();
  const originalFetch = globalThis.fetch;
  const originalNavigator = globalThis.navigator;

  try {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { onLine: true },
    });

    // Acceptance Test 1 (Unit): Real 6-second delay transitions loading -> waking_backend (>4s) -> success
    console.log("Running 6s delay waking_backend transition test...");
    const phases6s = [];
    const t0 = Date.now();
    let wakingElapsedMs = 0;
    globalThis.fetch = async (_url, init) => {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 6000);
        init?.signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(new DOMException("Aborted", "AbortError"));
          },
          { once: true },
        );
      });
      return new Response(JSON.stringify({ ok: true, items: ["notice-1"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const delayedResult = await client.api("/api/notices", {
      onPhaseChange: (phase) => {
        phases6s.push(phase);
        if (phase === "waking_backend") {
          wakingElapsedMs = Date.now() - t0;
        }
      },
    });
    assert.deepEqual(delayedResult, { ok: true, items: ["notice-1"] });
    assert.deepEqual(phases6s, ["loading", "waking_backend", "success"]);
    assert(
      wakingElapsedMs >= 3950 && wakingElapsedMs < 5900,
      `Expected waking_backend after ~4s, got ${wakingElapsedMs}ms`,
    );

    // Acceptance Test 2 (Unit): HTTP 504 on GET retries max 2 times (3 total attempts) -> error_timeout
    console.log("Running GET HTTP 504 bounded retry test...");
    let get504Calls = 0;
    const phases504 = [];
    globalThis.fetch = async () => {
      get504Calls += 1;
      return new Response(JSON.stringify({ detail: "Gateway Timeout" }), {
        status: 504,
        headers: { "Content-Type": "application/json" },
      });
    };
    await assert.rejects(
      () =>
        client.api("/api/notices", {
          retryBackoffMs: [20, 40],
          onPhaseChange: (p) => phases504.push(p),
        }),
      (err) => {
        assert(err instanceof client.ApiError);
        assert.equal(err.status, 504);
        assert.equal(err.kind, "error_timeout");
        return true;
      },
    );
    assert.equal(
      get504Calls,
      3,
      "GET must run 1 initial + 2 retries = 3 calls",
    );
    assert.equal(phases504.at(-1), "error_timeout");

    // Task 3: POST report submissions NEVER auto-retry even on 504/503
    console.log("Running POST /api/reports zero-retry test...");
    globalThis.document = {
      cookie: "gridwatch_csrf=test-csrf",
      documentElement: { lang: "bn" },
    };
    let postCalls = 0;
    globalThis.fetch = async () => {
      postCalls += 1;
      return new Response(JSON.stringify({ detail: "Gateway Timeout" }), {
        status: 504,
        headers: { "Content-Type": "application/json" },
      });
    };
    await assert.rejects(() =>
      client.api("/api/reports", {
        method: "POST",
        body: JSON.stringify({ location_id: "x", kind: "power_off" }),
        maxRetries: 2,
        retryBackoffMs: [10, 10],
      }),
    );
    assert.equal(postCalls, 1, "POST /api/reports must NEVER auto-retry");

    // Task 2: Offline & Server error state distinction
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { onLine: false },
    });
    const offlinePhases = [];
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    await assert.rejects(
      () =>
        client.api("/api/notices", {
          onPhaseChange: (p) => offlinePhases.push(p),
        }),
      (err) => err instanceof client.ApiError && err.kind === "error_offline",
    );
    assert.equal(offlinePhases.at(-1), "error_offline");

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { onLine: true },
    });
    const serverPhases = [];
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ detail: "Internal error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    await assert.rejects(
      () =>
        client.api("/api/notices", {
          retryBackoffMs: [10, 20],
          onPhaseChange: (p) => serverPhases.push(p),
        }),
      (err) => err instanceof client.ApiError && err.kind === "error_server",
    );
    assert.equal(serverPhases.at(-1), "error_server");
  } finally {
    globalThis.fetch = originalFetch;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: originalNavigator,
    });
    delete globalThis.document;
  }
}

async function runBrowserAndVersionIntegrationTests() {
  console.log(
    "Running Next.js production server + Chromium acceptance tests...",
  );
  let mode = "delay6s";
  let noticeHits = 0;
  const fakeSha = "1111111111111111111111111111111111111111";

  const mockBackend = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1:8000");
    if (url.pathname === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          status: "ok",
          git_sha: fakeSha,
          api_contract_version: "2026-12-24",
        }),
      );
      return;
    }
    if (
      url.pathname === "/api/auth/refresh" ||
      url.pathname === "/api/auth/me"
    ) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: "à¦ªà§à¦°à¦¬à§‡à¦¶ à¦•à¦°à§à¦¨à¥¤" }));
      return;
    }
    if (url.pathname === "/api/selected-area") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ area: null, unavailable: null }));
      return;
    }
    if (url.pathname === "/api/notices") {
      noticeHits += 1;
      if (mode === "delay6s") {
        await new Promise((r) => setTimeout(r, 6000));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            items: [
              {
                id: "9e9a781e-c41b-4c4e-98d4-97d949898a6c",
                title:
                  "à¦†à¦®à§à¦¬à¦°à¦–à¦¾à¦¨à¦¾ à¦«à¦¿à¦¡à¦¾à¦° à¦œà¦°à§à¦°à¦¿ à¦°à¦•à§à¦·à¦£à¦¾à¦¬à§‡à¦•à§à¦·à¦£",
                source_type: "official_notice",
                source_name: "à¦¬à¦¿à¦ªà¦¿à¦¡à¦¿à¦¬à¦¿ à¦¸à¦¿à¦²à§‡à¦Ÿ",
                source_url: "https://bpdb.gov.bd/notices/482",
                published_at_source: "2026-12-25T06:00:00+06:00",
                fetched_at: "2026-12-25T06:10:00+06:00",
                last_verified_at: "2026-12-25T06:10:00+06:00",
                is_stale: false,
                valid_from: null,
                valid_to: null,
                status: "published",
                verified: true,
                publisher: "à¦¬à¦¿à¦ªà¦¿à¦¡à¦¿à¦¬à¦¿ à¦¸à¦¿à¦²à§‡à¦Ÿ",
                published_at: "2026-12-25T06:00:00+06:00",
                lifecycle: "published",
                verification_status: "verified",
                verified_at: "2026-12-25T06:10:00+06:00",
                is_demo: false,
                version: 1,
                created_at: "2026-12-25T06:00:00+06:00",
                updated_at: "2026-12-25T06:10:00+06:00",
                schedule: {
                  location_name: "à§ª à¦¨à¦®à§à¦¬à¦° à¦“à¦¯à¦¼à¦¾à¦°à§à¦¡",
                  coverage: [],
                  category: "maintenance",
                  category_label: "à¦°à¦•à§à¦·à¦£à¦¾à¦¬à§‡à¦•à§à¦·à¦£",
                  starts_at: "2026-12-25T16:00:00+06:00",
                  ends_at: "2026-12-25T18:00:00+06:00",
                  scheduled_start_at: "2026-12-25T16:00:00+06:00",
                  scheduled_end_at: "2026-12-25T18:00:00+06:00",
                  status: "announced",
                  status_label:
                    "à¦†à¦¸à¦¨à§à¦¨ à¦˜à§‹à¦·à¦¿à¦¤ à¦¬à¦¿à¦­à§à¦°à¦¾à¦Ÿ",
                  status_badge: null,
                },
              },
            ],
            total: 1,
            page: 1,
            page_size: 3,
            source_status: {
              state: "verified_notice",
              checked_at: "2026-12-25T06:10:00+06:00",
              last_successful_check_at: "2026-12-25T06:10:00+06:00",
            },
          }),
        );
        return;
      }
      if (mode === "504") {
        res.writeHead(504, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ detail: "Gateway Timeout" }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          items: [
            {
              id: "9e9a781e-c41b-4c4e-98d4-97d949898a6c",
              title:
                "à¦ªà§à¦¨à¦°à¦¾à¦¯à¦¼ à¦šà§‡à¦·à§à¦Ÿà¦¾à¦¯à¦¼ à¦²à§‹à¦¡ à¦¹à¦“à¦¯à¦¼à¦¾ à¦¨à§‹à¦Ÿà¦¿à¦¶",
              source_type: "official_notice",
              source_name: "à¦¬à¦¿à¦ªà¦¿à¦¡à¦¿à¦¬à¦¿ à¦¸à¦¿à¦²à§‡à¦Ÿ",
              source_url: "https://bpdb.gov.bd/notices/483",
              published_at_source: "2026-12-25T06:00:00+06:00",
              fetched_at: "2026-12-25T06:10:00+06:00",
              last_verified_at: "2026-12-25T06:10:00+06:00",
              is_stale: false,
              valid_from: null,
              valid_to: null,
              status: "published",
              verified: true,
              publisher: "à¦¬à¦¿à¦ªà¦¿à¦¡à¦¿à¦¬à¦¿ à¦¸à¦¿à¦²à§‡à¦Ÿ",
              published_at: "2026-12-25T06:00:00+06:00",
              lifecycle: "published",
              verification_status: "verified",
              verified_at: "2026-12-25T06:10:00+06:00",
              is_demo: false,
              version: 1,
              created_at: "2026-12-25T06:00:00+06:00",
              updated_at: "2026-12-25T06:10:00+06:00",
            },
          ],
          total: 1,
          page: 1,
          page_size: 3,
          source_status: {
            state: "verified_notice",
            checked_at: "2026-12-25T06:10:00+06:00",
            last_successful_check_at: "2026-12-25T06:10:00+06:00",
          },
        }),
      );
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ items: [], total: 0, page: 1, page_size: 20 }));
  });

  await new Promise((resolve, reject) => {
    mockBackend.once("error", reject);
    mockBackend.listen(8000, "127.0.0.1", resolve);
  });

  const nextBin = path.join(frontendDir, "node_modules/next/dist/bin/next");
  const webPort = 5199;
  const server = spawn(
    process.execPath,
    [nextBin, "start", "--hostname", "127.0.0.1", "--port", String(webPort)],
    {
      cwd: frontendDir,
      env: {
        ...process.env,
        GRIDWATCH_API_TARGET: "http://127.0.0.1:8000",
        VERCEL_GIT_COMMIT_SHA: fakeSha,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  try {
    // Wait for Next.js server readiness and verify GET /api/version
    let versionBody = null;
    for (let i = 0; i < 40; i++) {
      try {
        const resp = await fetch(`http://127.0.0.1:${webPort}/api/version`);
        if (resp.status === 200) {
          versionBody = await resp.json();
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    assert(versionBody, "Next.js server did not respond on GET /api/version");
    assert.equal(versionBody.vercel_git_commit_sha, fakeSha);
    assert.equal(versionBody.backend.git_sha, fakeSha);
    assert.equal(versionBody.backend.api_contract_version, "2026-12-24");
    assert.equal(versionBody.release_parity, true);
    console.log(
      "GET /api/version parity verified:",
      JSON.stringify(versionBody),
    );

    const browser = await chromium.launch({ headless: true });
    try {
      // Browser Acceptance Test 1: 6s delay transitions to waking_backend (>4s) and succeeds cleanly
      const page1 = await browser.newPage();
      mode = "delay6s";
      await page1.goto(`http://127.0.0.1:${webPort}/`, {
        waitUntil: "domcontentloaded",
      });
      await page1
        .getByText(
          /à¦¸à¦¾à¦°à§à¦­à¦¾à¦° à¦šà¦¾à¦²à§ à¦¹à¦šà§à¦›à§‡, à¦à¦•à¦Ÿà§ à¦…à¦ªà§‡à¦•à§à¦·à¦¾ à¦•à¦°à§à¦¨â€¦/,
        )
        .first()
        .waitFor({ state: "visible", timeout: 5600 });
      assert.equal(
        await page1
          .getByText("à¦†à¦œ à¦†à¦° à¦•à§‹à¦¨à§‹ à¦¶à¦¿à¦¡à¦¿à¦‰à¦² à¦¨à§‡à¦‡")
          .count(),
        0,
        "Must NOT flash empty-state while waking backend",
      );
      await page1
        .getByText(
          "à¦†à¦®à§à¦¬à¦°à¦–à¦¾à¦¨à¦¾ à¦«à¦¿à¦¡à¦¾à¦° à¦œà¦°à§à¦°à¦¿ à¦°à¦•à§à¦·à¦£à¦¾à¦¬à§‡à¦•à§à¦·à¦£",
        )
        .waitFor({ state: "visible", timeout: 5000 });
      await page1.close();
      console.log("Browser 6s delay -> waking_backend -> success verified!");

      // Browser Acceptance Test 2: HTTP 504 renders role="alert" with Retry, NEVER an empty-state message
      const page2 = await browser.newPage();
      mode = "504";
      noticeHits = 0;
      await page2.goto(`http://127.0.0.1:${webPort}/`, {
        waitUntil: "domcontentloaded",
      });
      const alertBox = page2.getByRole("alert").filter({
        hasText:
          /à¦¸à¦¾à¦°à§à¦­à¦¾à¦° à¦¥à§‡à¦•à§‡ à¦¸à¦¾à¦¡à¦¼à¦¾ à¦ªà§‡à¦¤à§‡ à¦¦à§‡à¦°à¦¿ à¦¹à¦šà§à¦›à§‡|à¦¨à§‹à¦Ÿà¦¿à¦¶ à¦†à¦¨à¦¾ à¦¯à¦¾à¦¯à¦¼à¦¨à¦¿/,
      });
      await alertBox.waitFor({ state: "visible", timeout: 8000 });
      const retryBtn = alertBox.getByRole("button", {
        name: "à¦†à¦¬à¦¾à¦° à¦šà§‡à¦·à§à¦Ÿà¦¾ à¦•à¦°à§à¦¨",
      });
      await retryBtn.waitFor({ state: "visible", timeout: 2000 });
      assert.equal(
        await page2
          .getByText("à¦†à¦œ à¦†à¦° à¦•à§‹à¦¨à§‹ à¦¶à¦¿à¦¡à¦¿à¦‰à¦² à¦¨à§‡à¦‡")
          .count(),
        0,
        "HTTP 504 must NEVER render 'no schedules / no outages' empty-state",
      );
      assert(
        noticeHits >= 3,
        `Expected bounded GET retries (3 hits) before showing 504 error, got ${noticeHits}`,
      );

      // Clicking Retry recovers cleanly once backend returns 200
      mode = "ok";
      await retryBtn.click();
      await page2
        .getByText(
          "à¦ªà§à¦¨à¦°à¦¾à¦¯à¦¼ à¦šà§‡à¦·à§à¦Ÿà¦¾à¦¯à¦¼ à¦²à§‹à¦¡ à¦¹à¦“à¦¯à¦¼à¦¾ à¦¨à§‹à¦Ÿà¦¿à¦¶",
        )
        .waitFor({ state: "visible", timeout: 5000 });
      await page2.close();
      console.log(
        "Browser HTTP 504 -> role='alert' + Retry -> recovery verified!",
      );
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
    await new Promise((resolve) => mockBackend.close(resolve));
  }
}

await runFetchWrapperUnitTests();
await runBrowserAndVersionIntegrationTests();
console.log("ALL API RELIABILITY ACCEPTANCE TESTS PASSED.");
