// Exercise the actual Next config without provider access or a public deployment.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transpileModule, ModuleKind } from "typescript";

const source = transpileModule(
  readFileSync(new URL("../next.config.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ModuleKind.ESNext } },
).outputText;
const keys = [
  "VERCEL",
  "VERCEL_ENV",
  "NETLIFY",
  "CONTEXT",
  "COMMIT_REF",
  "GRIDWATCH_API_TARGET",
  "NEXT_PUBLIC_E2E_TEST",
  "RELEASE_REVISION",
  "VERCEL_GIT_COMMIT_SHA",
  "GRIDWATCH_LOCAL_DEMO",
  "GRIDWATCH_REFERENCE_PREVIEW",
  "NEXT_PUBLIC_DEMO_INSTANCE",
  "GRIDWATCH_TEST_BUILD",
  "GRIDWATCH_LOCAL_WEBSITE",
];
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
let run = 0;
async function config(env) {
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, env);
  return (
    await import(
      `data:text/javascript;base64,${Buffer.from(source).toString("base64")}#case-${run++}`
    )
  ).default;
}
try {
  const base = {
    VERCEL: "1",
    VERCEL_ENV: "production",
    GRIDWATCH_API_TARGET: "https://backend.example.com",
    VERCEL_GIT_COMMIT_SHA: "a".repeat(40),
  };
  const good = await config(base);
  const headers = await good.headers();
  assert(headers[0].headers.some((h) => h.key === "Strict-Transport-Security"));
  assert(
    !headers[0].headers.some((h) => h.key.toLowerCase() === "x-robots-tag"),
    "Production Vercel build must not set global X-Robots-Tag",
  );
  const vercelPreview = await config({ ...base, VERCEL_ENV: "preview" });
  const previewHeaders = await vercelPreview.headers();
  assert(
    previewHeaders[0].headers.some(
      (h) => h.key === "X-Robots-Tag" && h.value === "noindex, nofollow",
    ),
    "Preview Vercel build must inject X-Robots-Tag: noindex, nofollow globally",
  );
  const rewrites = await good.rewrites();
  assert.deepEqual(rewrites.afterFiles, [
    {
      source: "/api/:path*",
      destination: "https://backend.example.com/api/:path*",
    },
  ]);
  for (const source of ["/national-electricity", "/release-info"]) {
    assert.deepEqual(
      rewrites.beforeFiles.filter((rule) => rule.source === source),
      [
        {
          source,
          has: [{ type: "header", key: "accept", value: ".*text/html.*" }],
          destination: source + "/view",
        },
        {
          source,
          has: [{ type: "header", key: "rsc", value: "1" }],
          destination: source + "/view",
        },
      ],
    );
  }
  for (const invalid of [
    { GRIDWATCH_API_TARGET: "" },
    { GRIDWATCH_API_TARGET: "http://backend.example.com" },
    { GRIDWATCH_API_TARGET: "https://user:secret@backend.example.com" },
    { NEXT_PUBLIC_E2E_TEST: "1" },
    { GRIDWATCH_REFERENCE_PREVIEW: "1" },
    { GRIDWATCH_LOCAL_DEMO: "1" },
    { NEXT_PUBLIC_DEMO_INSTANCE: "true" },
    { GRIDWATCH_TEST_BUILD: "1" },
    { GRIDWATCH_LOCAL_WEBSITE: "1" },
    { VERCEL_GIT_COMMIT_SHA: "" },
    { RELEASE_REVISION: "b".repeat(40) },
  ])
    await assert.rejects(config({ ...base, ...invalid }));
  const netlifyBase = {
    NETLIFY: "true",
    CONTEXT: "production",
    GRIDWATCH_API_TARGET: "https://backend.example.com",
    COMMIT_REF: "c".repeat(40),
  };
  const netlify = await config(netlifyBase);
  assert.equal(netlify.distDir, ".next");
  assert.deepEqual(await netlify.rewrites(), await good.rewrites());
  const netlifyHeaders = await netlify.headers();
  assert(
    netlifyHeaders[0].headers.some(
      (h) => h.key === "Strict-Transport-Security",
    ),
  );
  const apiRules = netlifyHeaders.filter(
    (rule) => rule.source === "/api/:path*",
  );
  assert.equal(apiRules.length, 1);
  const preview = netlifyHeaders.find(
    (rule) => rule.source === "/design-preview",
  );
  assert(
    preview?.headers.some(
      (h) =>
        h.key === "Content-Security-Policy" &&
        h.value.includes("connect-src 'none'"),
    ),
  );
  assert(
    apiRules[0].headers.some(
      (h) => h.key === "Cache-Control" && h.value === "no-store",
    ),
  );
  const publicGridRule = netlifyHeaders.find(
    (rule) => rule.source === "/api/v1/grid/:path*",
  );
  assert(
    publicGridRule?.headers.some(
      (h) =>
        h.key === "Vercel-CDN-Cache-Control" &&
        h.value === "public, s-maxage=180, stale-while-revalidate=600",
    ),
    "Public grid endpoints must set Vercel-CDN-Cache-Control",
  );
  assert(
    publicGridRule?.headers.some(
      (h) =>
        h.key === "Cache-Control" &&
        h.value === "public, max-age=60, must-revalidate",
    ),
    "Public grid endpoints must set browser Cache-Control",
  );
  for (const invalid of [
    { GRIDWATCH_API_TARGET: "" },
    { GRIDWATCH_API_TARGET: "http://backend.example.com" },
    { GRIDWATCH_API_TARGET: "https://backend.example.com/api" },
    { GRIDWATCH_API_TARGET: "https://user:secret@backend.example.com" },
    { NEXT_PUBLIC_E2E_TEST: "1" },
    { GRIDWATCH_REFERENCE_PREVIEW: "1" },
    { GRIDWATCH_LOCAL_DEMO: "1" },
    { NEXT_PUBLIC_DEMO_INSTANCE: "true" },
    { GRIDWATCH_TEST_BUILD: "1" },
    { GRIDWATCH_LOCAL_WEBSITE: "1" },
    { COMMIT_REF: "" },
    { COMMIT_REF: "wrong" },
    { RELEASE_REVISION: "b".repeat(40) },
    { CONTEXT: "deploy-preview" },
    { CONTEXT: "branch-deploy" },
  ])
    await assert.rejects(config({ ...netlifyBase, ...invalid }));
  await config({ ...netlifyBase, RELEASE_REVISION: netlifyBase.COMMIT_REF });
  const demo = await config({ GRIDWATCH_LOCAL_DEMO: "1" });
  assert.equal(demo.distDir, ".next-demo");
  await assert.rejects(
    config({
      GRIDWATCH_TEST_BUILD: "1",
      GRIDWATCH_API_TARGET: "https://backend.example.com",
    }),
    /loopback API/,
  );
  await config({
    GRIDWATCH_TEST_BUILD: "1",
    GRIDWATCH_API_TARGET: "http://127.0.0.1:18000",
  });
  const local = await config({});
  assert(
    !(await local.headers())[0].headers.some(
      (h) => h.key === "Strict-Transport-Security",
    ),
  );
  console.log(
    `${run} release-config cases passed: Netlify/Vercel HTTPS, source identity, no test/preview builds, rewrite and HSTS; no provider contacted.`,
  );
} finally {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
}
