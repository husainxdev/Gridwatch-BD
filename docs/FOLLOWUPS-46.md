# GridWatch follow-up review

Base `128209420c1e6ea4bc6e3aee5c611e1da2604829`. The patches are local. No deployment, database import or remote branch cleanup is part of this review.

## Release and open PRs

- The notice workflow uses a boolean step output for the three DB-only steps. The local patch matches PR #37. Keep one copy. Scheduling resumes when the workflow reaches the default branch. With DATABASE_URL configured, scheduled runs can write draft notices. Verify the target before enabling it and use workflow_dispatch with dry_run enabled for the first manual check. Running the static tests does not verify hosted secret availability.
- At review time GitHub reported conflicts against main for #20 (footer), #35 (theme), #36 (release verifier) and #38 (UI). Do not overwrite newer UI or gate behavior. Among their proposed files, one file from #36 and four from #38 matched main byte for byte. The verifier already waits for Checks on Vercel. #29 targets preview/gridwatch-combined-release and five of its six proposed files matched main. #23 targets codex/gridwatch-evidence-api. Preserve the remaining differences for review. No PR was closed.
- Compare the full approved SHA against /release-info and /api/health/live on the frontend and /api/health/live directly on Render. The current execution environment denied connections to both production hosts. GitHub's successful Vercel status alone cannot establish which revision a phone or custom domain receives.
- Release the additive backend routes before their frontend consumers. No migration is required. Keep the previous frontend available during rollout. Follow the existing PR and post-merge gates.

## Feature verification and limits

- Home → selected area → community signal history. Recording is opt-in per device, identity and area. Seven and thirty days are rolling windows over at most 1,500 distinct observation times. Storage is pruned when the view opens or samples change. Disable to clear. Counts describe samples only. A continuous, verified feeder event stream with start, restoration and gap metadata is needed to calculate actual downtime.
- Device alerts request browser permission on an explicit action. Background checks depend on the current page, a service worker, connectivity and browser scheduling. There is no closed-browser delivery. That requires web push signing keys, a subscription store with revocation and expiry, a consent-aware delivery worker and quiet hours. Calendar alarms are separate. Download a verified upcoming notice with an optional 15 or 30 minute alarm and import it into a supporting calendar. Check the original notice for revisions. Reimport updates manually.
- Signed-in favourite transfers are explicit and additive. Import includes only available account locations. Local neighbourhoods, labels, ordering, defaults and deletions are never synchronized automatically. A failed transfer may have copied some items. Repeating a transfer is safe with the existing idempotent save API.
- Services → Map displays the selected area's dated community signal with the same confidence thresholds as Home. No feeder boundaries are inferred. Verified geographic overlays require an authoritative versioned feed. Published notice revisions and cancellations remain dependent on reviewed source records.
- Services → Help accepts signed-in public place names and issue category only. Submissions are account-linked and limited to one per ten minutes. Administrators see the oldest 25 pending tickets and can acknowledge them after review. The queue cannot alter location records. The existing public GitHub draft remains optional.
- GET /api/admin/area-search-metrics is admin-only. Counters describe nonblank suggestion requests per process since startup. The third consecutive failed lookup logs a warning without search text. No central monitoring or paging is configured. Hosting access logs must independently redact query strings.
- The release banner compares full build hashes when online. It does not automatically reload a page or discard unfinished forms. The local unversioned build cannot prove a production update is visible.

## Results on the final local changes

- The repository test runner passed all 193 backend tests against disposable PostgreSQL. Populated upgrade and downgrade checks passed. Alembic reported no new migration operations. One Starlette TestClient deprecation warning remains.
- Frontend type checks, production build with a dummy build ID, Prettier and all 34 Node tests passed. The 43 selected Chromium checks passed on the local production build with fixtures. These are targeted browser checks, not a full four-shard CI run.
- Scoped keyboard and axe checks covered the history and mapping feedback panels at 320, 768 and 1440 pixels with reduced motion. No detected violations or horizontal overflow in these fixtures. Local timing is not a production performance measurement.
- A mocked service worker received one notification for a signal change without a duplicate on refresh. A simulated new release prompted for reload and the cached-data warning took precedence. No real push, delivery or production smoke test was performed.
- The Sylhet condition test and the release gate regression script passed with local fixtures. The gate rejected all 43 invalid candidates.
