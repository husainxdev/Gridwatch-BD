"""Sections 5–6: published evidence and per-connection observations."""

import unicodedata
import uuid
from datetime import date, datetime, timedelta
from hashlib import sha256
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    field_validator,
    model_validator,
)
from sqlalchemy import String, func, literal, or_, select, text, true
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session, joinedload

from . import admin_contracts as admin_out
from . import evidence_contracts as public_out
from .api import NoticeInput, ReportInput, ScheduleInput, aware, find, list_page
from .config import get_settings
from .data_mode import evidence_visibility
from .db import get_db
from .evidence_contracts import (
    Notice as NoticeResponse,
)
from .evidence_contracts import (
    NoticePage,
    NoticeSourceStatus,
    Page,
)
from .evidence_contracts import (
    Report as ReportResponse,
)
from .evidence_contracts import (
    Schedule as ScheduleResponse,
)
from .evidence_service import (
    apply_notice_action,
    area_coverage,
    build_location_coverage,
    category_label,
    dhaka_today_window,
    effective_window,
    escape_like,
    load_shedding_schedule,
    notice_json,
    notice_source_status,
    public_notice,
    public_schedules,
    report_json,
    require_verified_notice,
    schedule_json,
    schedule_state,
    serialize,
    started_notices,
)
from .limiting import limit_guest_report, limit_report, limit_write
from .models import (
    EvidenceAudit,
    Location,
    Notice,
    NoticeSourceCheck,
    OutageEvent,
    PersonalEpisode,
    Report,
    Schedule,
    User,
)
from .notice_cache import cached_public_notice
from .notification_service import (
    lock_notification_changes,
    notify_publication,
    record_schedule_cancellation,
    remember_published_schedule,
)
from .planned_week import dhaka_day, planned_week
from .schema_version import FLUCTUATION_SCHEMA
from .security import admin_user, current_user, now

router = APIRouter(
    prefix="/api",
    tags=["notices and observations"],
    dependencies=[Depends(limit_write)],
)


def audit(db, actor, item, action):
    db.add(
        EvidenceAudit(
            actor_id=actor.id,
            entity_id=item.id,
            entity_type=item.__tablename__,
            action=action,
            snapshot=jsonable_encoder(serialize(item)),
        )
    )


def locked(db, model, key, version):
    item = db.scalar(select(model).where(model.id == key).with_for_update())
    if not item:
        raise HTTPException(404, "Record not found")
    if version != item.version:
        raise HTTPException(409, "Record changed; reload before editing")
    return item


class NoticeBody(NoticeInput):
    model_config = ConfigDict(extra="forbid")
    published_at: datetime | None = None
    fetched_at: datetime | None = None
    version: int = Field(default=1, ge=1)
    is_demo: bool = False
    valid_from: datetime | None = None
    valid_to: datetime | None = None

    @field_validator("published_at", "valid_from", "valid_to")
    @classmethod
    def check_time(cls, value):
        return aware(value) if value else None

    @field_validator("fetched_at")
    @classmethod
    def actual_retrieval(cls, value):
        return checked_time(value) if value else None

    @model_validator(mode="after")
    def validity_interval(self):
        if (
            self.valid_from is not None
            and self.valid_to is not None
            and self.valid_from >= self.valid_to
        ):
            raise ValueError("মেয়াদ শেষের সময় শুরুর পর হতে হবে।")
        return self


def checked_time(value):
    value = aware(value)
    if value > now():
        raise ValueError("উৎস খোঁজার সময় ভবিষ্যতের হতে পারে না।")
    return value


class NoticeSourceCheckBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    location_id: uuid.UUID | None = None
    source_url: HttpUrl
    checked_at: datetime
    succeeded: bool

    @field_validator("source_url")
    @classmethod
    def original_source(cls, value):
        return NoticeInput.https_source(value)

    @field_validator("checked_at")
    @classmethod
    def actual_attempt(cls, value):
        return checked_time(value)


