"""Private activities and recorded personal history. All intervals are half open."""

import uuid
from datetime import date, datetime, time, timedelta
from types import SimpleNamespace
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .api import ActivityInput, aware, find, list_page
from .config import get_settings
from .data_mode import evidence_visibility
from .db import get_db
from .evidence_contracts import ActivityDetail, TaskClashResult
from .evidence_service import (
    announced_schedules,
    area_coverage,
    effective_window,
    intersect_windows,
    notice_json,
    notice_source_status,
    serialize,
)
from .models import (
    Activity,
    EvidenceAudit,
    Location,
    PersonalEpisode,
    Report,
    Schedule,
    User,
)
from .notification_service import lock_notification_changes, notify_task
from .security import current_user, now

router = APIRouter(prefix="/api", tags=["activities and personal history"])
DHAKA = ZoneInfo("Asia/Dhaka")


def interval(start, end, maximum=366):
    if start.tzinfo is None or end.tzinfo is None:
        raise HTTPException(422, "সময়ের সঙ্গে সময় অঞ্চলের ব্যবধান দিন।")
    aware(start)
    aware(end)
    if end <= start or end - start > timedelta(days=maximum):
        raise HTTPException(
            422, f"শেষের সময় শুরুর পরে হতে হবে এবং সময়সীমা {maximum} দিনের মধ্যে রাখতে হবে।"
        )


def union_intervals(intervals):
    merged = []
    for start, end in sorted(intervals):
        if end < start:
            continue
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(end, merged[-1][1]))
        else:
            merged.append((start, end))
    return merged


def minutes(intervals):
    return sum((b - a).total_seconds() / 60 for a, b in union_intervals(intervals))


def check_activity(db, location_id, start, end):
    interval(start, end, 7)
    location = find(db, Location, location_id)
    if location.verification_status != "verified":
        raise HTTPException(422, "এলাকার তথ্য যাচাই করা যায়নি। আওতা নিশ্চিত করা যাচ্ছে না।")
    coverage = area_coverage(db, location)
    instant = now()
    statement, effective_start, effective_end = announced_schedules()
    rows = db.execute(
        statement.where(
            effective_start < end,
            effective_end > start,
            coverage.candidates(),
        )
        .order_by(Schedule.starts_at, Schedule.id)
        .limit(501)
    ).all()
    if len(rows) > 500:
        raise HTTPException(422, "অনেকগুলো ঘোষণা মিলেছে। কাজের সময়সীমা ছোট করুন।")
    conflicts, uncertain, ranges = [], [], []
    for s, n in rows:
        match = coverage.match(s)
        confirmed = coverage.confirms(match)
        valid_start, valid_end = effective_window(s, n)
        overlap = intersect_windows(start, end, valid_start, valid_end)
        if overlap is None:
            continue
        a, b = overlap
        data = {
            "id": s.id,
            "version": s.version,
            "starts_at": s.starts_at,
            "ends_at": s.ends_at,
            "affected_start": a,
            "affected_end": b,
            "affected_minutes": (b - a).total_seconds() / 60,
            "coverage": s.coverage,
            "coverage_scope": s.coverage_scope,
            "coverage_confirmed": confirmed,
            "coverage_label": "ঘোষণায় আওতা মেলে"
            if confirmed
            else "আংশিক / অনিশ্চিত আওতা · মোট সময়ে যোগ হয়নি",
            "updated_at": s.updated_at,
            "notice": notice_json(n, instant, include_body=False),
        }
        if confirmed:
            conflicts.append(data)
            ranges.append((a, b))
        else:
            uncertain.append(data)
    verdict = "conflict" if conflicts else "uncertain" if uncertain else "clear"
    verdict_label = {
        "conflict": "আপনার কাজ ঘোষিত বিদ্যুৎ-বিরতির সময়ের সঙ্গে মিলেছে",
        "uncertain": "আওতা নিশ্চিত করা যায়নি",
        "clear": "মিলে যায় এমন প্রকাশিত বিদ্যুৎ-বিরতির ঘোষণা পাওয়া যায়নি",
    }[verdict]
    return {
        "source_name": None,
        "source_url": None,
        "published_at_source": None,
        "fetched_at": instant,
        "valid_from": start,
        "valid_to": end,
        "status": "published",
        "verified": bool(conflicts) and not uncertain,
        "conflicts": conflicts,
        "uncertain": uncertain,
        "announced_overlap": bool(conflicts),
        "affected_minutes": minutes(ranges),
        "checked_at": instant,
        "verdict": verdict,
        "verdict_label": verdict_label,
        "message": verdict_label,
        "disclaimer": "এটি ঘোষিত সময়সূচির সঙ্গে তুলনা। বিদ্যুৎ থাকার নিশ্চয়তা বা বাস্তব বিভ্রাটের পূর্বাভাস এতে পাওয়া যায় না।",
    }


