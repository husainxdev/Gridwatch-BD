// Wire contracts from backend/app/evidence_contracts.py.
export type AreaPowerStatus =
  | "VERIFIED_SCHEDULED_OUTAGE"
  | "CONFIRMED_OUTAGE"
  | "UNVERIFIED_USER_REPORTS"
  | "UNKNOWN";

export type EvidenceSourceType =
  "official_notice" | "verified_event" | "community_reports" | "none";

export type Evidence = {
  source_type?: EvidenceSourceType | null;
  source_name: string | null;
  source_url: string | null;
  published_at_source: string | null;
  fetched_at: string | null;
  last_verified_at?: string | null;
  is_stale?: boolean | null;
  valid_from: string | null;
  valid_to: string | null;
  status: "draft" | "published" | "expired";
  verified: boolean;
};

export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
};

export type NoticeSourceStatus = {
  state:
    "unchecked" | "no_notices" | "stale" | "fetch_failed" | "verified_notice";
  checked_at: string | null;
  last_successful_check_at: string | null;
};
export type NoticePage = Page<Notice> & { source_status: NoticeSourceStatus };

type Coverage = { id: string; name_bn: string };

export type SchedulePreview = {
  id?: string | null;
  scope_confirmed?: boolean;
  window_state?: string | null;
  effective_starts_at?: string | null;
  effective_ends_at?: string | null;
  location_name: string;
  coverage: Coverage[];
  category: string;
  category_label: string;
  starts_at: string;
  ends_at: string;
  scheduled_start_at?: string;
  scheduled_end_at?: string;
  actual_started_at?: string | null;
  actual_restored_at?: string | null;
  status: string;
  status_label: string;
  status_badge: string | null;
  history?: {
    change_type: "created" | "rescheduled" | "cancelled" | "extended";
    changed_at: string;
    previous_starts_at: string | null;
    previous_ends_at: string | null;
    new_starts_at: string | null;
    new_ends_at: string | null;
  }[];
  previous_starts_at?: string | null;
  previous_ends_at?: string | null;
};

export type Notice = Evidence & {
  id: string;
  title: string;
  body?: string | null;
  source_type?: "official_notice";
  source_name: string;
  source_url: string;
  last_verified_at?: string | null;
  is_stale?: boolean;
  publisher: string;
  published_at: string | null;
  lifecycle: string;
  verification_status: string;
  verified_at: string | null;
  is_demo: boolean;
  version: number;
  created_at: string;
  updated_at: string;
  schedule?: SchedulePreview | null;
};

export type Report = Evidence & {
  id: string;
  location_id: string;
  location_name: string;
  age_minutes: number;
  kind: string;
  kind_label: string;
  observed_at: string;
  created_at: string;
  updated_at: string;
  scope: "individual_connection";
  is_demo: boolean;
  version: number;
  moderation?: string;
  moderation_label: string;
  note?: string | null;
};

export type Schedule = {
  id: string;
  notice_id: string;
  location_id: string;
  location_name?: string | null;
  lifecycle: string;
  is_demo: boolean;
  created_at: string;
  category: string;
  category_label: string;
  coverage: Coverage[];
  coverage_scope: string;
  coverage_scope_label: string;
  starts_at: string;
  ends_at: string;
  scheduled_start_at?: string;
  scheduled_end_at?: string;
  actual_started_at?: string | null;
  actual_restored_at?: string | null;
  source_type?: "official_notice";
  source_name?: string | null;
  source_url?: string | null;
  last_verified_at?: string | null;
  is_stale?: boolean | null;
  status: string;
  window_state: string;
  status_label: string;
  overview_label: string;
  status_badge: string | null;
  partial_coverage?: boolean;
  coverage_label?: string;
  updated_at: string;
  version: number;
};

export type PublishedSchedule = Schedule & { notice: Notice };
type AreaSchedule = PublishedSchedule & {
  partial_coverage: boolean;
  coverage_label: string;
};

