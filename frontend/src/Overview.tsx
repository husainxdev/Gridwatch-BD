import { usePlaceLabel, useTranslations } from "./language";
import {
  CommunityConfidence,
  CommunityReportBadge,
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
  LuArrowRight,
  LuBookOpen,
  LuCalendar,
  LuCircleHelp,
  LuLayoutGrid,
  LuRefreshCw,
  LuShield,
  LuZap,
} from "./icons";
import { shortTime } from "./client";
import { HomeAreaSearch } from "./components/HomeAreaSearch";
import { QuickReport } from "./components/QuickReport";
import { AreaControl } from "./components/AreaControl";
import { useSelectedArea } from "./selected-area";
import {
  CivicTrust,
  CivicQuickAccess,
  CivicNoticeCard,
  CivicNoticeEmpty,
  CivicHowAndFaq,
  type HomeSummary,
} from "./components/CivicHomeSections";
import {
  Card,
  EmptyState,
  EvidenceBadge,
  PageHeading,
  SectionHeading,
  Button,
  ButtonLink,
  RecordCard,
} from "./components/ui";
import { Link, useSearchParams } from "./navigation";
import { usePolling } from "./polling";
import { useSession } from "./session";

const labels: Record<string, string> = {
  mixed: "মিশ্র রিপোর্ট",
  interruptions_reported: "বিভ্রাটের রিপোর্ট আছে",
  restoration_reports: "বিদ্যুৎ আছে বলে রিপোর্ট এসেছে",
  no_recent_reports: "সাম্প্রতিক পর্যবেক্ষণ নেই",
};

