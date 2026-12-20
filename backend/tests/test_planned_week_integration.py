"""HTTP integration coverage for the verified planned-week feature.

Only a migrated PostgreSQL test database is required. These records use a
rollback-only transaction and no fixtures from other test modules.
"""

from datetime import UTC, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app import planned_week
from app.db import SessionLocal, get_db
from app.main import app
from app.models import Location, Notice, Schedule, User

DHAKA = ZoneInfo("Asia/Dhaka")
# 23:30 on 20 December in Dhaka, deliberately not the UTC midnight.
NOW = datetime(2026, 12, 20, 17, 30, tzinfo=UTC)


@pytest.fixture
def db():
    with SessionLocal() as session:
        try:
            yield session
        finally:
            session.rollback()


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: db)
    monkeypatch.setattr("app.evidence.now", lambda: NOW)
    with TestClient(app) as http:
        yield http


@pytest.fixture
def areas(db):
    def add_area(label, verification):
        area = Location(
            name_bn=label,
            name_en=label,
            kind="neighborhood",
            slug=f"planned-week-{uuid4().hex}",
            verification_status=verification,
            source_url="https://example.test/area"
            if verification == "verified"
            else None,
            verified_at=NOW - timedelta(days=1) if verification == "verified" else None,
        )
        db.add(area)
        db.flush()
        return area.id

    return {
        "selected": add_area("Test selected area", "verified"),
        "nearby": add_area("Test unrelated area", "verified"),
        "unverified": add_area("Test unverified area", "unverified"),
    }


@pytest.fixture
def add_window(db):
    reviewer = User(
        email=f"{uuid4().hex}@example.test",
        display_name="Integration fixture",
        password_hash="not-a-login-credential",
    )
    db.add(reviewer)
    db.flush()

    def add(
        area,
        start,
        end,
        *,
        status="announced",
        verified=True,
        notice_lifecycle="published",
        schedule_lifecycle="published",
        published_at=NOW - timedelta(days=1),
    ):
        token = uuid4().hex
        notice = Notice(
            title=f"Fictional planned-week fixture {token}",
            body="Test only",
            publisher="Fictional test utility",
            source_url=f"https://example.test/notices/{token}",
            lifecycle=notice_lifecycle,
            published_at=published_at,
            verification_status="verified" if verified else "unverified",
            verified_by=reviewer.id if verified else None,
            verified_at=NOW - timedelta(hours=12) if verified else None,
        )
        db.add(notice)
        db.flush()
        db.add(
            Schedule(
                notice_id=notice.id,
                location_id=area,
                starts_at=start,
                ends_at=end,
                lifecycle=schedule_lifecycle,
                status=status,
            )
        )
        db.flush()
        return str(notice.id)

    return add


def get_week(client, area):
    response = client.get("/api/notices/planned-week", params={"location_id": area})
    assert response.status_code == 200, response.text
    return response.json()


def by_date(week):
    return {row["date"]: row["announced_minutes"] for row in week["days"]}


def dhaka(day, hour, minute=0):
    return datetime(2026, 12, day, hour, minute, tzinfo=DHAKA)


def selected_notices(client, area, date):
    response = client.get(
        "/api/notices",
        params={
            "location_id": area,
            "schedule_view": "announced",
            "schedule_day": date,
            "include_schedule": True,
        },
    )
    assert response.status_code == 200, response.text
    return {row["id"] for row in response.json()["items"]}


def test_scope_publication_and_verification_are_all_required(client, areas, add_window):
    a = areas["selected"]
    start, end = dhaka(21, 8), dhaka(21, 9)
    expected = add_window(a, start, end)
    add_window(areas["nearby"], start, end + timedelta(hours=1))
    add_window(a, start, end + timedelta(hours=2), status="cancelled")
    add_window(a, start, end + timedelta(hours=3), status="superseded")
    add_window(a, start, end + timedelta(hours=4), verified=False)
    add_window(a, start, end + timedelta(hours=5), notice_lifecycle="draft")
    add_window(a, start, end + timedelta(hours=6), schedule_lifecycle="draft")
    add_window(
        a,
        start,
        end + timedelta(hours=7),
        published_at=NOW + timedelta(minutes=1),
    )

    week = get_week(client, a)
    assert week["location_id"] == str(a)
    assert not week["limited"]
    assert by_date(week)["2026-12-21"] == 60
    assert selected_notices(client, a, "2026-12-21") == {expected}


def test_overlaps_use_union_and_split_at_dhaka_midnight(client, areas, add_window):
    a = areas["selected"]
    add_window(a, dhaka(20, 23, 15), dhaka(21, 0, 40))
    add_window(a, dhaka(20, 23, 45), dhaka(21, 1))
    add_window(a, dhaka(21, 1), dhaka(21, 1, 15))
    rows = by_date(get_week(client, a))
    assert list(rows) == [f"2026-12-{day}" for day in range(20, 28)]
    assert list(rows.values()) == [30, 75, None, None, None, None, None, None]


def test_date_selection_uses_half_open_dhaka_boundaries(client, areas, add_window):
    a = areas["selected"]
    ends_at_midnight = add_window(a, dhaka(20, 23, 45), dhaka(21, 0))
    starts_at_midnight = add_window(a, dhaka(21, 0), dhaka(21, 0, 30))
    crossing = add_window(a, dhaka(20, 23, 55), dhaka(21, 0, 5))
    assert selected_notices(client, a, "2026-12-20") == {ends_at_midnight, crossing}
    assert selected_notices(client, a, "2026-12-21") == {starts_at_midnight, crossing}
    assert selected_notices(client, a, "2026-12-22") == set()
    assert (
        client.get(
            "/api/notices",
            params={
                "location_id": a,
                "schedule_view": "announced",
                "schedule_day": "2026-02-30",
            },
        ).status_code
        == 422
    )


def test_seven_future_days_include_last_day_and_exclude_next_midnight(
    client, areas, add_window
):
    a = areas["selected"]
    add_window(a, dhaka(27, 23, 45), dhaka(28, 0, 15))
    add_window(a, dhaka(28, 0), dhaka(28, 2))
    rows = by_date(get_week(client, a))
    assert list(rows.values()) == [None, None, None, None, None, None, None, 15]
    assert "2026-12-28" not in rows


def test_missing_or_unverified_area_is_not_a_zero_outage_claim(client, areas):
    for a in (areas["unverified"], uuid4()):
        assert (
            client.get(
                "/api/notices/planned-week", params={"location_id": a}
            ).status_code
            == 404
        )
    week = get_week(client, areas["selected"])
    assert len(week["days"]) == 8
    assert not week["limited"]
    assert all(row["announced_minutes"] is None for row in week["days"])


def test_limit_is_inclusive_and_overflow_does_not_publish_partial_totals(
    client, areas, add_window, monkeypatch
):
    monkeypatch.setattr(planned_week, "MAX_WINDOWS", 2)
    a = areas["selected"]
    add_window(a, dhaka(21, 8), dhaka(21, 9))
    add_window(a, dhaka(21, 9), dhaka(21, 10))
    add_window(a, dhaka(21, 10), dhaka(21, 11), status="cancelled")
    add_window(areas["nearby"], dhaka(21, 10), dhaka(21, 11))
    add_window(a, dhaka(28, 0), dhaka(28, 1))
    at_limit = get_week(client, a)
    assert at_limit["limited"] is False
    assert by_date(at_limit)["2026-12-21"] == 120
    add_window(a, dhaka(21, 11), dhaka(21, 12))
    over_limit = get_week(client, a)
    assert over_limit["limited"] is True
    assert over_limit["days"] == []
