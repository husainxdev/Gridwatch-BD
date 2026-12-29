# GridWatch BD refactoring progress

The first batch covers public area search, the census directory and the current report visualization. Baseline commit is `bba4f94`. This is a focused review. The repository-wide audit is still open.

## Findings and acceptance checks

- [x] P1 — In `frontend/src/verdict/Controls.tsx`, asynchronous ward results inserted before a keyboard selection changed the destination of Enter. Track the result key and derive the current index for the combobox. A delayed-response browser test failed on the original index logic and passed after `c5cd4a9`. Check that the selected option, active descendant and opened village agree.
- [x] P1 — In `frontend/src/verdict/NearbyVillageDirectory.tsx`, an HTTP 200 error object reached the empty result state. The home picker only checked the items array. Both now validate the local census response through `village-page.ts`. The malformed-response test failed before the change and passed with `5848617`. A valid zero count stays distinct from a failure. Retry must restore the filtered result.
- [x] P2 — The village filter used a mount-only URL read and two local query states. Clearing the filter kept the old URL and reload restored it. In `009f483`, `frontend/src/ServiceDirectory.tsx` supplies the URL filter to the directory and removes just that parameter on clear. Browser Back restores the filtered URL and the matching results. The regression test failed before this change and passed afterward.
- [x] P1 — The report visualization used a simple majority, and a single recent report could set the ribbon cell marked “Now” even after expiry. For example, five on and four off is below the home page's 60% threshold. `frontend/src/verdict/status-summary.ts` now applies the home page signal rules to the services chart. `frontend/src/components/NeighborhoodPulseStory.tsx` reserves the current cell for qualifying evidence or a distinct planned window. Earlier cells describe reports, not verified outage duration.

## Review boundaries

The census response contract is defined by `frontend/app/nearby-evidence/route.ts`. If pagination or localization changes, update the parser and its fixtures together. The directory contains historical census names. A successful match conveys no information about utility boundaries or live power.

Tests use the bundled village index, a disposable database and local responses. The external grid feed is disabled in this environment. No production availability or real-user performance claims follow from these tests.

## Local verification

The production build, TypeScript check, formatting check, 38 Node tests and 22 Playwright cases passed. Browser coverage used search-integrity, village-search, area-autocomplete, step3-live-status, verdict and responsive-release. The full GitHub Actions suite and production deployment were outside this batch.

## Batch 2 — dashboard and schedule cards

Baseline commit `3fea384`. Six existing dashboard cases passed before refactoring. The desktop reference showed the original source icon below its label. Captures covered 320, 390, 768 and 1280 CSS pixels. The updated source link keeps them together with a 44px minimum touch height. The dashboard remains stacked on phones and uses a two-column layout where space permits.

- [x] Consolidate conflicting base dimensions, responsive grid rules and repeated action styles in `frontend/src/area-first.css`.
- [x] Use `ScheduleBrief` for both dashboard and standalone layouts. Keep the official source link, local date shortcuts, access to the area selector and existing navigation.
- [x] Derive upcoming, empty and unconfirmed states in `summarizeSchedule`. Keep cached and fallback records separate from verified upcoming announcements. Retain the disclaimer about current power status.
- [x] Reuse the two Dhaka timestamp formatters and the day formatter across renders. On local Node 24, the median for 1,000 calls to `bst` across five runs changed from 235 ms to 2.54 ms with two alternating timestamps and locales. This measures only formatter work. Whole-page speed remains unmeasured.

Local production build, TypeScript, formatting, 40 Node tests and 36 focused browser cases passed. External feeds were blocked. No live data or production writes were used.

## Batch 3 — header, footer and navigation

At baseline 5364424, two new browser checks reproduced missing active navigation for reports with a guest area and an open menu after keyboard focus left it.

- [x] Share area-aware links across the header, mobile dock, menu and extracted SiteFooter. Distinguish service sections when marking the current link.
- [x] Close the popup when focus moves outside and preserve Escape focus restoration. Use shared theme colors and 44px minimum menu targets.
- [x] Check captures at 320, 390, 768 and 1280 CSS pixels across light and dark themes.

Local production build, TypeScript, formatting, 41 Node tests and 42 focused Chromium cases passed with an isolated database and external feeds blocked. Other browser engines, physical devices and production were not tested.

## Batch 4 — directory search, cards and village details

Baseline commit `48f7e1e`. The existing village route already used a single shell. The directory already had responsive columns, independent disclosures and error recovery.

- [x] Let the input method handle composition keys. Clearing the query by button or Escape preserves directory filters and input focus. The all-districts action still resets filters.
- [x] Extract DirectoryCard and keep census records ineligible for power and feeder actions. Apply the existing place label formatter to ancestor names on cards and historical matches. Untranslated names fall back to the source spelling.
- [x] Omit blank hierarchy fields on village details and show the indexed PDF page alongside the original source link when valid. The number comes from the bundled index. The PDF contents were not independently checked.

Local production build, TypeScript, formatting, 41 Node tests and 17 Chromium cases passed. Tests used a disposable database, blocked external feeds and simulated input composition. Physical keyboards and mobile devices were not tested.

