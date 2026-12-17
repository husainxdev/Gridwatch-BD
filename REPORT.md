# GridWatch BD — চূড়ান্ত কাজের রিপোর্ট (`REPORT.md`)

**গিট ব্রাঞ্চ:** `audit/reliability-overhaul` (`main` ব্রাঞ্চে কোনো পরিবর্তন বা পুশ করা হয়নি)  
**বিস্তারিত অডিট ও টাস্ক তালিকা:** [AUDIT.md](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/AUDIT.md) · [TASKS.md](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/TASKS.md)

---

## ১. কী কী কাজ সম্পন্ন হয়েছে (প্রমাণসহ)

### P1 — সম্পূর্ণ অডিট (কোড না বদলে)
- সব ১৪টি পেজ (`/`, `/notices`, `/activities`, `/dashboard`, `/areas`, `/history`, `/sources`, `/help`, `/tools`, `/privacy`, `/login`, `/register`, `/forgot`, `/admin`) `1280px` এবং `360px`-এ Chrome Playwright ও Axe-Core দিয়ে পরীক্ষা করা হয়েছে।
- ব্যাকএন্ডের সব রাউট, ডেটা-ট্রাস্ট নিয়ম, অ্যাডমিন পারমিশন (`admin_user`), রেট লিমিট, এবং সার্ভিস ওয়ার্কার (`gridwatch-sw.js`) যাচাই করে [AUDIT.md](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/AUDIT.md) এবং [TASKS.md](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/TASKS.md) লেখা হয়েছে (কমিট `4197281`)।

### P2 — বাগ সমাধান (প্রথমে নোটিশ লোডিং এরর)
- **নোটিশ লোডিং এররের আসল কারণ:** লোকাল মেশিনে শুধু Next.js ফ্রন্টএন্ড (`127.0.0.1:5173`) চলছে, কিন্তু পোর্ট `8000`-এ FastAPI ব্যাকএন্ড চালু নেই (এবং Docker Desktop বন্ধ থাকায় `backend/.env`-এর `gridwatch` ইউজার দিয়ে লোকাল PostgreSQL 18-এ লগইন করা যাচ্ছে না)। তাই `/api/*` প্রক্সি `HTTP 500` রিটার্ন করে।
- **সমাধান (কমিট `8469de2`):**
  - [client.ts](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/client.ts)-এ **১২ সেকেন্ডের টাইমআউট** যোগ করা হয়েছে, যাতে দুর্বল ইন্টারনেটে পেজ আটকে না থাকে।
  - [bangla.ts](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/bangla.ts) ও [NoticeEvidence.tsx](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/components/NoticeEvidence.tsx)-এ সার্ভার বন্ধ/সংযোগ সমস্যার (`500`/`502`/`503`/`504`/`408`) জন্য স্পষ্ট বাংলা ও ইংরেজি বার্তা এবং রিট্রাই বোতাম যুক্ত করা হয়েছে।
- **প্রমাণ:** P7 পরীক্ষায় `503` রেসপন্সে `"সেবাটি এখন সাময়িকভাবে বন্ধ আছে"` দেখিয়েছে এবং `"আবার চেষ্টা করুন"` চাপলে নতুন অনুরোধ (`noticeHits: 2`) গেছে।

### P3 — তথ্যের বিশ্বাসযোগ্যতা (Data Trust)
- **সমাধান (কমিট `fd05b33`):**
  - [Overview.tsx](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/Overview.tsx) এবং [HeroPulseCard.tsx](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/components/HeroPulseCard.tsx)-এ `low_confidence` (ন্যূনতম ৩ জন স্বতন্ত্র রিপোর্টকারী না হওয়া পর্যন্ত) শর্ত কঠোর করা হয়েছে। এখন ১ বা ২ জন রিপোর্ট করলে বা তথ্য না থাকলে কখনোই বাল্ব `"বিদ্যুৎ আছে"` (`on`) বা `"বিদ্যুৎ নেই"` (`off`) দেখাবে না।
  - [AreaAtAGlance.tsx](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/components/AreaAtAGlance.tsx)-এ স্পষ্ট `"সর্বশেষ হালনাগাদ:"` সময় দেখানো হয়েছে।
  - সরকারি নোটিশ ও মানুষের রিপোর্ট আলাদা সেকশনে রাখা হয়েছে এবং পুরোনো রিপোর্টের মেয়াদ শেষ হওয়ার নিয়ম (`window_minutes = 60`, `next_report_expiry_at`) যাচাই করা হয়েছে।
- **প্রমাণ:** P7 পরীক্ষায় ১ জন রিপোর্টকারীতে বাল্ব `quiet` থেকেছে; ৪ জন রিপোর্টকারীতে `on` হয়েছে এবং `"সর্বশেষ হালনাগাদ:"` দেখিয়েছে।

