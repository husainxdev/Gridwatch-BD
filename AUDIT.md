# GridWatch BD — P1 System Audit (`AUDIT.md`)

**Branch:** `audit/reliability-overhaul`  
**Audit Scope:** Full read-only inspection of backend APIs, data-trust logic, abuse/security controls, service worker/offline cache, and live Chrome Playwright + Axe-Core crawl across all 14 routes (`/`, `/notices`, `/activities`, `/dashboard`, `/areas`, `/history`, `/sources`, `/help`, `/tools`, `/privacy`, `/login`, `/register`, `/forgot`, `/admin`) at `1280×900` and `360×800`.  
**No code was changed during P1.**

---

## Critical

### C1. Notice & API Loading Error (HTTP 500 Proxy Failure + Unclear Server-Down Handling)
- **Observed:** On `/`, `/areas`, and `/sources`, requests to `/api/notices`, `/api/home-summary`, `/api/locations`, `/api/directory/summary`, and `/api/directory` return **HTTP 500**.
- **Root Cause:**
  1. `frontend/next.config.ts` rewrites `/api/:path*` to `GRIDWATCH_API_TARGET` (default `http://127.0.0.1:8000`).
  2. No FastAPI/uvicorn backend is listening on port `8000`. Docker Desktop is stopped, and the local Windows `postgresql-x64-18` service on port `5432` does not have the `gridwatch` role/password expected by `backend/.env` (`FATAL: password authentication failed for user "gridwatch"`).
  3. **Code-level UX gap:** `frontend/src/client.ts` converts HTTP `500`/`502`/`503` into a generic error, and `NoticeSourcePanel` shows the same `"তথ্য আনতে সমস্যা"` message whether the utility website failed or the GridWatch server itself is temporarily unreachable. Users on weak internet also need a clear timeout (`AbortController`) instead of hanging indefinitely on slow connections.
- **Files:** `frontend/src/client.ts`, `frontend/src/components/NoticeEvidence.tsx`, `frontend/src/Overview.tsx`, `frontend/next.config.ts`.

---

## High

### H1. Hero Bulb & Pulse Card Ignore `low_confidence` Threshold (Data Trust Violation)
- **Observed:** `backend/app/evidence.py` correctly computes `low_confidence = total < config.community_min_reporters` (default `3`), and `LiveAreaStatus.tsx` respects it. However, `frontend/src/Overview.tsx` (lines 148–157) sets `heroVisualState = "on"` or `"off"` whenever `heroTotalReports > 0` — even with **1 single report**! `HeroPulseCard.tsx` (lines 50–58) has the same bug.
- **Risk:** A single report (or attacker) lights up the hero lightbulb as `"on"` / `"off"` before the minimum 3-reporter threshold is met.
- **Files:** `frontend/src/Overview.tsx`, `frontend/src/components/HeroPulseCard.tsx`.

### H2. Missing Visible "Last Updated" Timestamp & Contradictory Copy in Area Status
- **Observed:** `AreaAtAGlance.tsx` displays `notice_source_status.last_successful_check_at` for official notices, but does not prominently show `snapshot.retrieved_at` (last-updated time) for the area snapshot. `LiveAreaStatus.tsx` prints `"বিদ্যুতের অবস্থা: নিশ্চিত নয়"` directly beneath `"বিদ্যুৎ আছে বলে রিপোর্ট এসেছে"` without clarifying the distinction between community observations and official utility status.
- **Files:** `frontend/src/components/AreaAtAGlance.tsx`, `frontend/src/components/LiveAreaStatus.tsx`.

### H3. Weak IP Rate Limiting on Guest & Authenticated Report Submission
- **Observed:**
  1. `POST /api/reports/guest` (`backend/app/evidence.py:949`) uses `limit_auth` (`60` requests / `60s` per IP). Because guest `device_id` is client-generated (`localStorage`), an attacker on one IP can rotate `device_id` UUIDs and submit 60 fake reports/minute, spoofing `community_min_reporters = 3` across 20 wards in 1 minute.
  2. `POST /api/reports` (`backend/app/evidence.py:932`) has DB-level cooldown/hourly limits per user, but lacks an IP burst limiter (`Depends(...)`) before hitting PostgreSQL row locks.
- **Files:** `backend/app/limiting.py`, `backend/app/evidence.py`, `backend/app/config.py`.

