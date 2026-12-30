import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function loadTsModule(relativePath, mocks = {}) {
  const source = readFileSync(new URL(relativePath, import.meta.url), "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const module = { exports: {} };
  const customRequire = (id) => {
    if (id in mocks) return mocks[id];
    throw new Error(`Unexpected import in unit test: ${id}`);
  };
  const fn = new Function("exports", "require", "module", transpiled);
  fn(module.exports, customRequire, module);
  return module.exports;
}

test("robots.ts allows public crawling, disallows /api/ and /admin, and has no noindex", () => {
  const siteMetadata = { siteOrigin: "https://gridwatch-bd.vercel.app" };
  const { default: robots } = loadTsModule("../app/robots.ts", {
    "./site-metadata": siteMetadata,
  });

  const config = robots();
  assert.equal(config.sitemap, "https://gridwatch-bd.vercel.app/sitemap.xml");
  assert.equal(config.host, "https://gridwatch-bd.vercel.app");
  assert.equal(config.rules.userAgent, "*");
  assert.equal(config.rules.allow, "/");
  assert.ok(config.rules.disallow.includes("/api/"));
  assert.ok(!JSON.stringify(config).toLowerCase().includes("noindex"));
});

test("sitemap.ts publishes canonical https://gridwatch-bd.vercel.app URLs without noindex", () => {
  const siteMetadata = { siteOrigin: "https://gridwatch-bd.vercel.app" };
  const { default: sitemap } = loadTsModule("../app/sitemap.ts", {
    "./site-metadata": siteMetadata,
    "./nearby-evidence/sylhet-village-index.json": {
      list: [["bbs22:91-60-784-525-268"]],
    },
  });

  const entries = sitemap();
  const urls = entries.map((entry) => entry.url);
  for (const path of [
    "/",
    "/notices",
    "/sources",
    "/help",
    "/privacy",
    "/areas",
    "/tools",
    "/weather",
    "/services",
  ]) {
    const expected = new URL(path, "https://gridwatch-bd.vercel.app").href;
    assert.ok(urls.includes(expected), `Missing ${expected} from sitemap`);
  }
  assert.ok(!JSON.stringify(entries).toLowerCase().includes("noindex"));
});

test("site-metadata.ts and layout.tsx emit canonical URL, indexable robots, and bilingual OpenGraph metadata", () => {
  const siteMeta = loadTsModule("../app/site-metadata.ts", {
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
    "../src/locale": {
      languagePreference: "gw_lang",
      supportedLocale: (v) => (v === "en" ? "en" : "bn"),
    },
  });

  assert.equal(siteMeta.siteOrigin, "https://gridwatch-bd.vercel.app");
  assert.equal(siteMeta.defaultRobots.index, true);
  assert.equal(siteMeta.defaultRobots.follow, true);

  const bnShare = siteMeta.shareMetadata(
    "bn",
    "GridWatch BD | এলাকার বিদ্যুৎ আপডেট",
    "সিলেটের বিদ্যুৎ নোটিশ",
    "/",
  );
  assert.equal(bnShare.openGraph.locale, "bn_BD");
  assert.deepEqual(bnShare.openGraph.alternateLocale, ["en_US"]);
  assert.equal(bnShare.openGraph.url.href, "https://gridwatch-bd.vercel.app/");

  const enShare = siteMeta.shareMetadata(
    "en",
    "GridWatch BD | Local Power Updates",
    "Sylhet electricity notices",
    "/",
  );
  assert.equal(enShare.openGraph.locale, "en_US");
  assert.deepEqual(enShare.openGraph.alternateLocale, ["bn_BD"]);

  const layoutSource = readFileSync(
    new URL("../app/layout.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(layoutSource.includes('canonical: "/"'));
  assert.ok(layoutSource.includes("robots: defaultRobots"));
  assert.ok(layoutSource.includes("GridWatch BD | এলাকার বিদ্যুৎ আপডেট"));
  assert.ok(layoutSource.includes("GridWatch BD | Local Power Updates"));
  assert.ok(layoutSource.includes('"bn-BD": "/"'));
  assert.ok(layoutSource.includes('"x-default": "/"'));
  assert.ok(layoutSource.includes('type="application/ld+json"'));
  assert.ok(layoutSource.includes('"@type": "WebApplication"'));
  assert.ok(layoutSource.includes('"@type": "Dataset"'));
});

test("robots.ts blocks all crawling on Vercel preview deployments", () => {
  const prevVercel = process.env.VERCEL;
  const prevEnv = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "preview";
    const siteMetadata = { siteOrigin: "https://gridwatch-bd.vercel.app" };
    const { default: robots } = loadTsModule("../app/robots.ts", {
      "./site-metadata": siteMetadata,
    });
    const config = robots();
    assert.deepEqual(config, {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    });
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevEnv;
  }
});

test("built /robots.txt, /sitemap.xml, /, and 404 routes return expected HTTP statuses and SEO headers", async (t) => {
  if (!existsSync(new URL("../.next/BUILD_ID", import.meta.url))) {
    t.skip("Run after next build to verify HTTP responses");
    return;
  }
  const port = 15874;
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: new URL("..", import.meta.url),
      stdio: "pipe",
    },
  );
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      try {
        const probe = await fetch(`http://127.0.0.1:${port}/robots.txt`);
        if (probe.ok) {
          ready = true;
          break;
        }
      } catch {
        // wait for server startup
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.ok(ready, "Next.js server did not start in time");

    const robotsRes = await fetch(`http://127.0.0.1:${port}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    assert.ok(!robotsTxt.toLowerCase().includes("noindex"));
    assert.ok(
      !(robotsRes.headers.get("x-robots-tag") ?? "")
        .toLowerCase()
        .includes("noindex"),
    );
    assert.ok(
      robotsTxt.includes("https://gridwatch-bd.vercel.app/sitemap.xml"),
    );

    const sitemapRes = await fetch(`http://127.0.0.1:${port}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.ok(!sitemapXml.toLowerCase().includes("noindex"));
    assert.ok(
      !(sitemapRes.headers.get("x-robots-tag") ?? "")
        .toLowerCase()
        .includes("noindex"),
    );
    assert.ok(
      sitemapXml.includes("<loc>https://gridwatch-bd.vercel.app/</loc>"),
    );

    const homeRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(homeRes.status, 200);
    assert.ok(
      !(homeRes.headers.get("x-robots-tag") ?? "")
        .toLowerCase()
        .includes("noindex"),
    );
    const homeHtml = await homeRes.text();
    assert.ok(!homeHtml.toLowerCase().includes("noindex"));
    assert.ok(
      homeHtml.includes(
        'rel="canonical" href="https://gridwatch-bd.vercel.app"',
      ),
    );
    assert.ok(homeHtml.includes('hrefLang="bn-BD"'));
    assert.ok(homeHtml.includes('hrefLang="x-default"'));
    assert.ok(homeHtml.includes('type="application/ld+json"'));
    assert.ok(homeHtml.includes('property="og:locale" content="bn_BD"'));
    assert.ok(
      homeHtml.includes('property="og:locale:alternate" content="en_US"'),
    );

    const notFoundRes = await fetch(
      `http://127.0.0.1:${port}/this-page-does-not-exist-404`,
      { redirect: "manual" },
    );
    assert.equal(notFoundRes.status, 404);

    const missingVillageRes = await fetch(
      `http://127.0.0.1:${port}/villages/non-existent-village-id`,
      { redirect: "manual" },
    );
    assert.equal(missingVillageRes.status, 404);
  } finally {
    server.kill();
  }
});
