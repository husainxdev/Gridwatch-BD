# GridWatch BD reliability audit

| Task | Existing implementation | Gap at the start of this review |
|---|---|---|
| T1 search | Indexed PostgreSQL suggestions, exact ward filter, ancestry, grouped drawer and keyboard controls | No selected-city preference or direct move to the cascading fields from no results |
| T2 permissions | Session-backed current user and admin dependencies, owned saved areas, revision snapshots and admin audit list | No exhaustive admin route access test or admin role-change route |
| T3 notice history | Schedule cancellation, revision snapshots, notices with previous windows, notification events and planner overlap evaluation | A dedicated public notice version list and integrated cancellation/recalculation coverage still need verification |
| T4 wrong notices | Signed-in feedback endpoint, rate limit and private audit entry | Guest submission, dedicated correction queue and moderator workflow are missing |
| T5 public links | Area directory and public area-overview endpoints | Stable public ward page, public metadata and private-session sharing test are missing |
| T6 monitoring | Readiness endpoint and source checks | Sanitized persisted component errors, alert suppression and admin health view are missing |
| T7 offline | Public service worker and browser online/offline handling | Selected-ward-only policy, stale timestamps, offline submit and network-failure coverage need verification |
| T8 analytics | No aggregate funnel found | Daily counters, DNT checks and admin totals are missing |
| T9 backup | Private archive/restore helper with checksum and isolated target guard | Provider retention, recent restore, comparison counts and current recovery evidence are unverified |
| T10 releases | Migration guard, release preflight and existing deployment documentation | Rollout flags, staging data-preservation rollback drill and post-release observation are unverified |

## Backup and restore

This checkout documents Netlify and a separate API/database provider. Provider backup retention and the latest production archive can only be confirmed from the authorized database controls. Use the deployment runbook's private `db-archive.py backup` and `restore` commands when a provider restore is unavailable. The recovery operator should be the owner of the database hosting account, with the GridWatch release owner responsible for verification and communications. Recovery time is the measured duration of the isolated drill plus the time to validate records. Confirm it before scheduling a live change.

## Route inventory

Roles below describe the explicit request dependencies in the source. Public authentication actions still validate credentials and cookie origin where applicable.