### H4. Service Worker Offline Copies Not Marked as Old / Stale
- **Observed:** `frontend/public/gridwatch-sw.js` (`publicData()`) returns cached `/api/*` JSON with HTTP `200` and no cache-indicator header when offline. `frontend/src/polling.ts` treats any `200` response as fresh live data (`retrievedAt = now`, `stale = false`), so offline cached notices/reports are not clearly marked as old with their cached timestamp.
- **Files:** `frontend/public/gridwatch-sw.js`, `frontend/src/client.ts`, `frontend/src/polling.ts`, `frontend/src/components/DisplayPreferences.tsx`.

---

## Medium

### M1. Desktop "আরও" Navigation Button Below 48px Touch Target
- **Observed:** Across all 14 routes at `1280px`, `.civic-main-nav .civic-more > .btn` (`আরও`) measured `44px` tall (`< 48px`).
- **Files:** `frontend/src/glass-3d.css`.

### M2. Mobile 360px Header Hides Language Toggle & Area Picker Button
- **Observed:** At `360px`, only `GridWatch BD` and the menu button (`☰`) appeared in the header because legacy rules hid `.account-actions` or its children on narrow viewports. Showing compact `48×48` `EN` and `📍` (area picker) buttons in the mobile header improves 2-tap reporting and language switching on cheap phones.
- **Files:** `frontend/src/glass-3d.css`.

### M3. Legacy Green (`#1B4D3E`) Leaks Inside Dialogs & Mobile Drawer
- **Observed:** 3 hidden controls (`বাংলা`, `১২৩` inside Reading Preferences dialog, and `অ্যাকাউন্ট খুলুন` in the mobile drawer) still computed `background-color: rgb(27, 77, 62)` (`#1b4d3e`), violating the rule that green is reserved strictly for `"বিদ্যুৎ আছে"`.
- **Files:** `frontend/src/glass-3d.css`.

### M4. Existing Playwright Specs Reference Intentionally Removed Homepage Elements
- **Observed:** `frontend/e2e/design-motion.spec.ts` asserts `.home-section-nav` (4 quick-link buttons, removed per user request) and `frontend/e2e/step1-civic-design.spec.ts` asserts the map's extra `"এলাকা বাছুন"` button (removed per user request). Per Rule 5, we will NOT delete or weaken existing tests; we will record this clearly in `REPORT.md`.

---

## Low

### L1. Unused ~250KB Hero Image Preloaded on Every Homepage Load
- **Observed:** `frontend/app/layout.tsx` lines 50–58 preload `/gridwatch-neighborhood.webp` even though the flat warm-paper editorial design hides `.civic-hero-photo`. Removing this preload cuts homepage transfer weight from ~546KB down to ~300KB for slow mobile networks.
- **Files:** `frontend/app/layout.tsx`.

### L2. `offline.html` Uses Legacy Colors & Styling
- **Observed:** `frontend/public/offline.html` still uses `#fafaf5` background and `#1b4d3e` green text/links instead of `#FBF6EC`, `#1F1A17`, `#7A1F2B`, and unified `4px` / `2px`-ink / `48px` button styling.
- **Files:** `frontend/public/offline.html`.

### L3. Generic `<title>` on Auth/Account Routes
- **Observed:** `/login`, `/register`, `/forgot`, `/dashboard`, `/activities`, `/history`, `/admin` share the generic homepage `<title>`. Low priority; documented for future polish.

---

## Verified Strengths (Already Solid in Codebase)
- **Backend Ruff lint:** 0 errors (`backend\.venv\Scripts\ruff.exe check backend`).
- **Admin RBAC:** Every `/api/admin/*` route across `admin_workspace.py`, `api.py`, `evidence.py`, `managed_notices.py`, and `registry.py` enforces `Depends(admin_user)` (which validates JWT + active session + `user.role == "admin"`).
- **CSRF & Cookies:** `SameSite=Strict`, `HttpOnly` refresh cookie, `Origin` check + constant-time CSRF token comparison (`require_cookie_origin`).
- **Minimum Location Data:** No GPS coordinates, street addresses, or meter numbers are collected or stored; only verified administrative `location_id` UUIDs and SHA-256 `device_hash`.
- **Accessibility Baseline:** 0 WCAG 2.0/2.1/2.2 AA Axe violations and 0px horizontal scroll across all 14 routes at both `1280px` and `360px`.
