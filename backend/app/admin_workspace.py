"""Bounded management lists; authorization is independent of the client workspace."""

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.orm import Session, joinedload

from . import admin_contracts as admin_out
from . import evidence_contracts as public_out
from .api import aware, find, list_page
from .data_mode import evidence_visibility
from .db import get_db
from .evidence_service import (
    escape_like,
    notice_json,
    public_notice,
    report_json,
    schedule_json,
    serialize,
)
from .limiting import limit_write
from .managed_notices import managed_schedule_json
from .models import (
    EvidenceAudit,
    Location,
    Notice,
    OutageEvent,
    PersonalEpisode,
    Report,
    Schedule,
    User,
)
from .security import admin_user, now

router = APIRouter(
    prefix="/api/admin",
    tags=["admin workspace"],
    dependencies=[Depends(limit_write)],
)
MODELS = {
    "notices": Notice,
    "schedules": Schedule,
    "reports": Report,
    "locations": Location,
    "events": OutageEvent,
    "audit": EvidenceAudit,
}


@router.get(
    "/overview", response_model=admin_out.Overview, response_model_exclude_unset=True
)
def overview(db: Session = Depends(get_db), actor: User = Depends(admin_user)):
    def count(model, *where):
        return db.scalar(select(func.count()).select_from(model).where(*where))

    return {
        "draft_notices": count(
            Notice, Notice.lifecycle == "draft", evidence_visibility(Notice)
        ),
        "upcoming_schedules": db.scalar(
            select(func.count())
            .select_from(Schedule)
            .join(Notice)
            .where(
                *public_notice(),
                Schedule.lifecycle == "published",
                Schedule.status == "announced",
                evidence_visibility(Schedule),
                Schedule.starts_at >= now(),
            )
        ),
        "pending_reports": count(
            Report, Report.moderation == "pending", evidence_visibility(Report)
        ),
        "unrestored_events": count(OutageEvent, OutageEvent.restored_at.is_(None)),
        "candidate_events_supported": False,
        "at": now(),
    }


