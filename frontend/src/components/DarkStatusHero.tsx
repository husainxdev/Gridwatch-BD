"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError, api, randomUuid, type Location, type Page } from "../client";
import { formatNumber } from "../bangla";
import type { AreaStatus } from "../evidence-types";
import {
  LuCheck,
  LuLoaderCircle,
  LuMapPin,
  LuMoon,
  LuSun,
  LuX,
  LuZap,
} from "../icons";
import { useLanguage, usePlaceLabel, useTranslations } from "../language";
import { useSelectedArea } from "../selected-area";
import { useSession } from "../session";
import { reportBrowserId } from "./CommunityReports";
import { PageHeading } from "./ui";

type VisualState = "idle" | "quiet" | "on" | "off" | "mixed";
type HeroTheme = "dark" | "cream";

type Props = {
  wards: Location[] | null;
  snapshot?: AreaStatus | null;
  fresh: boolean;
  visualState: VisualState;
  fictional: boolean;
  onReport: () => Promise<void>;
  children?: ReactNode;
};

const POPULAR_NEIGHBORHOODS = [
  {
    slug: "sylhet-city-ward-04",
    bn: "আম্বরখানা",
    en: "Ambarkhana",
    wardBn: "ওয়ার্ড ৪",
    wardEn: "Ward 4",
    fallbackQuery: "Ward 4",
  },
  {
    slug: "sylhet-city-ward-02",
    bn: "জিন্দাবাজার",
    en: "Zindabazar",
    wardBn: "ওয়ার্ড ২",
    wardEn: "Ward 2",
    fallbackQuery: "Ward 2",
  },
  {
    slug: "sylhet-city-ward-22",
    bn: "উপশহর",
    en: "Upashahar",
    wardBn: "ওয়ার্ড ২২",
    wardEn: "Ward 22",
    fallbackQuery: "Ward 22",
  },
] as const;

const SKYLINE_BUILDINGS = [
  { x: 40, y: 74, w: 58, h: 98, cols: [52, 74], rows: [90, 112, 134] },
  { x: 108, y: 102, w: 56, h: 70, cols: [120, 142], rows: [118, 140] },
  {
    x: 184,
    y: 54,
    w: 62,
    h: 118,
    cols: [197, 221],
    rows: [72, 94, 116, 138],
  },
  { x: 256, y: 88, w: 58, h: 84, cols: [269, 291], rows: [104, 126] },
  { x: 422, y: 80, w: 58, h: 92, cols: [435, 457], rows: [96, 118, 140] },
  {
    x: 494,
    y: 46,
    w: 64,
    h: 126,
    cols: [508, 532],
    rows: [64, 86, 108, 130],
  },
  { x: 568, y: 96, w: 56, h: 76, cols: [580, 602], rows: [112, 134] },
  { x: 634, y: 68, w: 58, h: 104, cols: [647, 669], rows: [84, 106, 128] },
];

