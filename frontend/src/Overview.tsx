"use client";

import { usePlaceLabel, useTranslations } from "./language";
import {
  CommunityConfidence,
  CommunityReportHistory,
} from "./components/CommunityReports";
import {
  NoticeProvenance,
  NoticeSourcePanel,
} from "./components/NoticeEvidence";
import { formatNumber } from "./bangla";
import type { AreaStatus, NoticePage } from "./evidence-types";
import { useState } from "react";
import { LuArrowRight, LuCalendar, LuChevronDown, LuRefreshCw } from "./icons";
import { shortTime } from "./client";
import { WardShortcuts, useVerifiedWards } from "./components/ElectricityFacts";
import { HomeAreaSearch } from "./components/HomeAreaSearch";
import { NeighborhoodPulseStory } from "./components/NeighborhoodPulseStory";
import { GlassCityMap } from "./components/GlassCityMap";
import { AreaAtAGlance } from "./components/AreaAtAGlance";
import { QuickReport } from "./components/QuickReport";
import {
  LiveAreaStatus,
  useCommunityFreshness,
} from "./components/LiveAreaStatus";
import { useSelectedArea } from "./selected-area";
import {
  CivicTrust,
  CivicNoticeCard,
  CivicHowAndFaq,
  type HomeSummary,
} from "./components/CivicHomeSections";
import {
  EvidenceBadge,
  PageHeading,
  SectionHeading,
  Button,
  ButtonLink,
  RecordCard,
} from "./components/ui";
import { Link, useSearchParams } from "./navigation";
import { usePolling } from "./polling";

const labels: Record<string, string> = {
  mixed: "মিশ্র রিপোর্ট",
  interruptions_reported: "বিভ্রাটের রিপোর্ট আছে",
  restoration_reports: "বিদ্যুৎ আছে বলে রিপোর্ট এসেছে",
  no_recent_reports: "সাম্প্রতিক পর্যবেক্ষণ নেই",
};