class ActivityBody(ActivityInput):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=1, max_length=160)
    version: int = Field(default=1, ge=1)
    repeat: Literal["none", "daily", "weekdays"] = "none"

    @model_validator(mode="after")
    def valid(self):
        self.title = self.title.strip()
        if not self.title:
            raise ValueError("Activity title required")
        interval(self.starts_at, self.ends_at, 7)
        return self


class ActivityPreview(ActivityInput):
    activity_id: uuid.UUID | None = None


def checked_plan(db, user, location_id, start, end, activity_id=None):
    from .daily_plan import build_daily_plan

    result = check_activity(db, location_id, start, end)
    coverage = area_coverage(db, find(db, Location, location_id))
    instant = now()
    source = notice_source_status(db, instant, coverage)
    result["plan"] = build_daily_plan(
        db,
        user.id,
        coverage,
        instant,
        source["state"],
        True,
        day=start,
        draft=SimpleNamespace(
            id=activity_id or uuid.UUID(int=0),
            starts_at=start,
            ends_at=end,
            title="বাছাই করা কাজ",
        ),
    )
    return result


@router.post(
    "/activities/check",
    response_model=TaskClashResult,
    response_model_exclude_unset=True,
)
def check(
    body: ActivityPreview,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    return checked_plan(
        db, user, body.location_id, body.starts_at, body.ends_at, body.activity_id
    )


def owned(db, key, user, lock=False):
    stmt = select(Activity).where(Activity.id == key, Activity.user_id == user.id)
    item = db.scalar(stmt.with_for_update() if lock else stmt)
    if not item:
        raise HTTPException(404, "কাজটি পাওয়া যায়নি।")
    return item


def activity_json(item):
    instant = now()
    status = (
        "শেষ"
        if item.ends_at <= instant
        else "চলছে"
        if item.starts_at <= instant
        else "আসছে"
    )
    return serialize(item) | {"status_label": status}


@router.get("/activities")
def activities(
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: str = Query("", max_length=160),
    location_id: uuid.UUID | None = None,
    sort: Literal["newest", "oldest", "start"] = "newest",
):
    stmt = select(Activity).where(
        Activity.user_id == user.id, Activity.title.ilike("%" + search + "%")
    )
    if location_id:
        stmt = stmt.where(Activity.location_id == location_id)
    order = {
        "newest": Activity.created_at.desc(),
        "oldest": Activity.created_at,
        "start": Activity.starts_at,
    }[sort]
    return list_page(
        db, stmt.order_by(order, Activity.id), page, page_size, activity_json
    )


@router.get("/activities/conflicts")
def activity_conflicts(
    activity_ids: list[uuid.UUID] = Query(..., min_length=1, max_length=10),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Refresh warning summaries for at most one visible page of owned tasks."""
    rows = db.scalars(
        select(Activity).where(
            Activity.user_id == user.id,
            Activity.id.in_(activity_ids),
        )
    ).all()
    instant = now()
    items = []
    for task in rows:
        if task.ends_at <= instant:
            continue
        try:
            result = check_activity(
                db, task.location_id, task.starts_at, task.ends_at
            )
        except HTTPException as exc:
            if exc.status_code not in (404, 422):
                raise
            items.append(
                {
                    "id": task.id,
                    "version": task.version,
                    "verdict": "unknown",
                    "affected_minutes": None,
                }
            )
            continue
        items.append(
            {
                "id": task.id,
                "version": task.version,
                "verdict": result["verdict"],
                "affected_minutes": result["affected_minutes"],
            }
        )
    return {"items": items, "checked_at": instant}


class AutoTask(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    minutes: int = Field(ge=15, le=480)


class AutoPlanRequest(BaseModel):
    location_id: uuid.UUID
    day: date
    tasks: list[AutoTask] = Field(min_length=1, max_length=8)


@router.post("/activities/auto-plan")
def recommend_plan(
    body: AutoPlanRequest,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    from .daily_plan import next_free_window

    instant = now()
    start = datetime.combine(body.day, time.min, DHAKA)
    end = start + timedelta(days=1)
    if end <= instant or start > instant + timedelta(days=7):
        raise HTTPException(422, "আজ থেকে পরের ৭ দিনের মধ্যে একটি দিন বেছে নিন।")
    location = find(db, Location, body.location_id)
    coverage = area_coverage(db, location)
    source = notice_source_status(db, instant, coverage)
    if location.verification_status != "verified" or source["state"] not in {
        "no_notices",
        "verified_notice",
    }:
        return {"items": [], "reason": "বিকল্প সময় সাজাতে সাম্প্রতিক যাচাই করা উৎসের তথ্য দরকার।"}
    statement, start_column, end_column = announced_schedules()
    rows = db.execute(
        statement.where(
            coverage.candidates(),
            start_column < end,
            end_column > start,
        ).limit(501)
    ).all()
    if len(rows) > 500:
        raise HTTPException(422, "অনেকগুলো ঘোষণা রয়েছে। সময়ের প্রস্তাব তৈরি করা যায়নি।")
    blocked = [effective_window(schedule, notice) for schedule, notice in rows]
    saved = db.scalars(
        select(Activity).where(
            Activity.user_id == user.id,
            Activity.starts_at < end,
            Activity.ends_at > start,
        )
    )
    blocked.extend((item.starts_at, item.ends_at) for item in saved)
    earliest = max(start.replace(hour=8), instant)
    items = []
    for task in body.tasks:
        slot = next_free_window(earliest, end, timedelta(minutes=task.minutes), blocked)
        if slot:
            earliest = slot["ends_at"]
        items.append({"title": task.title, "slot": slot})
    return {"items": items, "reason": None}


@router.post("/activities", status_code=201)
def save_activity(
    body: ActivityBody,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    lock_notification_changes(db)
    check_activity(db, body.location_id, body.starts_at, body.ends_at)
    values = body.model_dump(exclude={"version", "repeat"})
    offsets = [0] if body.repeat == "none" else list(range(7))
    items = []
    for offset in offsets:
        start = body.starts_at + timedelta(days=offset)
        if body.repeat == "weekdays" and start.astimezone(DHAKA).weekday() in (4, 5):
            continue
        item = Activity(
            **(
                values
                | {"starts_at": start, "ends_at": body.ends_at + timedelta(days=offset)}
            ),
            user_id=user.id,
        )
        db.add(item)
        notify_task(db, item)
        items.append(item)
    db.commit()
    return activity_json(items[0]) | {"saved_count": len(items)}


class ReminderBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool
    version: int = Field(ge=1)


@router.get("/activities/reminders")
def due_reminders(
    location_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    instant = now()
    reminders = db.scalars(
        select(Activity)
        .where(
            Activity.user_id == user.id,
            Activity.location_id == location_id,
            Activity.reminder_enabled.is_(True),
            Activity.starts_at <= instant + timedelta(minutes=30),
            Activity.ends_at > instant,
        )
        .order_by(Activity.starts_at, Activity.id)
        .limit(10)
    ).all()
    return {"items": [serialize(item) for item in reminders]}


@router.put("/activities/{key}/reminder")
def set_reminder(
    key: uuid.UUID,
    body: ReminderBody,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    item = owned(db, key, user, True)
    if item.version != body.version:
        raise HTTPException(409, "কাজের তথ্য বদলেছে। তালিকা হালনাগাদ করে আবার চেষ্টা করুন।")
    if item.reminder_enabled != body.enabled:
        item.reminder_enabled = body.enabled
        item.version += 1
    db.commit()
    return serialize(item)


@router.get(
    "/activities/{key}",
    response_model=ActivityDetail,
    response_model_exclude_unset=True,
)
def activity(
    key: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(current_user)
):
    item = owned(db, key, user)
    return activity_json(item) | {
        "check": checked_plan(
            db, user, item.location_id, item.starts_at, item.ends_at, item.id
        )
    }


@router.put("/activities/{key}")
def edit_activity(
    key: uuid.UUID,
    body: ActivityBody,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    lock_notification_changes(db)
    item = owned(db, key, user, True)
    if body.version != item.version:
        raise HTTPException(409, "কাজের তথ্য বদলেছে। সম্পাদনার আগে হালনাগাদ করুন।")
    check_activity(db, body.location_id, body.starts_at, body.ends_at)
    for k, v in body.model_dump(exclude={"version", "repeat"}).items():
        setattr(item, k, v)
    item.version += 1
    notify_task(db, item)
    db.commit()
    return serialize(item)


@router.delete("/activities/{key}", status_code=204)
def delete_activity(
    key: uuid.UUID,
    version: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    item = owned(db, key, user, True)
    if version != item.version:
        raise HTTPException(409, "কাজের তথ্য বদলেছে। মোছার আগে হালনাগাদ করুন।")
    db.delete(item)
    db.commit()


def history_calculations(episodes, start, end):
    """One person's one-location scope. Incomplete bounds never invent downtime."""
    completed, clipped = [], []
    opened = incomplete = contradictory = starting = 0
    for e in episodes:
        a, b = e.started_at, e.ended_at
        if a and start <= a < end:
            starting += 1
        if a and b and b < a:
            contradictory += 1
        elif e.is_open:
            opened += 1
        elif a is None or b is None:
            incomplete += 1
        else:
            completed.append((a, b))
            if max(a, start) < min(b, end):
                clipped.append((max(a, start), min(b, end)))
    merged = union_intervals(clipped)
    daily = {}
    for a, b in merged:
        cursor = a.astimezone(DHAKA)
        while cursor < b:
            midnight = datetime.combine(
                cursor.date() + timedelta(days=1), datetime.min.time(), tzinfo=DHAKA
            )
            stop = min(b, midnight)
            day = cursor.date().isoformat()
            daily[day] = daily.get(day, 0) + (stop - cursor).total_seconds() / 60
            cursor = stop.astimezone(DHAKA)
    raw = sum((b - a).total_seconds() / 60 for a, b in clipped)
    overlap = raw > minutes(clipped) + 0.00001
    return {
        "recorded_episodes": len(episodes),
        "starting_in_range": starting,
        "completed": len(completed),
        "open": opened,
        "incomplete": incomplete,
        "contradictory": contradictory,
        "overlapping_records": overlap,
        "known_minutes": minutes(clipped),
        "average_completed_minutes": None
        if not completed or overlap or contradictory
        else sum((b - a).total_seconds() / 60 for a, b in completed) / len(completed),
        "daily": [{"date": k, "known_minutes": v} for k, v in sorted(daily.items())],
    }


def history_snapshot(
    location_id: uuid.UUID,
    start: datetime,
    end: datetime,
    user_id: uuid.UUID,
    db: Session,
    status: Literal["all", "open", "completed", "incomplete"] = "all",
    sort: Literal["newest", "oldest"] = "newest",
    page: int = 1,
    page_size: int = 10,
):
    interval(start, end)
    find(db, Location, location_id)
    # Unknown start: last observed is the only defensible lower bound.
    lower = func.coalesce(PersonalEpisode.started_at, PersonalEpisode.last_observed_at)
    upper = func.coalesce(PersonalEpisode.ended_at, now())
    stmt = select(PersonalEpisode).where(
        PersonalEpisode.user_id == user_id,
        PersonalEpisode.location_id == location_id,
        lower < end,
        upper > start,
    )
    if status == "open":
        stmt = stmt.where(PersonalEpisode.is_open.is_(True))
    elif status == "completed":
        stmt = stmt.where(
            PersonalEpisode.is_open.is_(False),
            PersonalEpisode.started_at.is_not(None),
            PersonalEpisode.ended_at.is_not(None),
        )
    elif status == "incomplete":
        stmt = stmt.where(
            PersonalEpisode.is_open.is_(False),
            or_(
                PersonalEpisode.started_at.is_(None), PersonalEpisode.ended_at.is_(None)
            ),
        )
    # Bounded server calculation: refuse rather than truncate unusually dense histories.
    episodes = db.scalars(stmt.order_by(PersonalEpisode.id).limit(10001)).all()
    if len(episodes) > 10000:
        raise HTTPException(422, "History too large; narrow date range")
    summary = history_calculations(episodes, start, end)
    order = (
        PersonalEpisode.last_observed_at.desc()
        if sort == "newest"
        else PersonalEpisode.last_observed_at
    )
    result = list_page(
        db, stmt.order_by(order, PersonalEpisode.id), page, page_size, serialize
    )
    ids = [x["id"] for x in result["items"]]
    report_counts = dict(
        db.execute(
            select(Report.episode_id, func.count())
            .where(
                Report.episode_id.in_(ids),
                Report.user_id == user_id,
                Report.moderation == "accepted",
                evidence_visibility(Report),
            )
            .group_by(Report.episode_id)
        ).all()
    )
    reviewed = dict(
        db.execute(
            select(Report.episode_id, func.count(func.distinct(Report.id)))
            .join(EvidenceAudit, EvidenceAudit.entity_id == Report.id)
            .where(
                Report.episode_id.in_(ids),
                Report.user_id == user_id,
                EvidenceAudit.entity_type == "reports",
                EvidenceAudit.action == "moderate",
            )
            .group_by(Report.episode_id)
        ).all()
    )
    for e in result["items"]:
        e["reviewed_observations"] = reviewed.get(e["id"], 0)
        e["accepted_observations"] = report_counts.get(e["id"], 0)
        e["duration_minutes"] = (
            (e["ended_at"] - e["started_at"]).total_seconds() / 60
            if e["started_at"] and e["ended_at"] and not e["is_open"]
            else None
        )
    return result | {
        "summary": summary,
        "start": start,
        "end": end,
        "source": "fictional demo observations; not real electricity evidence"
        if get_settings().demo_instance
        else "accepted personal observations; pending/rejected/demo excluded",
        "scope": "one user, one selected location; incomplete monitoring",
        "checked_at": now(),
    }


@router.get("/history")
def history(
    location_id: uuid.UUID,
    start: datetime,
    end: datetime,
    status: Literal["all", "open", "completed", "incomplete"] = "all",
    sort: Literal["newest", "oldest"] = "newest",
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    user_id = user.id
    # Do not retain the authentication transaction while borrowing a snapshot lease.
    db.rollback()
    with (
        db.get_bind()
        .connect()
        .execution_options(isolation_level="REPEATABLE READ") as connection
    ):
        with Session(bind=connection) as snapshot:
            return history_snapshot(
                location_id=location_id,
                start=start,
                end=end,
                status=status,
                sort=sort,
                page=page,
                page_size=page_size,
                db=snapshot,
                user_id=user_id,
            )