export function DarkStatusHero({
  wards,
  snapshot,
  fresh,
  visualState,
  fictional,
  onReport,
  children,
}: Props) {
  const { locale } = useLanguage();
  const t = useTranslations();
  const placeLabel = usePlaceLabel();
  const { area, loading, choose, open } = useSelectedArea();
  const { user, checking } = useSession();

  const [heroTheme, setHeroTheme] = useState<HeroTheme>("dark");
  const [wardCatalog, setWardCatalog] = useState<Location[]>([]);
  const inFlight = useRef(false);
  const pendingVote = useRef<{
    key: string;
    area: string;
    kind: string;
  } | null>(null);
  const [busy, setBusy] = useState<"power_off" | "power_back" | null>(null);
  const [choosingSlug, setChoosingSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string>("");
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const sync = () => {
      try {
        const saved = window.localStorage.getItem("gridwatch-hero-theme");
        const next: HeroTheme = saved === "cream" ? "cream" : "dark";
        setHeroTheme(next);
        document.documentElement.dataset.siteTheme = next;
      } catch {}
    };
    sync();
    const onStorage = (event: StorageEvent) => {
      if (event.key === "gridwatch-hero-theme") sync();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (fictional) return;
    const existing = new Set((wards ?? []).map((item) => item.slug));
    if (POPULAR_NEIGHBORHOODS.every((item) => existing.has(item.slug))) return;
    const controller = new AbortController();
    api<Page<Location>>(
      "/api/locations?kind=ward&status=verified&page_size=50",
      { signal: controller.signal },
      false,
    )
      .then((res) => {
        if (!controller.signal.aborted) setWardCatalog(res.items);
      })
      .catch(() => {});
    return () => {
      controller.abort();
    };
  }, [fictional, wards]);

  function toggleTheme() {
    const next: HeroTheme = heroTheme === "dark" ? "cream" : "dark";
    setHeroTheme(next);
    document.documentElement.dataset.siteTheme = next;
    try {
      window.localStorage.setItem("gridwatch-hero-theme", next);
    } catch {}
  }

  const allKnownWards = [...(wards ?? []), ...wardCatalog];
  const findWardBySlug = (slug: string) =>
    allKnownWards.find((item) => item.slug === slug);

  const matchedPopular = area
    ? POPULAR_NEIGHBORHOODS.find((item) => item.slug === area.slug)
    : undefined;

  const rawAreaName = area ? placeLabel(area.name_bn, area.name_en) : "";
  const displayArea = matchedPopular
    ? `${locale === "en" ? matchedPopular.en : matchedPopular.bn} (${rawAreaName})`
    : rawAreaName;

  const withPower = fresh ? (snapshot?.community.with_power ?? 0) : 0;
  const withoutPower = fresh ? (snapshot?.community.without_power ?? 0) : 0;
  const totalReports = withPower + withoutPower;
  const lowConfidence = Boolean(snapshot?.community.low_confidence);

  const titleFirst = !area ? t("আপনার এলাকায়") : displayArea;
  const titleSecond = !area
    ? t("বিদ্যুৎ আছে?")
    : visualState === "off"
      ? t("· বিদ্যুৎ নেই")
      : visualState === "on"
        ? t("· বিদ্যুৎ আছে")
        : visualState === "mixed"
          ? t("· মিশ্র রিপোর্ট")
          : totalReports > 0
            ? t("· রিপোর্ট কম")
            : t("· রিপোর্ট নেই");

  const subtitle = !area
    ? t("মহল্লা বা ওয়ার্ড বেছে ১ ট্যাপে বিদ্যুৎ আছে কি না দেখুন ও জানান")
    : totalReports > 0 && lowConfidence
      ? t(
          "{0} জন বলছেন আছে, {1} জন বলছেন নেই · নিশ্চিত হতে কমপক্ষে ৩ জন দরকার",
          formatNumber(withPower),
          formatNumber(withoutPower),
        )
      : totalReports > 0
        ? t(
            "{0} জন বলছেন আছে, {1} জন বলছেন নেই",
            formatNumber(withPower),
            formatNumber(withoutPower),
          )
        : t("গত ৬০ মিনিটে কোনো রিপোর্ট আসেনি — নিচে ১ ট্যাপে জানান");

  async function pickNeighborhood(
    item: (typeof POPULAR_NEIGHBORHOODS)[number],
    trigger: HTMLButtonElement,
  ) {
    if (choosingSlug || loading) return;
    const target = findWardBySlug(item.slug);
    if (!target) {
      open(trigger, item.fallbackQuery);
      return;
    }
    if (area?.id === target.id) return;
    setChoosingSlug(item.slug);
    setFeedback("");
    setError("");
    try {
      await choose(target.id);
    } finally {
      setChoosingSlug(null);
    }
  }

  async function submitVote(
    kind: "power_back" | "power_off",
    trigger: HTMLButtonElement,
  ) {
    if (inFlight.current || checking || loading) return;
    if (!area) {
      open(trigger);
      return;
    }
    const device = reportBrowserId();
    if (!device && !user) {
      setError(
        t(
          "এই ব্রাউজারে রিপোর্ট সংরক্ষণের অনুমতি পাওয়া যায়নি। প্রবেশ করে রিপোর্ট দিন।",
        ),
      );
      return;
    }
    const prev = pendingVote.current;
    const key =
      prev?.area === area.id && prev.kind === kind ? prev.key : randomUuid();
    pendingVote.current = { key, area: area.id, kind };
    inFlight.current = true;
    setBusy(kind);
    setFeedback("");
    setError("");
    try {
      await api(user ? "/api/reports" : "/api/reports/guest", {
        method: "POST",
        body: JSON.stringify({
          location_id: area.id,
          kind,
          device_id: device,
          idempotency_key: key,
        }),
      });
      pendingVote.current = null;
      setFeedback(
        kind === "power_back"
          ? t("ধন্যবাদ, বিদ্যুৎ আছে বলে আপনার রিপোর্ট জমা হয়েছে।")
          : t("ধন্যবাদ, বিদ্যুৎ নেই বলে আপনার রিপোর্ট জমা হয়েছে।"),
      );
      await Promise.allSettled([onReport()]);
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status >= 400 &&
        cause.status < 500
      ) {
        pendingVote.current = null;
      }
      setError(
        cause instanceof ApiError
          ? t(cause.message)
          : t("রিপোর্ট জমা হয়েছে কি না নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।"),
      );
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  // Never light windows unless confirmed power-on or confirmed mixed reports exist.
  const litRatio = visualState === "on" ? 1 : visualState === "mixed" ? 0.5 : 0;

  return (
    <section
      className="home-intro civic-hero dark-status-hero"
      data-hero-theme={heroTheme}
      data-state={visualState}
      aria-labelledby="home-title"
    >
      <div className="civic-hero-photo" aria-hidden="true" />
      <div className="dark-status-inner civic-hero-content">
        <div className="dark-status-topbar">
          <p className="dark-status-brand">
            <LuZap aria-hidden="true" />
            <span>{t("সিলেট · বিদ্যুৎ পরিস্থিতি")}</span>
          </p>
          <button
            type="button"
            className="dark-theme-toggle"
            aria-pressed={heroTheme === "cream"}
            onClick={toggleTheme}
          >
            {heroTheme === "dark" ? (
              <>
                <LuSun aria-hidden="true" />
                <span>{t("দিন মোড")}</span>
              </>
            ) : (
              <>
                <LuMoon aria-hidden="true" />
                <span>{t("রাত মোড")}</span>
              </>
            )}
          </button>
        </div>

        <PageHeading id="home-title">
          <span>{titleFirst}</span>{" "}
          <span className="hero-title-accent">{titleSecond}</span>
        </PageHeading>

        <p className="dark-status-sub">{subtitle}</p>

        {!fictional && (
          <div
            className="dark-status-pills"
            role="group"
            aria-label={t("পরিচিত এলাকা দ্রুত বাছুন")}
          >
            {POPULAR_NEIGHBORHOODS.map((item) => {
              const active = area?.slug === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  className={`dark-area-pill${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  disabled={loading || choosingSlug === item.slug}
                  onClick={(event) =>
                    void pickNeighborhood(item, event.currentTarget)
                  }
                >
                  <span>{locale === "en" ? item.en : item.bn}</span>
                  <small>{locale === "en" ? item.wardEn : item.wardBn}</small>
                </button>
              );
            })}
            {area && !matchedPopular && (
              <button
                type="button"
                className="dark-area-pill is-active"
                aria-pressed="true"
                onClick={(event) => open(event.currentTarget)}
              >
                <span>{rawAreaName}</span>
              </button>
            )}
            <button
              type="button"
              className="dark-area-pill dark-area-pill-more"
              aria-haspopup="dialog"
              disabled={loading}
              onClick={(event) => open(event.currentTarget)}
            >
              <LuMapPin aria-hidden="true" />
              <span>{area ? t("অন্য এলাকা") : t("সব এলাকা")}</span>
            </button>
          </div>
        )}

        <div className="dark-status-vote-block">
          <div className="dark-status-votes" aria-busy={busy !== null}>
            <button
              type="button"
              className="dark-vote-btn dark-vote-on"
              disabled={busy !== null || loading || checking}
              onClick={(event) =>
                void submitVote("power_back", event.currentTarget)
              }
            >
              {busy === "power_back" ? (
                <LuLoaderCircle
                  className="report-submit-spinner"
                  aria-hidden="true"
                />
              ) : (
                <LuCheck aria-hidden="true" />
              )}
              {t("আছে")}
            </button>
            <button
              type="button"
              className="dark-vote-btn dark-vote-off"
              disabled={busy !== null || loading || checking}
              onClick={(event) =>
                void submitVote("power_off", event.currentTarget)
              }
            >
              {busy === "power_off" ? (
                <LuLoaderCircle
                  className="report-submit-spinner"
                  aria-hidden="true"
                />
              ) : (
                <LuX aria-hidden="true" />
              )}
              {t("নেই")}
            </button>
          </div>
          {(feedback || error) && (
            <p
              className={`dark-status-feedback${error ? " is-error" : ""}`}
              role={error ? "alert" : "status"}
              aria-live="polite"
            >
              {error || feedback}
            </p>
          )}
        </div>

        <figure className="dark-status-skyline" aria-hidden="true">
          <svg viewBox="0 0 740 190" focusable="false">
            <path
              className="keane-hills"
              d="M0 172 Q95 96 190 132 T380 124 T570 108 T740 144 L740 172 Z"
            />
            {SKYLINE_BUILDINGS.map((b, bIndex) => (
              <g key={b.x}>
                <polygon
                  className="keane-building"
                  points={`${b.x},${b.y} ${b.x + b.w / 2},${b.y - 16} ${b.x + b.w},${b.y} ${b.x + b.w},172 ${b.x},172`}
                />
                {b.rows.map((ry, rIndex) =>
                  b.cols.map((cx, cIndex) => {
                    const seed = (bIndex * 7 + rIndex * 3 + cIndex * 5) % 10;
                    const isLit = seed / 10 < litRatio;
                    return (
                      <rect
                        key={`${b.x}-${ry}-${cx}`}
                        x={cx}
                        y={ry}
                        width="11"
                        height="13"
                        rx="2"
                        className={`keane-window${isLit ? " is-lit" : ""}`}
                      />
                    );
                  }),
                )}
              </g>
            ))}
            <rect
              x="22"
              y="170"
              width="696"
              height="14"
              rx="3"
              className="keane-river"
            />
            <g className="keane-bridge">
              <path d="M168 164 Q218 112 268 164" />
              <path d="M268 164 Q318 112 368 164" />
              <path d="M368 164 Q418 112 468 164" />
              <path d="M468 164 Q518 112 568 164" />
              <line x1="154" y1="164" x2="582" y2="164" />
            </g>
          </svg>
        </figure>

        <p className="dark-status-disclaimer">
          {fictional
            ? t("ডেমো: সংখ্যাগুলো নমুনা। মানুষের রিপোর্ট সরকারি তথ্য নয়।")
            : t("মানুষের রিপোর্ট সরকারি তথ্য নয়।")}
        </p>

        {children && <div className="dark-status-tools">{children}</div>}
      </div>
    </section>
  );
}