### P4 — অপব্যবহার ও নিরাপত্তা (Abuse & Security)
- **সমাধান (কমিট `66294bd`):**
  - [limiting.py](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/backend/app/limiting.py), [config.py](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/backend/app/config.py) ও [evidence.py](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/backend/app/evidence.py)-এ গেস্ট রিপোর্টের (`POST /api/reports/guest`) জন্য আলাদা কঠোর IP রেট-লিমিট (`limit_guest_report`: প্রতি ১০ মিনিটে সর্বোচ্চ ১০টি) এবং লগইন করা রিপোর্টের (`POST /api/reports`) জন্য `limit_report` যোগ করা হয়েছে।
  - সব `/api/admin/*` রাউটে `admin_user` চেক, CSRF/Origin সুরক্ষা, এবং ন্যূনতম লোকেশন ডেটা (কোনো GPS বা বাড়ির ঠিকানা সংগ্রহ করা হয় না) যাচাই করা হয়েছে।
  - নতুন ইউনিট টেস্ট [test_rate_limits_unit.py](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/backend/tests/test_rate_limits_unit.py) লেখা হয়েছে।
- **প্রমাণ:** `ruff check backend` (0 ত্রুটি) এবং `pytest tests/test_rate_limits_unit.py` (**5/5 পাস**)।

### P5 — ডিজাইন ও ২-ট্যাপ রিপোর্ট (UI/UX)
- **সমাধান (কমিট `09c55b8`, `cb015cf`, `2adefb9`, `5e3276b`):**
  - এলাকা বাছার পর রিপোর্ট বক্সে সরাসরি **১ ট্যাপে** `"বিদ্যুৎ আছে"` (`#17603C` সবুজ) বা `"বিদ্যুৎ নেই"` (`#7A1F2B` মেরুন) রিপোর্ট করা যায়।
  - রঙের নিয়ম নিশ্চিত করা হয়েছে: ব্যাকগ্রাউন্ড `#FBF6EC`, লেখা `#1F1A17`, মেরুন `#7A1F2B`, মিউটেড `#5C5047`, এবং সবুজ `#17603C` **শুধু `"বিদ্যুৎ আছে"`-এর জন্য**।
  - `Hind Siliguri` ফন্ট (`@fontsource/hind-siliguri`, সেল্ফ-হোস্টেড, CSP-নিরাপদ) চালু করা হয়েছে।
  - মোবাইলের (`360px`) হেডারে `48×48px` `EN` ও এলাকা বাছার (`📍`) বোতাম দৃশ্যমান করা হয়েছে এবং ইংরেজি মোডে `1280px` হেডার ওভারল্যাপ ঠিক করা হয়েছে।
- **প্রমাণ:** P7 পরীক্ষায় `"বিদ্যুৎ আছে"` বোতামের রঙ `rgb(23, 96, 60)` (`#17603C`) এবং ডাবল-ট্যাপে মাত্র ১টি POST অনুরোধ গেছে।

