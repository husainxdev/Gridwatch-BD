"""Shared response contracts. Nullable evidence fields represent unavailable facts."""

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

PublicationStatus = Literal["draft", "published", "expired"]
AreaPowerStatus = Literal[
    "VERIFIED_SCHEDULED_OUTAGE",
    "CONFIRMED_OUTAGE",
    "UNVERIFIED_USER_REPORTS",
    "UNKNOWN",
]
EvidenceSourceType = Literal[
    "official_notice",
    "verified_event",
    "community_reports",
    "none",
]


class EvidenceResponse(BaseModel):
    source_type: EvidenceSourceType | None = None
    source_name: str | None
    source_url: str | None
    published_at_source: datetime | None
    fetched_at: datetime | None
    last_verified_at: datetime | None = None
    is_stale: bool | None = None
    valid_from: datetime | None
    valid_to: datetime | None
    status: PublicationStatus
    verified: bool


class Page[T](BaseModel):
    items: list[T]
    total: int
    page: int
    page_size: int


class ScheduleChange(BaseModel):
    change_type: Literal["created", "rescheduled", "cancelled", "extended"]
    changed_at: datetime
    previous_starts_at: datetime | None
    previous_ends_at: datetime | None
    new_starts_at: datetime | None
    new_ends_at: datetime | None


class SchedulePreview(BaseModel):
    id: UUID | None = None
    scope_confirmed: bool = False
    window_state: str | None = None
    effective_starts_at: datetime | None = None
    effective_ends_at: datetime | None = None
    location_name: str
    coverage: list[dict[str, Any]]
    category: str
    starts_at: datetime
    ends_at: datetime
    scheduled_start_at: datetime
    scheduled_end_at: datetime
    actual_started_at: datetime | None = None
    actual_restored_at: datetime | None = None
    status: str
    status_label: str
    category_label: str
    status_badge: str | None
    previous_starts_at: datetime | None = None
    previous_ends_at: datetime | None = None
    history: list[ScheduleChange] = Field(default_factory=list)


class Notice(EvidenceResponse):
    source_type: Literal["official_notice"]
    source_name: str
    source_url: str
    last_verified_at: datetime | None
    is_stale: bool
    id: UUID
    title: str
    body: str | None = None
    publisher: str
    published_at: datetime | None
    lifecycle: str
    verification_status: str
    verified_at: datetime | None
    is_demo: bool
    version: int
    created_at: datetime
    updated_at: datetime
    created_by: UUID | None = None
    updated_by: UUID | None = None
    verified_by: UUID | None = None
    schedule: SchedulePreview | None = None


class NoticeSourceStatus(BaseModel):
    state: Literal[
        "unchecked", "no_notices", "stale", "fetch_failed", "verified_notice"
    ]
    checked_at: datetime | None
    last_successful_check_at: datetime | None


class NoticePage(Page[Notice]):
    source_status: NoticeSourceStatus


class ReportCapabilities(BaseModel):
    fluctuating: bool


class Report(EvidenceResponse):
    id: UUID
    location_id: UUID
    location_name: str
    age_minutes: int
    kind: str
    kind_label: str
    observed_at: datetime
    created_at: datetime
    updated_at: datetime
    scope: Literal["individual_connection"]
    is_demo: bool
    moderation: str | None = None
    moderation_label: str
    episode_id: UUID | None = None
    candidate_event_id: UUID | None = None
    user_id: UUID | None = None
    idempotency_key: UUID | None = None
    note: str | None = None
    version: int


class Schedule(BaseModel):
    id: UUID
    notice_id: UUID
    location_id: UUID
    starts_at: datetime
    ends_at: datetime
    scheduled_start_at: datetime
    scheduled_end_at: datetime
    actual_started_at: datetime | None = None
    actual_restored_at: datetime | None = None
    source_type: Literal["official_notice"] = "official_notice"
    source_name: str | None = None
    source_url: str | None = None
    last_verified_at: datetime | None = None
    is_stale: bool | None = None
    status: str
    lifecycle: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    version: int
    category: str
    category_label: str
    coverage: list[dict[str, Any]]
    coverage_scope: str
    coverage_scope_label: str
    window_state: str
    status_label: str
    overview_label: str
    status_badge: str | None
    location_name: str | None = None
    partial_coverage: bool | None = None
    coverage_label: str | None = None
    notice: Notice | None = None


class SchedulePage(Page[Schedule]):
    from_: datetime = Field(alias="from")
    until: datetime


class CommunitySummary(BaseModel):
    low_confidence: bool
    window_minutes: int
    without_power: int
    with_power: int
    counts: dict[str, int]
    unique_reporters: int
    evidence_label: str
    window_start: datetime
    window_end: datetime
    latest_observed_at: datetime | None
    next_report_expiry_at: datetime | None = None
    retrieved_at: datetime
    scope: str
    area_status: str


class AreaIdentity(BaseModel):
    version: int
    id: UUID
    parent_id: UUID | None
    aliases: list[str]
    kind: str
    name_bn: str
    name_en: str | None
    slug: str
    verification_status: Literal["verified", "unverified"]
    source_url: str | None
    verified_at: datetime | None
    updated_at: datetime