| Method | Endpoint | Role | Module |
|---|---|---|---|
| GET | `/api/activities` | Signed in | `planning.py` |
| POST | `/api/activities` | Signed in | `planning.py` |
| POST | `/api/activities/auto-plan` | Signed in | `planning.py` |
| POST | `/api/activities/check` | Signed in | `planning.py` |
| GET | `/api/activities/reminders` | Signed in | `planning.py` |
| DELETE | `/api/activities/{key}` | Signed in | `planning.py` |
| GET | `/api/activities/{key}` | Signed in | `planning.py` |
| PUT | `/api/activities/{key}` | Signed in | `planning.py` |
| PUT | `/api/activities/{key}/reminder` | Signed in | `planning.py` |
| POST | `/api/admin/events` | Admin | `api.py` |
| POST | `/api/admin/events/{event_id}/restore` | Admin | `api.py` |
| GET | `/api/admin/evidence/{entity}/{key}/revisions` | Admin | `evidence.py` |
| GET | `/api/admin/list/{entity}` | Admin | `admin_workspace.py` |
| POST | `/api/admin/locations` | Admin | `api.py` |
| DELETE | `/api/admin/locations/{location_id}` | Admin | `api.py` |
| PUT | `/api/admin/locations/{location_id}` | Admin | `api.py` |
| POST | `/api/admin/locations/{location_id}/deactivate` | Admin | `api.py` |
| POST | `/api/admin/locations/{location_id}/verify` | Admin | `api.py` |
| POST | `/api/admin/managed-notices` | Admin | `managed_notices.py` |
| PUT | `/api/admin/managed-notices/{key}` | Admin | `managed_notices.py` |
| POST | `/api/admin/managed-notices/{key}/duplicate` | Admin | `managed_notices.py` |
| POST | `/api/admin/managed-notices/{key}/publish` | Admin | `managed_notices.py` |
| POST | `/api/admin/notice-source-checks` | Admin | `evidence.py` |
| GET | `/api/admin/notices` | Admin | `evidence.py` |
| POST | `/api/admin/notices` | Admin | `evidence.py` |
| DELETE | `/api/admin/notices/{key}` | Admin | `evidence.py` |
| PUT | `/api/admin/notices/{key}` | Admin | `evidence.py` |
| POST | `/api/admin/notices/{key}/{action}` | Admin | `evidence.py` |
| GET | `/api/admin/offices` | Admin | `admin_workspace.py` |
| GET | `/api/admin/overview` | Admin | `admin_workspace.py` |
| POST | `/api/admin/registry/mappings` | Admin | `registry.py` |
| PUT | `/api/admin/registry/mappings/{key}` | Admin | `registry.py` |
| POST | `/api/admin/registry/offices` | Admin | `registry.py` |
| PUT | `/api/admin/registry/offices/{key}` | Admin | `registry.py` |
| GET | `/api/admin/registry/{entity}` | Admin | `registry.py` |
| DELETE | `/api/admin/registry/{entity}/{key}` | Admin | `registry.py` |
| POST | `/api/admin/registry/{entity}/{key}/{action}` | Admin | `registry.py` |
| GET | `/api/admin/reports` | Admin | `evidence.py` |
| GET | `/api/admin/reports/{key}/context` | Admin | `admin_workspace.py` |
| POST | `/api/admin/reports/{key}/moderate` | Admin | `evidence.py` |
| GET | `/api/admin/schedules` | Admin | `evidence.py` |
| POST | `/api/admin/schedules` | Admin | `evidence.py` |
| DELETE | `/api/admin/schedules/{key}` | Admin | `evidence.py` |
| PUT | `/api/admin/schedules/{key}` | Admin | `evidence.py` |
| POST | `/api/admin/schedules/{key}/{action}` | Admin | `evidence.py` |
| PUT | `/api/admin/users/{key}/admin-role` | Admin | `admin_workspace.py` |
| GET | `/api/area-insights` | Public / route-specific checks | `area_insights.py` |
| GET | `/api/area-overview` | Public / route-specific checks | `dashboard.py` |
| GET | `/api/areas/suggest` | Public / route-specific checks | `area_suggest.py` |
| POST | `/api/auth/login` | Public / route-specific checks | `auth.py` |
| POST | `/api/auth/logout` | Public / route-specific checks | `auth.py` |
| GET | `/api/auth/me` | Signed in | `auth.py` |
| POST | `/api/auth/password-reset/confirm` | Public / route-specific checks | `auth.py` |
| POST | `/api/auth/password-reset/request` | Public / route-specific checks | `auth.py` |
| POST | `/api/auth/refresh` | Public / route-specific checks | `auth.py` |
| POST | `/api/auth/register` | Public / route-specific checks | `auth.py` |
| GET | `/api/dashboard` | Signed in | `dashboard.py` |
| GET | `/api/demo/areas` | Public / route-specific checks | `main.py` |
| GET | `/api/directory` | Public / route-specific checks | `directory.py` |
| GET | `/api/directory/summary` | Public / route-specific checks | `directory.py` |
| GET | `/api/directory/{place_id}` | Public / route-specific checks | `directory.py` |
| GET | `/api/events` | Public / route-specific checks | `api.py` |
| GET | `/api/health/live` | Public / route-specific checks | `main.py` |
| GET | `/api/health/ready` | Public / route-specific checks | `main.py` |
| GET | `/api/history` | Signed in | `planning.py` |
| GET | `/api/home-summary` | Public / route-specific checks | `evidence.py` |
| GET | `/api/locations` | Public / route-specific checks | `api.py` |
| GET | `/api/locations/{location_id}` | Public / route-specific checks | `api.py` |
| GET | `/api/locations/{location_id}/ancestors` | Public / route-specific checks | `api.py` |
| GET | `/api/locations/{location_id}/children` | Public / route-specific checks | `api.py` |
| GET | `/api/me/episodes` | Signed in | `evidence.py` |
| GET | `/api/me/reports` | Signed in | `evidence.py` |
| GET | `/api/me/selected-area` | Signed in | `api.py` |
| PUT | `/api/me/selected-area` | Signed in | `api.py` |
| GET | `/api/notices` | Public / route-specific checks | `evidence.py` |
| GET | `/api/notices/{key}` | Public / route-specific checks | `evidence.py` |
| POST | `/api/notices/{key}/feedback` | Signed in | `evidence.py` |
| GET | `/api/notifications` | Signed in | `notifications.py` |
| POST | `/api/notifications/read-all` | Signed in | `notifications.py` |
| GET | `/api/notifications/settings/{area_id}` | Signed in | `notifications.py` |
| PUT | `/api/notifications/settings/{area_id}` | Signed in | `notifications.py` |
| GET | `/api/notifications/unread` | Signed in | `notifications.py` |
| GET | `/api/notifications/{key}/notice` | Signed in | `notifications.py` |
| POST | `/api/notifications/{key}/read` | Signed in | `notifications.py` |
| GET | `/api/reports` | Public / route-specific checks | `evidence.py` |
| POST | `/api/reports` | Signed in | `evidence.py` |
| POST | `/api/reports/guest` | Public / route-specific checks | `evidence.py` |
| GET | `/api/reports/pulse` | Public / route-specific checks | `evidence.py` |
| GET | `/api/reports/summary` | Public / route-specific checks | `evidence.py` |
| GET | `/api/saved-areas` | Signed in | `api.py` |
| DELETE | `/api/saved-areas/{location_id}` | Signed in | `api.py` |
| POST | `/api/saved-areas/{location_id}` | Signed in | `api.py` |
| PUT | `/api/saved-areas/{location_id}` | Signed in | `api.py` |
| GET | `/api/schedules` | Public / route-specific checks | `evidence.py` |
| GET | `/api/schedules/{key}` | Public / route-specific checks | `evidence.py` |

