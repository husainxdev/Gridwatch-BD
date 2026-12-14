"""Private response projections. Keep account and audit details out of public schemas."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel

from .evidence_contracts import (
    AccountSummary,
    AreaIdentity,
    EpisodeRecord,
    InterruptionEvent,
    Notice,
    Page,
    PlanWindow,
    Report,
    Schedule,
)


class AdminUser(AccountSummary):
    is_active: bool
    created_at: datetime


class RoleResult(BaseModel):
    role: str


class Overview(BaseModel):
    draft_notices: int
    upcoming_schedules: int
    pending_reports: int
    unrestored_events: int
    candidate_events_supported: bool
    at: datetime


class ScheduleReference(PlanWindow):
    id: UUID
    version: int
    location_id: UUID
    location_name: str


class ManagedNotice(Notice):
    schedule_count: int
    managed_schedule: ScheduleReference | None


class ManagedSchedule(Schedule):
    created_by: UUID | None
    updated_by: UUID | None
    warning: str | None = None


class AuditEntry(BaseModel):
    id: UUID
    created_at: datetime
    updated_at: datetime
    actor_id: UUID
    actor_name: str | None = None
    entity_id: UUID
    entity_type: str
    action: str
    snapshot: dict[str, Any]


class Revisions(BaseModel):
    items: list[AuditEntry]


class NamedEvent(InterruptionEvent):
    created_at: datetime
    verified_by: UUID
    location_name: str | None


class AdminArea(AreaIdentity):
    created_at: datetime


class AdminList(
    Page[ManagedNotice | ManagedSchedule | Report | AdminArea | NamedEvent | AuditEntry]
):
    pass


class RelatedSchedule(BaseModel):
    id: UUID
    title: str
    source_url: str
    status: str
    lifecycle: str


class ReportContext(BaseModel):
    episode: EpisodeRecord | None
    schedules: list[RelatedSchedule]
    schedule_limit: int
    note: str


class PublisherCount(BaseModel):
    publisher: str
    notices: int


class Publishers(Page[PublisherCount]):
    registry_status: str


class RegistryEntry(BaseModel):
    id: UUID
    created_at: datetime
    updated_at: datetime
    source_url: str
    verification_status: str
    verified_by: UUID | None
    verified_at: datetime | None
    is_active: bool
    version: int


class Office(RegistryEntry):
    name_bn: str
    name_en: str


class Mapping(RegistryEntry):
    office_id: UUID
    location_id: UUID
    feeder_name: str
    coverage_description: str


class MappingDetail(Mapping):
    office_name: str
    location_name: str
    usable: bool


class RegistryPage(Page[Office | MappingDetail]):
    pass
