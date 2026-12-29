"use client";
import { InstallApp, MappingFeedback } from "./components/ServiceHelp";

import { usePlaceLabel, useTranslations, useLanguage } from "./language";
import {
  CommunityConfidence,
  CommunityReportHistory,
} from "./components/CommunityReports";
import {
  NoticeProvenance,
  NoticeSourcePanel,
} from "./components/NoticeEvidence";
import { formatNumber } from "./bangla";
import { LuArrowRight, LuCalendar, LuChevronDown, LuRefreshCw } from "./icons";
import { shortTime } from "./client";
import { AreaFinder } from "./components/AreaFinder";
import { NeighborhoodPulseStory } from "./components/NeighborhoodPulseStory";
import { RegionalMap } from "./components/RegionalMap";
import { DistrictList, SylhetDistrictMap } from "./verdict/SylhetDistrictMap";
import { AreaAtAGlance } from "./components/AreaAtAGlance";
import { QuickReport } from "./components/QuickReport";
import { LiveAreaStatus } from "./components/LiveAreaStatus";
import {
  CivicTrust,
  CivicNoticeCard,
  CivicHowAndFaq,
} from "./components/CivicHomeSections";
import {
  EvidenceBadge,
  SectionHeading,
  Button,
  ButtonLink,
  RecordCard,
} from "./components/ui";
import { Link, useSearchParams } from "./navigation";
import { NearbyVillageDirectory } from "./verdict/NearbyVillageDirectory";
import { NearbyWardCompare } from "./verdict/NearbyWardCompare";
import { useOverviewData } from "./overview-data";

const labels: Record<string, string> = {
  mixed: "মিশ্র রিপোর্ট",
  interruptions_reported: "বিভ্রাটের রিপোর্ট আছে",
  restoration_reports: "বিদ্যুৎ আছে বলে রিপোর্ট এসেছে",
  no_recent_reports: "সাম্প্রতিক পর্যবেক্ষণ নেই",
};

import { WardShortcuts, useVerifiedWards } from "./components/ElectricityFacts";

function ReportWards() {
  return <WardShortcuts wards={useVerifiedWards()} />;
}

export function ServiceDirectory() {
  const { locale } = useLanguage();
  const bn = locale === "bn";

  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const [params, setParams] = useSearchParams();
  const villageQuery = params.get("village")?.trim() ?? "";
  const {
    selection,
    selected,
    page,
    refreshing,
    board,
    notices,
    summary,
    snapshot,
    communityFresh,
    target,
    source,
    failed,
    refresh,
  } = useOverviewData(params);
  const fictional =
    process.env.NEXT_PUBLIC_DEMO_INSTANCE === "true" ||
    snapshot?.instance_mode === "demo";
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

  const sections = [
    ["find", bn ? "এলাকা খুঁজুন" : "Find an area"],
    ["reports", bn ? "রিপোর্ট" : "Reports"],
    ["notices", bn ? "নোটিশ" : "Notices"],
    ["map", bn ? "মানচিত্র" : "Map"],
    ["help", bn ? "সহায়তা" : "Help"],
  ];
  const section =
    sections.find(([key]) => key === params.get("section"))?.[0] ?? "find";
  return (
    <div className="service-directory">
      <h1>{bn ? "সব সেবা" : "All services"}</h1>
      <nav
        className="service-switch"
        aria-label={bn ? "সেবা বাছুন" : "Choose a service"}
      >
        {sections.map(([key, label]) => {
          const query = new URLSearchParams(params);
          query.set("section", key);
          query.delete("page");
          return (
            <Link
              key={key}
              to={"/services?" + query}
              aria-current={key === section ? "page" : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      {section === "find" && (
        <>
          <AreaFinder cities={summary.data?.quick_cities} />
          <section className="panel nearby-place-columns">
            <NearbyWardCompare
              en={!bn}
              selectedId={
                selection.area?.kind === "ward" ? selection.area.id : undefined
              }
            />
            <NearbyVillageDirectory
              key={villageQuery}
              en={!bn}
              query={villageQuery}
              onClear={() =>
                setParams((previous) => {
                  previous.delete("village");
                  return previous;
                })
              }
            />
          </section>
        </>
      )}
      {section === "reports" && (
        <>
          <ReportWards />
          {!selected && (
            <div className="panel">
              <h2>{bn ? "আপনার এলাকার রিপোর্ট" : "Your area reports"}</h2>
              <Button
                className="btn-primary"
                disabled={selection.loading}
                onClick={(e) => selection.open(e.currentTarget)}
              >
                {t("এলাকা বাছুন")}
              </Button>
            </div>
          )}
          {selected && (
            <section
              id="quick-report"
              className="home-report-section"
              tabIndex={-1}
              aria-label={t("নিজের সংযোগের অবস্থা জানান")}
            >
              <QuickReport
                key={selected}
                onReport={() => board.refresh()}
                compact
              />
            </section>
          )}

          {/* 3. Area status (shown when loading or area selected — avoids duplicate empty prompt) */}
          {(resolvingArea || selected) && (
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
                    {placeLabel(
                      snapshot?.area.name_bn,
                      snapshot?.area.name_en,
                    ) || t("এলাকার অবস্থা")}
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
                              {shortTime(
                                snapshot.community.window_start,
                              )} → {shortTime(snapshot.community.window_end)}
                            </p>
                            <dl className="home-counts">
                              <div>
                                <dt>{t("নেই / এখনো আসেনি")}</dt>
                                <dd>
                                  {formatNumber(
                                    snapshot.community.without_power,
                                  )}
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
              )}
            </section>
          )}
        </>
      )}
      {section === "notices" && (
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
              (failed ||
                noData ||
                target.error ||
                (!pending && !hasNotices)) && (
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
      )}
      {section === "map" && (
        <RegionalMap snapshot={snapshot} fresh={communityFresh}>
          <div className="verdict-map-card">
            <p>
              {bn
                ? "এলাকার রিপোর্ট দেখতে মানচিত্র বা তালিকা থেকে বাছুন। এটি বিদ্যুৎ সরবরাহের সীমানা নয়।"
                : "Select a region on the map or list for reports. These are not utility boundaries."}
            </p>
            <DistrictList />
            <SylhetDistrictMap />
          </div>
        </RegionalMap>
      )}
      {(section === "help" || section === "find") && (
        <MappingFeedback en={!bn} />
      )}
      {section === "help" && (
        <>
          <InstallApp en={!bn} />
          <CivicHowAndFaq />
        </>
      )}
    </div>
  );
}
