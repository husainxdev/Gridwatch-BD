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
