"""Manage a notice and its single verified-area schedule in one transaction."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field, HttpUrl, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import admin_contracts as admin_out
from .api import NoticeInput, aware, find
from .config import get_settings
from .db import get_db
from .evidence import NoticeBody, VersionBody, audit, locked
from .evidence_service import (
    apply_notice_action,
    build_location_coverage,
    notice_json,
)
from .limiting import limit_write
from .models import Location, Notice, Schedule, User
from .notification_service import (
    lock_notification_changes,
    notify_publication,
    remember_published_schedule,
)
from .security import admin_user, now

router = APIRouter(
    prefix="/api/admin/managed-notices",
    tags=["notice management"],
    dependencies=[Depends(limit_write)],
)


class ManagedNoticeBody(NoticeBody):
    source_url: HttpUrl | None = None
    body: str = Field(default="", max_length=10000)
    location_id: UUID
    starts_at: datetime
    ends_at: datetime
    verified: bool = False
    publication: Literal["draft", "published"] = "draft"
    schedule_version: int | None = Field(default=None, ge=1)

    @field_validator("source_url")
    @classmethod
    def https_source(cls, value):
        return NoticeInput.https_source(value) if value is not None else None

    @field_validator("starts_at", "ends_at")
    @classmethod
    def schedule_time(cls, value):
        return aware(value)

    @model_validator(mode="after")
    def validate_publication(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("শেষের সময় শুরুর পরে হতে হবে।")
        if self.verified and not self.source_url:
            raise ValueError("যাচাইয়ের আগে মূল উৎসের লিংক দিন।")
        if self.publication == "published" and not self.verified:
            raise ValueError("প্রকাশের আগে নোটিশটি যাচাই করুন।")
        return self


def schedules_for_edit(db, notice_id):
    rows = db.scalars(
        select(Schedule)
        .where(Schedule.notice_id == notice_id)
        .order_by(Schedule.created_at, Schedule.id)
        .with_for_update()
    ).all()
    if len(rows) > 1 or (rows and len(rows[0].coverage) > 1):
        raise HTTPException(409, "একাধিক এলাকার নোটিশটি সময়সূচি বিভাগ থেকে সম্পাদনা করুন।")
    return rows[0] if rows else None


def verified_area(db, location_id):
    area = find(db, Location, location_id)
    if area.verification_status != "verified":
        raise HTTPException(422, "নোটিশের জন্য যাচাইকৃত এলাকা বেছে নিন।")
    return area


def set_managed_notice(db, body, actor, item=None, schedule=None):
    area = verified_area(db, body.location_id)
    instant = now()
    actor_id = actor.id if actor else None
    if item is None:
        item = Notice(
            created_by=actor_id, is_demo=get_settings().demo_instance or body.is_demo
        )
        db.add(item)
        creating = True
    else:
        creating = False
        if schedule and actor:
            remember_published_schedule(db, schedule, item, instant)
            audit(db, actor, schedule, "before_edit")
        if actor:
            audit(db, actor, item, "before_edit")
        item.version += 1

    for field in (
        "title",
        "body",
        "publisher",
        "published_at",
        "fetched_at",
        "valid_from",
        "valid_to",
    ):
        setattr(item, field, getattr(body, field))
    item.source_url = str(body.source_url) if body.source_url else ""
    item.updated_by = actor_id
    item.lifecycle = "draft"
    item.verification_status = "unverified"
    item.verified_at = item.verified_by = None
    if actor and body.verified:
        apply_notice_action(item, "verify", actor.id, instant)
    if actor and body.publication == "published":
        apply_notice_action(item, "publish", actor.id, instant)
    db.flush()
    if creating and actor:
        audit(db, actor, item, "create")
    new_schedule = schedule is None
    needs_coverage = new_schedule or schedule.location_id != area.id
    coverage = build_location_coverage(db, [area.id]) if needs_coverage else None
    if new_schedule:
        schedule = Schedule(
            notice_id=item.id, created_by=actor_id, is_demo=item.is_demo
        )
        db.add(schedule)
    else:
        schedule.version += 1
    schedule.updated_by = actor_id
    if needs_coverage:
        schedule.location_id = area.id
        schedule.coverage = coverage
        schedule.coverage_scope = "named_locations"
    schedule.starts_at, schedule.ends_at = body.starts_at, body.ends_at
    schedule.status = "announced"
    schedule.lifecycle = item.lifecycle
    db.flush()
    if new_schedule and actor:
        audit(db, actor, schedule, "create")
    if item.lifecycle == "published":
        notify_publication(db, schedule, item, instant)
    return item, schedule, area


def managed_schedule_json(schedule, area):
    return {
        "id": schedule.id,
        "version": schedule.version,
        "location_id": area.id,
        "location_name": area.name_bn,
        "starts_at": schedule.starts_at,
        "ends_at": schedule.ends_at,
    }


def managed_result(item, schedule, area):
    return notice_json(item, private=True) | {
        "managed_schedule": managed_schedule_json(schedule, area),
        "schedule_count": 1,
    }


@router.post(
    "",
    status_code=201,
    response_model=admin_out.ManagedNotice,
    response_model_exclude_unset=True,
)
def create(
    body: ManagedNoticeBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    lock_notification_changes(db)
    result = set_managed_notice(db, body, actor)
    db.commit()
    return managed_result(*result)


@router.put(
    "/{key}", response_model=admin_out.ManagedNotice, response_model_exclude_unset=True
)
def edit(
    key: UUID,
    body: ManagedNoticeBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    lock_notification_changes(db)
    item = locked(db, Notice, key, body.version)
    schedule = schedules_for_edit(db, key)
    if body.schedule_version != (schedule.version if schedule else None):
        raise HTTPException(409, "সময়সূচি বদলেছে। তালিকা হালনাগাদ করে আবার চেষ্টা করুন।")
    result = set_managed_notice(db, body, actor, item, schedule)
    db.commit()
    return managed_result(*result)


class PublishBody(VersionBody):
    schedule_version: int = Field(ge=1)


@router.post(
    "/{key}/publish",
    response_model=admin_out.ManagedNotice,
    response_model_exclude_unset=True,
)
def publish(
    key: UUID,
    body: PublishBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    lock_notification_changes(db)
    item = locked(db, Notice, key, body.version)
    schedule = schedules_for_edit(db, key)
    if schedule is None or schedule.version != body.schedule_version:
        raise HTTPException(409, "সময়সূচি বদলেছে। তালিকা হালনাগাদ করুন।")
    area = verified_area(db, schedule.location_id)
    instant = now()
    audit(db, actor, item, "publish")
    audit(db, actor, schedule, "publish")
    apply_notice_action(item, "publish", actor.id, instant)
    item.version += 1
    item.updated_by = actor.id
    schedule.lifecycle = "published"
    schedule.status = "announced"
    schedule.version += 1
    schedule.updated_by = actor.id
    notify_publication(db, schedule, item, instant)
    db.commit()
    return managed_result(item, schedule, area)


@router.post(
    "/{key}/duplicate",
    status_code=201,
    response_model=admin_out.ManagedNotice,
    response_model_exclude_unset=True,
)
def duplicate(
    key: UUID,
    body: VersionBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    lock_notification_changes(db)
    item = locked(db, Notice, key, body.version)
    copy = Notice(
        title=item.title,
        body=item.body,
        publisher=item.publisher,
        source_url=item.source_url,
        published_at=item.published_at,
        valid_from=item.valid_from,
        valid_to=item.valid_to,
        is_demo=item.is_demo,
        created_by=actor.id,
        updated_by=actor.id,
        lifecycle="draft",
    )
    rows = db.execute(
        select(Schedule, Location)
        .join(Location, Schedule.location_id == Location.id)
        .where(Schedule.notice_id == key)
    ).all()
    db.add(copy)
    db.flush()
    audit(db, actor, copy, "duplicate")
    schedules = []
    for old, area in rows:
        schedule = Schedule(
            notice_id=copy.id,
            location_id=area.id,
            starts_at=old.starts_at,
            ends_at=old.ends_at,
            category=old.category,
            coverage=old.coverage,
            coverage_scope=old.coverage_scope,
            is_demo=old.is_demo,
            lifecycle="draft",
            status="announced",
            created_by=actor.id,
            updated_by=actor.id,
        )
        db.add(schedule)
        schedules.append((schedule, area))
    db.flush()
    for schedule, _ in schedules:
        audit(db, actor, schedule, "create")
    db.commit()
    return notice_json(copy, private=True) | {
        "schedule_count": len(schedules),
        "managed_schedule": managed_schedule_json(*schedules[0])
        if len(schedules) == 1 and len(schedules[0][0].coverage) <= 1
        else None,
    }
