"""Calendar-day totals for verified announcements, never actual outage status."""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from .evidence_service import announced_schedules, effective_window, started_notices
from .models import Location, Notice, Schedule

DHAKA = ZoneInfo("Asia/Dhaka")
MAX_WINDOWS = 500


def dhaka_day(day: date) -> tuple[datetime, datetime]:
    return (
        datetime.combine(day, time.min, tzinfo=DHAKA),
        datetime.combine(day + timedelta(days=1), time.min, tzinfo=DHAKA),
    )


def summarize_days(instant, windows):
    first = instant.astimezone(DHAKA).date()
    days = []
    for offset in range(8):
        day = first + timedelta(days=offset)
        start, end = dhaka_day(day)
        pieces = sorted(
            (max(start, instant, begins), min(end, finishes))
            for begins, finishes in windows
            if max(start, instant, begins) < min(end, finishes)
        )
        merged = []
        for left, right in pieces:
            if merged and left <= merged[-1][1]:
                merged[-1] = merged[-1][0], max(right, merged[-1][1])
            else:
                merged.append((left, right))
        seconds = sum((right - left).total_seconds() for left, right in merged)
        days.append(
            {
                "date": day,
                "announced_minutes": round(seconds / 60, 1) if merged else None,
            }
        )
    return days


def planned_week(db: Session, area: Location, coverage, instant):
    # Cap bounded work; never return a falsely complete partial total.
    last = dhaka_day(instant.astimezone(DHAKA).date() + timedelta(days=7))[1]
    announced, starts, ends = announced_schedules()
    results = db.execute(
        announced.where(
            coverage.confirmed_candidates(),
            started_notices(instant),
            Notice.published_at <= instant,
            Notice.verified_at <= instant,
            starts < last,
            ends > instant,
        )
        .order_by(starts, Schedule.id)
        .limit(MAX_WINDOWS + 1)
    ).all()
    limited = len(results) > MAX_WINDOWS
    windows = [
        effective_window(schedule, notice)
        for schedule, notice in results
        if not limited and coverage.confirms(coverage.match(schedule))
    ]
    return {
        "location_id": area.id,
        "retrieved_at": instant,
        "limited": limited,
        "days": summarize_days(instant, windows) if not limited else [],
    }
