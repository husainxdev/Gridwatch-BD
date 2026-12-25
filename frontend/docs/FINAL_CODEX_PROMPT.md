# GridWatch BD — Complete Full-Site Design Replacement Prompt (Final 10/10 Edition)

Copy and paste the entire prompt below into Codex inside `C:\Users\USER\Desktop\GridWatch-BD\GridWatch-BD\frontend`.

---

## PROMPT FOR CODEX

Replace **100% of the previous visual design** across the entire `GridWatch BD` Next.js frontend (`C:\Users\USER\Desktop\GridWatch-BD\GridWatch-BD\frontend`) with the finalized **Monochrome Stippled Sandblasted Frosted Glass + Dynamic Mint/Blush Status Hero + Clean Hamburger Navigation** design system.

**CRITICAL:** Remove and disable all older conflicting themes (`Rose Silk`, burgundy/maroon accents, rainbow/green-to-orange progress bars, inline topbar nav links, emojis, `glass-3d.css`, `antigravity.css`, `dashboard-refinement.css`, and legacy `civic.css` visual overrides). Do **not** break any backend API calls, data hooks, routes, authentication, or business logic.

### 1. Remove / Disable Legacy Styles Cleanly
- Inspect `app/layout.tsx` and keep ONLY this clean CSS import order:
  1. `@fontsource/anek-bangla/bengali-800.css` (and existing Bengali font imports)
  2. `../src/design-tokens.css`
  3. `../src/styles.css` (structural layout/utilities only — strip legacy visual themes/colors)
  4. `../src/final-theme.css` *(new single source of truth — create this file and remove/replace `production-theme.css` and `night.css` visual overrides if conflicting)*
- Ensure **zero** old burgundy/maroon (`#6E1C38`, `#8E2444`), pink Rose Silk header pills, `glass-3d.css`, `antigravity.css`, or `dashboard-refinement.css` rules are imported anywhere in `app/` or `src/`.
- Remove any `Rose Silk` text/theme badge from the header or anywhere in the UI.
- Set `letter-spacing: 0` on all Bengali text. Ensure body/subtext is `>= 14px` with high-contrast dark ink (`#0F172A` / `#262A30` in Light Mode; `#F1F5F9` / `#CBD5E1` in Dark Mode).
- Remove **all emojis** (`💡`, `🔔`, `📌`, `⚡`, etc.) from buttons, headers, badges, and menus — replace every single one with crisp, consistent **inline SVG icons** (`stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`).

### 2. Global Backdrop — Monochrome Stippled Sandblasted Grain Gradient
Apply this fixed full-viewport backdrop behind every page in `app/layout.tsx` (`aria-hidden="true"`):
- **Light Mode (Default):**
  ```css
  background: linear-gradient(180deg, #FFFFFF 0%, #F1F2F4 36%, #BFC2C7 70%, #4A4D52 100%);
  ```
- **Dark Mode (`html[data-theme="dark"]`):**
  ```css
  background: linear-gradient(180deg, #1E2024 0%, #14161A 45%, #090A0C 100%);
  ```
- **Sandblasted Grain Overlay (`.mist-shimmer`):**
  ```css
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='sg'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.96' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23sg)' opacity='0.58'/%3E%3C/svg%3E");
  background-size: 150px 150px;
  mix-blend-mode: multiply;
  opacity: 0.36;
  ```
  In Dark Mode: `mix-blend-mode: screen; opacity: 0.22;`.
- Keep any existing Night Mode amber constellation canvas (`NightConstellation.tsx`) subtle and battery-safe (pause on `visibilitychange` and respect `prefers-reduced-motion`).

### 3. Clean Minimal Topbar + 3-Line Hamburger Menu (`≡`) Across ALL Pages
- Height/surface: sticky frosted glass topbar:
  - Light: `background: rgba(255, 255, 255, 0.82); backdrop-filter: blur(20px); border-bottom: 1px solid rgba(15, 23, 42, 0.08);`
  - Dark: `background: rgba(18, 20, 24, 0.82); border-bottom: 1px solid rgba(255, 255, 255, 0.10);`
- **Left side ONLY:**
  - Dark square rounded brand icon (`#18181B` background, `#FDE68A` lightning bolt SVG)
  - **`GridWatch BD`** with `white-space: nowrap` (never wrap onto 2 lines!)
  - Compact **`সিলেট`** pill chip
- **Center:** Completely EMPTY (remove all inline nav links and pill containers from the header).
- **Right side ONLY:**
  - Language toggle (`EN` / `বাং`)
  - Theme toggle (Moon / Sun inline SVG)
  - **3-line Hamburger Menu button (`≡`)** opening a frosted dropdown menu containing all 6 primary routes with inline SVG icons and active state highlight:
    1. পরিস্থিতি (`/`)
    2. এলাকা (`/areas`)
    3. বিজ্ঞপ্তি (`/notices`)
    4. আবহাওয়া (`/weather`)
    5. লগইন (`/login`)
    6. অ্যাডমিন (`/admin`)
    - Plus subtle divider and footer emergency line (`জরুরি ৯৯৯ · অভিযোগ ১৬২০০`).

### 4. Primary Overview Hero Card (`src/Overview.tsx`) — Dynamic Full-Surface Status Wash
- **Top Row INSIDE the Hero Card (moved out of topbar):**
  - Left: **`● লাইভ · <timestamp>`** (`#047857` in Light, `#34D399` in Dark). This is the **ONLY** place the timestamp appears in the Hero (do NOT repeat the timestamp on the consensus line!).
  - Right: **`↻ রিফ্রেশ`** button with inline SVG icon.
