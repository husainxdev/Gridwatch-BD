# GridWatch BD — Rose Silk Final Design System & Site-Wide Codex Prompt

Use this prompt directly in Codex inside `GridWatch-BD/frontend` to replace the entire legacy UI across all routes with the finalized **Rose Silk** design system (Burgundy-Wine + Crisp Silver-Pearl + Sandblasted Grainy Glass).

---

## Ready-to-Paste Codex Prompt

```text
Perform a full, site-wide UI/UX redesign of the entire `GridWatch-BD/frontend` Next.js application so that EVERY page, route, modal, form, table, and navigation state replaces the old theme completely and strictly follows the finalized **Rose Silk** design system below.

### 1. Rose Silk Design System & Global CSS Replacement (Single Source of Truth)
- Inspect `app/layout.tsx` and existing CSS files (`src/design-tokens.css`, `src/styles.css`, `src/civic.css`, `src/night.css`, `src/production-theme.css`, `src/dashboard-refinement.css`, `src/glass-3d.css`, `src/antigravity.css`).
- Replace the old Lantern beige/maroon, glass-3d, and conflicting styles globally with ONE clean **Rose Silk** token system:
  - **Light Mode:**
    - Backdrop: Crisp Silver-Pearl gradient (`#F3F4F6` -> `#E7E8EE` -> `#DCDCE4`) with subtle diagonal velvety Burgundy-Wine silk ribbon waves (`rgba(158, 42, 75, 0.34)`, `rgba(74, 18, 40, 0.24)`, `filter: blur(38px)`) and a fine monochrome sandblasted grain overlay (`feTurbulence baseFrequency="0.94" numOctaves="4"`, `mix-blend-mode: overlay`) on the backdrop ONLY so foreground cards stay crisp and never muddy/hazy.
    - Cards: High-clarity white glass (`rgba(255, 255, 255, 0.80)`, `backdrop-filter: blur(18px) saturate(145%)`, `border: 1px solid rgba(142, 36, 68, 0.16)`, `border-radius: 22px`, crisp top specular highlight).
    - Ink: `#110B14` primary, `#2B2130` secondary, `#584B5E` muted.
    - Brand & Active Pills: Deep Wine gradient (`linear-gradient(135deg, #2B0F1D 0%, #6E1C38 100%)`) with `#FFFFFF` text.
  - **Night Mode (`[data-theme="dark"]`):**
    - Backdrop: Deep Plum-Obsidian (`#120911` -> `#1B0D18` -> `#0B060B`) with velvety Burgundy-Wine silk waves + battery-safe `NightConstellation` amber-gold canvas (`visibilitychange`, `prefers-reduced-motion`, mobile 30fps throttle).
    - Cards: Crisp dark plum glass (`rgba(22, 13, 21, 0.72)`, `border: 1px solid rgba(255, 228, 236, 0.14)`).
    - Ink: `#FAF7F9` primary, `#E8DCE3` secondary, `#B69FA9` muted.
  - **Semantic Status Colors (kept unambiguous):**
    - Power On: Emerald `#047857` (dark `#34D399`)
    - Power Outage: Crimson `#BE123C` (dark `#F87171`)
    - Unconfirmed/Unknown: Slate `#475569` (dark `#94A3B8`)
    - Weather/Storm Warning: Amber `#9A3412` / `#F59E0B` (dark `#FBBF24`)
  - **Typography:** `Hind Siliguri` with strict `letter-spacing: 0` for all Bengali text; `Inter` with `font-variant-numeric: tabular-nums` for numbers and timestamps.

### 2. Shared Shell (`app/layout.tsx`, `src/App.tsx`, `src/navigation.tsx`)
- Sticky frosted topbar (`rgba(255,255,255,0.78)` light / `rgba(18,10,17,0.76)` dark):
  - Left: Deep Wine GridWatch BD icon + title + `সিলেট` pill + concise top nav links (collapsing cleanly into a mobile menu).
  - Right: `● লাইভ · ...` live pill, `রিফ্রেশ` button (triggers real data refetch), `EN/বাং` toggle, and Light/Night toggle.
- Clean footer across all routes showing `জরুরি ৯৯৯` and `অভিযোগ নম্বর: ১৬২০০ (বিপিডিবি)`.

### 3. Home / Overview Page (`src/Overview.tsx` — `/`)
Bind all existing real API data and hooks (`useSylhetWeather`, `selected-area.tsx`, polling, report API):
- Page header + keyboard-accessible Area Search (`/` shortcut, `↑/↓/Enter/Esc`) + Area Selector Pills (pinned areas sorted first with `📌`, persisted in `localStorage` so pinned area opens first on reload).
- Hero Verdict Card: Status top accent border, pulsing status icon, consensus summary, contextual weather pill, SVG Reliability/Consensus Arc Meter (from real vote ratio—never fake voltage/Hz), 3-cell metadata strip (`এলাকা / ওয়ার্ড`, `সংযোগ এলাকা / ফিডার`, `গত ২৪ ঘণ্টায় বিদ্যুৎ`), and tactile capsule action bar (`বিদ্যুৎ আছে`, `বিদ্যুৎ নেই` with existing 10-min cooldown, `📌 পিন করুন`, `🔔 অ্যালার্ট` modal with `এলে জানান` & `গেলে জানান` toggles + demo push-server note, and `শেয়ার`).
- Bottom 2-column grid:
  - Left (`এরপর কী? ও ২৪ ঘণ্টার ডায়াগ্রাম`): Official BPDB notice badge (e.g. `বিপিডিবি বিজ্ঞপ্তি #৪৮২`), countdown + progress bar, interactive SVG 24h Power & Storm Risk wave diagram, and BMD warning link (`https://www.bmd.gov.bd/web/en/warning`).
  - Right (`পাশের এলাকা`): `তালিকা | মানচিত্র` segmented toggle. List view with semantic status pills; Map view using Leaflet loaded via `next/dynamic(..., { ssr: false })` with ArcGIS `World_Light_Gray_Base` / `World_Dark_Gray_Base` tiles switching automatically with Light/Night theme.

### 4. Apply Rose Silk Uniformly to ALL Other Routes & Pages
Restyle every remaining page and component with the exact same Rose Silk cards, capsule buttons, semantic pills, tables, and forms—leaving ZERO legacy Lantern or glass-3d UI anywhere:
- `src/AreaDirectory.tsx` (`/areas`), `src/AreaTools.tsx` (`/tools`)
- `src/Dashboard.tsx` (`/dashboard`), `src/Planning.tsx` (`/activities`)
- `src/pages.tsx` (`/notices`, `/history`, `/weather`, `/national-electricity`, `/login`, `/register`, `/forgot`, `/reset`)
- `src/Notifications.tsx` (`/notifications`), `src/Registry.tsx`, `src/AdminNotices.tsx` (`/admin`), `src/management.tsx`
- `src/SitePages.tsx` (`/help`, `/privacy`, `/sources`, `/progress`, `/release-info`), `app/error.tsx`, `app/not-found.tsx`, `src/evidence-ui.tsx`, and `src/components/`

### 5. Non-Negotiable Engineering Constraints
- Preserve 100% of existing backend API calls (`src/api.ts`, `src/client.ts`), auth/session (`src/session.tsx`), bilingual translations (`src/language.tsx`, `src/locales/`), and polling (`src/polling.ts`). Never replace real data with hardcoded mock arrays.
- Verify mobile responsiveness (375px–1440px, zero horizontal overflow).
- Run `npm run lint` and `npm run build` (`npm.cmd` on Windows) and fix every error until both pass with exit code 0.
```