### P6 — অ্যাক্সেসিবিলিটি, স্পিড ও অফলাইন কপি
- **সমাধান (কমিট `84db8a9`):**
  - ডেস্কটপ নেভিগেশনের `"আরও"` বোতাম `48px` করা হয়েছে — সব দৃশ্যমান বোতাম `>= 48px`।
  - [layout.tsx](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/app/layout.tsx) থেকে অব্যবহৃত `gridwatch-neighborhood.webp` প্রিলোড সরিয়ে ফেলা হয়েছে।
  - [gridwatch-sw.js](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/public/gridwatch-sw.js), [client.ts](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/client.ts), [polling.ts](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/polling.ts) এবং [DisplayPreferences.tsx](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/src/components/DisplayPreferences.tsx)-এ অফলাইন ক্যাশ থেকে আসা ডেটাকে `X-GridWatch-Offline-Cache: 1` হেডার দিয়ে চিহ্নিত করা হয়েছে যাতে ইউজার স্পষ্টভাবে `"অফলাইন, সর্বশেষ সংরক্ষিত তথ্য দেখানো হচ্ছে"` এবং পুরোনো তথ্যের সতর্কতা দেখেন।
  - [offline.html](file:///c:/Users/USER/Desktop/GridWatch-BD/GridWatch-BD/frontend/public/offline.html) নতুন ডিজাইনে আপডেট করা হয়েছে।
- **প্রমাণ:** `1280px` এবং `360px` উভয় মাপে **0px হরাইজন্টাল স্ক্রল**, **0টি WCAG AA ত্রুটি (Axe)**, এবং **0টি `< 48px` টাচ টার্গেট**।

### P7 — সম্পূর্ণ বিল্ড ও টেস্ট প্রমাণ
- `backend/.venv/Scripts/ruff.exe check backend` — **পাস**
- `pytest tests/test_rate_limits_unit.py` — **5/5 পাস**
- `npm run lint --prefix frontend` — **পাস (0 ত্রুটি)**
- `npm run check:release --prefix frontend` — **29/29 পাস**
- `npm run build --prefix frontend` — **27/27 রাউট সফলভাবে বিল্ড হয়েছে**
- Chrome Playwright E2E স্যুট (`p7-full-e2e.mjs`) — **সব সিনারিও পাস** (সার্ভার ফেল `503` + রিট্রাই, ধীর নেটওয়ার্ক লোডিং স্কেলেটন, খালি ডেটা, ১ বনাম ৪ রিপোর্টকারী ডেটা-ট্রাস্ট, ডাবল-ট্যাপ সুরক্ষা, অফলাইন পুরোনো কপি ব্যানার, বাংলা/ইংরেজি সুইচ, ভুল ইমেইল ভ্যালিডেশন, `1280px` ও `360px` লেআউট ও Axe)।

---

## ২. কী কী সরানো বা স্থানান্তর করা হয়েছে (কারণসহ)
1. **অতিরিক্ত `"এলাকা বাছুন"` বোতাম** (হিরো লিংক, `.first-look` বোতাম, ম্যাপের ভেতরের বোতাম) — একই পেজে বারবার একই বোতাম থাকায় বিভ্রান্তি হচ্ছিল; এখন শুধু হেডার ও রিপোর্ট বক্সে রাখা হয়েছে।
2. **হোমপেজের ৪টি কুইক-লিংক বোতাম (`.home-section-nav`)** — অপ্রয়োজনীয় ভিড় কমাতে সরানো হয়েছে।
3. **ডেমো প্রিভিউ বোতাম (`⏻`), ২৪ ঘণ্টার ফিতা ও রাতের পাড়া (বাস্তব ডেটা না থাকলে)** — বাস্তব ডেটা ছাড়া বিভ্রান্তিকর ডেমো দেখানো বন্ধ করা হয়েছে; আসল রিপোর্ট বা সূচি থাকলেই দেখাবে।
4. **খালি `"—"` স্ট্যাট কার্ড** — ডেটা না থাকলে খালি ড্যাশ কার্ড না দেখাতে লুকানো হয়েছে।
5. **বিশ্বব্যাংক কার্ড (`ElectricityFacts`)** — হোমপেজ থেকে সরিয়ে `/sources` (`তথ্যের উৎস`) পাতায় নেওয়া হয়েছে।
6. **`"নোটিশের উৎস ও যাচাই"` বক্স** — আলাদা বক্স সরিয়ে FAQ (`সাধারণ প্রশ্ন`)-এর ভেতরে নেওয়া হয়েছে।
7. **অব্যবহৃত হিরো ইমেজ প্রিলোড** (`layout.tsx`) — দুর্বল ইন্টারনেট ব্যবহারকারীদের ডেটা বাঁচাতে সরানো হয়েছে।
8. **নতুন ডিপেন্ডেন্সি (নিয়ম ৮):** `@fontsource/hind-siliguri` যোগ করা হয়েছে, কারণ `next.config.ts`-এর কঠোর `CSP: font-src 'self' data:` বাইরের Google Fonts ব্লক করে; সেল্ফ-হোস্টেড প্যাকেজ ছাড়া `Hind Siliguri` লোড করা সম্ভব ছিল না।

---

## ৩. যা সম্পন্ন করা যায়নি (সৎ রিপোর্ট)
1. **PostgreSQL-নির্ভর ব্যাকএন্ড ইন্টিগ্রেশন টেস্ট ও লাইভ API ইন্টিগ্রেশন:** Docker Desktop বন্ধ থাকায় এবং লোকাল Windows PostgreSQL 18 সার্ভারে `backend/.env`-এর `gridwatch` ইউজার/পাসওয়ার্ড না থাকায় ডেটাবেস-নির্ভর `pytest` ফাইলগুলো (`test_foundation.py`, `test_admin_access_matrix.py`, ইত্যাদি) চালানো যায়নি। নিয়ম ৭ অনুযায়ী কোনো পাসওয়ার্ড/সিক্রেট বা লোকাল ডেটাবেস পরিবর্তন করা হয়নি।
2. **পুরোনো Playwright E2E স্পেক আপডেট:** নিয়ম ৫ অনুযায়ী কোনো পুরোনো টেস্ট মুছে ফেলা বা দুর্বল করা হয়নি। তবে `frontend/e2e/design-motion.spec.ts` (যা `.home-section-nav` খোঁজে) এবং `frontend/e2e/step1-civic-design.spec.ts` (যা ম্যাপের `"এলাকা বাছুন"` বোতাম খোঁজে) এখনকার সরানো উপাদানগুলোর জন্য ব্যর্থ হবে — আপনার অনুমোদন পেলে এগুলো নতুন লেআউট অনুযায়ী আপডেট করতে হবে।
3. **অ্যাকাউন্ট/অ্যাডমিন পাতার আলাদা `<title>`:** `/login`, `/dashboard`, `/admin` ইত্যাদি পাতায় এখনো সাধারণ হোমপেজ টাইটেল দেখায় (লো-প্রায়োরিটি)।

---

## ৪. পরিচিত ঝুঁকি (Known Risks)
- **মাল্টি-ওয়ার্কার রেট লিমিট:** `backend/app/limiting.py` প্রসেস-লোকাল মেমোরিতে রেট লিমিট রাখে। প্রোডাকশনে একাধিক uvicorn ওয়ার্কার বা একাধিক সার্ভার চালালে রিভার্স প্রক্সি/ক্লাউডফ্লেয়ার বা Redis-ভিত্তিক রেট লিমিট লাগবে।
- **প্রোডাকশন রিভার্স প্রক্সি IP:** `limiting.py` সরাসরি `request.client.host` ব্যবহার করে। Cloudflare/Render/Nginx-এর পেছনে `uvicorn --proxy-headers --forwarded-allow-ips=...` সঠিকভাবে কনফিগার না করলে সব ইউজার একই প্রক্সি IP হিসেবে গণ্য হতে পারে।
- **আসল নোটিশ ফিড:** এখনো কোনো লাইভ বিদ্যুৎ অফিস ফিড URL (`NOTICE_FEED_URL`) কনফিগার করা নেই; সেটি অপারেটরকে সেট করতে হবে।

---

## ৫. লঞ্চের আগে আপনার করণীয় (Pre-Launch Checklist)
1. **ব্যাকএন্ড ও PostgreSQL চালু করুন:** Docker Desktop চালু করে (অথবা লোকাল Postgres-এ `gridwatch` ইউজার/ডেটাবেস তৈরি করে) মাইগ্রেশন (`alembic upgrade head`) ও পূর্ণ `pytest` স্যুট চালান।
2. **প্রোডাকশন এনভায়রনমেন্ট ভেরিয়েবল সেট করুন:** `APP_ENV=production`, `DATABASE_URL` (`sslmode=require`), শক্তিশালী `JWT_SECRET`, `FRONTEND_URL`, `CORS_ORIGINS`, `GRIDWATCH_API_TARGET`, এবং প্রক্সি হেডার কনফিগার করুন।
3. **অ্যাডমিন অ্যাকাউন্ট ও আসল সিলেট নোটিশ যাচাই করুন:** `scripts/create-admin.py` দিয়ে অ্যাডমিন তৈরি করে প্রকৃত BPDB/PBS নোটিশ যাচাই করে প্রকাশ করুন।
4. **ব্রাঞ্চ রিভিউ ও মার্জ করুন:** `audit/reliability-overhaul` ব্রাঞ্চের পরিবর্তনগুলো রিভিউ করে সন্তুষ্ট হলে তবেই `main`-এ মার্জ ও ডিপ্লয় করুন।

---

## ৬. ডেস্কটপ (`1280px`) ও মোবাইল (`360px`) স্ক্রিনশট
- **ডেস্কটপ (উপরের অংশ, `1280px`):** [final-p7-desktop-1280-top.png](file:///C:/Users/USER/.gemini/antigravity/brain/cc93fe76-c202-40de-b58e-dc740660f578/scratch/final-p7-desktop-1280-top.png)
- **ডেস্কটপ (সম্পূর্ণ পেজ, `1280px`):** [final-p7-desktop-1280-full.png](file:///C:/Users/USER/.gemini/antigravity/brain/cc93fe76-c202-40de-b58e-dc740660f578/scratch/final-p7-desktop-1280-full.png)
- **মোবাইল (উপরের অংশ, `360px`):** [final-p7-mobile-360-top.png](file:///C:/Users/USER/.gemini/antigravity/brain/cc93fe76-c202-40de-b58e-dc740660f578/scratch/final-p7-mobile-360-top.png)
- **মোবাইল (সম্পূর্ণ পেজ, `360px`):** [final-p7-mobile-360-full.png](file:///C:/Users/USER/.gemini/antigravity/brain/cc93fe76-c202-40de-b58e-dc740660f578/scratch/final-p7-mobile-360-full.png)