export type Location = {
  version: number;
  id: string;
  parent_id: string | null;
  ancestor_names?: string[];
  aliases: string[];
  kind: string;
  name_bn: string;
  name_en: string | null;
  slug: string;
  verification_status: "verified" | "unverified";
  source_url: string | null;
  verified_at?: string | null;
  updated_at: string;
};

export type CommunitySummary = {
  low_confidence: boolean;
  window_minutes: number;
  without_power: number;
  with_power: number;
  counts: Record<string, number>;
  unique_reporters: number;
  latest_observed_at: string | null;
  next_report_expiry_at?: string | null;
  evidence_label: string;
  window_start: string;
  window_end: string;
  retrieved_at: string;
  area_status: string;
  scope: string;
};

export type AreaStatus = Evidence & {
  area_status: AreaPowerStatus;
  source_type: EvidenceSourceType;
  last_verified_at: string | null;
  is_stale: boolean;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  actual_started_at: string | null;
  actual_restored_at: string | null;
  notice_source_status: NoticeSourceStatus;
  area: Location;
  available: boolean;
  breadcrumb: Pick<Location, "id" | "name_bn">[];
  retrieved_at: string;
  schedules: Page<AreaSchedule> & { from: string; until: string };
  next_notice?: {
    title: string;
    source_type?: "official_notice";
    source_name?: string;
    source_url: string;
    last_verified_at?: string | null;
    is_stale?: boolean;
    starts_at: string;
    ends_at: string;
    scheduled_start_at?: string;
    scheduled_end_at?: string;
    coverage_label: string;
  } | null;
  community: CommunitySummary;
  instance_mode: "demo" | "pilot";
  recent_reports: Report[];
  older_reports: Report[];
  older_reports_total: number;
  restoration_estimate: null;
};

export type Episode = {
  id: string;
  started_at: string | null;
  ended_at: string | null;
  is_open: boolean;
  last_observed_at: string;
  duration_seconds: number | null;
};
export type PlanWindow = {
  starts_at: string;
  ends_at: string;
};

export type DailyPlanEntry = PlanWindow & {
  id: string;
  kind: "outage" | "task";
  title: string;
  offset_minutes: number;
  duration_minutes: number;
  lane: number;
  is_demo: boolean;
  source_url?: string | null;
  clash_status?: "conflict" | "uncertain" | "clear" | "unknown" | null;
  alternative?: PlanWindow | null;
};

export type DailyPlan = {
  day_start: string;
  day_end: string;
  upcoming:
    | (PlanWindow & {
        id: string;
        title: string;
        source_name: string;
        source_url: string;
        is_demo: boolean;
      })
    | null;
  entries: DailyPlanEntry[];
  suggestions_available: boolean;
};

export type DashboardStatus = AreaStatus & {
  today_plan: DailyPlan;
  personal: {
    latest_report: Report | null;
    status_label: string;
    mixed_with_community: boolean;
    episode: Episode | null;
    recent: Report[];
    history: Episode[];
  };
};

type TaskMatch = {
  id: string;
  version: number;
  starts_at: string;
  ends_at: string;
  affected_start: string;
  affected_end: string;
  affected_minutes: number;
  coverage: Coverage[];
  coverage_scope: string;
  coverage_confirmed: boolean;
  coverage_label: string;
  updated_at: string;
  notice: Notice;
};
export type TaskClashResult = Evidence & {
  conflicts: TaskMatch[];
  uncertain: TaskMatch[];
  announced_overlap: boolean;
  affected_minutes: number;
  checked_at: string;
  verdict: "conflict" | "uncertain" | "clear";
  verdict_label: string;
  message: string;
  disclaimer: string;
  plan?: DailyPlan;
};
export type Activity = {
  status_label?: string;
  saved_count?: number;
  reminder_enabled: boolean;
  id: string;
  location_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  version: number;
};
export type ActivityDetail = Activity & { check: TaskClashResult };