class BreadcrumbItem(BaseModel):
    id: UUID
    name_bn: str


class NextAreaNotice(BaseModel):
    title: str
    source_type: Literal["official_notice"]
    source_name: str
    source_url: str
    last_verified_at: datetime | None
    is_stale: bool
    starts_at: datetime
    ends_at: datetime
    scheduled_start_at: datetime
    scheduled_end_at: datetime
    coverage_label: str


class AreaStatus(EvidenceResponse):
    area_status: AreaPowerStatus
    source_type: EvidenceSourceType
    last_verified_at: datetime | None
    is_stale: bool
    scheduled_start_at: datetime | None
    scheduled_end_at: datetime | None
    actual_started_at: datetime | None
    actual_restored_at: datetime | None
    notice_source_status: NoticeSourceStatus
    area: AreaIdentity
    available: bool
    breadcrumb: list[BreadcrumbItem]
    retrieved_at: datetime
    schedules: SchedulePage
    next_notice: NextAreaNotice | None = None
    community: CommunitySummary
    instance_mode: Literal["demo", "pilot"]
    recent_reports: list[Report]
    older_reports: list[Report]
    older_reports_total: int
    restoration_estimate: None


class EpisodeRecord(BaseModel):
    id: UUID
    started_at: datetime | None
    ended_at: datetime | None
    last_observed_at: datetime
    is_open: bool
    created_at: datetime
    updated_at: datetime
    location_id: UUID
    user_id: UUID


class Episode(EpisodeRecord):
    duration_seconds: int | None


class PersonalStatus(BaseModel):
    status_label: str
    mixed_with_community: bool
    latest_report: Report | None
    recent: list[Report]
    episode: Episode | None
    history: list[Episode]


class PlanWindow(BaseModel):
    starts_at: datetime
    ends_at: datetime


class AnnouncedPlanWindow(PlanWindow):
    id: UUID
    title: str
    source_name: str
    source_url: str
    is_demo: bool


class DailyPlanEntry(PlanWindow):
    id: UUID
    kind: Literal["outage", "task"]
    title: str
    offset_minutes: float
    duration_minutes: float
    lane: int
    is_demo: bool
    source_url: str | None = None
    clash_status: Literal["conflict", "uncertain", "clear", "unknown"] | None = None
    alternative: PlanWindow | None = None


class DailyPlan(BaseModel):
    day_start: datetime
    day_end: datetime
    upcoming: AnnouncedPlanWindow | None
    entries: list[DailyPlanEntry]
    suggestions_available: bool


class DashboardStatus(AreaStatus):
    today_plan: DailyPlan
    personal: PersonalStatus


class TaskMatch(BaseModel):
    id: UUID
    version: int
    starts_at: datetime
    ends_at: datetime
    affected_start: datetime
    affected_end: datetime
    affected_minutes: float
    coverage: list[dict[str, Any]]
    coverage_scope: str
    coverage_confirmed: bool
    coverage_label: str
    updated_at: datetime
    notice: Notice


class TaskClashResult(EvidenceResponse):
    conflicts: list[TaskMatch]
    uncertain: list[TaskMatch]
    announced_overlap: bool
    affected_minutes: float
    checked_at: datetime
    verdict: Literal["conflict", "uncertain", "clear"]
    verdict_label: str
    message: str
    disclaimer: str
    plan: DailyPlan | None = None


class ActivityRecord(BaseModel):
    id: UUID
    user_id: UUID
    location_id: UUID
    title: str
    starts_at: datetime
    ends_at: datetime
    created_at: datetime
    updated_at: datetime
    version: int
    reminder_enabled: bool


class ActivitySummary(ActivityRecord):
    status_label: str


class SavedActivity(ActivitySummary):
    saved_count: int


class DueReminders(BaseModel):
    items: list[ActivityRecord]


class ActivityDetail(ActivitySummary):
    check: TaskClashResult


class AccountSummary(BaseModel):
    id: UUID
    email: str
    display_name: str
    role: str


class AuthSession(BaseModel):
    access_token: str
    token_type: Literal["bearer"]
    user: AccountSummary


class AccountMessage(BaseModel):
    message: str


class AreaSuggestion(BaseModel):
    area: AreaIdentity
    ancestors: list[AreaIdentity]
    match: Literal["exact", "prefix", "fuzzy"]


class AreaSuggestions(BaseModel):
    items: list[AreaSuggestion]


class DirectoryAncestor(BaseModel):
    id: UUID
    name: str | None
    kind: str


class DirectoryEntry(BaseModel):
    id: UUID
    parent_id: UUID | None
    branch: Literal["portal", "census2022"]
    external_id: str
    name_bn: str | None
    name_en: str | None
    kind: str
    source_id: str
    source_url: str
    review_status: str
    census_year: int | str | None
    pdf_page_claimed: int | str | None
    bbs_code_segments: list[Any] | dict[str, Any] | str | None
    location_id: UUID | None
    reportable: bool
    current_verification_status: str | None
    ancestors: list[DirectoryAncestor]
    warning: str


class DirectoryItem(DirectoryEntry):
    children_count: int