@router.get(
    "/list/{entity}",
    response_model=admin_out.AdminList,
    response_model_exclude_unset=True,
)
def listing(
    entity: Literal["notices", "schedules", "reports", "locations", "events", "audit"],
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
    search: str = Query("", max_length=240),
    status: str = Query("", max_length=30),
    location_id: uuid.UUID | None = None,
    office: str = Query("", max_length=160),
    category: str = Query("", max_length=100),
    kind: str = Query("", max_length=32),
    start: datetime | None = None,
    end: datetime | None = None,
    sort: Literal["newest", "oldest", "name", "time"] = "newest",
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
):
    m = MODELS[entity]
    stmt = select(m)
    if entity in {"notices", "schedules", "reports"}:
        stmt = stmt.where(evidence_visibility(m))
    names = {
        "notices": Notice.title,
        "locations": Location.name_bn,
        "schedules": Schedule.category,
        "reports": Report.kind,
        "events": OutageEvent.start_evidence,
        "audit": EvidenceAudit.action,
    }
    time = {
        "schedules": Schedule.starts_at,
        "reports": Report.observed_at,
        "events": OutageEvent.started_at,
    }.get(entity, m.created_at)
    if search:
        pattern = f"%{escape_like(search)}%"
        cond = [names[entity].ilike(pattern, escape="\\"), cast(m.id, String) == search]
        if entity == "locations":
            cond += [
                Location.name_en.ilike(pattern, escape="\\"),
                cast(Location.aliases, String).ilike(pattern, escape="\\"),
            ]
        if entity == "audit":
            cond += [cast(EvidenceAudit.entity_id, String) == search]
        if entity == "schedules":
            cond += [
                Schedule.notice_id.in_(
                    select(Notice.id).where(Notice.title.ilike(pattern, escape="\\"))
                )
            ]
        stmt = stmt.where(or_(*cond))
    if status:
        allowed = {
            "notices": {"draft", "published", "withdrawn", "archived"},
            "schedules": {"draft", "published", "archived", "cancelled", "superseded"},
            "reports": {"pending", "accepted", "rejected"},
            "locations": {"verified", "unverified"},
            "events": {"open", "completed"},
            "audit": set(),
        }
        if status not in allowed[entity]:
            raise HTTPException(422, "Invalid status for entity")
        if entity == "events":
            stmt = stmt.where(
                OutageEvent.restored_at.is_(None)
                if status == "open"
                else OutageEvent.restored_at.is_not(None)
            )
        else:
            column = (
                m.status
                if entity == "schedules" and status in {"cancelled", "superseded"}
                else m.lifecycle
                if entity in {"notices", "schedules"}
                else m.moderation
                if entity == "reports"
                else m.verification_status
            )
            stmt = stmt.where(column == status)
            if entity == "schedules" and status == "published":
                stmt = stmt.where(
                    Schedule.status == "announced",
                    Schedule.notice_id.in_(select(Notice.id).where(*public_notice())),
                )
    if location_id:
        if entity in {"schedules", "notices"}:
            covered = or_(
                Schedule.location_id == location_id,
                Schedule.coverage.contains([{"id": str(location_id)}]),
            )
            stmt = stmt.where(
                covered
                if entity == "schedules"
                else Notice.id.in_(select(Schedule.notice_id).where(covered))
            )
        elif entity in {"reports", "events"}:
            stmt = stmt.where(m.location_id == location_id)
        elif entity == "locations":
            stmt = stmt.where(Location.parent_id == location_id)
        else:
            raise HTTPException(422, "Location filter unavailable")
    if office:
        if entity == "notices":
            stmt = stmt.where(Notice.publisher == office)
        elif entity == "schedules":
            stmt = stmt.where(
                Schedule.notice_id.in_(
                    select(Notice.id).where(Notice.publisher == office)
                )
            )
        else:
            raise HTTPException(422, "Office filter unavailable")
    if category:
        if entity == "schedules":
            stmt = stmt.where(Schedule.category == category)
        elif entity == "notices":
            stmt = stmt.where(
                Notice.id.in_(
                    select(Schedule.notice_id).where(Schedule.category == category)
                )
            )
        else:
            raise HTTPException(422, "Category filter unavailable")
    if kind:
        if entity not in {"locations", "reports"}:
            raise HTTPException(422, "Type filter unavailable")
        stmt = stmt.where(m.kind == kind)
    if start:
        if start.tzinfo is None:
            raise HTTPException(422, "Timezone offset required")
        aware(start)
        stmt = stmt.where(time >= start)
    if end:
        if end.tzinfo is None:
            raise HTTPException(422, "Timezone offset required")
        aware(end)
        stmt = stmt.where(time < end)
    if start and end and end <= start:
        raise HTTPException(422, "End must follow start")
    order = {
        "newest": m.created_at.desc(),
        "oldest": m.created_at,
        "name": names[entity],
        "time": time,
    }[sort]
    if entity == "reports":
        stmt = stmt.options(joinedload(Report.location))
    render = {
        "notices": lambda item: notice_json(item, private=True),
        "reports": lambda item: report_json(item, private=True),
        "schedules": schedule_json,
    }.get(entity, serialize)
    result = list_page(db, stmt.order_by(order, m.id), page, page_size, render)
    if entity == "notices" and result["items"]:
        schedule_rows = db.execute(
            select(Schedule, Location)
            .join(Location, Schedule.location_id == Location.id)
            .where(Schedule.notice_id.in_([row["id"] for row in result["items"]]))
            .order_by(Schedule.created_at, Schedule.id)
        ).all()
        schedules = {}
        for schedule, area in schedule_rows:
            schedules.setdefault(schedule.notice_id, []).append((schedule, area))
        for row in result["items"]:
            associated = schedules.get(row["id"], [])
            row["schedule_count"] = len(associated)
            row["managed_schedule"] = (
                managed_schedule_json(*associated[0])
                if len(associated) == 1 and len(associated[0][0].coverage) <= 1
                else None
            )
    if entity == "audit" and result["items"]:
        actors = dict(
            db.execute(
                select(User.id, User.display_name).where(
                    User.id.in_([row["actor_id"] for row in result["items"]])
                )
            ).all()
        )
        for row in result["items"]:
            row["actor_name"] = actors.get(row["actor_id"])
    # One joined lookup for all visible location names, never N+1.
    ids = {r["location_id"] for r in result["items"] if "location_id" in r}
    labels = (
        dict(
            db.execute(
                select(Location.id, Location.name_bn).where(Location.id.in_(ids))
            ).all()
        )
        if ids
        else {}
    )
    for r in result["items"]:
        if "location_id" in r:
            r["location_name"] = labels.get(r["location_id"])
        r.pop("idempotency_key", None)
    return result


