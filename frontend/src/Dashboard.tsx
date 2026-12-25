import "./dashboard-refinement.css";
import { usePlaceLabel, useTranslations } from "./language";
import type { Activity, NoticePage } from "./evidence-types";
import { SavedAreaSwitcher } from "./components/SavedAreaSwitcher";
import { Agenda, TodayPlan, TodayStatus } from "./components/DailyPlan";
import {
  CommunityConfidence,
  CommunityReportBadge,
  CommunityReportHistory,
  ReportTimeAndArea,
  reportBrowserId,
} from "./components/CommunityReports";
import { NoticeCard } from "./components/NoticeCard";
import { NoticeProvenance, SourceCheckTime } from "./components/NoticeEvidence";
import {
  ResultRegion,
  SkeletonLine,
  SkeletonMessage,
} from "./components/Skeleton";
import { formatNumber } from "./bangla";
import { AreaControl } from "./components/AreaControl";
import {
  LiveAreaStatus,
  useCommunityFreshness,
} from "./components/LiveAreaStatus";
import { useSelectedArea } from "./selected-area";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "./navigation";
import {
  LuActivity,
  LuArrowDown,
  LuCalendar,
  LuClock,
  LuLoaderCircle,
  LuRefreshCw,
  LuSlash,
  LuUsers,
  LuZap,
} from "./icons";
import toast from "react-hot-toast";
import { ApiError, api, randomUuid, shortTime } from "./client";
import type { DashboardStatus, Episode } from "./evidence-types";
import { useSession } from "./session";
import { usePolling } from "./polling";
import {
  Card,
  Badge,
  ButtonLink,
  EmptyState,
  Button,
  Field,
  TextInput,
  PageHeading,
  Surface,
  SectionHeading,
  PageBanner,
} from "./components/ui";
import { EvidenceCard } from "./components/EvidenceCard";