@router.post(
    "/admin/notice-source-checks", response_model=NoticeSourceStatus, status_code=201
)
def record_notice_source_check(
    body: NoticeSourceCheckBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    # Only an operator/importer that attempted an actual source check records it here.
    area = find(db, Location, body.location_id) if body.location_id else None
    db.add(
        NoticeSourceCheck(
            location_id=body.location_id,
            recorded_by=actor.id,
            source_url=str(body.source_url),
            checked_at=body.checked_at,
            succeeded=body.succeeded,
            is_demo=get_settings().demo_instance,
        )
    )
    db.commit()
    return notice_source_status(db, now(), area_coverage(db, area) if area else None)


class ScheduleBody(ScheduleInput):
    model_config = ConfigDict(extra="forbid")
    version: int = Field(default=1, ge=1)
    location_ids: list[uuid.UUID] = Field(default_factory=list, max_length=100)
    category: str = Field(default="maintenance", min_length=2, max_length=100)
    coverage_scope: Literal["named_locations", "entire_administrative_area"] = (
        "named_locations"
    )
    feeder_id: uuid.UUID | None = None


class VersionBody(BaseModel):
    reason: str = Field(default="", max_length=500)
    version: int = Field(ge=1)


@router.get(
    "/home-summary",
    response_model=public_out.HomeSummary,
    response_model_exclude_unset=True,
)
def home_summary(db: Session = Depends(get_db)):
    instant = now()
    start, tomorrow = dhaka_today_window(instant)
    relevant = (
        schedule_query()
        .with_only_columns(Schedule.location_id, Schedule.coverage)
        .where(
            Schedule.status == "announced",
            Schedule.starts_at < tomorrow,
            Schedule.ends_at > start,
            load_shedding_schedule(),
            or_(
                Notice.valid_from.is_(None),
                Notice.valid_from < tomorrow,
            ),
            or_(Notice.valid_to.is_(None), Notice.valid_to > start),
            func.greatest(Schedule.starts_at, Notice.valid_from)
            < func.least(Schedule.ends_at, Notice.valid_to),
        )
        .subquery()
    )
    coverage = (
        func.jsonb_array_elements(relevant.c.coverage).table_valued("value").lateral()
    )
    location = func.coalesce(
        coverage.c.value.cast(Schedule.coverage.type)["id"].astext,
        relevant.c.location_id.cast(String),
    )
    result = (
        db.execute(
            select(
                select(func.count(Location.id))
                .where(Location.verification_status == "verified")
                .scalar_subquery()
                .label("verified_areas"),
                select(func.count(Notice.id))
                .where(*public_notice(), started_notices(instant))
                .scalar_subquery()
                .label("verified_notices"),
                select(func.count(func.distinct(location)))
                .select_from(relevant.outerjoin(coverage, true()))
                .scalar_subquery()
                .label("scheduled_load_shedding_areas"),
            )
        )
        .mappings()
        .one()
    )
    scheduled_areas = db.scalars(
        select(Location.name_bn)
        .where(
            Location.id.cast(String).in_(
                select(location).select_from(relevant.outerjoin(coverage, true()))
            )
        )
        .order_by(Location.name_bn)
        .limit(5)
    ).all()
    main_cities = ("সিলেট", "ঢাকা", "চট্টগ্রাম", "রাজশাহী", "খুলনা", "বরিশাল", "রংপুর", "ময়মনসিংহ")
    normalized_city = func.regexp_replace(
        Location.name_bn, " (জেলা|বিভাগ|সিটি কর্পোরেশন)$", ""
    )
    city_names = set(
        db.scalars(
            select(normalized_city).where(
                normalized_city.in_(main_cities),
                Location.verification_status == "verified",
                Location.kind.in_(("division", "district", "city_corporation")),
            )
        ).all()
    )
    return dict(result) | {
        "scheduled_area_names": scheduled_areas,
        "quick_cities": [city for city in main_cities if city in city_names],
        "retrieved_at": instant,
        "notice_source_status": notice_source_status(db, instant),
    }


@router.get("/notices", response_model=NoticePage, response_model_exclude_unset=True)
@cached_public_notice(lambda: now())
def notice_list(
    db: Session = Depends(get_db),
    search: str = Query("", max_length=240),
    status: Literal["verified", "unverified", "rejected"] | None = None,
    location_id: uuid.UUID | None = None,
    category: str | None = None,
    feeder: str | None = None,
    office: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort: Literal["newest", "oldest"] = "newest",
    include_schedule: bool = False,
    schedule_view: Literal["upcoming", "in_window", "announced", "cancelled"]
    | None = None,
    schedule_day: date | None = None,
):
    # Public filters only inspect schedules that are themselves public.
    instant = now()
    stmt = select(Notice).where(*public_notice(), started_notices(instant))
    schedule_filters = []
    area = db.get(Location, location_id) if location_id else None
    coverage = area_coverage(db, area) if area else None
    if location_id:
        schedule_filters.append(
            (
                coverage.confirmed_candidates()
                if schedule_view == "announced"
                else coverage.candidates()
            )
            if coverage
            else False
        )
    if category:
        schedule_filters.append(Schedule.category == category)
    starts = func.greatest(Schedule.starts_at, Notice.valid_from)
    ends = func.least(Schedule.ends_at, Notice.valid_to)
    if schedule_day:
        if not date(2000, 1, 1) <= schedule_day <= date(2100, 12, 31):
            raise HTTPException(422, "Schedule date is outside the supported range")
        day_start, day_end = dhaka_day(schedule_day)
        schedule_filters.extend((starts < ends, starts < day_end, ends > day_start))
    if schedule_view == "cancelled":
        schedule_filters.append(Schedule.status == "cancelled")
    elif schedule_view:
        schedule_filters.extend(
            (
                Schedule.status == "announced",
                starts < ends,
                ends > instant,
            )
        )
        if schedule_view == "announced":
            schedule_filters.extend(
                (Notice.published_at <= instant, Notice.verified_at <= instant)
            )
        if schedule_view == "upcoming":
            schedule_filters.append(starts > instant)
        elif schedule_view == "in_window":
            schedule_filters.append(starts <= instant)
    if schedule_filters:
        covered = (
            select(Schedule.notice_id)
            .where(
                Schedule.notice_id == Notice.id,
                Schedule.lifecycle == "published",
                evidence_visibility(Schedule),
                *schedule_filters,
            )
            .correlate(Notice)
        )
        stmt = stmt.where(Notice.id.in_(covered))
    if feeder:
        stmt = stmt.where(False)
    if search:
        pattern = f"%{escape_like(search)}%"
        stmt = stmt.where(
            or_(
                Notice.title.ilike(pattern, escape="\\"),
                Notice.id.cast(String) == search,
            )
        )
    if status:
        stmt = stmt.where(Notice.verification_status == status)
    if office:
        stmt = stmt.where(Notice.publisher == office)
    result = list_page(
        db,
        stmt.order_by(
            Notice.created_at.desc() if sort == "newest" else Notice.created_at,
            Notice.id,
        ),
        page,
        page_size,
        lambda notice: notice_json(notice, instant),
    )
    if include_schedule and result["items"]:
        ids = [item["id"] for item in result["items"]]
        schedules = db.execute(
            schedule_query()
            .add_columns(Location.name_bn, Notice)
            .join(Location, Location.id == Schedule.location_id)
            .where(Schedule.notice_id.in_(ids), *schedule_filters)
            .ext(distinct_on(Schedule.notice_id))
            .order_by(
                Schedule.notice_id,
                (Schedule.status == "announced").desc(),
                (Schedule.ends_at > instant).desc(),
                Schedule.starts_at.desc(),
                Schedule.id,
            )
        )
        schedules = schedules.all()
        previous = {}
        for entry in db.scalars(
            select(EvidenceAudit)
            .where(
                EvidenceAudit.entity_type == "schedules",
                EvidenceAudit.action.in_(("before_edit", "notice_revision")),
                EvidenceAudit.entity_id.in_(
                    [schedule.id for schedule, _, _ in schedules]
                ),
                EvidenceAudit.snapshot["lifecycle"].astext == "published",
                EvidenceAudit.snapshot["status"].astext == "announced",
            )
            .order_by(EvidenceAudit.created_at.desc(), EvidenceAudit.id)
        ):
            previous.setdefault(entry.entity_id, entry.snapshot)
        history = {}
        for entry in db.scalars(
            select(EvidenceAudit)
            .where(
                EvidenceAudit.entity_type == "schedules",
                EvidenceAudit.action == "public_window_change",
                EvidenceAudit.entity_id.in_(
                    [schedule.id for schedule, _, _ in schedules]
                ),
            )
            .order_by(EvidenceAudit.created_at.desc(), EvidenceAudit.id.desc())
        ):
            items = history.setdefault(entry.entity_id, [])
            if len(items) < 20:
                items.append(entry.snapshot | {"changed_at": entry.created_at})
        by_notice = {
            schedule.notice_id: {
                "id": schedule.id,
                "scope_confirmed": bool(
                    area
                    and area.verification_status == "verified"
                    and coverage
                    and coverage.confirms(coverage.match(schedule))
                ),
                "effective_starts_at": effective_window(schedule, notice)[0],
                "effective_ends_at": effective_window(schedule, notice)[1],
                "location_name": name,
                "coverage": schedule.coverage,
                "category": schedule.category,
                "starts_at": schedule.starts_at,
                "ends_at": schedule.ends_at,
                "scheduled_start_at": effective_window(schedule, notice)[0],
                "scheduled_end_at": effective_window(schedule, notice)[1],
                "actual_started_at": None,
                "actual_restored_at": None,
                "status": schedule.status,
                "category_label": category_label(schedule.category),
                "history": history.get(schedule.id, []),
                "previous_starts_at": previous.get(schedule.id, {}).get("starts_at"),
                "previous_ends_at": previous.get(schedule.id, {}).get("ends_at"),
                **schedule_state(schedule, instant, notice),
            }
            for schedule, name, notice in schedules
        }
        for preview in by_notice.values():
            old_start = preview["previous_starts_at"]
            old_end = preview["previous_ends_at"]
            if (
                not old_start
                or not old_end
                or (
                    datetime.fromisoformat(old_start) == preview["starts_at"]
                    and datetime.fromisoformat(old_end) == preview["ends_at"]
                )
            ):
                preview["previous_starts_at"] = preview["previous_ends_at"] = None
        for item in result["items"]:
            item["schedule"] = by_notice.get(item["id"])
    result["source_status"] = (
        notice_source_status(db, instant, coverage)
        if coverage or not location_id
        else {
            "state": "unchecked",
            "checked_at": None,
            "last_successful_check_at": None,
        }
    )
    return result


@router.get("/notices/planned-week", response_model=public_out.PlannedWeek)
def notice_planned_week(location_id: uuid.UUID, db: Session = Depends(get_db)):
    area = db.get(Location, location_id)
    if area is None or area.verification_status != "verified":
        raise HTTPException(404, "Verified area not found")
    instant = now()
    coverage = area_coverage(db, area)
    return planned_week(db, area, coverage, instant)


@router.get(
    "/notices/{key}", response_model=NoticeResponse, response_model_exclude_unset=True
)
@cached_public_notice(lambda: now())
def notice_detail(key: uuid.UUID, db: Session = Depends(get_db)):
    instant = now()
    item = db.scalar(
        select(Notice).where(
            Notice.id == key, *public_notice(), started_notices(instant)
        )
    )
    if not item:
        raise HTTPException(404, "Record not found")
    return notice_json(item, instant)


class NoticeFeedback(BaseModel):
    reason: Literal["time", "area", "source", "other"]
    note: str = Field("", max_length=300)


@router.post(
    "/notices/{key}/feedback",
    status_code=201,
    response_model=public_out.FeedbackReceipt,
    response_model_exclude_unset=True,
)
def notice_feedback(
    key: uuid.UUID,
    body: NoticeFeedback,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
):
    notice = db.scalar(
        select(Notice)
        .where(Notice.id == key, *public_notice(), started_notices(now()))
        .with_for_update()
    )
    if not notice:
        raise HTTPException(404, "নোটিশটি পাওয়া যায়নি।")
    recent = db.scalar(
        select(EvidenceAudit.id)
        .where(
            EvidenceAudit.entity_id == key,
            EvidenceAudit.entity_type == "notices",
            EvidenceAudit.action == "feedback",
            EvidenceAudit.actor_id == actor.id,
            EvidenceAudit.created_at >= now() - timedelta(minutes=10),
        )
        .limit(1)
    )
    if recent:
        raise HTTPException(
            429, "আপনি এই নোটিশ নিয়ে জানিয়েছেন। ১০ মিনিট পরে আবার চেষ্টা করুন।"
        )
    note = "".join(ch for ch in body.note.strip() if ch.isprintable())
    db.add(
        EvidenceAudit(
            actor_id=actor.id,
            entity_id=key,
            entity_type="notices",
            action="feedback",
            snapshot={"reason": body.reason, "note": note},
        )
    )
    db.commit()
    return {"received": True}


@router.post(
    "/admin/notices",
    response_model=NoticeResponse,
    response_model_exclude_unset=True,
    status_code=201,
)
def add_notice(
    body: NoticeBody, db: Session = Depends(get_db), actor: User = Depends(admin_user)
):
    data = body.model_dump(exclude={"version"})
    data["source_url"] = str(body.source_url)
    data["is_demo"] = get_settings().demo_instance or body.is_demo
    item = Notice(**data, lifecycle="draft", created_by=actor.id, updated_by=actor.id)
    db.add(item)
    db.flush()
    audit(db, actor, item, "create")
    db.commit()
    return notice_json(item, private=True)


@router.put(
    "/admin/notices/{key}",
    response_model=NoticeResponse,
    response_model_exclude_unset=True,
)
def edit_notice(
    key: uuid.UUID,
    body: NoticeBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    lock_notification_changes(db)
    item = locked(db, Notice, key, body.version)
    schedules = db.scalars(
        select(Schedule)
        .where(Schedule.notice_id == item.id, Schedule.status == "announced")
        .with_for_update()
    ).all()
    instant = now()
    for schedule in schedules:
        remember_published_schedule(db, schedule, item, instant)
    audit(db, actor, item, "before_edit")
    data = body.model_dump(exclude={"version"})
    for key in ("valid_from", "valid_to"):
        if key not in body.model_fields_set:
            data[key] = getattr(item, key)
    if (
        data["valid_from"] is not None
        and data["valid_to"] is not None
        and data["valid_from"] >= data["valid_to"]
    ):
        raise HTTPException(422, "মেয়াদ শেষের সময় শুরুর পর হতে হবে।")
    for k, v in data.items():
        setattr(item, k, str(v) if k == "source_url" else v)
    item.is_demo = get_settings().demo_instance or body.is_demo
    item.lifecycle = "draft"
    item.verification_status = "unverified"
    item.verified_by = None
    item.verified_at = None
    item.version += 1
    item.updated_by = actor.id
    for schedule in schedules:
        audit(db, actor, schedule, "notice_revision")
        schedule.status = "superseded"
        schedule.version += 1
    # Material revisions require a new notice review before schedules can be public.
    db.commit()
    return notice_json(item, private=True)


@router.post(
    "/admin/notices/{key}/{action}",
    response_model=NoticeResponse,
    response_model_exclude_unset=True,
)
def notice_action(
    key: uuid.UUID,
    action: Literal["verify", "publish", "withdraw", "archive"],
    body: VersionBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    lock_notification_changes(db)
    item = locked(db, Notice, key, body.version)
    db.info["audit_reason"] = body.reason
    if action in {"cancel", "withdraw", "archive"} and len(body.reason.strip()) < 5:
        raise HTTPException(422, "Reason of at least five characters required")
    audit(db, actor, item, action)
    instant = now()
    schedules = (
        db.scalars(
            select(Schedule).where(
                Schedule.notice_id == item.id,
                Schedule.lifecycle == "published",
                Schedule.status == "announced",
            )
        ).all()
        if action == "publish"
        else []
    )
    for schedule in schedules:
        remember_published_schedule(db, schedule, item, instant)
    apply_notice_action(item, action, actor.id, instant)
    item.version += 1
    item.updated_by = actor.id
    for schedule in schedules:
        notify_publication(db, schedule, item, instant)
    db.commit()
    return notice_json(item, private=True)


@router.delete("/admin/notices/{key}", status_code=204)
def delete_notice(
    key: uuid.UUID,
    version: int,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    item = locked(db, Notice, key, version)
    if (
        item.lifecycle != "draft"
        or db.scalar(
            select(EvidenceAudit.id)
            .where(EvidenceAudit.entity_id == key, EvidenceAudit.action == "publish")
            .limit(1)
        )
        or db.scalar(select(Schedule.id).where(Schedule.notice_id == key).limit(1))
    ):
        raise HTTPException(
            409, "Preserve published/referenced evidence; withdraw or archive instead"
        )
    audit(db, actor, item, "delete")
    db.delete(item)
    db.commit()


def schedule_query():
    return (
        select(Schedule)
        .join(Notice, Notice.id == Schedule.notice_id)
        .where(*public_schedules())
    )


@router.get(
    "/schedules",
    response_model=Page[ScheduleResponse],
    response_model_exclude_unset=True,
)
def schedule_list(
    db: Session = Depends(get_db),
    location_id: uuid.UUID | None = None,
    search: str = Query("", max_length=240),
    office: str | None = None,
    feeder: str | None = None,
    category: str | None = None,
    status: Literal["announced", "cancelled", "superseded"] | None = None,
    starts_before: datetime | None = None,
    ends_after: datetime | None = None,
    sort: Literal["newest", "oldest"] = "newest",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    instant = now()
    stmt = schedule_query().where(started_notices(instant))
    if location_id:
        area = db.get(Location, location_id)
        stmt = stmt.where(area_coverage(db, area).candidates() if area else False)
    if search:
        pattern = f"%{escape_like(search)}%"
        stmt = stmt.where(
            or_(
                Notice.title.ilike(pattern, escape="\\"),
                Schedule.id.cast(String) == search,
            )
        )
    if office:
        stmt = stmt.where(Notice.publisher == office)
    if feeder:
        stmt = stmt.where(
            False
        )  # Registry claims are not implicit schedule coverage; never infer mappings.
    if category:
        stmt = stmt.where(Schedule.category == category)
    if status:
        stmt = stmt.where(Schedule.status == status)
    if starts_before and starts_before.tzinfo is None:
        raise HTTPException(422, "Timezone offset required")
    if ends_after and ends_after.tzinfo is None:
        raise HTTPException(422, "Timezone offset required")
    if starts_before:
        stmt = stmt.where(Schedule.starts_at < aware(starts_before))
    if ends_after:
        stmt = stmt.where(Schedule.ends_at > aware(ends_after))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(
        stmt.add_columns(Notice)
        .order_by(
            Schedule.starts_at.desc() if sort == "newest" else Schedule.starts_at,
            Schedule.id,
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return {
        "items": [
            schedule_json(schedule, instant, notice)
            | {"notice": notice_json(notice, instant, include_body=False)}
            for schedule, notice in rows
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get(
    "/schedules/{key}",
    response_model=ScheduleResponse,
    response_model_exclude_unset=True,
)
def schedule_detail(key: uuid.UUID, db: Session = Depends(get_db)):
    instant = now()
    row = db.execute(
        schedule_query()
        .add_columns(Notice)
        .where(Schedule.id == key, started_notices(instant))
    ).one_or_none()
    if not row:
        raise HTTPException(404, "রেকর্ড পাওয়া যায়নি।")
    schedule, notice = row
    return schedule_json(schedule, instant, notice) | {
        "notice": notice_json(notice, instant, include_body=False)
    }


def schedule_values(db, body):
    if body.feeder_id:
        raise HTTPException(
            422,
            "Schedule feeder integration is unavailable; use explicit source-named locations",
        )
    if body.ends_at <= body.starts_at:
        raise HTTPException(422, "End must follow start")
    notice = find(db, Notice, body.notice_id)
    if notice.verification_status != "verified":
        raise HTTPException(422, "Verified notice required")
    coverage = build_location_coverage(db, [body.location_id] + body.location_ids)
    data = body.model_dump(exclude={"version", "location_ids", "feeder_id"})
    return data | {"coverage": coverage, "is_demo": notice.is_demo}


@router.post(
    "/admin/schedules",
    status_code=201,
    response_model=admin_out.ManagedSchedule,
    response_model_exclude_unset=True,
)
def add_schedule(
    body: ScheduleBody, db: Session = Depends(get_db), actor: User = Depends(admin_user)
):
    item = Schedule(
        **schedule_values(db, body),
        lifecycle="draft",
        created_by=actor.id,
        updated_by=actor.id,
    )
    db.add(item)
    db.flush()
    audit(db, actor, item, "create")
    db.commit()
    duplicate = db.scalar(
        select(Schedule.id)
        .where(
            Schedule.id != item.id,
            Schedule.location_id == item.location_id,
            Schedule.starts_at < item.ends_at,
            Schedule.ends_at > item.starts_at,
        )
        .limit(1)
    )
    return schedule_json(item) | {
        "warning": "Overlapping announcement; review possible duplicate"
        if duplicate
        else None
    }


@router.put(
    "/admin/schedules/{key}",
    response_model=admin_out.ManagedSchedule,
    response_model_exclude_unset=True,
)
def edit_schedule(
    key: uuid.UUID,
    body: ScheduleBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    lock_notification_changes(db)
    item = locked(db, Schedule, key, body.version)
    remember_published_schedule(db, item, find(db, Notice, item.notice_id), now())
    audit(db, actor, item, "before_edit")
    for k, v in schedule_values(db, body).items():
        setattr(item, k, v)
    item.lifecycle = "draft"
    item.version += 1
    item.updated_by = actor.id
    db.commit()
    return schedule_json(item)


@router.post(
    "/admin/schedules/{key}/{action}",
    response_model=admin_out.ManagedSchedule,
    response_model_exclude_unset=True,
)
def schedule_action(
    key: uuid.UUID,
    action: Literal["publish", "cancel", "archive"],
    body: VersionBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    lock_notification_changes(db)
    item = locked(db, Schedule, key, body.version)
    db.info["audit_reason"] = body.reason
    if action in {"cancel", "withdraw", "archive"} and len(body.reason.strip()) < 5:
        raise HTTPException(422, "Reason of at least five characters required")
    audit(db, actor, item, action)
    if action == "publish":
        n = find(db, Notice, item.notice_id)
        instant = now()
        require_verified_notice(n, instant, must_be_published=True)
        remember_published_schedule(db, item, n, instant)
        item.lifecycle = "published"
        item.status = "announced"
    elif action == "cancel":
        record_schedule_cancellation(
            db, item, find(db, Notice, item.notice_id), actor.id, now()
        )
        item.status = "cancelled"
    else:
        item.lifecycle = "archived"
    item.version += 1
    item.updated_by = actor.id
    if action == "publish":
        notify_publication(db, item, n, instant)
    db.commit()
    return schedule_json(item)


@router.delete("/admin/schedules/{key}", status_code=204)
def delete_schedule(
    key: uuid.UUID,
    version: int,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    item = locked(db, Schedule, key, version)
    if item.lifecycle != "draft" or db.scalar(
        select(EvidenceAudit.id)
        .where(EvidenceAudit.entity_id == key, EvidenceAudit.action == "publish")
        .limit(1)
    ):
        raise HTTPException(
            409, "Cancel or archive previously published evidence instead"
        )
    audit(db, actor, item, "delete")
    db.delete(item)
    db.commit()


@router.get(
    "/admin/evidence/{entity}/{key}/revisions",
    response_model=admin_out.Revisions,
    response_model_exclude_unset=True,
)
def revisions(
    entity: Literal["notices", "schedules", "reports"],
    key: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=100),
):
    return {
        "items": [
            serialize(a)
            for a in db.scalars(
                select(EvidenceAudit)
                .where(
                    EvidenceAudit.entity_type == entity, EvidenceAudit.entity_id == key
                )
                .order_by(EvidenceAudit.created_at, EvidenceAudit.id)
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        ]
    }


class Observation(ReportInput):
    model_config = ConfigDict(extra="forbid")
    note: str = Field(default="", max_length=160)
    device_id: uuid.UUID | None = None

    @field_validator("note")
    @classmethod
    def plain_note(cls, value):
        chars = (
            " " if char.isspace() else char
            for char in unicodedata.normalize("NFC", value)
            if char.isspace()
            or char in "\u200c\u200d"
            or (not unicodedata.category(char).startswith("C") and char not in "<>")
        )
        return " ".join("".join(chars).split())


def report_actor_filter(user_id, device_hash):
    if user_id is None:
        return Report.device_hash == device_hash
    if device_hash is None:
        return Report.user_id == user_id
    return or_(Report.user_id == user_id, Report.device_hash == device_hash)


def report_retry(seconds):
    return {"Retry-After": str(max(1, seconds))}


def fluctuation_reports_supported(db: Session) -> bool:
    return db.scalar(text("SELECT version_num FROM alembic_version")) == (
        FLUCTUATION_SCHEMA
    )


@router.get("/reports/capabilities", response_model=public_out.ReportCapabilities)
def report_capabilities(db: Session = Depends(get_db)):
    return {"fluctuating": fluctuation_reports_supported(db)}


@router.post(
    "/reports",
    response_model=ReportResponse,
    response_model_exclude_unset=True,
    status_code=201,
    dependencies=[Depends(limit_report)],
)
def submit_report(
    body: Observation, db: Session = Depends(get_db), user: User = Depends(current_user)
):
    return save_observation(body, db, user)


@router.post(
    "/reports/guest",
    response_model=ReportResponse,
    response_model_exclude_unset=True,
    status_code=201,
    dependencies=[Depends(limit_guest_report)],
)
def submit_guest_report(body: Observation, db: Session = Depends(get_db)):
    if not body.device_id or body.observed_at or body.note or body.kind == "still_off":
        raise HTTPException(422, "অ্যাকাউন্ট ছাড়া শুধু সংযোগের বর্তমান অবস্থা জানান।")
    return save_observation(body, db, None)


def save_observation(body, db, user):
    if body.kind == "fluctuating" and not fluctuation_reports_supported(db):
        raise HTTPException(503, "ওঠানামার রিপোর্ট নেওয়া এখনো চালু হয়নি।")
    user_id = user.id if user else None
    device_hash = sha256(body.device_id.bytes).hexdigest() if body.device_id else None
    if user:
        db.scalar(select(User).where(User.id == user_id).with_for_update())
    if device_hash:
        lock_id = int.from_bytes(bytes.fromhex(device_hash[:16]), "big", signed=True)
        db.execute(select(func.pg_advisory_xact_lock(lock_id)))
    request_actor = Report.user_id == user_id
    if not user:
        request_actor &= Report.device_hash == device_hash
    existing = db.scalar(
        select(Report).where(
            request_actor, Report.idempotency_key == body.idempotency_key
        )
    )
    if existing:
        if any(
            getattr(existing, k) != getattr(body, k)
            for k in ("location_id", "kind", "note")
        ) or (
            body.observed_at is not None and body.observed_at != existing.observed_at
        ):
            raise HTTPException(409, "Idempotency key reused with different payload")
        return report_json(existing)
    loc = find(db, Location, body.location_id)
    if loc.verification_status != "verified":
        raise HTTPException(422, "রিপোর্ট দিতে যাচাইকৃত এলাকা বেছে নিন।")
    config = get_settings()
    instant = now()
    observed_at = body.observed_at or instant
    if not (
        instant - timedelta(hours=config.report_backdate_hours)
        <= observed_at
        <= instant + timedelta(seconds=config.report_future_seconds)
    ):
        raise HTTPException(422, "পর্যবেক্ষণের সময় অনুমোদিত সীমার বাইরে।")

    actors = report_actor_filter(user_id, device_hash)
    if config.report_cooldown_seconds:
        previous_same_type = db.scalar(
            select(func.max(Report.created_at)).where(
                actors,
                Report.location_id == loc.id,
                Report.kind == body.kind,
                Report.created_at
                > instant - timedelta(seconds=config.report_cooldown_seconds),
            )
        )
        if previous_same_type:
            available_at = previous_same_type + timedelta(
                seconds=config.report_cooldown_seconds
            )
            wait = max(1, int((available_at - instant).total_seconds() + 0.999999))
            minutes = str((wait + 59) // 60).translate(
                str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
            )
            raise HTTPException(
                429,
                f"আপনি ইতিমধ্যে রিপোর্ট করেছেন, {minutes} মিনিট পরে আবার চেষ্টা করুন।",
                headers=report_retry(wait),
            )

    account_count, device_count = db.execute(
        select(
            func.count().filter(Report.user_id == user_id) if user else literal(0),
            func.count().filter(Report.device_hash == device_hash)
            if device_hash
            else literal(0),
        )
        .select_from(Report)
        .where(actors, Report.created_at > instant - timedelta(hours=1))
    ).one()
    if max(account_count, device_count) >= config.report_rate_limit:
        raise HTTPException(
            429,
            "গত এক ঘণ্টায় রিপোর্টের সীমা পূর্ণ হয়েছে। পরে আবার চেষ্টা করুন।",
            headers=report_retry(3600),
        )

    item = Report(
        user_id=user_id,
        **body.model_dump(exclude={"device_id", "observed_at"}),
        observed_at=observed_at,
        created_at=instant,
        device_hash=device_hash,
        moderation="accepted",
        is_demo=config.demo_instance,
    )
    if body.kind == "fluctuating" and observed_at > instant:
        item.moderation = "pending"
    if not user or body.kind == "fluctuating":
        db.add(item)
        db.commit()
        return report_json(item, instant, location_name=loc.name_bn)
    previous = db.scalar(
        select(Report)
        .where(
            Report.user_id == user_id,
            Report.location_id == loc.id,
            Report.kind != "fluctuating",
            Report.moderation == "accepted",
        )
        .order_by(Report.observed_at.desc(), Report.id.desc())
        .limit(1)
    )
    ep = db.scalar(
        select(PersonalEpisode)
        .where(
            PersonalEpisode.user_id == user_id,
            PersonalEpisode.location_id == loc.id,
            PersonalEpisode.is_open.is_(True),
        )
        .with_for_update()
    )
    if (
        ep
        and body.kind == "power_back"
        and ep.started_at
        and observed_at < ep.started_at
    ):
        raise HTTPException(422, "Restoration precedes personal outage start")
    if observed_at > instant or (previous and observed_at < previous.observed_at):
        # A clock-skew-tolerated submission is retained, not treated as a future fact.
        item.moderation = "pending"
    else:
        # Consecutive restoration confirmations belong to the previous episode;
        # they do not invent a new interruption or move its first reported end.
        if (
            not ep
            and body.kind == "power_back"
            and previous
            and previous.kind == "power_back"
            and previous.episode_id
        ):
            ep = db.get(PersonalEpisode, previous.episode_id)
        if not ep:
            ep = PersonalEpisode(
                user_id=user_id,
                location_id=loc.id,
                started_at=observed_at if body.kind == "power_off" else None,
                last_observed_at=observed_at,
                is_open=body.kind != "power_back",
                ended_at=observed_at if body.kind == "power_back" else None,
            )
            db.add(ep)
            db.flush()
        else:
            ep.last_observed_at = observed_at
            if body.kind == "power_back" and ep.is_open:
                ep.ended_at = observed_at
                ep.is_open = False
        item.episode_id = ep.id
    db.add(item)
    db.commit()
    return report_json(item, instant, location_name=loc.name_bn)


def community_cutoff(instant):
    return instant - timedelta(minutes=get_settings().community_window_minutes)


def public_report_filter(location_id, instant):
    return (
        Report.location_id == location_id,
        Report.kind != "fluctuating",
        Report.observed_at <= instant,
        Report.moderation == "accepted",
        evidence_visibility(Report),
    )


def area_report_timeline(db, area, instant):
    start = community_cutoff(instant)
    is_current = Report.observed_at >= start
    ranked = (
        select(
            Report.id,
            func.count().over(partition_by=is_current).label("total"),
            func.row_number()
            .over(
                partition_by=is_current,
                order_by=(
                    Report.observed_at.desc(),
                    Report.created_at.desc(),
                    Report.id.desc(),
                ),
            )
            .label("rank"),
        )
        .where(*public_report_filter(area.id, instant))
        .subquery()
    )
    records = db.execute(
        select(Report, ranked.c.total)
        .join(ranked, ranked.c.id == Report.id)
        .where(ranked.c.rank <= 5)
        .order_by(Report.observed_at.desc(), Report.created_at.desc(), Report.id.desc())
    ).all()
    current, older = [], []
    older_total = 0
    for record, total in records:
        if record.observed_at < start:
            older_total = total
        target = current if record.observed_at >= start else older
        target.append(
            report_json(record, instant, compact=True, location_name=area.name_bn)
        )
    return current, older, older_total


@router.get(
    "/reports", response_model=Page[ReportResponse], response_model_exclude_unset=True
)
def recent_reports(
    location_id: uuid.UUID,
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    period: Literal["all", "current", "older"] = "all",
):
    instant = now()
    statement = (
        select(Report)
        .options(joinedload(Report.location))
        .where(*public_report_filter(location_id, instant))
    )
    if period == "current":
        statement = statement.where(Report.observed_at >= community_cutoff(instant))
    if period == "older":
        statement = statement.where(Report.observed_at < community_cutoff(instant))
    return list_page(
        db,
        statement.order_by(
            Report.observed_at.desc(), Report.created_at.desc(), Report.id.desc()
        ),
        page,
        page_size,
        lambda report: report_json(report, instant, compact=True),
    )


@router.get(
    "/me/reports",
    response_model=Page[ReportResponse],
    response_model_exclude_unset=True,
)
def own_reports(
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
    location_id: uuid.UUID | None = None,
    start: datetime | None = None,
    end: datetime | None = None,
    moderation: Literal["accepted", "pending", "rejected"] | None = None,
    sort: Literal["newest", "oldest"] = "newest",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    filters = [Report.user_id == user.id, evidence_visibility(Report)]
    if location_id:
        filters.append(Report.location_id == location_id)
    if start:
        filters.append(Report.observed_at >= aware(start))
    if end:
        filters.append(Report.observed_at < aware(end))
    if moderation:
        filters.append(Report.moderation == moderation)
    sort_column = Report.observed_at if start or end else Report.created_at
    order = sort_column.desc() if sort == "newest" else sort_column.asc()
    return list_page(
        db,
        select(Report)
        .options(joinedload(Report.location))
        .where(*filters)
        .order_by(order, Report.id),
        page,
        page_size,
        lambda report: report_json(report, private=True),
    )


@router.get(
    "/me/episodes",
    response_model=public_out.Page[public_out.MeasuredEpisode],
    response_model_exclude_unset=True,
)
def own_episodes(
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    return list_page(
        db,
        select(PersonalEpisode)
        .where(PersonalEpisode.user_id == user.id)
        .order_by(PersonalEpisode.last_observed_at.desc(), PersonalEpisode.id),
        page,
        page_size,
        lambda e: (
            serialize(e)
            | {
                "duration_seconds": (e.ended_at - e.started_at).total_seconds()
                if e.started_at and e.ended_at
                else None
            }
        ),
    )


@router.get(
    "/reports/summary",
    response_model=public_out.CommunitySummary,
    response_model_exclude_unset=True,
)
def summary(location_id: uuid.UUID, db: Session = Depends(get_db)):
    return build_community_summary(db, location_id, now())


def _summarize_pulse_window(rows, end_t, window, config):
    start = end_t - timedelta(minutes=window)
    counts = dict.fromkeys(["power_off", "power_back", "still_off"], 0)
    seen_accounts = set()
    seen_devices = set()
    latest_time = None
    earliest_time = None
    for kind, observed_at, user_id, device_hash in rows:
        if observed_at > end_t or observed_at < start:
            continue
        account_key = str(user_id) if user_id is not None else device_hash
        device_key = device_hash if device_hash is not None else str(user_id)
        first_account = account_key not in seen_accounts
        first_device = device_key not in seen_devices
        seen_accounts.add(account_key)
        seen_devices.add(device_key)
        if first_account and first_device:
            counts[kind] += 1
            latest_time = max(latest_time, observed_at) if latest_time else observed_at
            earliest_time = (
                min(earliest_time, observed_at) if earliest_time else observed_at
            )
    return _community_result(counts, latest_time, earliest_time, end_t, window, config)


@router.get(
    "/reports/pulse",
    response_model=public_out.CommunityPulse,
    response_model_exclude_unset=True,
)
def guest_report_summary(location_id: uuid.UUID, db: Session = Depends(get_db)):
    instant = now()
    config = get_settings()
    rows = db.execute(
        select(
            Report.kind,
            Report.observed_at,
            Report.user_id,
            Report.device_hash,
        )
        .where(
            *public_report_filter(location_id, instant),
            Report.observed_at >= instant - timedelta(minutes=60),
        )
        .order_by(Report.observed_at.desc(), Report.created_at.desc(), Report.id.desc())
    ).all()
    recent = _summarize_pulse_window(rows, instant, 10, config)
    buckets = [
        _summarize_pulse_window(rows, instant - timedelta(minutes=offset), 10, config)[
            "without_power"
        ]
        for offset in (50, 40, 30, 20, 10, 0)
    ]
    return {"recent": recent, "without_power_by_interval": buckets}


def build_community_summary(db, location_id, instant, window=None):
    config = get_settings()
    window = window or get_settings().community_window_minutes
    start = instant - timedelta(minutes=window)
    latest_first = (
        Report.observed_at.desc(),
        Report.created_at.desc(),
        Report.id.desc(),
    )
    latest = (
        select(
            Report.kind,
            Report.observed_at,
            func.row_number()
            .over(
                partition_by=func.coalesce(
                    Report.user_id.cast(String), Report.device_hash
                ),
                order_by=latest_first,
            )
            .label("account_rank"),
            func.row_number()
            .over(
                partition_by=func.coalesce(
                    Report.device_hash, Report.user_id.cast(String)
                ),
                order_by=latest_first,
            )
            .label("device_rank"),
        )
        .where(*public_report_filter(location_id, instant), Report.observed_at >= start)
        .subquery()
    )
    counts = dict.fromkeys(["power_off", "power_back", "still_off"], 0)
    latest_time = None
    earliest_time = None
    for kind, count, observed, earliest in db.execute(
        select(
            latest.c.kind,
            func.count(),
            func.max(latest.c.observed_at),
            func.min(latest.c.observed_at),
        )
        .where(latest.c.account_rank == 1, latest.c.device_rank == 1)
        .group_by(latest.c.kind)
    ):
        counts[kind] = count
        latest_time = max(latest_time, observed) if latest_time else observed
        earliest_time = min(earliest_time, earliest) if earliest_time else earliest
    return _community_result(
        counts, latest_time, earliest_time, instant, window, config
    )


def _community_result(counts, latest_time, earliest_time, instant, window, config):
    start = instant - timedelta(minutes=window)
    off = counts["power_off"] + counts["still_off"]
    label = (
        "mixed"
        if off and counts["power_back"]
        else "interruptions_reported"
        if off
        else "restoration_reports"
        if counts["power_back"]
        else "no_recent_reports"
    )
    total = sum(counts.values())
    return {
        "counts": counts,
        "unique_reporters": total,
        "window_minutes": window,
        "without_power": off,
        "with_power": counts["power_back"],
        "low_confidence": total < config.community_min_reporters,
        "evidence_label": label,
        "window_start": start,
        "window_end": instant,
        "retrieved_at": instant,
        "latest_observed_at": latest_time,
        "next_report_expiry_at": (
            earliest_time + timedelta(minutes=window) if earliest_time else None
        ),
        "scope": "individual_connections_only",
        "area_status": "unknown",
    }


class ModerationBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    version: int = Field(default=1, ge=1)
    state: Literal["accepted", "rejected", "pending"]
    reason: str = Field(min_length=5, max_length=500)
    candidate_event_id: uuid.UUID | None = None


@router.post(
    "/admin/reports/{key}/moderate",
    response_model=ReportResponse,
    response_model_exclude_unset=True,
)
def moderate(
    key: uuid.UUID,
    body: ModerationBody,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    item = find(db, Report, key)
    db.scalar(select(User).where(User.id == item.user_id).with_for_update())
    db.refresh(item)
    if item.version != body.version:
        raise HTTPException(409, "Report changed; reload before reviewing")
    if body.state == "accepted" and item.observed_at > now():
        raise HTTPException(
            422, "Future observations require review after their observation time"
        )
    item.version += 1
    db.info["audit_reason"] = body.reason
    if body.candidate_event_id:
        event = find(db, OutageEvent, body.candidate_event_id)
        if event.location_id != item.location_id:
            raise HTTPException(422, "Event scope differs")
    db.add(
        EvidenceAudit(
            actor_id=actor.id,
            entity_id=item.id,
            entity_type="reports",
            action="moderate",
            snapshot=jsonable_encoder(
                {
                    key: value
                    for key, value in serialize(item).items()
                    if key != "device_hash"
                }
            )
            | {"reason": body.reason, "new_state": body.state},
        )
    )
    item.moderation = body.state
    item.candidate_event_id = body.candidate_event_id
    db.flush()
    if item.user_id:
        rebuild_episodes(db, item.user_id, item.location_id)
    db.commit()
    return report_json(item)


@router.get(
    "/admin/notices",
    response_model=Page[NoticeResponse],
    response_model_exclude_unset=True,
)
def admin_notice_list(
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str = Query("", max_length=240),
):
    return list_page(
        db,
        select(Notice)
        .where(Notice.title.ilike(f"%{escape_like(search)}%", escape="\\"))
        .order_by(Notice.created_at.desc(), Notice.id),
        page,
        page_size,
        lambda notice: notice_json(notice, private=True),
    )


@router.get(
    "/admin/schedules",
    response_model=public_out.Page[admin_out.ManagedSchedule],
    response_model_exclude_unset=True,
)
def admin_schedule_list(
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    return list_page(
        db,
        select(Schedule).order_by(Schedule.created_at.desc(), Schedule.id),
        page,
        page_size,
        schedule_json,
    )


def rebuild_episodes(db, user_id, location_id):
    """Review corrections rebuild only personal history from remaining accepted evidence."""
    rows = db.scalars(
        select(Report)
        .where(Report.user_id == user_id, Report.location_id == location_id)
        .order_by(Report.observed_at, Report.created_at, Report.id)
    ).all()
    for r in rows:
        r.episode_id = None
    db.flush()
    for ep in db.scalars(
        select(PersonalEpisode).where(
            PersonalEpisode.user_id == user_id,
            PersonalEpisode.location_id == location_id,
        )
    ):
        db.delete(ep)
    db.flush()
    ep = None
    last_closed = None
    for r in rows:
        if (
            r.kind == "fluctuating"
            or r.moderation != "accepted"
            or (r.is_demo and not get_settings().demo_instance)
            or r.observed_at > now()
        ):
            continue
        if ep is None and r.kind == "power_back" and last_closed is not None:
            r.episode_id = last_closed.id
            last_closed.last_observed_at = r.observed_at
            continue
        if ep is None:
            ep = PersonalEpisode(
                user_id=user_id,
                location_id=location_id,
                started_at=r.observed_at if r.kind == "power_off" else None,
                last_observed_at=r.observed_at,
                is_open=True,
            )
            db.add(ep)
            db.flush()
        r.episode_id = ep.id
        ep.last_observed_at = r.observed_at
        if r.kind == "power_back":
            ep.ended_at = r.observed_at
            ep.is_open = False
            last_closed = ep
            ep = None


@router.get(
    "/admin/reports",
    response_model=Page[ReportResponse],
    response_model_exclude_unset=True,
)
def admin_reports(
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    return list_page(
        db,
        select(Report)
        .options(joinedload(Report.location))
        .order_by(Report.created_at.desc(), Report.id),
        page,
        page_size,
        lambda report: report_json(report, private=True),
    )