export function Overview() {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const [params, setParams] = useSearchParams();
  const selection = useSelectedArea();
  const wards = useVerifiedWards();
  const selected = selection.loading ? "" : (selection.area?.id ?? "");
  const requestedPage = Number(params.get("page") || 1);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage >= 1
      ? requestedPage
      : 1;
  const [refreshing, setRefreshing] = useState(false);
  const demo = process.env.NEXT_PUBLIC_DEMO_INSTANCE === "true";
  const board = usePolling<AreaStatus>(
    selected
      ? `/api/area-overview?location_id=${encodeURIComponent(selected)}&page=${page}`
      : null,
    "public",
  );
  const notices = usePolling<NoticePage>(
    selected ? null : "/api/notices?page_size=3&include_schedule=true",
    "public",
  );
  const summary = usePolling<HomeSummary>("/api/home-summary", "public");
  const snapshot = board.data;
  const communityFresh = useCommunityFreshness(
    snapshot?.community,
    board.stale || snapshot?.available === false,
  );
  const fictional = demo || snapshot?.instance_mode === "demo";
  const target = selected ? board : notices;
  const source = selected
    ? snapshot?.notice_source_status
    : notices.data?.source_status;
  const failed = Boolean(target.error) || source?.state === "fetch_failed";
  const hasNoticeDetails = Boolean(
    snapshot?.schedules.total || source?.checked_at,
  );
  const hasReportDetails = Boolean(
    snapshot?.recent_reports.length ||
    snapshot?.older_reports_total ||
    snapshot?.community.unique_reporters,
  );
  const statistics = summary.data;
  const hasStatistics = Boolean(
    statistics &&
    (statistics.verified_areas ||
      statistics.verified_notices ||
      statistics.scheduled_load_shedding_areas ||
      statistics.notice_source_status?.checked_at),
  );
  const hasNotices = Boolean(
    snapshot?.schedules.items.length || notices.data?.items.length,
  );
  const resolvingArea =
    selection.loading || (Boolean(selected) && board.loading && !snapshot);
  const pending = selection.loading || summary.loading || target.loading;
  const noData =
    !pending &&
    !hasStatistics &&
    !hasNotices &&
    !source?.checked_at &&
    !snapshot?.community.unique_reporters;
  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([target.refresh(), summary.refresh()]);
    } finally {
      setRefreshing(false);
    }
  }
  const activities = selected
    ? `/activities?location_id=${encodeURIComponent(selected)}`
    : "/activities";
  const heroWithPower = communityFresh
    ? (snapshot?.community.with_power ?? 0)
    : 0;
  const heroWithoutPower = communityFresh
    ? (snapshot?.community.without_power ?? 0)
    : 0;
  const heroTotalReports = heroWithPower + heroWithoutPower;
  const hasLiveHeroReports = Boolean(
    selection.area &&
    communityFresh &&
    snapshot?.community &&
    !snapshot.community.low_confidence &&
    heroTotalReports > 0,
  );
  const heroVisualState: "idle" | "quiet" | "on" | "off" | "mixed" =
    !selection.area
      ? "idle"
      : !hasLiveHeroReports
        ? "quiet"
        : heroWithPower > heroWithoutPower
          ? "on"
          : heroWithoutPower > heroWithPower
            ? "off"
            : "mixed";
  const hasRealPulseData = Boolean(
    selected &&
    snapshot &&
    (hasLiveHeroReports ||
      snapshot.schedules.items.length > 0 ||
      snapshot.recent_reports.length > 0),
  );

  return (
    <div className="civic-home">
      {/* 1. Title with bulb + Search */}
      <section className="home-intro civic-hero" aria-labelledby="home-title">
        <div
          role="img"
          aria-label={t(
            "সন্ধ্যায় বাংলাদেশের একটি আবাসিক এলাকা ও বিদ্যুতের খুঁটি",
          )}
          className="civic-hero-photo"
        />
        <div className="civic-hero-content">
          <div className="editorial-hero-head">
            <span
              className="editorial-hero-bulb"
              data-state={heroVisualState}
              aria-hidden="true"
            >
              <svg viewBox="0 0 48 64">
                <path
                  className="hero-bulb-glass"
                  d="M24 4C13 4 5 12 5 22c0 7 4 11 7 15 2 3 3 5 3 8h18c0-3 1-5 3-8 3-4 7-8 7-15C43 12 35 4 24 4z"
                />
                <path className="hero-bulb-filament" d="M19 36v-8l5 4 5-4v8" />
                <path
                  className="hero-bulb-base"
                  d="M17 50h14M18 55h12M21 60h6"
                />
              </svg>
            </span>
            <PageHeading
              id="home-title"
              aria-label={t("আপনার এলাকার বিদ্যুতের খবর")}
            >
              <span>{t("বাতি জ্বলছে,")}</span>{" "}
              <span className="hero-title-cycle" aria-hidden="true">
                <span>{t("নাকি নিভে আছে?")}</span>
                <span>{t("ঘোষিত সময়সূচি")}</span>
                <span>{t("মানুষের রিপোর্ট")}</span>
              </span>
            </PageHeading>
          </div>
          <p className="civic-tagline">
            {t("আপনার এলাকার বিদ্যুতের খবর ও ঘোষিত সময়সূচি।")}
          </p>
          <HomeAreaSearch cities={summary.data?.quick_cities ?? []}>
            {!fictional && <WardShortcuts wards={wards} />}
          </HomeAreaSearch>
        </div>
        <aside
          className="editorial-hero-index"
          aria-label={t("এই পাতার মূল অংশ")}
        >
          <Link className="editorial-index-item" to="/notices">
            <strong className="editorial-index-num">{formatNumber(1)}</strong>
            <div>
              <h2>{t("অফিসের নোটিশ")}</h2>
              <p>{t("বিদ্যুৎ অফিসের প্রকাশিত ঘোষণা")}</p>
            </div>
          </Link>
          <a className="editorial-index-item" href="#area-overview">
            <strong className="editorial-index-num">{formatNumber(2)}</strong>
            <div>
              <h2>{t("লোডশেডিং সূচি")}</h2>
              <p>{t("আজকের ঘোষিত সময়")}</p>
            </div>
          </a>
          <a className="editorial-index-item" href="#city-map-title">
            <strong className="editorial-index-num">{formatNumber(3)}</strong>
            <div>
              <h2>{t("মানচিত্র")}</h2>
              <p>{t("কোন এলাকা থেকে রিপোর্ট আসছে")}</p>
            </div>
          </a>
          <p className="editorial-index-disclaimer">
            {t("মানুষের রিপোর্ট সরকারি তথ্য নয়।")}
          </p>
        </aside>
      </section>

      {/* 2. Report box */}
      <section
        id="quick-report"
        className="home-report-section"
        tabIndex={-1}
        aria-label={t("নিজের সংযোগের অবস্থা জানান")}
      >
        <QuickReport
          key={selected || "unselected"}
          onReport={() => board.refresh()}
          compact={Boolean(selected)}
        />
      </section>

      {/* 3. Area status */}
      <section
        id="area-status"
        className="home-area-status-section"
        aria-labelledby="area-status-heading"
      >
        <div className="home-board-heading">
          <div>
            {fictional && (
              <p className="eyebrow">
                {t("কাল্পনিক অনুশীলন · বাস্তব বিদ্যুৎ তথ্য নয়")}
              </p>
            )}
            <SectionHeading id="area-status-heading">
              {selected
                ? placeLabel(snapshot?.area.name_bn, snapshot?.area.name_en) ||
                  t("এলাকার অবস্থা")
                : t("এলাকার অবস্থা")}
            </SectionHeading>
          </div>
        </div>
        {resolvingArea ? (
          <div role="status" className="civic-loading">
            <span>{t("এলাকার তথ্য লোড হচ্ছে…")}</span>
            <div className="civic-skeleton" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
          </div>
        ) : !selected ? (
          <div className="area-status-empty" role="status">
            <strong>{t("কোনো এলাকা বাছাই করা হয়নি")}</strong>
            <p>
              {t(
                "এখনো কোনো এলাকা বাছাই করা হয়নি। উপরের সার্চ বা এলাকা বাছুন বোতাম থেকে এলাকা নির্বাচন করলে সাম্প্রতিক রিপোর্ট ও অবস্থা এখানে দেখাবে।",
              )}
            </p>
          </div>
        ) : (
          <div className="area-status-body">
            {snapshot?.available ? (
              <AreaAtAGlance
                verifiedAreas={
                  summary.stale ? null : summary.data?.verified_areas
                }
                snapshot={snapshot}
                stale={board.stale || Boolean(board.error)}
                communityFresh={communityFresh}
              />
            ) : (
              <LiveAreaStatus
                summary={snapshot?.community}
                fresh={communityFresh}
                loading={board.loading}
              />
            )}
            {hasRealPulseData && (
              <NeighborhoodPulseStory
                area={selection.area}
                snapshot={snapshot}
                fresh={communityFresh}
                visualState={heroVisualState}
                hasLiveReports={hasLiveHeroReports}
              />
            )}
            {snapshot && !snapshot.available && (
              <p role="status" className="area-status-note">
                {t(
                  "এলাকার যাচাই বর্তমানে উপলব্ধ নয়; নতুন রিপোর্টের আগে যাচাইকৃত এলাকা বাছুন।",
                )}
              </p>
            )}
            {snapshot && hasReportDetails && (
              <details
                className="homepage-evidence-details community-evidence"
                key={snapshot.area.id}
              >
                <summary>
                  {t("রিপোর্টের তালিকা ও ইতিহাস")}
                  <LuChevronDown aria-hidden="true" />
                </summary>
                <div className="homepage-evidence-content">
                  {snapshot.community.unique_reporters > 0 && (
                    <>
                      {!communityFresh && (
                        <p className="hint">
                          {t("আগের সংগৃহীত রিপোর্টের হিসাব")}
                        </p>
                      )}
                      <h3>
                        {t(labels[snapshot.community.evidence_label]) ||
                          t("পর্যবেক্ষণের সারাংশ")}
                      </h3>
                      <p>
                        {t("সময়ের সীমা: ")}
                        {shortTime(snapshot.community.window_start)} →{" "}
                        {shortTime(snapshot.community.window_end)}
                      </p>
                      <dl className="home-counts">
                        <div>
                          <dt>{t("নেই / এখনো আসেনি")}</dt>
                          <dd>
                            {formatNumber(snapshot.community.without_power)}
                          </dd>
                        </div>
                        <div>
                          <dt>{t("আছে বলে রিপোর্ট")}</dt>
                          <dd>{formatNumber(snapshot.community.with_power)}</dd>
                        </div>
                        <div>
                          <dt>{t("স্বতন্ত্র রিপোর্টকারী")}</dt>
                          <dd>
                            {formatNumber(snapshot.community.unique_reporters)}
                          </dd>
                        </div>
                      </dl>
                      <CommunityConfidence summary={snapshot.community} />
                    </>
                  )}
                  <CommunityReportHistory snapshot={snapshot} />
                </div>
              </details>
            )}
          </div>
        )}
      </section>

      {/* 4. Notices */}
      <section
        id="area-overview"
        className={`home-board civic-section${selected ? " home-board-selected" : ""}`}
        data-reveal
        aria-label={t("নির্বাচিত এলাকার প্রকাশ্য তথ্য")}
        tabIndex={-1}
      >
        <div className="home-board-heading">
          <div>
            <SectionHeading>{t("প্রকাশিত সাম্প্রতিক নোটিশ")}</SectionHeading>
          </div>
          {!failed && !noData && (
            <div className="home-board-actions">
              <Button
                className="btn-sm btn-primary"
                onClick={() => void refresh()}
                disabled={target.loading || refreshing}
              >
                <LuRefreshCw aria-hidden="true" />{" "}
                {refreshing ? t("হালনাগাদ হচ্ছে…") : t("হালনাগাদ করুন")}
              </Button>
            </div>
          )}
        </div>
        <div className="local-overview">
          {(resolvingArea || (target.loading && !failed)) && (
            <div role="status" className="civic-loading">
              <span>{t("প্রকাশিত তথ্য লোড হচ্ছে…")}</span>
              <div className="civic-skeleton" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
            </div>
          )}
          {!selection.loading &&
            (failed || noData || target.error || (!pending && !hasNotices)) && (
              <NoticeSourcePanel
                source={source}
                empty={
                  selected ? !snapshot?.schedules.items.length : !hasNotices
                }
                compact
                failed={failed || (noData && Boolean(summary.error))}
                errorMessage={target.error || summary.error || undefined}
                onRetry={() => void refresh()}
                retrying={refreshing}
              />
            )}
        </div>
        {!selected && target.stale && target.data && !failed && (
          <p role="status" className="freshness-warning">
            {t(
              "আগের সংগ্রহ করা তথ্য দেখানো হচ্ছে; নিচের উৎস ও পর্যবেক্ষণের সময় মিলিয়ে নিন।",
            )}
          </p>
        )}
        {selected && snapshot && !noData && hasNoticeDetails && (
          <div className={board.stale ? "outdated" : ""}>
            <details
              className="homepage-evidence-details official-notice-evidence"
              key={selected}
              open
            >
              <summary>
                {t("সরকারি নোটিশের বিস্তারিত")}
                <LuChevronDown aria-hidden="true" />
              </summary>
              <div className="homepage-evidence-content">
                {!failed && (
                  <NoticeSourcePanel
                    source={source}
                    empty={!snapshot.schedules.items.length}
                    compact
                  />
                )}
                {snapshot.schedules.items.map((schedule) => (
                  <RecordCard as="article" key={schedule.id}>
                    <strong>{schedule.notice.title}</strong>
                    <p className="civic-schedule-meta">
                      <span>{t(schedule.category_label)}</span>
                      {schedule.coverage
                        .map((area) => placeLabel(area.name_bn))
                        .filter(Boolean)
                        .join(" · ") ||
                        placeLabel(
                          snapshot.area.name_bn,
                          snapshot.area.name_en,
                        )}
                    </p>
                    <EvidenceBadge>{t(schedule.overview_label)}</EvidenceBadge>
                    <p>
                      {shortTime(schedule.starts_at)} →{" "}
                      {shortTime(schedule.ends_at)}
                    </p>
                    <p>{t(schedule.coverage_label)}</p>
                    <NoticeProvenance notice={schedule.notice} />
                  </RecordCard>
                ))}
                {snapshot.schedules.total > 10 && (
                  <div className="pager">
                    <Button
                      className="btn-sm"
                      disabled={page <= 1}
                      onClick={() =>
                        setParams((old) => {
                          const n = new URLSearchParams(old);
                          n.set("page", String(page - 1));
                          return n;
                        })
                      }
                    >
                      {t("পূর্ববর্তী ঘোষণা")}
                    </Button>
                    <span>
                      {t("মোট ")}
                      {formatNumber(snapshot.schedules.total)}
                    </span>
                    <Button
                      className="btn-sm"
                      disabled={page * 10 >= snapshot.schedules.total}
                      onClick={() =>
                        setParams((old) => {
                          const n = new URLSearchParams(old);
                          n.set("page", String(page + 1));
                          return n;
                        })
                      }
                    >
                      {t("পরবর্তী ঘোষণা")}
                    </Button>
                  </div>
                )}
              </div>
            </details>
          </div>
        )}
        {!selection.loading &&
          !selected &&
          Boolean(notices.data?.items.length) && (
            <div className="home-notices">
              {notices.data?.items.map((notice) => (
                <CivicNoticeCard key={notice.id} notice={notice} />
              ))}
            </div>
          )}
        <CivicTrust
          data={hasStatistics ? statistics : null}
          isDemo={fictional}
          cachedAt={summary.stale ? summary.retrievedAt : null}
        />
        <div className="home-notice-footer">
          <ButtonLink
            className="btn-primary civic-all-notices"
            to={
              selected
                ? `/notices?location_id=${encodeURIComponent(selected)}`
                : "/notices"
            }
          >
            {t("সব প্রকাশিত নোটিশ দেখুন ")}
            <LuArrowRight aria-hidden="true" />
          </ButtonLink>
          <Link className="civic-plan-link" to={activities}>
            <LuCalendar aria-hidden="true" />
            {t("কাজের সময় মিলিয়ে নিন")}
          </Link>
        </div>
      </section>

      {/* 5. Map */}
      <GlassCityMap snapshot={snapshot} fresh={communityFresh}>
        {null}
      </GlassCityMap>

      {/* 6. How it works & 7. FAQ (including moved Notice Sources & Verification) */}
      <CivicHowAndFaq />
    </div>
  );
}
