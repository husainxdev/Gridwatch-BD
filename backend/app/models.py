"""Domain storage; API services enforce authorization, evidence and cross-record rules."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Record:
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Location(Record, Base):
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    __tablename__ = "locations"
    aliases: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")
    name_bn: Mapped[str] = mapped_column(String(160))
    name_en: Mapped[str | None] = mapped_column(String(160))
    kind: Mapped[str] = mapped_column(String(32))
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT"), index=True
    )
    slug: Mapped[str] = mapped_column(String(180), unique=True)
    verification_status: Mapped[str] = mapped_column(String(20), default="unverified")
    source_url: Mapped[str | None] = mapped_column(Text)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (
        Index(
            "ix_location_suggestion_trgm",
            func.area_suggest_document(name_bn, name_en, aliases).label("document"),
            postgresql_ops={"document": "gin_trgm_ops"},
            postgresql_using="gin",
            postgresql_where=verification_status == "verified",
        ),
        Index(
            "uq_location_bn",
            parent_id,
            kind,
            func.lower(func.btrim(name_bn)),
            unique=True,
            postgresql_nulls_not_distinct=True,
        ),
        Index(
            "uq_location_en",
            parent_id,
            kind,
            func.lower(func.btrim(name_en)),
            unique=True,
            postgresql_nulls_not_distinct=True,
            postgresql_where=name_en.is_not(None),
        ),
        CheckConstraint(
            "kind IN ('division','district','upazila','city_corporation','union','ward','village','neighborhood')",
            name="location_kind",
        ),
        CheckConstraint(
            "parent_id IS NULL OR parent_id != id", name="location_not_self"
        ),
        CheckConstraint(
            "verification_status IN ('unverified','verified')",
            name="location_verification",
        ),
        CheckConstraint(
            "verification_status != 'verified' OR (source_url IS NOT NULL AND verified_at IS NOT NULL)",
            name="location_evidence",
        ),
    )


class User(Record, Base):
    __tablename__ = "users"
    email: Mapped[str] = mapped_column(String(254), unique=True)
    display_name: Mapped[str] = mapped_column(String(100))
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(10), default="user")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    selected_location_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey(
            "locations.id", name="fk_users_selected_location", ondelete="SET NULL"
        ),
        index=True,
    )
    __table_args__ = (
        CheckConstraint("role IN ('admin','user')", name="user_role"),
        Index("uq_user_normalized_email", func.lower(func.btrim(email)), unique=True),
    )


class SavedArea(Base):
    __tablename__ = "saved_areas"
    label: Mapped[str] = mapped_column(String(60), server_default="")
    is_default: Mapped[bool] = mapped_column(Boolean, server_default="false")
    __table_args__ = (
        Index(
            "uq_default_saved_area",
            "user_id",
            unique=True,
            postgresql_where=text("is_default"),
        ),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE"), primary_key=True
    )


class RefreshSession(Record, Base):
    __tablename__ = "refresh_sessions"
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    family_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    replaced_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey(
            "refresh_sessions.id",
            ondelete="SET NULL",
            name="refresh_sessions_replaced_by_id_fkey",
        )
    )


class PasswordReset(Record, Base):
    __tablename__ = "password_resets"
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Notice(Record, Base):
    __tablename__ = "notices"
    title: Mapped[str] = mapped_column(String(240))
    body: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str] = mapped_column(Text)
    publisher: Mapped[str] = mapped_column(String(160))
    lifecycle: Mapped[str] = mapped_column(String(20), server_default="draft")
    is_demo: Mapped[bool] = mapped_column(Boolean, server_default="false")
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    updated_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    fetched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    valid_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    valid_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    verification_status: Mapped[str] = mapped_column(String(20), default="unverified")
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (
        CheckConstraint(
            "valid_from IS NULL OR valid_to IS NULL OR valid_from < valid_to",
            name="notice_validity_interval",
        ),
        CheckConstraint(
            "verification_status IN ('unverified','verified','rejected')",
            name="notice_verification",
        ),
        CheckConstraint(
            "verification_status != 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)",
            name="notice_evidence",
        ),
    )


class NoticeSourceCheck(Base):
    __tablename__ = "notice_source_checks"
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    location_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE")
    )
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    source_url: Mapped[str] = mapped_column(Text)
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    succeeded: Mapped[bool] = mapped_column(Boolean)
    is_demo: Mapped[bool] = mapped_column(Boolean)
    __table_args__ = (
        Index("ix_notice_source_checks_scope", "is_demo", "location_id", "checked_at"),
    )


class Schedule(Record, Base):
    __tablename__ = "schedules"
    lifecycle: Mapped[str] = mapped_column(String(20), server_default="draft")
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    category: Mapped[str] = mapped_column(String(100), server_default="maintenance")
    coverage: Mapped[list] = mapped_column(JSONB, server_default="[]")
    coverage_scope: Mapped[str] = mapped_column(
        String(30), server_default="named_locations"
    )
    is_demo: Mapped[bool] = mapped_column(Boolean, server_default="false")
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    updated_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    notice_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("notices.id", ondelete="RESTRICT"), index=True
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT"), index=True
    )
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), default="announced")
    __table_args__ = (
        Index("ix_schedule_coverage", "coverage", postgresql_using="gin"),
        CheckConstraint("ends_at > starts_at", name="schedule_interval"),
        CheckConstraint(
            "status IN ('announced','cancelled','superseded')", name="schedule_status"
        ),
    )


class Report(Record, Base):
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    __tablename__ = "reports"
    device_hash: Mapped[str | None] = mapped_column(String(64))
    note: Mapped[str] = mapped_column(String(500), server_default="")
    moderation: Mapped[str] = mapped_column(String(20), server_default="accepted")
    is_demo: Mapped[bool] = mapped_column(Boolean, server_default="false")
    episode_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("personal_episodes.id")
    )
    candidate_event_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("outage_events.id")
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT"), index=True
    )
    location: Mapped[Location] = relationship()
    kind: Mapped[str] = mapped_column(String(20))
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    idempotency_key: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True))
    __table_args__ = (
        Index("ix_report_device_recent", "device_hash", "created_at"),
        Index(
            "ix_report_area_latest",
            "location_id",
            "user_id",
            "observed_at",
            "created_at",
        ),
        CheckConstraint(
            "kind IN ('power_off','power_back','still_off')", name="report_kind"
        ),
        UniqueConstraint("user_id", "idempotency_key", name="report_idempotency"),
        CheckConstraint(
            "user_id IS NOT NULL OR device_hash IS NOT NULL",
            name="report_actor_required",
        ),
        Index(
            "uq_guest_report_retry",
            "device_hash",
            "idempotency_key",
            unique=True,
            postgresql_where=text("user_id IS NULL"),
        ),
    )


class OutageEvent(Record, Base):
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    __tablename__ = "outage_events"
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT"), index=True
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    restored_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    verified_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    start_evidence: Mapped[str] = mapped_column(Text)
    restoration_evidence: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (
        CheckConstraint(
            "restored_at IS NULL OR restored_at >= started_at", name="event_interval"
        ),
        CheckConstraint(
            "restored_at IS NULL OR restoration_evidence IS NOT NULL",
            name="restoration_requires_evidence",
        ),
    )


class DemoArea(Record, Base):
    """Physically separate fixture table; never joined to operational records."""

    __tablename__ = "demo_areas"
    name_bn: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class PersonalEpisode(Record, Base):
    __tablename__ = "personal_episodes"
    __table_args__ = (
        Index(
            "ix_episode_owner_area_time", "user_id", "location_id", "last_observed_at"
        ),
        Index(
            "uq_open_personal_episode",
            "user_id",
            "location_id",
            unique=True,
            postgresql_where=text("is_open"),
        ),
        CheckConstraint(
            "ended_at IS NULL OR started_at IS NULL OR ended_at >= started_at",
            name="personal_episode_interval",
        ),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    location_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("locations.id"))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    is_open: Mapped[bool] = mapped_column(Boolean, default=True)


class EvidenceAudit(Record, Base):
    __tablename__ = "evidence_audit"
    actor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    entity_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True)
    entity_type: Mapped[str] = mapped_column(String(30))
    action: Mapped[str] = mapped_column(String(40))
    snapshot: Mapped[dict] = mapped_column(JSONB)


class Activity(Record, Base):
    __tablename__ = "activities"
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE")
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT")
    )
    title: Mapped[str] = mapped_column(String(160))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    reminder_enabled: Mapped[bool] = mapped_column(Boolean, server_default="false")
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    __table_args__ = (
        CheckConstraint("ends_at > starts_at", name="activity_interval"),
        Index("ix_activity_owner_start", "user_id", "starts_at"),
    )


class ElectricityOffice(Record, Base):
    __tablename__ = "electricity_offices"
    name_bn: Mapped[str] = mapped_column(String(160))
    name_en: Mapped[str] = mapped_column(String(160))
    source_url: Mapped[str] = mapped_column(Text)
    verification_status: Mapped[str] = mapped_column(
        String(20), server_default="unverified"
    )
    verified_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_active: Mapped[bool] = mapped_column(Boolean, server_default="true")
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    __table_args__ = (
        Index("uq_office_name", func.lower(func.btrim(name_en)), unique=True),
        CheckConstraint(
            "verification_status IN ('unverified','verified')", name="office_status"
        ),
        CheckConstraint(
            "verification_status != 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)",
            name="office_evidence",
        ),
    )


class FeederMapping(Record, Base):
    """One explicitly sourced feeder-to-administrative-location claim, not an inferred boundary."""

    __tablename__ = "feeder_mappings"
    office_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("electricity_offices.id", ondelete="RESTRICT"), index=True
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="RESTRICT"), index=True
    )
    feeder_name: Mapped[str] = mapped_column(String(160))
    coverage_description: Mapped[str] = mapped_column(String(1000))
    source_url: Mapped[str] = mapped_column(Text)
    verification_status: Mapped[str] = mapped_column(
        String(20), server_default="unverified"
    )
    verified_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_active: Mapped[bool] = mapped_column(Boolean, server_default="true")
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    __table_args__ = (
        Index(
            "uq_feeder_mapping",
            office_id,
            location_id,
            func.lower(func.btrim(feeder_name)),
            unique=True,
        ),
        CheckConstraint(
            "verification_status IN ('unverified','verified')",
            name="feeder_mapping_status",
        ),
        CheckConstraint(
            "verification_status != 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)",
            name="feeder_mapping_evidence",
        ),
    )


class DirectoryDataset(Record, Base):
    __tablename__ = "directory_datasets"
    checksum: Mapped[str] = mapped_column(String(64), unique=True)
    label: Mapped[str] = mapped_column(String(160))
    sources: Mapped[list] = mapped_column(JSONB)
    review: Mapped[dict] = mapped_column(JSONB)
    ancillary: Mapped[dict] = mapped_column(JSONB)


class DirectoryPlace(Record, Base):
    __tablename__ = "directory_places"
    dataset_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("directory_datasets.id", ondelete="RESTRICT"), index=True
    )
    branch: Mapped[str] = mapped_column(String(20))
    external_id: Mapped[str] = mapped_column(String(200))
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("directory_places.id", ondelete="RESTRICT"), index=True
    )
    kind: Mapped[str] = mapped_column(String(32))
    name_bn: Mapped[str | None] = mapped_column(String(160))
    name_en: Mapped[str | None] = mapped_column(String(160))
    aliases: Mapped[list] = mapped_column(JSONB)
    source_id: Mapped[str] = mapped_column(String(80))
    source_url: Mapped[str] = mapped_column(Text)
    review_status: Mapped[str] = mapped_column(String(30))
    location_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), index=True
    )
    original: Mapped[dict] = mapped_column(JSONB)
    __table_args__ = (
        UniqueConstraint(
            "dataset_id", "branch", "external_id", name="uq_directory_identity"
        ),
        CheckConstraint("branch IN ('portal','census2022')", name="directory_branch"),
        CheckConstraint(
            "review_status IN ('source_checked','needs_review','historical')",
            name="directory_review",
        ),
        CheckConstraint(
            "name_bn IS NOT NULL OR name_en IS NOT NULL", name="directory_name"
        ),
        CheckConstraint(
            "branch != 'census2022' OR location_id IS NULL",
            name="census_not_current_location",
        ),
    )


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE"), primary_key=True
    )
    new_notice: Mapped[bool] = mapped_column(Boolean, server_default="true")
    time_changed: Mapped[bool] = mapped_column(Boolean, server_default="true")
    task_clash: Mapped[bool] = mapped_column(Boolean, server_default="true")


class AlertEmailPreference(Base):
    __tablename__ = "alert_email_preferences"
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    enabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    token_hash: Mapped[str | None] = mapped_column(String(64))
    token_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class EmailAlertDelivery(Base):
    __tablename__ = "email_alert_deliveries"
    notification_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("notifications.id", ondelete="CASCADE"), primary_key=True
    )
    queued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, server_default="0")
    state: Mapped[str] = mapped_column(String(12), server_default="pending")
    __table_args__ = (Index("ix_email_alert_pending", "state", "next_attempt_at"),)


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    endpoint: Mapped[str] = mapped_column(Text)
    p256dh: Mapped[str] = mapped_column(String(128))
    auth: Mapped[str] = mapped_column(String(64))
    enabled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class PushAlertDelivery(Base):
    __tablename__ = "push_alert_deliveries"
    notification_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("notifications.id", ondelete="CASCADE"), primary_key=True
    )
    subscription_id: Mapped[str] = mapped_column(
        ForeignKey("push_subscriptions.id", ondelete="CASCADE"), primary_key=True
    )
    queued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, server_default="0")
    state: Mapped[str] = mapped_column(String(12), server_default="pending")
    __table_args__ = (Index("ix_push_alert_pending", "state", "next_attempt_at"),)


class NotificationNoticeState(Base):
    __tablename__ = "notification_notice_state"
    notice_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("notices.id", ondelete="CASCADE"), primary_key=True
    )
    change_version: Mapped[int] = mapped_column(Integer)
    publications: Mapped[dict] = mapped_column(JSONB)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE")
    )
    notice_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("notices.id", ondelete="CASCADE")
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE")
    )
    change_version: Mapped[int] = mapped_column(Integer)
    notice_title: Mapped[str] = mapped_column(String(240))
    new_notice: Mapped[bool] = mapped_column(Boolean)
    time_changed: Mapped[bool] = mapped_column(Boolean)
    task_clash: Mapped[bool] = mapped_column(Boolean)
    is_demo: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (
        UniqueConstraint(
            "notice_id", "change_version", "user_id", name="uq_notification_event_user"
        ),
        Index("ix_notifications_user_time", "user_id", "created_at", "id"),
        Index(
            "ix_notifications_unread",
            "user_id",
            postgresql_where=text("read_at IS NULL"),
        ),
    )


class NoticeFeedCache(Base):
    __tablename__ = "notice_feed_cache"
    source_url: Mapped[str] = mapped_column(Text, primary_key=True)
    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE"), primary_key=True
    )
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    payload: Mapped[dict] = mapped_column(JSONB)
    imports: Mapped[dict] = mapped_column(JSONB)
