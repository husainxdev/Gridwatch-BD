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
import {
  LuShield,
  LuArrowRight,
  LuBookOpen,
  LuCalendar,
  LuCircleHelp,
  LuChevronDown,
  LuLayoutGrid,
  LuRefreshCw,
} from "./icons";
import { shortTime } from "./client";
import {
  ElectricityFacts,
  WardShortcuts,
  useVerifiedWards,
} from "./components/ElectricityFacts";
import { HomeAreaSearch } from "./components/HomeAreaSearch";
import { HeroPulseCard } from "./components/HeroPulseCard";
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
  return (
    <div className="civic-home">
      <section className="home-intro civic-hero" aria-labelledby="home-title">
        <div
          role="img"
          aria-label={t(
            "সন্ধ্যায় বাংলাদেশের একটি আবাসিক এলাকা ও বিদ্যুতের খুঁটি",
          )}
          className="civic-hero-photo"
        />
        <div className="civic-hero-content">
          <span className="civic-identity">
            <LuShield aria-hidden="true" />
            {t("নাগরিক বিদ্যুৎ তথ্যসেবা · বাংলাদেশ")}
          </span>
          <PageHeading
            id="home-title"
            aria-label={t("আপনার এলাকার বিদ্যুতের খবর")}
          >
            <span>{t("আপনার এলাকার বিদ্যুতের খবর ও")}</span>{" "}
            <span className="hero-title-cycle" aria-hidden="true">
              <span>{t("ঘোষিত সময়সূচি")}</span>
              <span>{t("মানুষের রিপোর্ট")}</span>
              <span>{t("জরুরি নম্বর")}</span>
            </span>
          </PageHeading>
          <p className="civic-tagline">
            {t(
              "এলাকা বেছে নিন। বিদ্যুৎ অফিসের নোটিশ, মানুষের রিপোর্ট ও মানচিত্র একসঙ্গে দেখুন।",
            )}
          </p>
          <HomeAreaSearch cities={summary.data?.quick_cities ?? []}>
            {!fictional && <WardShortcuts wards={wards} />}
          </HomeAreaSearch>
        </div>
        <HeroPulseCard
          area={selection.area}
          loading={selection.loading}
          community={snapshot?.community}
          fresh={communityFresh}
          verifiedAreas={summary.stale ? null : summary.data?.verified_areas}
          verifiedNotices={
            summary.stale ? null : summary.data?.verified_notices
          }
          scheduledAreas={
            summary.stale ? null : summary.data?.scheduled_load_shedding_areas
          }
          fictional={fictional}
          onChooseArea={(trigger) => selection.open(trigger)}
        />
      </section>
      <section
        id="area-overview"
        className={`home-board civic-section${selected ? " home-board-selected" : ""}`}
        data-reveal
        aria-label={t("নির্বাচিত এলাকার প্রকাশ্য তথ্য")}
        tabIndex={-1}
      >
        <div className="home-board-heading">
          <div>
            {fictional && (
              <p className="eyebrow">
                {t("কাল্পনিক অনুশীলন · বাস্তব বিদ্যুৎ তথ্য নয়")}
              </p>
            )}
            <SectionHeading>
              {placeLabel(snapshot?.area.name_bn, snapshot?.area.name_en) ||
                (selected ? t("এলাকার তথ্য") : t("প্রকাশিত সাম্প্রতিক নোটিশ"))}
            </SectionHeading>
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
          {!selected &&
            !selection.loading &&
            !failed &&
            !noData &&
            !pending && (
              <div className="first-look">
                <section>
                  <span className="summary-tag">
                    {t("ব্যবহারকারীর রিপোর্ট, সরকারি নয়")}
                  </span>
                  <h2>{t("আপনার এলাকায় বিদ্যুৎ আছে?")}</h2>
                  <p>
                    {t(
                      "এলাকা বেছে নিলে এখানে মানুষের সাম্প্রতিক রিপোর্ট দেখবেন।",
                    )}
                  </p>
                  <Button
                    className="btn-outline"
                    aria-haspopup="dialog"
                    onClick={(e) => selection.open(e.currentTarget)}
                  >
                    {t("আমার এলাকা খুঁজি")} <LuArrowRight aria-hidden="true" />
                  </Button>
                </section>
                <section>
                  <span className="summary-tag">
                    {t("বিদ্যুৎ অফিসের নোটিশ")}
                  </span>
                  <h2>{t("প্রকাশিত সাম্প্রতিক নোটিশ")}</h2>
                  <NoticeSourcePanel
                    source={source}
                    empty={!hasNotices}
                    compact
                    failed={false}
                    onRetry={() => void refresh()}
                    retrying={refreshing}
                  />
                  <Link className="latest-headline" to="/notices">
                    {notices.data?.items[0]?.title ||
                      t("এলাকা অনুযায়ী নোটিশ দেখুন")}
                    <LuArrowRight aria-hidden="true" />
                  </Link>
                </section>
              </div>
            )}
          {!selection.loading &&
            (selected || failed || noData || target.error) &&
            (!selected || !snapshot || failed) &&
            (failed || noData || target.error || (!pending && target.data)) && (
              <NoticeSourcePanel
                source={source}
                empty={selected ? !snapshot?.schedules.items.length : noData}
                compact
                failed={failed || (noData && Boolean(summary.error))}
                onRetry={() => void refresh()}
                retrying={refreshing}
              />
            )}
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
          {selected &&
            !resolvingArea &&
            (snapshot?.available ? (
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
            ))}
          <div className="resident-tools" hidden={resolvingArea}>
            <div id="quick-report" tabIndex={-1}>
              <QuickReport
                key={selected || "unselected"}
                onReport={() => board.refresh()}
                compact={Boolean(selected)}
              />
            </div>
            <GlassCityMap snapshot={snapshot} fresh={communityFresh}>
              {!fictional && wards?.length ? (
                <div className="map-wards">
                  <WardShortcuts wards={wards} />
                </div>
              ) : null}
            </GlassCityMap>
          </div>
        </div>
        {!selected && target.stale && target.data && !failed && (
          <p role="status" className="freshness-warning">
            {t(
              "আগের সংগ্রহ করা তথ্য দেখানো হচ্ছে; নিচের উৎস ও পর্যবেক্ষণের সময় মিলিয়ে নিন।",
            )}
          </p>
        )}
        {selected &&
          snapshot &&
          !noData &&
          (!snapshot.available || hasNoticeDetails || hasReportDetails) && (
            <div className={board.stale ? "outdated" : ""}>
              {!snapshot.available && (
                <p role="status">
                  {t(
                    "এলাকার যাচাই বর্তমানে উপলব্ধ নয়; নতুন রিপোর্টের আগে যাচাইকৃত এলাকা বাছুন।",
                  )}
                </p>
              )}
              <div className="home-evidence-grid">
                {hasNoticeDetails && (
                  <details
                    className="homepage-evidence-details official-notice-evidence"
                    key={selected}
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
                          <EvidenceBadge>
                            {t(schedule.overview_label)}
                          </EvidenceBadge>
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
                )}
                {hasReportDetails && (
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
                              <dd>
                                {formatNumber(snapshot.community.with_power)}
                              </dd>
                            </div>
                            <div>
                              <dt>{t("স্বতন্ত্র রিপোর্টকারী")}</dt>
                              <dd>
                                {formatNumber(
                                  snapshot.community.unique_reporters,
                                )}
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
      </section>
      {!fictional && <ElectricityFacts />}
      <nav className="home-section-nav" aria-label={t("এই পাতায় দ্রুত যান")}>
        <a href="#area-overview">
          <LuBookOpen aria-hidden="true" />
          <span>{t("সাম্প্রতিক নোটিশ")}</span>
        </a>
        <Link to={activities}>
          <LuCalendar aria-hidden="true" />
          <span>{t("কাজের পরিকল্পনা")}</span>
        </Link>
        <a href="#civic-how-title">
          <LuLayoutGrid aria-hidden="true" />
          <span>{t("কীভাবে কাজ করে")}</span>
        </a>
        <a href="#civic-faq-title">
          <LuCircleHelp aria-hidden="true" />
          <span>{t("সাধারণ প্রশ্ন")}</span>
        </a>
      </nav>

      <CivicTrust
        data={hasStatistics ? statistics : null}
        isDemo={fictional}
        cachedAt={summary.stale ? summary.retrievedAt : null}
      />
      <CivicHowAndFaq />
    </div>
  );
}
