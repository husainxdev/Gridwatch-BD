from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from test_dashboard import accounts as accounts

from app.config import get_settings
from app.db import SessionLocal
from app.models import Notice, Schedule, User
from app.security import now

SOURCE = "https://example.com/fictional-source-check"


@pytest.fixture
def ward(accounts):
    client, areas, people, headers = accounts
    user_id = UUID(people[0]["user"]["id"])
    with SessionLocal.begin() as db:
        db.get(User, user_id).role = "admin"
    return client, areas[0], user_id, headers


def record(ward, instant, succeeded, *, source=SOURCE):
    client, area, _, headers = ward
    return client.post(
        "/api/admin/notice-source-checks",
        headers=headers[0],
        json={
            "location_id": area,
            "source_url": source,
            "checked_at": instant.isoformat(),
            "succeeded": succeeded,
        },
    )


def area_status(ward):
    client, area, *_ = ward
    response = client.get("/api/area-overview", params={"location_id": area})
    assert response.status_code == 200
    return response.json()["notice_source_status"]


def notice_list(ward, **params):
    client, area, *_ = ward
    response = client.get("/api/notices", params={"location_id": area, **params})
    assert response.status_code == 200
    return response.json()


def add_notice(ward, instant):
    _, area, user_id, _ = ward
    with SessionLocal.begin() as db:
        notice = Notice(
            title="পরীক্ষার নোটিশ",
            body="Fictional test fixture",
            source_url=SOURCE,
            publisher="পরীক্ষার উৎস",
            lifecycle="published",
            verification_status="verified",
            verified_by=user_id,
            verified_at=instant,
            published_at=instant - timedelta(days=1),
            fetched_at=instant,
            valid_from=instant,
            valid_to=instant + timedelta(days=1),
        )
        db.add(notice)
        db.flush()
        db.add(
            Schedule(
                notice_id=notice.id,
                location_id=UUID(area),
                starts_at=instant,
                ends_at=instant + timedelta(hours=1),
                lifecycle="published",
                status="announced",
            )
        )
        return notice.id


def test_unchecked_ward_does_not_invent_timestamps(ward):
    client, area, _, headers = ward
    result = client.get("/api/area-overview", params={"location_id": area}).json()
    assert result["fetched_at"] is None
    expected = {
        "state": "unchecked",
        "checked_at": None,
        "last_successful_check_at": None,
    }
    assert result["notice_source_status"] == expected
    assert notice_list(ward)["source_status"] == expected
    dashboard = client.get(
        "/api/dashboard", headers=headers[0], params={"location_id": area}
    )
    assert dashboard.json()["notice_source_status"] == expected


def test_successful_source_check_without_notice(ward):
    instant = now() - timedelta(seconds=10)
    response = record(ward, instant, True)
    assert response.status_code == 201
    result = area_status(ward)
    assert result["state"] == "no_notices"
    assert datetime.fromisoformat(result["checked_at"]) == instant
    assert notice_list(ward)["source_status"] == result


def test_successful_source_check_is_stale_at_configured_threshold(ward, monkeypatch):
    monkeypatch.setattr(get_settings(), "notice_source_stale_hours", 2)
    instant = now() - timedelta(hours=3)
    assert record(ward, instant, True).status_code == 201
    result = area_status(ward)
    assert result["state"] == "stale"
    assert datetime.fromisoformat(result["last_successful_check_at"]) == instant


def test_failed_source_check_preserves_old_notice_and_last_success(ward):
    instant = now() - timedelta(hours=1)
    add_notice(ward, instant)
    assert record(ward, instant, True).status_code == 201
    failure = instant + timedelta(minutes=5)
    assert record(ward, failure, False).status_code == 201
    assert (
        record(ward, instant, True, source="https://example.com/other").status_code
        == 201
    )
    result = notice_list(ward)
    assert result["source_status"]["state"] == "fetch_failed"
    assert datetime.fromisoformat(result["source_status"]["checked_at"]) == failure
    assert (
        datetime.fromisoformat(result["source_status"]["last_successful_check_at"])
        == instant
    )
    assert len(result["items"]) == 1


def test_verified_notice_keeps_source_times_and_state_is_not_search_dependent(ward):
    instant = now() - timedelta(minutes=2)
    add_notice(ward, instant)
    assert record(ward, instant, True).status_code == 201
    result = notice_list(ward)
    assert result["source_status"]["state"] == "verified_notice"
    assert area_status(ward) == result["source_status"]
    notice = result["items"][0]
    assert notice["status"] == "published" and notice["verified"] is True
    assert notice["source_url"] == SOURCE
    assert datetime.fromisoformat(notice["fetched_at"]) == instant
    assert datetime.fromisoformat(notice["published_at_source"]) == instant - timedelta(
        days=1
    )
    assert datetime.fromisoformat(notice["valid_from"]) == instant
    assert datetime.fromisoformat(notice["valid_to"]) == instant + timedelta(days=1)
    filtered = notice_list(ward, search="no matching title")
    assert (
        filtered["items"] == [] and filtered["source_status"] == result["source_status"]
    )


def test_source_check_recording_requires_admin_and_rejects_future_time(ward):
    client, area, _, headers = ward
    payload = {
        "location_id": area,
        "source_url": SOURCE,
        "checked_at": datetime.now(UTC).isoformat(),
        "succeeded": True,
    }
    assert (
        client.post("/api/admin/notice-source-checks", json=payload).status_code == 401
    )
    assert (
        client.post(
            "/api/admin/notice-source-checks", headers=headers[1], json=payload
        ).status_code
        == 403
    )
    assert record(ward, now() + timedelta(days=1), True).status_code == 422
    assert area_status(ward)["state"] == "unchecked"