class DirectoryDetail(DirectoryEntry):
    source: dict[str, Any] | None
    original: dict[str, Any]


class HourlyRecord(BaseModel):
    date: date
    minutes: list[float] = Field(min_length=24, max_length=24)


class AreaInsights(BaseModel):
    source: NoticeSourceStatus
    next_today: PlanWindow | None
    recorded_days: int
    days: list[HourlyRecord]
    current_month_minutes: float
    previous_month_minutes: float
    open_events: int


class LocatedArea(AreaIdentity):
    ancestor_names: list[str]


class AncestorList(BaseModel):
    items: list[AreaIdentity]


class SelectedArea(BaseModel):
    area: AreaIdentity | None
    unavailable: Literal["default", "selected"] | None


class SavedAreaDetail(AreaIdentity):
    label: str
    is_default: bool
    available: bool


class SaveResult(BaseModel):
    saved: bool
    already_saved: bool


class SavedPreferences(BaseModel):
    saved: bool
    label: str
    is_default: bool


class InterruptionEvent(BaseModel):
    version: int
    id: UUID
    location_id: UUID
    started_at: datetime
    restored_at: datetime | None
    actual_started_at: datetime
    actual_restored_at: datetime | None
    scheduled_start_at: None = None
    scheduled_end_at: None = None
    start_evidence: str
    restoration_evidence: str | None
    verified_at: datetime
    updated_at: datetime


class ServiceHealth(BaseModel):
    status: Literal["ok"]
    service: Literal["gridwatch-bd"]
    deployment: str | None
    frontend: Literal["vercel", "netlify", "other"]
    revision: str
    instance_mode: Literal["demo", "pilot"]


class DatabaseHealth(BaseModel):
    status: Literal["ready"]
    database: Literal["connected"]
    schema_revision: str = Field(alias="schema")


class LivenessProbe(BaseModel):
    status: Literal["ok"]
    git_sha: str
    api_contract_version: str


class ReadinessProbe(BaseModel):
    status: Literal["ok"]
    database: Literal["ok"]


class DemoLocation(BaseModel):
    id: UUID
    name_bn: str
    description: str
    updated_at: datetime
    power_status: Literal["unknown"]


class DemoLocations(BaseModel):
    data_mode: Literal["demonstration"]
    items: list[DemoLocation]


class DirectorySummary(BaseModel):
    available: bool
    counts: dict[str, int]
    sources: list[dict[str, Any]]
    review_queue: list[dict[str, Any]]
    imported_at: datetime | None = None
    checksum: str | None = None
    reviewed_at: str | None = None
    districts: int | None = None
    pending: int | None = None
    electricity_references: list[dict[str, Any]] | None = None
    warning: str | None = None


class HomeSummary(BaseModel):
    verified_areas: int
    verified_notices: int
    scheduled_load_shedding_areas: int
    scheduled_area_names: list[str]
    quick_cities: list[str]
    retrieved_at: datetime
    notice_source_status: NoticeSourceStatus


class CommunityPulse(BaseModel):
    recent: CommunitySummary
    without_power_by_interval: list[int] = Field(min_length=6, max_length=6)


class FeedbackReceipt(BaseModel):
    received: bool


class TaskSlot(BaseModel):
    title: str
    slot: PlanWindow | None


class AutoPlan(BaseModel):
    items: list[TaskSlot]
    reason: str | None


class MeasuredEpisode(EpisodeRecord):
    duration_seconds: float | None


class HistoryEntry(EpisodeRecord):
    reviewed_observations: int
    accepted_observations: int
    duration_minutes: float | None


class DailyDuration(BaseModel):
    date: date
    known_minutes: float


class HistorySummary(BaseModel):
    recorded_episodes: int
    starting_in_range: int
    completed: int
    open: int
    incomplete: int
    contradictory: int
    overlapping_records: bool
    known_minutes: float
    average_completed_minutes: float | None
    daily: list[DailyDuration]


class History(Page[HistoryEntry]):
    summary: HistorySummary
    start: datetime
    end: datetime
    source: str
    scope: str
    checked_at: datetime


class PlannedDay(BaseModel):
    date: date
    announced_minutes: float | None = Field(ge=0, le=1440)


class PlannedWeek(BaseModel):
    location_id: UUID
    retrieved_at: datetime
    limited: bool
    days: list[PlannedDay] = Field(max_length=8)


class UtilityPhoneLink(BaseModel):
    number: str
    tel: str


class UtilityContactItem(BaseModel):
    id: str
    uuid: UUID
    category: Literal["national", "bpdb_sylhet", "sylhet_pbs_1", "sylhet_pbs_2"]
    provider_bn: str
    provider_en: str
    label_bn: str
    label_en: str
    phone: str
    phones: list[UtilityPhoneLink]
    scope_bn: str
    scope_en: str
    aliases: list[str]
    source_url: str
    source_updated_on: str | None
    dated_directory: bool


class UtilityContactDirectory(BaseModel):
    checked_on: str
    boundary_note_bn: str
    boundary_note_en: str
    query: str
    total: int
    items: list[UtilityContactItem]