- **Dynamic Full-Surface Wash (`data-status="on" | "off" | "unknown"`):**
  - **Power On (`on`):**
    - Light: `linear-gradient(135deg, rgba(226, 245, 238, 0.96) 0%, rgba(238, 248, 244, 0.94) 55%, rgba(232, 246, 241, 0.92) 100%)` | border `1px solid rgba(16, 185, 129, 0.30)`
    - Dark: `linear-gradient(135deg, rgba(6, 78, 59, 0.56) 0%, rgba(16, 28, 26, 0.80) 55%, rgba(18, 22, 28, 0.78) 100%)`
    - Icon box: glowing emerald (`#059669`) lightning bolt SVG + badge **`✓ স্বাভাবিক`**.
  - **Power Out (`off`):**
    - Light: `linear-gradient(135deg, rgba(253, 224, 230, 0.97) 0%, rgba(253, 234, 238, 0.95) 55%, rgba(252, 228, 234, 0.94) 100%)` | border `1px solid rgba(225, 29, 72, 0.28)`
    - Dark: `linear-gradient(135deg, rgba(136, 19, 55, 0.56) 0%, rgba(36, 16, 24, 0.82) 55%, rgba(24, 14, 20, 0.80) 100%)`
    - Icon box: glowing red (`#DC2626`) crossed-bolt (`zap-off`) SVG + badge **`! বিভ্রাট`**.
  - **Unconfirmed (`unknown`):**
    - Light: soft cool slate gradient `rgba(235, 239, 245, 0.96)` | border `1px solid rgba(100, 116, 139, 0.30)`
    - Icon box: slate help-circle SVG.
- **Consensus Line (NO duplicate Arc Gauge, NO duplicate timestamp):**
  - Show badge + single clean line next to it: `১৫ জনের মধ্যে ১৩ জন একমত · নির্ভরযোগ্যতা উচ্চ` (or dynamic counts).
- **2 Metadata Cards ONLY inside Hero** (move any 24h uptime card out to statistics/history views):
  1. `এলাকা / ওয়ার্ড`
  2. `সংযোগ এলাকা / ফিডার`
- **Separated Action Rows inside Hero:**
  - Row 1 (compact utility row): prompt text on left (`আপনার বাসায় এখন কী অবস্থা? এক ট্যাপে জানান:`), 3 small SVG buttons on right: `পিন করুন`, `অ্যালার্ট`, `শেয়ার`.
  - Row 2 (dedicated prominent row, 3 equal-width large buttons):
    1. `বিদ্যুৎ আছে`
    2. `বিদ্যুৎ নেই`
    3. **Contextual 3rd button:** Show **`বারবার যাচ্ছে-আসছে`** (pulse SVG) when status is `on` (do NOT falsely increment `offVotes` on fluctuation), and **`এখনো আসেনি`** (clock SVG) when status is `off` or `unknown`.

### 5. Search Bar, Area Pills & Bottom 2-Column Grid
- **Search Input:** Visible inline SVG magnifier icon inside the left side of the input (`position: relative; z-index: 4;`), never hidden by `backdrop-filter`.
- **Active Area Pill:** Solid dark `#18181B` with white text in Light Mode (`#F8FAFC` with `#09090B` text in Dark Mode).
- **Glass Panels (`.panel`):**
  - Light: `rgba(255, 255, 255, 0.82)` | border `1px solid rgba(15, 23, 42, 0.10)` | `backdrop-filter: blur(22px)`
  - Dark: `rgba(24, 26, 32, 0.80)` | border `1px solid rgba(255, 255, 255, 0.12)`
- **Left Bottom Card (Next Schedule & 24h Power + Storm Risk Chart):**
  - **Solid single-color progress bar:** `#18181B` in Light Mode, `#E2E8F0` in Dark Mode (NO green-to-orange gradient!).
  - Leave clear vertical breathing room (`>= 6px`) between the `"এখন"` / `"NOW"` pill and the 24h bar row below it.
- **Right Bottom Card (`পাশের এলাকা` + `তালিকা | মানচিত্র` toggle):**
  - Always label vote fractions clearly: e.g. **`১৩/১৫ একমত`** (`white-space: nowrap`), NEVER bare `১৩/১৫`.
  - Use compact row padding (`padding: 8px 10px;`) so both bottom cards align evenly at the bottom edge on desktop.

### 6. Apply Consistently Across EVERY Route
Apply the same monochrome stippled backdrop, frosted glass `.panel` cards, dark `#18181B` primary buttons/pills, solid monochrome progress bars, inline SVG icons, clean topbar + 3-line `≡` menu, and Light/Dark mode parity to **all** routes:
`/`, `/areas`, `/dashboard`, `/notices`, `/weather`, `/activities`, `/history`, `/national-electricity`, `/notifications`, `/progress`, `/tools`, `/sources`, `/help`, `/privacy`, `/release-info`, `/login`, `/register`, `/forgot`, `/reset`, `/admin`.

### 7. Verification Requirements
1. Run `npm run lint` (or `npm.cmd run lint` on Windows PowerShell) and fix any TypeScript/ESLint errors.
2. Confirm no legacy CSS files (`glass-3d.css`, `antigravity.css`, `dashboard-refinement.css`, Rose Silk pills) remain active.
3. Verify both Light Mode and Dark Mode across desktop (`1440px`) and mobile (`390px`), confirming:
   - Single-line `GridWatch BD` logo
   - Clean topbar with `≡` hamburger menu listing all 6 routes
   - Search magnifier icon clearly visible
   - Mint (`on`) / Blush-pink (`off`) Hero wash with single timestamp in live bar
   - Contextual 3rd report button (`বারবার যাচ্ছে-আসছে` vs `এখনো আসেনি`)
   - Labeled `১৩/১৫ একমত` votes in `পাশের এলাকা`
   - Solid `#18181B` progress bar and zero emojis anywhere