## Changes and verification

| Task | Changed files | Verification and remaining work |
|---|---|---|
| T1 | `area_suggest.py`, `AreaDrawer.tsx`, `DrawerAreaPicker.tsx`, `test_area_suggest.py`, `area-autocomplete.spec.ts` | Verified PostgreSQL ward aliases, numeric isolation, selection context, and a qualified Sylhet search when another city is selected. |
| T2 | `security.py`, `admin_workspace.py`, `test_admin_access_matrix.py` | Anonymous and normal requests were rejected on the admin API. Role grant is idempotent and its audit contains no account credentials. Existing ownership tests ran with the access matrix. |
| T3 | `notification_service.py`, `evidence.py`, `evidence_contracts.py`, `evidence-types.ts`, `NoticeCard.tsx`, `test_civic_pages.py` | History uses only public schedule transitions and omits the actor from public responses. Existing notice, cancellation and notification coverage ran. Historical windows before this change are not reconstructed as a full timeline. Separate planner assertions for each transition remain. |
| T4 | No changes | Guest corrections and the moderation queue remain unimplemented. |
| T5 | No changes | Public ward slug page, metadata and private-session checks remain unimplemented. |
| T6 | No changes | Structured errors, alert cooldown and admin health view remain unimplemented. |
| T7 | No changes | Selected-ward cache, offline reporting and slow 3G checks remain unverified. |
| T8 | No changes | Aggregate analytics and privacy tests remain unimplemented. |
| T9 | This audit and recovery notes | The existing isolated PostgreSQL archive/restore and migration test passed. It verified the sample user, ward and saved-area record. It did not compare production counts or restore a production snapshot with notice versions, tasks and audit rows. |
| T10 | `RELEASING.md` | Release and rollback checklist drafted. Rollout flags, automated staging rollback, production deployment and 30-minute observation remain outstanding. |
