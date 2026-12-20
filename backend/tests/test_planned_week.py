from datetime import datetime, timedelta

from app.planned_week import summarize_days


def test_overlaps_and_today_are_never_double_counted():
    clock = datetime.fromisoformat("2026-12-20T20:00:00+06:00")
    first = (clock - timedelta(hours=1), clock + timedelta(hours=2))
    overlap = (clock + timedelta(hours=1), clock + timedelta(hours=3))
    crosses_midnight = (clock + timedelta(hours=3), clock + timedelta(hours=7))
    days = summarize_days(clock, [first, overlap, crosses_midnight])
    assert len(days) == 8
    assert days[0]["date"].isoformat() == "2026-12-20"
    assert days[0]["announced_minutes"] == 240
    assert days[1]["announced_minutes"] == 180
    assert [day["announced_minutes"] for day in days[2:]] == [None] * 6