@router.get(
    "/reports/{key}/context",
    response_model=admin_out.ReportContext,
    response_model_exclude_unset=True,
)
def report_context(
    key: uuid.UUID, db: Session = Depends(get_db), actor: User = Depends(admin_user)
):
    report = find(db, Report, key)
    episode = db.get(PersonalEpisode, report.episode_id) if report.episode_id else None
    schedules = db.execute(
        select(Schedule, Notice)
        .join(Notice)
        .where(
            or_(
                Schedule.location_id == report.location_id,
                Schedule.coverage.contains([{"id": str(report.location_id)}]),
            ),
            Schedule.starts_at <= report.observed_at,
            Schedule.ends_at > report.observed_at,
            evidence_visibility(Schedule),
            evidence_visibility(Notice),
        )
        .order_by(Schedule.starts_at, Schedule.id)
        .limit(20)
    ).all()
    return {
        "episode": serialize(episode) if episode else None,
        "schedules": [
            {
                "id": s.id,
                "title": n.title,
                "source_url": n.source_url,
                "status": s.status,
                "lifecycle": s.lifecycle,
            }
            for s, n in schedules
        ],
        "schedule_limit": 20,
        "note": "Time and named-area match only; not proof of cause",
    }


@router.get(
    "/offices", response_model=admin_out.Publishers, response_model_exclude_unset=True
)
def offices(
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
    search: str = Query("", max_length=160),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
):
    stmt = (
        select(Notice.publisher, func.count().label("notices"))
        .where(
            evidence_visibility(Notice),
            Notice.publisher.ilike(f"%{escape_like(search)}%", escape="\\"),
        )
        .group_by(Notice.publisher)
    )
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    return {
        "items": [
            dict(r)
            for r in db.execute(
                stmt.order_by(Notice.publisher)
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).mappings()
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
        "registry_status": "Notice publisher metadata only; source-reviewed offices and mappings are managed separately under /admin/registry",
    }


@router.get(
    "/users",
    response_model=public_out.Page[admin_out.AdminUser],
    response_model_exclude_unset=True,
)
def list_users(
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
    search: str = Query("", max_length=160),
    role: Literal["admin", "user"] | None = None,
    active: bool | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    stmt = select(User)
    if search:
        pattern = f"%{escape_like(search)}%"
        stmt = stmt.where(
            or_(
                User.email.ilike(pattern, escape="\\"),
                User.display_name.ilike(pattern, escape="\\"),
                cast(User.id, String) == search,
            )
        )
    if role:
        stmt = stmt.where(User.role == role)
    if active is not None:
        stmt = stmt.where(User.is_active == active)
    return list_page(
        db,
        stmt.order_by(User.created_at.desc(), User.id),
        page,
        page_size,
        lambda u: {
            "id": u.id,
            "email": u.email,
            "display_name": u.display_name,
            "role": u.role,
            "is_active": u.is_active,
            "created_at": u.created_at,
        },
    )


@router.put(
    "/users/{key}/admin-role",
    response_model=admin_out.RoleResult,
    response_model_exclude_unset=True,
)
def grant_admin_role(
    key: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(admin_user),
):
    account = db.scalar(select(User).where(User.id == key).with_for_update())
    if account is None or not account.is_active:
        raise HTTPException(404, "সক্রিয় অ্যাকাউন্ট পাওয়া যায়নি।")
    if account.role != "admin":
        db.add(
            EvidenceAudit(
                actor_id=actor.id,
                entity_type="users",
                entity_id=account.id,
                action="grant_admin",
                snapshot={"role": {"before": account.role, "after": "admin"}},
            )
        )
        account.role = "admin"
        db.commit()
    return {"role": account.role}
