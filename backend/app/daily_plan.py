"""Build the private Bangladesh-day plan from announced and personal time windows."""

from datetime import timedelta

from sqlalchemy import select

from .config import get_settings
from .evidence_service import announced_schedules, effective_window, intersect_windows
from .models import Activity, Schedule
from .planning import DHAKA, union_intervals


def next_free_window(earliest, day_end, duration, blocked):
    start = earliest.replace(second=0, microsecond=0)
    if start < earliest:
        start += timedelta(minutes=1)
    for blocked_start, blocked_end in union_intervals(blocked):
        if start + duration <= blocked_start:
            break
        if start < blocked_end:
            start = blocked_end.replace(second=0, microsecond=0)
            if start < blocked_end:
                start += timedelta(minutes=1)
    end = start + duration
    return {"starts_at": start, "ends_at": end} if end <= day_end else None


def position_entries(entries, day_start):
    ends_by_kind = {"outage": [], "task": []}
    for entry in entries:
        start, end = entry["starts_at"], entry["ends_at"]
        lanes = ends_by_kind[entry["kind"]]
        lane = next(
            (i for i, occupied_until in enumerate(lanes) if occupied_until <= start),
            len(lanes),
        )
        if lane == len(lanes):
            lanes.append(end)
        else:
            lanes[lane] = end
        entry.update(
            lane=lane,
            offset_minutes=(start - day_start).total_seconds() / 60,
            duration_minutes=(end - start).total_seconds() / 60,
        )
    return entries


def build_daily_plan(
    db, user_id, coverage, instant, source_state, verified_area, *, day=None, draft=None
):
    day_start = (
        (day or instant)
        .astimezone(DHAKA)
        .replace(hour=0, minute=0, second=0, microsecond=0)
    )
    day_end = day_start + timedelta(days=1)
    demo = get_settings().demo_instance
    suggestions_available = verified_area and source_state in {
        "no_notices",
        "verified_notice",
    }
    statement, effective_start, effective_end = announced_schedules()
    rows = (
        db.execute(
            statement.where(
                coverage.candidates(),
                effective_start < day_end,
                effective_end > day_start,
            ).order_by(effective_start, Schedule.id)
        ).all()
        if verified_area
        else []
    )
    next_row = (
        db.execute(
            statement.where(coverage.confirmed_candidates(), effective_start > instant)
            .order_by(effective_start, Schedule.id)
            .limit(1)
        ).first()
        if verified_area
        else None
    )

    upcoming = None
    if next_row:
        schedule, notice = next_row
        start, end = effective_window(schedule, notice)
        upcoming = {
            "id": schedule.id,
            "starts_at": start,
            "ends_at": end,
            "title": notice.title,
            "source_name": notice.publisher,
            "source_url": notice.source_url,
            "is_demo": demo or schedule.is_demo or notice.is_demo,
        }

    entries, confirmed, uncertain = [], [], []
    for schedule, notice in rows:
        start, end = effective_window(schedule, notice)
        visible_start, visible_end = max(day_start, start), min(day_end, end)
        if not coverage.confirms(coverage.match(schedule)):
            uncertain.append((visible_start, visible_end))
            continue
        confirmed.append((visible_start, visible_end))
        entries.append(
            {
                "id": schedule.id,
                "kind": "outage",
                "title": notice.title,
                "starts_at": visible_start,
                "ends_at": visible_end,
                "source_url": notice.source_url,
                "is_demo": demo or schedule.is_demo or notice.is_demo,
            }
        )

    tasks = db.scalars(
        select(Activity)
        .where(
            Activity.user_id == user_id,
            Activity.location_id == coverage.location_id,
            Activity.starts_at < day_end,
            Activity.ends_at > day_start,
        )
        .order_by(Activity.starts_at, Activity.id)
    ).all()
    for task in [draft] if draft else tasks:
        start, end = max(day_start, task.starts_at), min(day_end, task.ends_at)
        conflict = any(intersect_windows(start, end, *window) for window in confirmed)
        maybe = any(intersect_windows(start, end, *window) for window in uncertain)
        status = (
            "conflict"
            if conflict
            else "uncertain"
            if maybe
            else "clear"
            if suggestions_available
            else "unknown"
        )
        alternative = (
            next_free_window(
                max(instant, day_start),
                day_end,
                task.ends_at - task.starts_at,
                confirmed
                + uncertain
                + [
                    (other.starts_at, other.ends_at)
                    for other in tasks
                    if other.id != task.id
                ],
            )
            if conflict and suggestions_available
            else None
        )
        entries.append(
            {
                "id": task.id,
                "kind": "task",
                "title": task.title,
                "starts_at": start,
                "ends_at": end,
                "clash_status": status,
                "alternative": alternative,
                "is_demo": demo,
            }
        )

    entries.sort(key=lambda entry: (entry["starts_at"], entry["kind"], entry["id"]))
    return {
        "day_start": day_start,
        "day_end": day_end,
        "upcoming": upcoming,
        "entries": position_entries(entries, day_start),
        "suggestions_available": suggestions_available,
    }