export function Overview() {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const selection = useSelectedArea();
  const selected = selection.loading ? "" : (selection.area?.id ?? "");
  const requestedPage = Number(params.get("page") || 1);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage >= 1
      ? requestedPage
      : 1;
  const [headlinePaused, setHeadlinePaused] = useState(false);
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
  const fictional = demo || snapshot?.instance_mode === "demo";
  const target = selected ? board : notices;
  const source = selected
    ? snapshot?.notice_source_status
    : notices.data?.source_status;
  const failed = Boolean(target.error) || source?.state === "fetch_failed";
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
  const dashboard = selected
    ? `/dashboard?location_id=${encodeURIComponent(selected)}`
    : "/dashboard";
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
          <p className="civic-hero-eyebrow">
            <LuShield aria-hidden="true" />
            {t("উৎস দেখে জানুন, সময় মিলিয়ে চলুন")}
          </p>
          <PageHeading
            id="home-title"
            aria-label={t("আপনার এলাকার বিদ্যুতের খবর")}
          >
            <span>{t("আপনার এলাকার ")}</span>
            <span
              className="hero-title-cycle"
              aria-hidden="true"
              data-paused={headlinePaused}
            >
              <span>{t("বিদ্যুতের খবর")}</span>
              <span>{t("বিভ্রাটের নোটিশ")}</span>
              <span>{t("বিদ্যুৎ সূচি")}</span>
            </span>
          </PageHeading>
          <p className="civic-tagline">
            {t("শুধু নোটিশ নয়, আপনার দিনের পরিকল্পনা।")}
          </p>
          <HomeAreaSearch cities={summary.data?.quick_cities ?? []} />
          <div className="hero-secondary-actions">
            <Link className="btn btn-outline civic-report-link" to={dashboard}>
              <LuZap aria-hidden="true" />
              {user ? t("আমার সংযোগের রিপোর্ট") : t("প্রবেশ করে রিপোর্ট দিন")}
            </Link>
            <Button
              type="button"
              className="btn-outline hero-title-toggle"
              onClick={() => setHeadlinePaused((paused) => !paused)}
            >
              {headlinePaused ? t("শিরোনাম চালু করুন") : t("শিরোনাম থামান")}
            </Button>
          </div>
        </div>
        <nav className="home-section-nav" aria-label={t("এই পাতায় দ্রুত যান")}>
          <p>{t("দ্রুত যান")}</p>
          <a href="#area-overview">
            <LuBookOpen aria-hidden="true" />
            <span>{t("সাম্প্রতিক নোটিশ")}</span>
            <LuArrowRight className="shortcut-arrow" aria-hidden="true" />
          </a>
          <Link to={activities}>
            <LuCalendar aria-hidden="true" />
            <span>{t("কাজের পরিকল্পনা")}</span>
            <LuArrowRight className="shortcut-arrow" aria-hidden="true" />
          </Link>
          <a href="#civic-how-title">
            <LuLayoutGrid aria-hidden="true" />
            <span>{t("কীভাবে কাজ করে")}</span>
            <LuArrowRight className="shortcut-arrow" aria-hidden="true" />
          </a>
          <a href="#civic-faq-title">
            <LuCircleHelp aria-hidden="true" />
            <span>{t("সাধারণ প্রশ্ন")}</span>
            <LuArrowRight className="shortcut-arrow" aria-hidden="true" />
          </a>
        </nav>
      </section>
      <AreaControl />
      <QuickReport key={selected} onReport={() => board.refresh()} />
      <CivicTrust
        data={hasStatistics ? statistics : null}
        isDemo={fictional}
        cachedAt={summary.stale ? summary.retrievedAt : null}
      />
      <CivicQuickAccess activities={activities} />
      <section
        id="area-overview"
        className="home-board civic-section"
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
        {(noData || target.error || (!pending && target.data)) && (
          <NoticeSourcePanel
            source={source}
            empty={noData}
            failed={failed || (noData && Boolean(summary.error))}
            onRetry={() => void refresh()}
            retrying={refreshing}
          />
        )}
        {target.loading && !failed && (
          <div role="status" className="civic-loading">
            <span>{t("প্রকাশিত তথ্য লোড হচ্ছে…")}</span>
            <div className="civic-skeleton" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
          </div>
        )}
        {target.stale && target.data && !failed && (
          <p role="status" className="freshness-warning">
            {t(
              "আগের সংগ্রহ করা তথ্য দেখানো হচ্ছে; নিচের উৎস ও পর্যবেক্ষণের সময় মিলিয়ে নিন।",
            )}
          </p>
        )}
        {selected && snapshot && !noData && (
          <div className={board.stale ? "outdated" : ""}>
            {!snapshot.available && (
              <p role="status">
                {t(
                  "এলাকার যাচাই বর্তমানে উপলব্ধ নয়; নতুন রিপোর্টের আগে যাচাইকৃত এলাকা বাছুন।",
                )}
              </p>
            )}
            <div className="home-evidence-grid">
              <Card
                title={t("কমিউনিটির পর্যবেক্ষণ")}
                className="community-evidence"
              >
                <CommunityReportBadge />
                <EvidenceBadge>
                  {t("এলাকার বিদ্যুৎ অবস্থা: অজানা")}
                </EvidenceBadge>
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
                    <dd>{formatNumber(snapshot.community.without_power)}</dd>
                  </div>
                  <div>
                    <dt>{t("আছে বলে রিপোর্ট")}</dt>
                    <dd>{formatNumber(snapshot.community.with_power)}</dd>
                  </div>
                  <div>
                    <dt>{t("স্বতন্ত্র রিপোর্টকারী")}</dt>
                    <dd>{formatNumber(snapshot.community.unique_reporters)}</dd>
                  </div>
                </dl>
                <CommunityConfidence summary={snapshot.community} />
                <p>
                  {t("সর্বশেষ পর্যবেক্ষণ:")}{" "}
                  {snapshot.community.latest_observed_at
                    ? shortTime(snapshot.community.latest_observed_at)
                    : t("সময়ের সীমায় কোনো রিপোর্ট নেই")}
                </p>
                <ButtonLink className="btn-primary" to={dashboard}>
                  {t("নিজের সংযোগের খবর দিন")}
                </ButtonLink>
              </Card>
              <Card title={t("আজ ও আগামী সাত দিনের ঘোষণা")}>
                <p className="hint">
                  {t(
                    "বাংলাদেশ সময়। নির্ধারিত শেষ সময় পেরোনো বিদ্যুৎ ফেরার প্রমাণ নয়।",
                  )}
                </p>
                {!snapshot.schedules.items.length && (
                  <EmptyState
                    title={t("এই সময়ের জন্য সংরক্ষিত ঘোষণা নেই")}
                    action={{ label: t("নোটিশ দেখুন"), to: "/notices" }}
                  >
                    {t(
                      "বিদ্যুৎ থাকার নিশ্চয়তা নয়। পুরোনো প্রকাশিত নোটিশ নোটিশ পাতায় পাবেন।",
                    )}
                  </EmptyState>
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
              </Card>
            </div>
            <CommunityReportHistory
              key={snapshot.area.id}
              snapshot={snapshot}
            />
          </div>
        )}
        {!selection.loading && !selected && notices.data && (
          <>
            {!notices.data.items.length && !failed && !noData && (
              <CivicNoticeEmpty />
            )}
            {notices.data.items.length > 0 && (
              <div className="home-notices">
                {notices.data.items.map((notice) => (
                  <CivicNoticeCard key={notice.id} notice={notice} />
                ))}
              </div>
            )}
          </>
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
      </section>
      <CivicHowAndFaq report={dashboard} signedIn={!!user} />
    </div>
  );
}
