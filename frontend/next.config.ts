import type { NextConfig } from "next";
import path from "node:path";

const netlify = process.env.NETLIFY === "true";
const hosted = netlify || process.env.VERCEL === "1";
if (netlify && process.env.CONTEXT !== "production") {
  throw new Error(
    "Netlify deploy previews require a separate trusted backend; only production context is configured",
  );
}
const apiTarget = process.env.GRIDWATCH_API_TARGET || "http://127.0.0.1:8000";
const url = new URL(apiTarget);
if (
  process.env.GRIDWATCH_TEST_BUILD === "1" &&
  !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
) {
  throw new Error("Browser tests require a loopback API");
}
if (
  !["http:", "https:"].includes(url.protocol) ||
  url.username ||
  url.password ||
  url.search ||
  url.hash ||
  url.pathname !== "/"
) {
  throw new Error(
    "GRIDWATCH_API_TARGET must be an HTTP(S) origin without credentials, path or query",
  );
}
if (
  hosted &&
  (!process.env.GRIDWATCH_API_TARGET || url.protocol !== "https:")
) {
  throw new Error(
    "Hosted deployments require the explicit HTTPS backend origin",
  );
}
if (
  hosted &&
  (process.env.NEXT_PUBLIC_E2E_TEST === "1" ||
    process.env.GRIDWATCH_REFERENCE_PREVIEW === "1" ||
    process.env.GRIDWATCH_LOCAL_DEMO === "1" ||
    process.env.NEXT_PUBLIC_DEMO_INSTANCE === "true" ||
    process.env.GRIDWATCH_TEST_BUILD === "1" ||
    process.env.GRIDWATCH_LOCAL_WEBSITE === "1")
) {
  throw new Error("Do not deploy demo, browser-test or local website builds");
}
const commit =
  process.env.RELEASE_REVISION ||
  (netlify ? process.env.COMMIT_REF : process.env.VERCEL_GIT_COMMIT_SHA) ||
  "";
if (hosted) {
  if (
    !/^[0-9a-f]{40}$/.test(commit) ||
    (process.env.RELEASE_REVISION &&
      (netlify ? process.env.COMMIT_REF : process.env.VERCEL_GIT_COMMIT_SHA) &&
      process.env.RELEASE_REVISION !==
        (netlify ? process.env.COMMIT_REF : process.env.VERCEL_GIT_COMMIT_SHA))
  ) {
    throw new Error("Hosted release requires one matching full source commit");
  }
}
const isNonProdVercel =
  process.env.VERCEL === "1" &&
  Boolean(process.env.VERCEL_ENV) &&
  process.env.VERCEL_ENV !== "production";
const config: NextConfig = {
  // Bind static metadata and the localized server page to the same public build ID.
  env: {
    GRIDWATCH_BUILD_REVISION: /^[0-9a-f]{40}$/.test(commit)
      ? commit
      : "unversioned",
  },
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
  distDir:
    process.env.GRIDWATCH_TEST_BUILD === "1"
      ? ".next-test"
      : process.env.GRIDWATCH_LOCAL_DEMO === "1"
        ? ".next-demo"
        : process.env.GRIDWATCH_LOCAL_WEBSITE === "1"
          ? ".next-website"
          : ".next",
  turbopack: { root: path.resolve(process.cwd()) },
  async rewrites() {
    return {
      // Keep JSON at these URLs for API clients and serve themed pages to browsers.
      beforeFiles: ["/national-electricity", "/release-info"].flatMap(
        (source) =>
          [
            { type: "header" as const, key: "accept", value: ".*text/html.*" },
            { type: "header" as const, key: "rsc", value: "1" },
          ].map((header) => ({
            source,
            has: [header],
            destination: source + "/view",
          })),
      ),
      afterFiles: [
        { source: "/api/:path*", destination: `${url.origin}/api/:path*` },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...(hosted
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains; preload",
                },
              ]
            : []),
          ...(isNonProdVercel
            ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
            : []),
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src https://www.openstreetmap.org; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self';",
          },
        ],
      },
      {
        source:
          "/:section(admin|dashboard|activities|history|notifications|reset|forgot|register|login)/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/gridwatch-sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
      {
        source: "/design-preview",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          {
            key: "Content-Security-Policy",
            value:
              "sandbox allow-scripts allow-popups; default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline'; img-src data: https://services.arcgisonline.com; font-src data:; connect-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/api/v1/grid/:path*",
        headers: [
          {
            key: "Vercel-CDN-Cache-Control",
            value: "public, s-maxage=180, stale-while-revalidate=600",
          },
          {
            key: "Cache-Control",
            value: "public, max-age=60, must-revalidate",
          },
        ],
      },
    ];
  },
};
export default config;