const kinds: Record<string, string> = {
  power_off: "বিদ্যুৎ নেই",
  power_back: "বিদ্যুৎ আছে",
  still_off: "আমার এখনো আসেনি",
};
const reportIcons: Record<string, typeof LuZap> = {
  power_off: LuSlash,
  power_back: LuZap,
};
const communityLabels: Record<string, string> = {
  no_recent_reports: "সাম্প্রতিক রিপোর্ট নেই",
  interruptions_reported: "বিভ্রাটের রিপোর্ট আছে",
  mixed: "মিশ্র রিপোর্ট — কারও ফিরেছে, কারও নেই",
  restoration_reports: "বিদ্যুৎ আছে বলে রিপোর্ট এসেছে",
};
function elapsed(episode: Episode, t: import("./locale").Translate) {
  if (episode.duration_seconds === null) return t("শুরুর সময় অজানা");
  const minutes = Math.floor(episode.duration_seconds / 60);
  return t(
    "{0} ঘণ্টা {1} মিনিট",
    formatNumber(Math.floor(minutes / 60)),
    formatNumber(minutes % 60),
  );
}
export function DashboardView({
  renderExtra,
}: {
  renderExtra: (id: string) => ReactNode;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const { user } = useSession();
  const uid = user!.id;
  const selection = useSelectedArea();
  const selected = selection.loading ? "" : selection.area?.id || "";
  const [pagination, setPagination] = useState({ area: "", page: 1 });
  const page = pagination.area === selected ? pagination.page : 1;
  const setPage = (page: number) => setPagination({ area: selected, page });
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [note, setNote] = useState("");
  const mounted = useRef(true);
  const currentArea = useRef(selected);
  const refreshSequence = useRef(0);
  currentArea.current = selected;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setActionError("");
    setNote("");
  }, [selected]);
  const dashboard = usePolling<DashboardStatus>(
    selected ? `/api/dashboard?location_id=${selected}&page=${page}` : null,
    uid,
  );
  const reminders = usePolling<{ items: Activity[] }>(
    selected
      ? `/api/activities/reminders?location_id=${encodeURIComponent(selected)}`
      : null,
    uid,
  );
  const latestNotices = usePolling<NoticePage>(
    selected
      ? `/api/notices?location_id=${selected}&page_size=3&include_schedule=true`
      : null,
    "public",
  );
  const tasks = usePolling<{ items: Activity[]; total: number }>(
    selected ? `/api/activities?location_id=${selected}&page_size=5` : null,
    uid,
  );
  const [changingReminder, setChangingReminder] = useState(false);
  async function changeReminder(task: Activity) {
    if (changingReminder) return;
    setChangingReminder(true);
    try {
      await api(`/api/activities/${task.id}/reminder`, {
        method: "PUT",
        body: JSON.stringify({
          enabled: !task.reminder_enabled,
          version: task.version,
        }),
      });
      await Promise.all([
        tasks.refresh(),
        reminders.refresh(),
        dashboard.refresh(),
      ]);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setChangingReminder(false);
    }
  }
  const data = dashboard.data;
  const communityFresh = useCommunityFreshness(
    data?.community,
    dashboard.stale || data?.available === false,
  );
  useEffect(() => {
    if (selected && (dashboard.status === 404 || data?.available === false))
      selection.refresh();
  }, [selected, dashboard.status, data?.available, selection.refresh]);
  const available = !!selected && data?.available === true && !dashboard.error;
  type Payload = {
    location_id: string;
    kind: string;
    device_id?: string;
    idempotency_key: string;
    note: string;
  };
  const [pending, setPending] = useState<Payload | null>(null);
  const actionBusy = useRef(false);
  async function report(kind: string) {
    if (!available || actionBusy.current) return;
    actionBusy.current = true;
    const target = selected;
    const body =
      pending?.location_id === target && pending.kind === kind
        ? pending
        : {
            location_id: target,
            kind,
            device_id: reportBrowserId(),
            idempotency_key: randomUuid(),
            note,
          };
    setPending(body);
    setBusy(true);
    setActionError("");
    try {
      await api("/api/reports", { method: "POST", body: JSON.stringify(body) });
      if (!mounted.current || currentArea.current !== target) return;
      setPending(null);
      setNote("");
      toast.success(t("আপনার সংযোগের রিপোর্ট জমা হয়েছে"));
      await dashboard.refresh();
    } catch (e) {
      if (mounted.current && currentArea.current === target) {
        if (e instanceof ApiError && e.status >= 400 && e.status < 500)
          setPending(null);
        setActionError(
          e instanceof ApiError
            ? e.message
            : t(
                "রিপোর্ট জমা হয়েছে কি না নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।",
              ),
        );
      }
    } finally {
      actionBusy.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function refreshDashboard() {
    const request = ++refreshSequence.current;
    setRefreshing(true);
    try {
      await Promise.all([
        dashboard.refresh(),
        latestNotices.refresh(),
        tasks.refresh(),
      ]);
    } finally {
      if (mounted.current && refreshSequence.current === request)
        setRefreshing(false);
    }
  }
  const stale = dashboard.stale;
  const episode = data?.personal.episode;
  const own = data?.personal.latest_report;
  const personalStatus = data?.personal.status_label;
  const showMixed = data?.personal.mixed_with_community;
  const communityScale = Math.max(
    1,
    ...Object.values(data?.community.counts ?? {}),
  );
  const loading =
    selection.loading || Boolean(selected && !data && dashboard.loading);
  const firstName = user?.display_name.trim().split(/\s+/)[0] ?? "";
  const [greeting, setGreeting] = useState("স্বাগতম");
  useEffect(() => {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka",
        hour: "2-digit",
        hourCycle: "h23",
      }).format(new Date()),
    );
    setGreeting(
      hour < 12 ? "শুভ সকাল" : hour < 17 ? "শুভ অপরাহ্ণ" : "শুভ সন্ধ্যা",
    );
  }, []);
  const plan = data?.today_plan;
  const knownNoticeState = data?.notice_source_status.state;
  const noticesKnown =
    knownNoticeState === "no_notices" || knownNoticeState === "verified_notice";
  const reminderSet =
    !!tasks.data?.items.some((task) => task.reminder_enabled) ||
    !!reminders.data?.items.length;
  const onboarding =
    !selection.loading && (!selected || tasks.data?.total === 0);
  return (
    <div className="dashboard-view">
      <div className="personal-grid">
        <div className="personal-day">
          <PageBanner
            className="dashboard-heading"
            aria-labelledby="dashboard-title"
          >
            <div className="day-context">
              <p className="eyebrow">{t("ব্যক্তিগত ড্যাশবোর্ড")}</p>
              <AreaControl showSaved={false} />
            </div>
            <PageHeading id="dashboard-title">
              {t(greeting)}, {firstName}
            </PageHeading>
          </PageBanner>
          <span className="sr-only" role="status">
            {refreshing ? t("রিপোর্ট ও ইতিহাস হালনাগাদ হচ্ছে…") : ""}
          </span>
          <p className="day-caption">
            {t(
              "সংরক্ষিত এলাকার মধ্যে এক ক্লিকেই বদল করুন এবং আজকের পরিকল্পনা দেখুন।",
            )}
          </p>
          {selected && data?.today_plan && <Agenda plan={data.today_plan} />}
        </div>
        <SavedAreaSwitcher expanded key={uid} account={uid} />
      </div>
      <div className="day-tools">
        {(selected || loading) && (
          <TodayPlan
            plan={data?.today_plan}
            loading={loading}
            failed={!!dashboard.error}
          />
        )}
        <div className="personal-side">
          <div className="dashboard-empty-strip">
            <div className="report-refresh">
              {" "}
              <Button
                type="button"
                className="dashboard-refresh"
                aria-busy={refreshing}
                onClick={() => void refreshDashboard()}
              >
                {refreshing ? (
                  <LuLoaderCircle
                    className="dashboard-spinner"
                    aria-hidden="true"
                  />
                ) : (
                  <LuRefreshCw aria-hidden="true" />
                )}
                {t("হালনাগাদ করুন")}
              </Button>
              {data && (
                <p className="dashboard-check-time">
                  {t("সর্বশেষ খোঁজা:")}{" "}
                  <SourceCheckTime
                    value={data.notice_source_status.checked_at}
                  />
                </p>
              )}
            </div>
            <strong>
              <LuUsers aria-hidden="true" />
              {t("সাম্প্রতিক রিপোর্ট")}
            </strong>
            <span aria-live="polite">
              {dashboard.loading && !data ? (
                <SkeletonLine />
              ) : data &&
                communityFresh &&
                data.community.unique_reporters > 0 &&
                data.community.latest_observed_at ? (
                t(
                  "{0} জন খবর দিয়েছেন · শেষ রিপোর্ট {1}",
                  formatNumber(data.community.unique_reporters),
                  shortTime(data.community.latest_observed_at),
                )
              ) : (
                t("এখনো তথ্য নেই")
              )}
            </span>
            <div className="inline-actions">
              <Button
                className="btn-outline"
                onClick={(event) => selection.open(event.currentTarget)}
              >
                {t("সংরক্ষিত এলাকা")}
              </Button>
              <a href="#emergency-contact">{t("জরুরি কল")}</a>
            </div>
          </div>
        </div>
      </div>
      {selected && (
        <LiveAreaStatus
          summary={data?.community}
          fresh={communityFresh}
          areaStatus={data?.area_status}
          isStale={dashboard.stale || Boolean(data?.is_stale)}
          loading={dashboard.loading}
        />
      )}
      <nav className="inline-actions" aria-label={t("দ্রুত কাজ")}>
        <ButtonLink className="btn-primary" to="/activities#task-form">
          {t("নতুন কাজ যোগ করুন")}
        </ButtonLink>
        <ButtonLink className="btn-outline" to="/notices">
          {t("নোটিশ দেখুন")}
        </ButtonLink>
        <ButtonLink
          className="btn-outline"
          to="/dashboard#dashboard-connection"
        >
          {t("রিপোর্ট করুন")}
        </ButtonLink>
      </nav>
      {onboarding && (
        <Card title={t("শুরু করার তিনটি কাজ")}>
          <p>
            {t("৩ এর মধ্যে")}{" "}
            {formatNumber(
              Number(!!selected) +
                Number(!!tasks.data?.total) +
                Number(reminderSet),
            )}{" "}
            {t("সম্পন্ন")}
          </p>
          <ul>
            <li>
              {selected ? t("সম্পন্ন · ") : ""}
              {t("এলাকা যোগ করুন")}
            </li>
            <li>
              {tasks.data?.total ? t("সম্পন্ন · ") : ""}
              {t("প্রথম কাজ যোগ করুন")}
            </li>
            <li>
              {reminderSet ? t("সম্পন্ন · ") : ""}
              {t("স্মরণিকা চালু করুন")}
            </li>
          </ul>
        </Card>
      )}
      {(actionError || dashboard.error) && (
        <div className="alert alert-error section-gap" role="alert">
          <span>
            {actionError || dashboard.error}
            {dashboard.error &&
              !actionError &&
              data &&
              t(" — পুরোনো তথ্য থাকতে পারে; শূন্য ধরে নেবেন না।")}
          </span>
          {dashboard.error && !actionError && (
            <Button
              type="button"
              className="btn-outline"
              onClick={() => void dashboard.refresh()}
            >
              {t("আবার চেষ্টা করুন")}
            </Button>
          )}
        </div>
      )}
      {!selection.loading && !selected && (
        <EmptyState
          title={t("আগে এলাকা বেছে নিন")}
          action={{
            label: t("এলাকা নির্বাচন করুন"),
            onClick: (event) => selection.open(event.currentTarget),
          }}
        >
          {t("এলাকা বাছলে নিজের সংযোগের রিপোর্ট ও ঘোষিত সময়সূচি দেখতে পাবেন।")}
        </EmptyState>
      )}
      {loading && (
        <SkeletonMessage>
          {dashboard.phase === "waking_backend"
            ? t("সার্ভার চালু হচ্ছে, একটু অপেক্ষা করুন…")
            : t("ড্যাশবোর্ডের তথ্য লোড হচ্ছে…")}
        </SkeletonMessage>
      )}
      {(selected || loading) && (
        <>
          <TodayStatus
            plan={data?.today_plan}
            source={data?.notice_source_status}
            failed={!!dashboard.error}
            loading={loading}
          />
          <div className="dashboard-stat-grid">
            <Card title={t("আজকের ঘোষিত লোডশেডিং")}>
              {loading ? (
                <SkeletonLine />
              ) : plan &&
                (noticesKnown ||
                  plan.entries.some((item) => item.kind === "outage")) ? (
                formatNumber(
                  plan.entries.filter((item) => item.kind === "outage").length,
                ) + t("টি ঘোষণা")
              ) : (
                t("এখনো তথ্য নেই")
              )}
            </Card>
            <Card title={t("পরবর্তী নোটিশ")}>
              {loading ? (
                <SkeletonLine />
              ) : plan?.upcoming ? (
                shortTime(plan.upcoming.starts_at)
              ) : (
                t("এখনো তথ্য নেই")
              )}
            </Card>
            <Card title={t("আমার কাজের সংঘাত")}>
              {loading ? (
                <SkeletonLine />
              ) : plan && noticesKnown ? (
                formatNumber(
                  plan.entries.filter(
                    (item) => item.clash_status === "conflict",
                  ).length,
                ) + t("টি কাজ")
              ) : (
                t("এখনো তথ্য নেই")
              )}
            </Card>
            <Card title={t("এলাকার স্থিতিশীলতা")}>
              {t("পর্যাপ্ত তথ্য নেই")}
            </Card>
          </div>
        </>
      )}
      {!!reminders.data?.items.length && (
        <Card title={t("কাজের স্মরণিকা")}>
          <ul>
            {reminders.data.items.map((item) => (
              <li key={item.id}>
                {item.title} · {shortTime(item.starts_at)}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {selected && (
        <div className="dashboard-record-grid">
          <Card title={t("সাম্প্রতিক নোটিশ")}>
            {latestNotices.loading && (
              <SkeletonMessage>
                {latestNotices.phase === "waking_backend"
                  ? t("সার্ভার চালু হচ্ছে, একটু অপেক্ষা করুন…")
                  : t("নোটিশ লোড হচ্ছে…")}
              </SkeletonMessage>
            )}
            {latestNotices.error && (
              <div role="alert">
                <p>{t(latestNotices.error)}</p>
                <Button
                  type="button"
                  className="btn-outline"
                  onClick={() => void latestNotices.refresh()}
                >
                  {t("আবার চেষ্টা করুন")}
                </Button>
              </div>
            )}
            {latestNotices.data?.items.map((notice) => (
              <NoticeCard key={notice.id} notice={notice} />
            ))}
            {!latestNotices.error && latestNotices.data?.total === 0 && (
              <EmptyState
                title={t("সাম্প্রতিক নোটিশ নেই")}
                action={{ label: t("নোটিশ দেখুন"), to: "/notices" }}
              >
                {t("এলাকার উৎস ও আগের ঘোষণাগুলো নোটিশ পেজে দেখা যাবে।")}
              </EmptyState>
            )}
          </Card>
          <Card title={t("সংরক্ষিত কাজ ও স্মরণিকা")}>
            {tasks.loading && <SkeletonLine />}
            {tasks.error && (
              <div role="alert">
                <p>{t(tasks.error)}</p>
                <Button
                  type="button"
                  className="btn-outline"
                  onClick={() => void tasks.refresh()}
                >
                  {t("আবার চেষ্টা করুন")}
                </Button>
              </div>
            )}
            {tasks.data?.items.map((task) => (
              <Surface as="div" key={task.id} className="record">
                <strong>{task.title}</strong>
                <p>
                  {shortTime(task.starts_at)} — {shortTime(task.ends_at)}
                </p>
                {task.status_label && <Badge>{t(task.status_label)}</Badge>}
                <Button
                  type="button"
                  className="btn-outline"
                  aria-pressed={task.reminder_enabled}
                  disabled={changingReminder}
                  onClick={() => void changeReminder(task)}
                >
                  {task.reminder_enabled
                    ? t("স্মরণিকা বন্ধ করুন")
                    : t("স্মরণিকা চালু করুন")}
                </Button>
              </Surface>
            ))}
            {!tasks.error && tasks.data?.total === 0 && (
              <EmptyState
                title={t("এখনো কাজ সংরক্ষিত নেই")}
                action={{
                  label: t("নতুন কাজ যোগ করুন"),
                  to: "/activities#task-form",
                }}
              >
                {t("কাজ যোগ করলে ঘোষিত সময়ের সঙ্গে তার মিল দেখতে পাবেন।")}
              </EmptyState>
            )}
            {!!tasks.data?.total && (
              <ButtonLink className="btn-outline" to="/activities">
                {t("সব কাজ দেখুন")}
              </ButtonLink>
            )}
          </Card>
        </div>
      )}
      {(data || loading) && (
        <div className="dashboard-summary">
          <nav
            className="dashboard-shortcuts"
            aria-label={t("ড্যাশবোর্ডের বিভাগ")}
          >
            <a
              href={data ? "#dashboard-connection" : undefined}
              className="dashboard-shortcut area-connection"
            >
              <LuActivity aria-hidden="true" />
              <span>{t("আমার সংযোগ")}</span>
              <strong key={t(personalStatus)}>
                {loading ? <SkeletonLine width="medium" /> : t(personalStatus)}
              </strong>
              <LuArrowDown className="shortcut-arrow" aria-hidden="true" />
            </a>
            <a
              href={data ? "#dashboard-community" : undefined}
              className="dashboard-shortcut area-community"
            >
              <LuUsers aria-hidden="true" />
              <span>{t("সাম্প্রতিক রিপোর্টকারী")}</span>
              <strong key={data?.community.unique_reporters}>
                {loading ? (
                  <SkeletonLine width="short" />
                ) : (
                  formatNumber(data?.community.unique_reporters)
                )}
              </strong>
              <LuArrowDown className="shortcut-arrow" aria-hidden="true" />
            </a>
            <a
              href={data ? "#dashboard-schedules" : undefined}
              className="dashboard-shortcut area-schedules"
            >
              <LuCalendar aria-hidden="true" />
              <span>{t("ঘোষিত সময়সূচি · ৭ দিন")}</span>
              <strong key={data?.schedules.total}>
                {loading ? (
                  <SkeletonLine width="short" />
                ) : (
                  formatNumber(data?.schedules.total)
                )}
              </strong>
              <LuArrowDown className="shortcut-arrow" aria-hidden="true" />
            </a>
            <a
              href={data ? "#dashboard-history" : undefined}
              className="dashboard-shortcut area-history"
            >
              <LuClock aria-hidden="true" />
              <span>{t("আমার সাম্প্রতিক রিপোর্ট")}</span>
              <strong key={data?.personal.recent.length}>
                {loading ? (
                  <SkeletonLine width="short" />
                ) : (
                  formatNumber(data?.personal.recent.length)
                )}
              </strong>
              <LuArrowDown className="shortcut-arrow" aria-hidden="true" />
            </a>
          </nav>
        </div>
      )}
      <div className="dashboard-area-content" aria-busy={loading || undefined}>
        {loading && <DashboardSkeleton />}
        {data && (
          <div className="dashboard-main">
            <div
              id="dashboard-connection"
              tabIndex={-1}
              className="dashboard-evidence-grid"
            >
              <EvidenceCard
                title={t("আমার সংযোগ")}
                type={t("ব্যক্তিগত রিপোর্ট")}
                publisher={t("আপনার নিজের পর্যবেক্ষণ")}
                observedAt={own?.observed_at}
                updatedAt={own?.created_at}
                updateLabel={t("আপনার রিপোর্ট জমার সময়")}
                scope={t("শুধু আপনার সংযোগ; এলাকার সামগ্রিক সিদ্ধান্ত নয়।")}
                stale={stale}
              >
                <CommunityReportBadge />
                {own && (
                  <p className="hint">
                    {t("আপনার সর্বশেষ পর্যবেক্ষণ: ")}
                    <ReportTimeAndArea report={own} />
                  </p>
                )}
                <p className="personal-state">{t(personalStatus)}</p>
                {episode && (
                  <div className="episode-timer">
                    <p>
                      {episode.is_open
                        ? t("আপনার বিভ্রাট এখনো বন্ধ করা হয়নি")
                        : t("আপনার ব্যক্তিগত পুনঃসংযোগ রেকর্ড হয়েছে")}
                    </p>
                    <strong data-testid="episode-duration">
                      {elapsed(episode, t)}
                    </strong>
                    <p>
                      {episode.started_at
                        ? t(
                            "আপনার রিপোর্ট করা শুরু থেকে · {0}",
                            shortTime(episode.started_at),
                          )
                        : t("শুরুর সময় অজানা — সময়কাল অনুমান করা হয়নি।")}
                    </p>
                    {episode.ended_at && (
                      <p>
                        {t("আপনার বিদ্যুৎ ফেরার পর্যবেক্ষণ:")}{" "}
                        {shortTime(episode.ended_at)}
                      </p>
                    )}
                  </div>
                )}
                {showMixed && (
                  <p className="mixed-evidence" role="status">
                    {t(
                      "অন্যদের বিদ্যুৎ ফেরার রিপোর্ট এসেছে, আপনার বিভ্রাট এখনো খোলা। আপনার সংযোগের খবর দিন; এতে গৃহস্থালি ত্রুটি নির্ণয় করা হচ্ছে না।",
                    )}
                  </p>
                )}
                <div className="dashboard-report-box">
                  <h3>{t("সংযোগের খবর দিন")}</h3>
                  <Field>
                    {t("ব্যক্তিগত মন্তব্য (ঐচ্ছিক)")}
                    <TextInput
                      className="input-bordered"
                      maxLength={160}
                      disabled={busy}
                      readOnly={pending?.location_id === selected}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Field>
                  <div
                    className="report-actions one-tap-report-buttons"
                    aria-busy={busy}
                  >
                    {(["power_off", "power_back"] as const).map((kind) => {
                      const Icon = reportIcons[kind];
                      return (
                        <Button
                          type="button"
                          className={`dashboard-report-button ${kind}`}
                          key={kind}
                          disabled={busy || !available}
                          onClick={() => void report(kind)}
                        >
                          <Icon aria-hidden="true" />
                          {t(kinds[kind])}
                        </Button>
                      );
                    })}
                  </div>
                  {busy && <p role="status">{t("রিপোর্ট জমা হচ্ছে…")}</p>}
                  {pending?.location_id === selected && (
                    <p className="hint">
                      {t(
                        "একই বোতাম আবার চাপলে আগের সময় ও মন্তব্যসহ একই অনুরোধ পাঠানো হবে। ফল নিশ্চিত না হওয়া পর্যন্ত মন্তব্য অপরিবর্তিত থাকবে।",
                      )}
                    </p>
                  )}
                </div>
              </EvidenceCard>
              <div id="dashboard-community" tabIndex={-1}>
                <EvidenceCard
                  title={t("এলাকার সাম্প্রতিক পর্যবেক্ষণ")}
                  type={t("কমিউনিটির রিপোর্ট")}
                  publisher={t(
                    "স্বতন্ত্র ব্যবহারকারীদের ব্যক্তিগত সংযোগের পর্যবেক্ষণ",
                  )}
                  observedAt={data.community.latest_observed_at}
                  updatedAt={data.community.latest_observed_at}
                  updateLabel={t("সর্বশেষ প্রযোজ্য পর্যবেক্ষণ")}
                  scope={t(
                    "প্রতি ব্যক্তির সর্বশেষ গৃহীত পর্যবেক্ষণ; এটি সরকারি বা এলাকা জুড়ে নিশ্চিত অবস্থা নয়।",
                  )}
                  stale={stale}
                >
                  <CommunityReportBadge />
                  {!communityFresh && data.community.unique_reporters > 0 && (
                    <p className="hint">{t("আগের সংগৃহীত রিপোর্টের হিসাব")}</p>
                  )}
                  <h3>{t(communityLabels[data.community.evidence_label])}</h3>
                  <CommunityConfidence summary={data.community} />
                  <p data-testid="unique-reporters">
                    {t("স্বতন্ত্র সাম্প্রতিক রিপোর্টকারী:")}{" "}
                    {formatNumber(data.community.unique_reporters)}
                  </p>
                  <dl className="community-counts">
                    {Object.entries(kinds).map(([kind, label]) => {
                      const count = data.community.counts[kind];
                      return (
                        <div key={kind} className={kind}>
                          <dt>{t(label)}</dt>
                          <dd>
                            <span>{formatNumber(count)}</span>
                            <span
                              className="community-count-track"
                              aria-hidden="true"
                            >
                              <span
                                style={{
                                  width: `${(count / communityScale) * 100}%`,
                                }}
                              />
                            </span>
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                  <p>
                    {t("পর্যবেক্ষণের সময়সীমা:")}{" "}
                    {shortTime(data.community.window_start)} →{" "}
                    {shortTime(data.community.window_end)}
                  </p>
                  <p>
                    {t("সর্বশেষ প্রযোজ্য পর্যবেক্ষণ:")}{" "}
                    {data.community.latest_observed_at
                      ? shortTime(data.community.latest_observed_at)
                      : t("সাম্প্রতিক তথ্য নেই")}
                  </p>
                  <p className="hint">
                    {t(
                      "রিপোর্ট না থাকা বিদ্যুৎ থাকার প্রমাণ নয়। কারও বিদ্যুৎ ফেরার খবর আপনার ব্যক্তিগত বিভ্রাট বন্ধ করে না।",
                    )}
                  </p>
                </EvidenceCard>
              </div>
            </div>
            <Surface
              id="dashboard-schedules"
              tabIndex={-1}
              className="panel dashboard-schedules"
              aria-label={t("নির্বাচিত এলাকার ঘোষিত সময়সূচি")}
            >
              <SectionHeading>
                {t("আজ ও আগামী সাত দিনের ঘোষিত সময়সূচি")}
              </SectionHeading>
              <p>
                {t(
                  "পরিকল্পিত সময়; বাস্তবে বিদ্যুৎ বন্ধ বা ফেরার প্রমাণ নয়। বিদ্যুৎ বিতরণ লাইনের যাচাইকৃত মানচিত্র সংযুক্ত নেই।",
                )}
              </p>
              <ResultRegion
                label={t("এলাকার সময়সূচি")}
                className="dashboard-schedule-region"
              >
                {!data.schedules.items.length ? (
                  <EmptyState
                    title={t("এই এলাকার কোনো বিভ্রাটের সময়সূচি সংরক্ষিত নেই")}
                  >
                    {t("বিদ্যুৎ থাকবে—এমন নিশ্চয়তা এতে নেই।")}
                  </EmptyState>
                ) : (
                  data.schedules.items.map((s) => {
                    return (
                      <EvidenceCard
                        key={s.id}
                        title={s.notice.title}
                        type={t("ঘোষিত সময়সূচি")}
                        publisher={s.notice.source_name}
                        stale={stale}
                        scope={`${t(s.coverage_scope_label)} · ${s.coverage.map((x) => placeLabel(x.name_bn)).join(" / ")}`}
                      >
                        <strong className="schedule-state">
                          {t(s.status_label)}
                        </strong>
                        {s.partial_coverage && (
                          <p className="mixed-evidence">
                            {t(s.coverage_label)}
                          </p>
                        )}
                        <p>
                          {shortTime(s.starts_at)} → {shortTime(s.ends_at)}
                        </p>
                        <p>
                          {t("কারণ: ")}
                          {t(s.category_label)}
                          {t(" · সংস্করণ")} {formatNumber(s.version)}
                        </p>
                        <p>
                          {t("সময়সূচির পরিবর্তন: ")}
                          {shortTime(s.updated_at)}
                        </p>
                        <NoticeProvenance
                          notice={s.notice}
                          linkLabel={t("সম্পূর্ণ মূল নোটিশ")}
                        />
                      </EvidenceCard>
                    );
                  })
                )}
              </ResultRegion>
              <div className="pager">
                <Button
                  type="button"
                  className="btn-sm"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t("আগের সময়সূচি")}
                </Button>
                <span>
                  {t("পৃষ্ঠা ")}
                  {formatNumber(page)}
                  {t(" · মোট")} {formatNumber(data.schedules.total)}
                  {t("টি")}
                </span>
                <Button
                  type="button"
                  className="btn-sm"
                  disabled={page * 10 >= data.schedules.total}
                  onClick={() => setPage(page + 1)}
                >
                  {t("পরের সময়সূচি")}
                </Button>
                <Link to="/notices">{t("সব নোটিশ")}</Link>
              </div>
            </Surface>
            <div id="dashboard-history" tabIndex={-1}>
              <Card
                title={t("আমার সাম্প্রতিক কার্যকলাপ")}
                className="dashboard-history"
              >
                <CommunityReportBadge />
                <ResultRegion
                  label={t("সাম্প্রতিক রিপোর্ট")}
                  className="timeline-result-region"
                >
                  {data.personal.recent.length ? (
                    <ol className="dashboard-timeline">
                      {data.personal.recent.map((r) => (
                        <li className={r.kind} key={r.id}>
                          <div className="dashboard-timeline-head">
                            <strong>{t(r.kind_label)}</strong>
                            <ReportTimeAndArea report={r} />
                          </div>
                          <span className="dashboard-timeline-status">
                            {t(r.moderation_label)}
                          </span>
                          {r.note && <p>{r.note}</p>}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p>{t("এই এলাকায় নিজের কোনো রিপোর্ট নেই।")}</p>
                  )}
                </ResultRegion>
                <h3>{t("আমার সংযোগের বিভ্রাট ইতিহাস")}</h3>
                {data.personal.history.map((e) => (
                  <p key={e.id}>
                    {e.started_at
                      ? shortTime(e.started_at)
                      : t("শুরুর সময় অজানা")}{" "}
                    →{" "}
                    {e.ended_at
                      ? shortTime(e.ended_at)
                      : t("পুনঃসংযোগের সময় দেওয়া নেই")}{" "}
                    ·{" "}
                    {e.started_at && e.ended_at
                      ? elapsed(e, t)
                      : t("সম্পূর্ণ সময়কাল অজানা")}
                  </p>
                ))}
              </Card>
            </div>
            <Surface as="details" className="panel dashboard-history-details">
              <summary>
                {t("আমার সংযোগের বিভ্রাট ইতিহাস ও কাজের সময় মিলিয়ে দেখা")}
              </summary>
              {renderExtra(selected)}
            </Surface>
            <CommunityReportHistory key={data.area.id} snapshot={data} />
          </div>
        )}
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  const t = useTranslations();
  return (
    <div className="dashboard-main">
      <div className="dashboard-evidence-grid">
        <Card title={t("আমার সংযোগ")} className="evidence-card">
          <div
            className="skeleton-stack dashboard-connection-shape"
            aria-hidden="true"
          >
            <SkeletonLine width="short" />
            <SkeletonLine width="medium" />
            <SkeletonLine />
            <SkeletonLine width="short" />
            <span className="skeleton-field" />
            <div className="skeleton-buttons">
              {[0, 1, 2].map((key) => (
                <span key={key} className="skeleton-action" />
              ))}
            </div>
          </div>
        </Card>
        <div className="dashboard-community-placeholder">
          <Card
            title={t("এলাকার সাম্প্রতিক পর্যবেক্ষণ")}
            className="evidence-card"
          >
            <div
              className="skeleton-stack dashboard-community-shape"
              aria-hidden="true"
            >
              <SkeletonLine width="medium" />
              <SkeletonLine />
              <SkeletonLine />
              <SkeletonLine width="medium" />
            </div>
          </Card>
        </div>
      </div>
      <Card
        title={t("আজ ও আগামী সাত দিনের ঘোষিত সময়সূচি")}
        className="dashboard-schedules"
      >
        <p>
          {t(
            "পরিকল্পিত সময়; বাস্তবে বিদ্যুৎ বন্ধ বা ফেরার প্রমাণ নয়। বিদ্যুৎ বিতরণ লাইনের যাচাইকৃত মানচিত্র সংযুক্ত নেই।",
          )}
        </p>
        <ResultRegion
          busy
          label={t("এলাকার সময়সূচি")}
          className="dashboard-schedule-region"
        >
          <div className="skeleton-stack" aria-hidden="true">
            <SkeletonLine />
            <SkeletonLine width="medium" />
          </div>
        </ResultRegion>
        <div className="pager skeleton-buttons" aria-hidden="true">
          <span className="skeleton-action" />
          <span className="skeleton-action" />
        </div>
      </Card>
      <Card
        title={t("আমার সাম্প্রতিক কার্যকলাপ")}
        className="dashboard-history"
      >
        <ResultRegion
          busy
          label={t("সাম্প্রতিক রিপোর্ট")}
          className="timeline-result-region"
        >
          <ol className="dashboard-timeline" aria-hidden="true">
            {[0, 1, 2].map((key) => (
              <li key={key} className="skeleton-stack">
                <SkeletonLine width="medium" />
                <SkeletonLine width="short" />
              </li>
            ))}
          </ol>
        </ResultRegion>
        <h3>{t("আমার সংযোগের বিভ্রাট ইতিহাস")}</h3>
        <SkeletonLine width="medium" />
      </Card>
    </div>
  );
}
