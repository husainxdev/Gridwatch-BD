"""Summarize recorded, verified events without treating unobserved hours as uptime."""

import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .api import find
from .db import get_db
from .evidence_service import (
    announced_schedules,
    area_coverage,
    effective_window,
    load_shedding_schedule,
    notice_source_status,
)
from .models import Location, OutageEvent, Schedule
from .planning import DHAKA, minutes, union_intervals
from .security import now

router = APIRouter(prefix="/api", tags=["area insights"])


@router.get("/area-insights")
def area_insights(location_id: uuid.UUID, db: Session = Depends(get_db)):
    area = find(db, Location, location_id)
    instant = now().astimezone(DHAKA)
    today = instant.replace(hour=0, minute=0, second=0, microsecond=0)
    month = today.replace(day=1)
    prev_month = (month - timedelta(days=1)).replace(day=1)
    first_day = today - timedelta(days=29)
    events = db.execute(
        select(OutageEvent.started_at, OutageEvent.restored_at)
        .where(
            OutageEvent.location_id == area.id,
            OutageEvent.started_at < instant,
            or_(
                OutageEvent.restored_at > min(first_day, prev_month),
                OutageEvent.restored_at.is_(None),
            ),
        )
        .order_by(OutageEvent.started_at)
    ).all()
    known = union_intervals((start, min(end, instant)) for start, end in events if end)
    days = []
    for offset in range(30):
        day = first_day + timedelta(days=offset)
        hours = [0.0] * 24
        for hour in range(24):
            start = day + timedelta(hours=hour)
            end = start + timedelta(hours=1)
            hours[hour] = sum(
                max(0, (min(end, last) - max(start, first)).total_seconds()) / 60
                for first, last in known
                if first < end and last > start
            )
        days.append({"date": day.date(), "minutes": hours})
    coverage = area_coverage(db, area)
    source = notice_source_status(db, instant, coverage)
    statement, starts, ends = announced_schedules()
    upcoming = db.execute(
        statement.where(
            coverage.confirmed_candidates(),
            load_shedding_schedule(),
            starts < today + timedelta(days=1),
            ends > instant,
        )
        .order_by(starts, Schedule.id)
        .limit(1)
    ).first()
    window = effective_window(*upcoming) if upcoming else None
    return {
        "source": source,
        "next_today": {"starts_at": window[0], "ends_at": window[1]}
        if window
        else None,
        "recorded_days": sum(any(day["minutes"]) for day in days),
        "days": days,
        "current_month_minutes": minutes(
            (max(first, month), last) for first, last in known if last > month
        ),
        "previous_month_minutes": minutes(
            (max(first, prev_month), min(last, month))
            for first, last in known
            if first < month and last > prev_month
        ),
        "open_events": sum(end is None for _, end in events),
    }