## Batch 5 — weather, notices and reporting

Baseline commit `e8cf9f5`. The original forecast hook kept rows on network failure but accepted malformed rows. The weather page used the retrieval hour as the first forecast timestamp, including a completed interval. Filtering notices by issuer alone could display the unfiltered empty message. Stored report previews could reappear on returning to an area.

- [x] Separate forecast fetching from the diagram. Validate time order, precipitation and storm values before replacing the previous forecast. Display unknown storm codes when absent. Filter by interval end and suppress stale storm prompts on the home page.
- [x] Share the notice reset handler with the empty state. Clear the issuer, search, schedule filters, sort and pagination while retaining the selected area.
- [x] Clear draft, receipt and feedback when the area changes. Preserve the request lock and retry key. Give confirmation and cancellation separate touch targets.

The final local production build, TypeScript, formatting, 43 Node tests and 26 Chromium cases passed. Report and weather checks covered 320, 768 and 1280 CSS pixels. Fixtures and disposable PostgreSQL were used. External feeds and physical devices were not tested.

## Batch 6 — CSS and repeated formatting

Baseline 2ce879d. Removed the unimported reference palette, selectors for retired UI, unused animations and superseded footer declarations. Reused the Dhaka time formatter in the diagram and ward comparison. The notice calendar now reuses localized date labels while the month and language are unchanged.

Local Next production builds in browser-test mode produced five CSS chunks each. The baseline was rebuilt from a Git archive with the same dependencies. Combined CSS fell from 279,588 to 266,718 bytes. Summing individually gzip-compressed chunks gave 50,874 and 48,947 bytes. These totals cover all CSS chunks across routes.

On Node 24.22.3, formatting 1,000 minute-spaced instants alternating Bangla and English produced identical strings. Median time over five runs was 61.92 ms before and 14.56 ms after. This measures formatting alone.

Baseline 12 Chromium cases passed. Final checks passed for 45 Node tests, 31 focused Chromium cases, TypeScript, formatting and the production build. Before and after menu and footer captures matched pixel-for-pixel at 320, 390, 768 and 1280 CSS pixels. Other pages were not exhaustively compared. Tests used disposable PostgreSQL with external feeds blocked.

## Batch 7 — API errors, loading and reconnection

Baseline 217465b. The existing 20-second API timeout ended at the response headers. Nearby ward and village reads had no client deadline. Comparison responses were assigned directly to UI state, and the weather page could wait for the next 15-minute poll after reconnecting.

- Keep the shared timeout and caller cancellation active during JSON reads. Preserve 204 and non-JSON HTTP error responses. A timeout does not automatically replay a write or establish whether it reached the server.
- Validate list identities and ordered ward comparisons before rendering them. Keep the selected wards available for a manual retry. Continue to use the village parser for census pages.
- Keep active polling listeners connected when a second consumer mounts after a 404. Mark retained weather stale on disconnect, abort the pending read and request fresh data on reconnect.

Local production build, TypeScript, Prettier, 50 Node tests and 26 focused Chromium tests passed with disposable PostgreSQL and external feeds blocked. Browser tests covered slow notice loading, offline weather recovery, partial ward comparisons, sessions, report retries and search. Real mobile networks and production services were outside the test scope.

## Batch 8 — keyboard access and touch targets

Baseline d8ef9f5. Three focused browser checks reproduced a calendar that ignored arrow keys, 38px-wide date buttons at 320px, and the search popup closing on Escape during input composition.

- The calendar has one tab stop among the dates. Arrow keys move focus by day or displayed row. Home and End move to the row boundaries. Page Up and Page Down change months and clamp to the last valid day. Enter and Space select a date.
- A narrow calendar uses four columns with weekday labels on the date buttons. Larger calendars retain seven weekday columns. Navigation follows the visible columns.
- Area search leaves composition keys to the input method. Arrow Down and Arrow Up reopen a closed results list when a search term remains. Search actions have larger touch targets and the listbox has a localized accessible name.

Final local production build, TypeScript, formatting, 52 Node tests and 39 focused Chromium cases passed. Calendar buttons measured at least 44 by 44 CSS pixels at widths 320, 390, 768 and 1280. The compact English dark calendar passed the scoped axe checks. Tests used simulated touch, local data and blocked external feeds. No physical device or screen reader walkthrough was performed.

## Batch 9 — sharing, indexing and offline recovery

Baseline 1d27150. Village pages now use the census name, hierarchy and original route in bilingual sharing metadata. They explicitly identify the absence of live village data. The sitemap includes 3,318 census village URLs. Sample previews and account routes request exclusion from indexing.

The install manifest includes localized area, notice and weather shortcuts. The service worker limits static assets and public API entries independently, rejects redirected or non-JSON data for storage and keeps sample previews separate from cached home navigation. The offline fallback can retry the requested URL after reconnection.

Local production build, TypeScript, formatting, 53 Node tests and 14 focused Chromium tests passed. Local tests covered the sitemap, sharing tags and PNG dimensions, install icons, 320px offline recovery, village navigation and notice links. External feeds were blocked. Real crawler indexing, social cache updates and physical device installation remain unverified.
