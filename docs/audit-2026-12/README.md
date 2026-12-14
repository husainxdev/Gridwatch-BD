# GridWatch BD • 14 December 2026

## Decision

Review the isolated candidate before publishing. Production frontend /release-info and API /api/health/live both reported e078cace5c1e21139f39bef41d0c75e646b6e868, pilot mode. /api/health/ready returned connected, schema 0016. The live home returned HTTP 200, lang=bn. GitHub main matched. The compact home at fbc5c1c passed [six jobs](https://github.com/husainxdev/Gridwatch-BD/actions/runs/49149913902) before this audit. That check does not cover the additional changes here.

This is a source and lab assessment with read-only public smoke checks. No production writes, private customer queries, destructive tests, exploit attempts or hosting changes. A successful readiness probe does not establish provider identity, backups, capacity or data freshness. Neon is owner-reported. The provider file describes a legacy Netlify/Render example. Confirm the Vercel project, Render worker count and Neon project in their respective consoles before any release. No provider management sessions, build logs or restore receipts were available for verification.

## System

```mermaid
flowchart TD
  U[Mobile or desktop] --> N[Next.js 16 App Router on Vercel]
  U --> SW[Public-only offline cache]
  U -->|explicit map open| O[OpenStreetMap embed]
  N -->|national-electricity, daily refresh| W[World Bank WDI or dated snapshot]
  N -->|same-origin /api rewrite| F[FastAPI on Render]
  F --> A[JWT, refresh sessions, origin and CSRF, roles]
  F --> L[Directory, verified locations, pg_trgm]
  F --> E[Evidence, schedules, history, report moderation]
  F --> T[Tasks, clashes, reminders and notifications]
  A -->|configured only| M[SMTP]
  A & L & E & T --> P[(PostgreSQL via psycopg and SQLAlchemy)]
  B[Reviewed Sylhet catalog and historical SQLite] -->|controlled import| P
  S[Scheduled notice review or manual entry] --> R[Admin verification and scope review]
  R --> E
  E -->|publication or change| T
  P -->|queried on demand| F
```

Next uses React 19, TypeScript, Tailwind 4, DaisyUI and Noto Sans Bengali. Backend uses Python 3.12, Alembic and PostgreSQL. CI checks frontend, backend and four Playwright shards. Application startup, test and release paths are distinct. Never deploy browser-test builds or use a production database for previews.

## Inventory and regression map

[Source index](inventory.md) lists tracked paths and symbols before edits, including tests and settings keys. [Control index](controls.tsv) contains 443 JSX sites including options, wrappers and fields. These are source locations, not a count of visible controls or proof of individual clicks. [API matrix](API.md) links 95 method/path contracts on 82 paths with observed test statuses. Observations came from temporary test middleware recording only method, route template and status. They include negative cases. A hit does not establish every response field or branch. See the companion OpenAPI file for parameter types and definitions. Additional Next routes are /national-electricity, /release-info and /share-image. Generated routes include manifest, sitemap, icon and robots.

| Route | Preserve and verify | Regression evidence to run |
|---|---|---|
| / | Hero photo and voice search, ward shortcuts, drawer, upcoming schedule, user observations, guest and account reporting, pulse, map, national data, recent notices, FAQ, report link | first-visit, public-home, step1 through step4, civic-pages |
| /areas | Search by name/alias, breadcrumbs, filters, current vs census, detail | source-directory, location-catalog |
| /notices | Search, filters, pages, public verification and original link, retry, feedback | evidence, qa-failures, qa-pagination |
| /tools | Power backup from user inputs and estimated watts, recorded interruption hours, next announcement | civic-pages, test_civic_pages |
| /activities | Sign-in, shared ward, task dates, repeat, conflict, suggestions, reminder and export | planning, launch-journeys |
| /history | Personal history, filters and pagination | qa-failures, planning |
| /dashboard | Saved areas, today’s plan, reports, restoration timer and evidence | dashboard, daily-plan |
| /notifications | Unread, mark read, mark all | notifications |
| /notifications/[id]/notice | Recipient-scoped linked notice | notifications |
| /notifications/settings | Area and type preferences | notifications |
| /login, /register | Credentials, validation, session rotation, tabs, logout | auth-locations, session-tabs, session-origin |
| /forgot, /reset | Mail link, single use, session revocation | qa-reset |
| /admin | Admin role, overview, role changes, location and office registry, feeders, verification, notice and schedule publication, moderation, events and revisions | managed-notices, evidence, registry, test_admin_access_matrix |
| /sources, /privacy | Publisher links, limits, privacy terms | public-website, civic-pages |
| /help, /progress | Instructions and legacy alias | next-routing, qa-accessibility |
| Shared shell | Drawer, language, numerals, font, low data, bell, login, bottom bar, emergency numbers, disclaimer, offline and 404 | reading-settings, language, emergency-contact, design-motion |

There is no established real-time provider telemetry or official complaint dispatch. Reporting records user observations. Authenticated reports can form personal interruption episodes. A national annual figure cannot answer whether power will be on at 21:00. Compare that time with published schedules and disclose uncertainty. Report low confidence, stale data, no source and failed source separately. Do not seed fictional results. Admin publication requires evidence and appropriate geographic scope. The protected admin UI is exercised using disposable test identities only.

## Database and reliability

The reference DDL covers 22 mapped tables. Alembic is authoritative for functions, extension indexes and migration-only objects. Test upgrade from populated 0003 through 0016 kept the saved area and location. Alembic check reported no drift. In an independent PostgreSQL 17 preview, the supplied data yielded 419 verified locations and 6,193 directory entries, zero duplicate slugs, orphan parent references or unvalidated foreign keys. Historical entries do not imply reportable areas. No production record counts inferred.

20 foreign keys lacked an unconditional valid index starting with the referencing column in that lab. This is a screening signal. Low-volume audit actor fields may never warrant extra indexes. Review area-scoped source checks, saved areas and activities with representative cardinalities and pg_stat_statements before adding indexes. Prefer EXPLAIN on a private staging clone, then validate write overhead and lock impact. No DDL justified here. Pool defaults are 3 plus 2 overflow per process, pre-ping, 5 s connect, 10 s checkout and 300 s recycle. Size against the actual provider limit across all instances. Keep timestamp comparisons aware and split recorded time at Dhaka hour boundaries. Unrestored events remain separate.

## Safety and operating limits

* backend/app/security.py and auth.py use bcrypt, fixed HS256 verification, revocable refresh sessions, strict SameSite and HttpOnly refresh cookies with Secure in production. Refresh and logout require the configured origin and matching double-submit CSRF. frontend/src/client.ts keeps access tokens in memory and coordinates tabs. Verify first-party cookie behavior on real Safari before promotion.
* backend/tests/test_admin_access_matrix.py exercises 401 for anonymous and 403 for regular accounts. Report retries use idempotency, transaction locking, configurable cooldown, device/account limits and moderation. The auth rate bucket and public notice cache are process-local. Confirm edge limits and invalidation before horizontal scaling. Never trust arbitrary forwarded origins. Replace the two legacy origin corrections in config.py only after correcting provider settings and verifying both domains.
* Reviewed parameterized search, public evidence projections, cache allow list, reset flow and deployment guards. Header sample shows HSTS, nosniff, DENY and CSP frame-ancestors/object-src/base-uri. Script policy remains limited. Trial stricter directives in report-only mode on staging with the locale bootstrap, OSM and Next assets before enforcement. No broad XSS or injection immunity claim.
* Locked production packages were checked against public advisories. Keep weekly review, verify the resolved lock and pin supported toolchains. Four baseline warnings involve the test client and SQLAlchemy DISTINCT ON. Maintain SQLAlchemy 2.0 compatibility until the minimum supported version changes. No abuse testing against the live service.
* Keep /api/health/live separate from database readiness. Alert on sustained ready failures, latency, check age, rejected logins, pool waits and missed imports. Record route templates and status only. No query strings, tokens, report notes, email or raw exception pages in telemetry.

## Issue register and priorities

Severity refers to project priority, not a CVSS rating. Verified means observed in the candidate only. Open items remain release risks or measurable gaps.

| ID / priority / status | Problem, location and evidence | Reproduce and root cause | Impact | Solution and exact files | Side effect and verification |
|---|---|---|---|---|---|
| GW01 High Verified | Locked dnspython 2.9.0, CVE-2026-128089 | Run pip-audit on exported backend runtime lock | Dependency maintenance risk, applicable input path not established | backend/uv.lock to 2.9.2 | DNS compatibility, repeat audit and authentication tests |
| GW02 High Verified | Locked opentelemetry-api 1.45.1, CVE-2026-126360 | Same audit, transitive version | Dependency maintenance risk, runtime exposure unconfirmed | backend/uv.lock to 1.45.2 | Tracing compatibility, rerun audit and integration suite |
| GW03 Medium Verified | Live og:url points to Netlify | Inspect Vercel page source, shared siteOrigin still set to old host | Shares and crawlers sent to a different site | frontend/app/site-metadata.ts, app/page.tsx, sitemap.ts and page modules for areas, tools, help, progress, privacy, plus client boundaries in src/Overview, SitePages and AreaDirectory | Legacy domains intentionally consolidate on Vercel. public-metadata.spec.ts checks 7 paths, images, sitemap and robots |
| GW04 Medium Verified | Report actions far below selected area on e078cac | Select Ward 1, align overview near top, inspect live375 vs preview375. Repeated report panels precede controls | Excess scrolling, generic empty messages | Existing compact branch 74d6292, Overview, AreaAtAGlance, QuickReport, LiveAreaStatus, GlassCityMap, styles.css and translations | Details now need expansion. Guest reporting, disclosure and keyboard checks |
| GW05 Medium Verified | Community timers tick once per second even with no data | Inspect previous useCommunityFreshness in frontend/src/components/LiveAreaStatus.tsx, mounted in Overview, Dashboard and QuickReport | Repeated state changes on low-end phones | Schedule checks only at clock-skew and expiration boundaries plus pageshow and visibility events | Background suspension, verify stale state via step3-live-status and visibility tests |
| GW06 Medium Verified | area-insights repeatedly scans known intervals | Compare reference hourly loop with 720 disjoint windows | Avoidable CPU per request | backend/app/area_insights.py buckets only overlapped hours | Midnight and boundary risk. backend/tests/test_civic_pages.py checks crossing, clipping and fractions |
| GW07 Medium Verified | Admin browser check selects two publish buttons | Run daily-plan then evidence against the same isolated DB. Page-wide selector matches an earlier record | False CI failure or ambiguous action | src/pages.tsx exposes record ID, e2e/evidence.spec.ts asserts publication inside the created row | Coupled to record attribute. Same-order rerun passed |
| GW08 Medium Verified | Four missing HTTP observations in backend suite | Compare test status log with OpenAPI | Reminder state and source detail regressions could escape | backend/tests/test_civic_pages.py and test_supplied_directory.py now check enable, due, isolation, stale version, disable, unread and directory provenance | Additional fixture time. 95/95 operations now observed |
| GW09 Medium Verified | Hero discovered late in Lighthouse | CSS background first discovered after stylesheet parsing | Delayed image request | frontend/app/layout.tsx starts a high-priority preload on / if standard data mode, public-metadata.spec.ts checks exclusions | Bandwidth competition. Image discovery warning cleared, overall LCP still open |
| GW10 Medium Open | Simulated mobile LCP above target | Lighthouse mobile on shared CPU, render-blocking and main-thread warnings | Slower perceived loading | Profile src/styles.css (7,970 lines), split route-specific layers, then measure unused CSS and JS in an idle environment | Cascade regressions. Require visual comparisons at 320–1920 |
| GW11 Medium Open | Thin response contracts | 61 success responses for HTTP 200/201 have empty schemas in baseline OpenAPI | Type drift and weak API documentation | Add explicit projections to app/planning.py, auth.py and directory.py first, compare old serialized fields against snapshot tests | Response filtering could break clients, change one resource at a time |
| GW12 Medium Open | Fixed Sylhet map | Open src/components/GlassCityMap.tsx, constant bbox, no verified location geometry | Cannot infer outages by tapping map | Keep explicit-load OSM attribution and external fallback. Add reviewed source URL, date, coordinates and consent-safe aggregation before any Leaflet layer. Connect selection to selected-area.tsx only with confirmed mapping | Wrong boundaries and privacy. Require spatial fixtures and offline tests before launch |
| GW13 Medium Open | Legacy release documentation describes Netlify and Render database | Compare deploy/provider-settings.json with public Vercel revision and owner description | Risk of updating the wrong deployment | Confirm active service mapping in provider consoles then update provider-settings.json, release guards and RELEASING.md together | Never guess project IDs or rotate origins without cookie and rollback tests |
| GW14 Low Open | Two-row header consumes vertical space at 375 px | Compare selected-area captures. Emergency action wraps below brand | Less room for status, heading may sit behind sticky header for manual scroll positions | Review src/App.tsx and styles.css at largest text size, preserve direct emergency access and use measured scroll margin | Changes need design approval. Recheck 320, 375, focus order and tap sizes |
| GW15 High Verified | Early search text lost on /areas | Hold Next scripts, fill Ambarkhana, release. The server field accepted typing before React handled changes, then reverted to the empty URL | Search silently disappears, also reproduced in source-directory browser suite | frontend/src/AreaDirectory.tsx gates search, shortcuts and filters until mounted, aria-busy on form | Search requires JavaScript. frontend/e2e/source-directory.spec.ts holds scripts and checks first result and retained value |

## Visual and information design

The prototype is the working application on the audit branch. It inherits the compact homepage instead of replacing routes. Use the original photo and Noto Sans Bengali, forest #1B4D3E, cream #F9FAF5 and white in design-tokens.css. Keep borders opaque and shadows restrained, use one reading surface for reports and schedules, red for an interruption action, and visible text for every status. Search before facts, selected-area evidence before country statistics. Preserve closed map and history details until requested. Keep the help and legal pages editorial. Do not interpret zero reports as restoration.

## Next steps and release procedure

1. Review this prototype and the unresolved issues. Keep production unchanged until explicit approval. Obtain read access to Vercel, Render and Neon for config, logs, retention, pool usage, query statistics and service-region verification.
2. Create trusted staging from reviewed commits with a separate database, SMTP sink and exact origin. Never send credentials to an untrusted preview. Run the frozen backend environment and npm ci using the committed lockfiles. Use scripts/test.py and scripts/browser-test.py with local Compose only. Check formatting, typegen, tsc, release checks and build. Verify handset and screen-reader behavior plus typical low-end Android 3G. Real INP needs user interaction telemetry.
3. Capture an encrypted pre-release backup through the verified database provider. Record timestamp, branch, schema, roles and retention. Restore into a disposable private branch, verify counts, ownership, schema and login and record recovery time. No schema change in this release. Do not issue a blind downgrade.
4. After approval and a green final revision, deploy the backward-compatible API first through the owner-confirmed service. Verify live and ready plus exact origin. Build Vercel from frontend with npm ci and npm run build, server-only GRIDWATCH_API_TARGET and matching commit identity. Confirm /release-info, /api/health/live and /api/health/ready, anonymous search, opt-in test account refresh/logout and public metadata. Monitor latency, stale feed, report retries and 5xx.
5. Roll back the frontend to the previously verified e078cac deployment and the backend to its matching image if necessary. Preserve database writes. The old lock has known advisories, so prefer a forward patch when possible. A data restore requires separate authorization, verified backup and a reconciliation plan. Recheck revisions and sessions, then record the incident and release receipt.

## Measurements

Three comparison points matter. The public build was e078cac, the already-developed compact prototype was fbc5c1c and the audit work followed on audit/dec14-verification. Deployment and network differences prevent interpreting public vs local timings as a controlled speedup.

* Chromium fresh contexts, default networking, one navigation per size, a 3.2 second observation window after DOMContentLoaded. The CLS column sums non-input layout shifts in that window. The preview measurements precede the final directory-only fix. Negative overflow from a scrollbar is reported as no overflow. Automated axe scans on the public and preview home at 375 and 1440 each reported zero violations. This does not certify WCAG compliance.
* Encoded script responses sampled on first visit were 264,387 bytes live vs 251,836 locally. At 375 px, 32 vs 30 responses were observed. Time from manually aligning the selected area was not measured. Vertical offset to #quick-report changed from 1,382 to 537 px at 375 and from 906 to 355 px at 1440. The compact change predates this audit. No edits to the original hero blob bd9180823d731f048fb578a075a3288334b91a03.
* The public browser used a test context accepting the cloud network certificate. Lighthouse refused that certificate on the public origin, so no live Lighthouse score or independent TLS rating is claimed. The lab used simulated mobile settings, shared CPU and ordinary local production builds. Under concurrent test load the original candidate measured 84 and 74 performance on separate runs. The preload build measured 74 with LCP 3.85 s, TBT 581 ms. The LCP discovery warning cleared. No consistent improvement in overall page speed established. TBT is not INP. No field INP, cold-start distribution or real-device battery test.
* API medians in ms from 7 serial local requests per path through the Next proxy with catalog data and no simulated outage events were suggest 76, home-summary 26, notices 13, area-overview 39 and area-insights 46. The database and API were warm. No load testing of production.
* Pure Python microbenchmark, best of three batches of four calls, with equality checked for each dataset. Zero intervals 1.078 → 0.013 ms, ten 1.266 → 0.034 ms, 720 separate twenty-minute intervals 17.641 → 0.642 ms. These are synthetic workloads in memory. No such reports were added to the site.

| Width | Live TTFB / LCP ms | Preview TTFB / LCP ms | Live / preview CLS | Overflow |
|---:|---:|---:|---:|---|
| 320 | 182 / 620 | 38 / 572 | .031 / .031 | none |
| 375 | 190 / 1052 | 261 / 716 | .010 / .049 | none |
| 768 | 245 / 828 | 35 / 540 | .031 / .031 | none |
| 1024 | 208 / 840 | 68 / 564 | .027 / .016 | none |
| 1440 | 187 / 1072 | 40 / 576 | 0 / .016 | none |
| 1920 | 402 / 1204 | 34 / 736 | .020 / .009 | none |

## QA evidence

Local production build, frontend TypeScript and Prettier, 29 release configuration checks, Ruff lint and format passed. npm audit --omit=dev reported no known advisories. The 27 pinned Python runtime entries were checked with pip-audit, with two known issues before and none reported after. A temporary source copy lacked .git and failed a revision test. In a genuine Git worktree with patched dependencies, scripts/test.py passed 164 tests, 4 warnings, no schema drift. Admin matrix observed 401 and 403 for each of the 37 /api/admin operations. These are local tests, not attempts against public accounts.

Playwright used system Chromium. 18 direct URLs were visited anonymously at 375 px, including guarded pages redirected to login. 16 discovered internal link paths returned HTTP 200, no uncaught page errors or overflow in that sample. The dynamic notification detail requires a recipient and was outside that anonymous crawl. The map iframe count changed 0 → 1 → 0 at 375 and 1440 with the OSM host visible. Tile availability worldwide and map-to-ward selection were not verified. Reordered misspelled “sylht WaDr 01” selected Ward 1 on the public and local apps. Local test-only accounts exercised the admin overview, account dashboard and planning views. No actual emergency calls placed.

Original integrated run of 107 browser cases took 11.8 minutes. 102 passed, 2 failed (GW07, GW15), 3 private-demo-only cases skipped by their normal configuration. Slow network, keyboard, source failure, reduced motion and empty-area journeys were included. The private Mailpit/demo requires separate credentials and a reserved cloud port. Do not report those checks as passed. The publication selector was retested with the daily plan preceding it. The first-search loss was independently reproduced with scripts paused. See final rerun below. Do not add overlapping run totals together.

Final targeted rerun passed 10/10 in 51 seconds, including both prior failures, the new hydration guard, metadata, preload, daily plan and expiry. Command from a configured local checkout with Chromium available:

```sh
backend/.venv/bin/python scripts/browser-test.py --reporter=line daily-plan.spec.ts evidence.spec.ts source-directory.spec.ts public-metadata.spec.ts step3-live-status.spec.ts
```

The final full browser suite has not been rerun together. A fresh final Lighthouse mobile pass after the other testing finished measured performance **88**, accessibility **100**, best practices **100**, SEO **100**, LCP **3.84 s**, CLS **0**, total blocking time **101 ms**, server response **36 ms**. Performance misses 90 and LCP misses 2.5 seconds. Recheck on an actual low-end Android and iOS Safari before release.

## Engineering assessment

Judgment under the requested rubric, not a Lighthouse average or external certification. The live assessment combines source evidence, previous CI and public sampling. The candidate combines the compact home and the fixes in this audit. Scores do not imply a production rollout.

| Category | Max | Live | Candidate | Reason for remaining deductions and change |
|---|---:|---:|---:|---|
| UI and UX | 15 | 11 | 13 | Less repetitive report interface and less scrolling. Header still wraps, no resident usability study |
| Functionality | 20 | 16 | 17 | Early directory search fixed. No verified geographic outage layer, comprehensive official feed or provider complaint delivery |
| Security | 15 | 11 | 13 | Two lock advisories patched. Multi-instance limits and production policy configuration unconfirmed |
| Performance | 15 | 10 | 11 | Lower hourly CPU cost, conditional requests and better discovery. Simulated LCP above target, no field INP or cold-start percentiles |
| Code quality | 10 | 7 | 8 | Better regression coverage. Large CSS and incomplete response types |
| Database and API | 10 | 8 | 9 | All operations observed locally, migration tested. No production query or restore evidence |
| Mobile | 5 | 4 | 4 | Six home widths checked, limited physical device coverage |
| SEO and accessibility | 5 | 3 | 4 | Fixed canonical and share metadata. No manual assistive-technology signoff |
| Reliability and deployment | 5 | 3 | 4 | Resolved two observed failures. Final full matrix, host logs and recovery drill pending |
| **Total** | **100** | **73** | **83** | **Review candidate. Production approval pending.** |

15 registered findings including coverage gaps and operational limitations. 10 addressed on the candidate, 5 open (GW10–GW14). The release gate also requires the final CI matrix, host configuration and restore check. No new remote branch, merge, public deployment, schema change or production data modification during this audit.

### Local commits

- bfa2f0a public metadata, route discovery and regressions
- 385c9b5 report freshness timers
- 0df5c43 hourly aggregation and API coverage
- e354cea two dependency patches
- 3301483 publication record selector
- 0cda4b0 conditional original image preload
- 6709644 directory readiness and regression
