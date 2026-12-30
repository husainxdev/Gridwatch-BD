"""Acceptance tests for truthful 4-state status, scheduled vs actual times, provenance, and Asia/Dhaka bounds."""

import uuid
from contextlib import nullcontext
from datetime import UTC, date, datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import dashboard
from app.api import event_json
from app.config import get_settings
from app.db import get_db
from app.evidence import _community_result
from app.evidence_contracts import AreaStatus
from app.evidence_contracts import Notice as NoticeContract
from app.evidence_service import (
    DHAKA,
    AreaCoverage,
    dhaka_next_7_days_window,
    dhaka_now,
    dhaka_today_date,
    dhaka_today_window,
    notice_json,
    schedule_json,
)
from app.main import app
from app.models import Location, Notice, OutageEvent, Schedule


def _make_location(location_id: uuid.UUID | None = None) -> Location:
    now_ts = datetime(2026, 12, 25, 6, 0, tzinfo=DHAKA)
    loc = Location(
        id=location_id or uuid.uuid4(),
        parent_id=None,
        kind="ward",
        name_bn="৪ নম্বর ওয়ার্ড (আম্বরখানা)",
        name_en="Ward No. 04 (Ambarkhana)",
        slug="sylhet-city-ward-04",
        aliases=["আম্বরখানা", "Ambarkhana"],
        verification_status="verified",
        source_url="https://sylhet.gov.bd/ward-04",
        verified_at=now_ts - timedelta(days=1),
        version=1,
    )
    loc.created_at = now_ts - timedelta(days=10)
    loc.updated_at = now_ts - timedelta(days=1)
    return loc


def _make_notice(
    instant: datetime,
    *,
    verified_at: datetime | None = None,
    valid_from: datetime | None = None,
    valid_to: datetime | None = None,
    verification_status: str = "verified",
    lifecycle: str = "published",
) -> Notice:
    notice = Notice(
        id=uuid.uuid4(),
        title="বিপিডিবি সিলেট ফিডার রক্ষণাবেক্ষণ বিজ্ঞপ্তি",
        body="আম্বরখানা ৩৩/১১ কেভি উপকেন্দ্রে রক্ষণাবেক্ষণ কাজ।",
        publisher="বিপিডিবি সিলেট বিতরণ অঞ্চল",
        source_url="https://bpdb.gov.bd/notices/sylhet-482",
        published_at=instant - timedelta(hours=4),
        fetched_at=instant - timedelta(minutes=20),
        valid_from=valid_from,
        valid_to=valid_to,
        lifecycle=lifecycle,
        verification_status=verification_status,
        verified_at=verified_at
        if verified_at is not None
        else instant - timedelta(minutes=15),
        is_demo=False,
        version=1,
    )
    notice.created_at = instant - timedelta(hours=4)
    notice.updated_at = instant - timedelta(minutes=15)
    return notice


def _make_schedule(
    notice: Notice,
    location_id: uuid.UUID,
    starts_at: datetime,
    ends_at: datetime,
    *,
    status: str = "announced",
) -> Schedule:
    sched = Schedule(
        id=uuid.uuid4(),
        notice_id=notice.id,
        location_id=location_id,
        category="maintenance",
        coverage=[
            {"id": str(location_id), "name_bn": "৪ নম্বর ওয়ার্ড", "ancestor_ids": []}
        ],
        coverage_scope="named_locations",
        starts_at=starts_at,
        ends_at=ends_at,
        status=status,
        lifecycle="published",
        is_demo=False,
        version=1,
    )
    sched.created_at = starts_at - timedelta(hours=3)
    sched.updated_at = starts_at - timedelta(hours=3)
    return sched


def _make_event(
    location_id: uuid.UUID,
    started_at: datetime,
    *,
    restored_at: datetime | None = None,
    verified_at: datetime | None = None,
) -> OutageEvent:
    ev = OutageEvent(
        id=uuid.uuid4(),
        location_id=location_id,
        started_at=started_at,
        restored_at=restored_at,
        verified_by=uuid.uuid4(),
        verified_at=verified_at or started_at + timedelta(minutes=10),
        start_evidence="সাবস্টেশন লগ ও ৩টি স্বতন্ত্র নিশ্চিতকরণ",
        restoration_evidence="সাবস্টেশন ফিডার পুনরায় চালু নিশ্চিত" if restored_at else None,
        version=1,
    )
    ev.created_at = started_at
    ev.updated_at = restored_at or started_at
    return ev


def _empty_community(instant: datetime) -> dict:
    cfg = get_settings()
    return _community_result(
        {"power_off": 0, "power_back": 0, "still_off": 0},
        None,
        None,
        instant,
        cfg.community_window_minutes,
        cfg,
    )


class _StubOverviewSession:
    """Stub SQLAlchemy Session to exercise build_area_overview & /api/area-overview end-to-end."""

    def __init__(self, location, schedule_pairs=(), latest_event=None):
        self.location = location
        self.schedule_pairs = list(schedule_pairs)
        self.latest_event = latest_event

    def get(self, model, key):
        if model is Location and key == self.location.id:
            return self.location
        return None

    def execute(self, _stmt, *_args, **_kwargs):
        total = len(self.schedule_pairs)
        rows = [(s, n, total) for s, n in self.schedule_pairs]
        return SimpleNamespace(
            all=lambda: rows, first=lambda: rows[0] if rows else None
        )

    def scalar(self, _stmt, *_args, **_kwargs):
        return self.latest_event


def _run_area_overview_via_http(
    monkeypatch,
    instant: datetime,
    *,
    schedule_pairs=(),
    latest_event=None,
    community: dict | None = None,
    source_status: dict | None = None,
) -> dict:
    loc = _make_location()
    stub_db = _StubOverviewSession(
        loc, schedule_pairs=schedule_pairs, latest_event=latest_event
    )
    coverage = AreaCoverage(
        location_id=loc.id,
        ancestor_ids=frozenset(),
        changed_at=loc.updated_at,
        breadcrumb=[{"id": loc.id, "name_bn": loc.name_bn}],
    )

    class _FakeConnect:
        def execution_options(self, **_kw):
            return self

        def __enter__(self):
            return self

        def __exit__(self, *_exc):
            return False

    class _FakeRootSession:
        def get_bind(self):
            return SimpleNamespace(connect=lambda: _FakeConnect())

    monkeypatch.setattr(dashboard, "Session", lambda bind=None: nullcontext(stub_db))
    monkeypatch.setattr(dashboard, "area_coverage", lambda _db, _area: coverage)
    monkeypatch.setattr(dashboard, "now", lambda: instant)
    monkeypatch.setattr(
        dashboard,
        "build_community_summary",
        lambda _db, _loc_id, _ts: (
            community if community is not None else _empty_community(instant)
        ),
    )
    monkeypatch.setattr(
        dashboard,
        "area_report_timeline",
        lambda _db, _area, _ts: ([], [], 0),
    )
    monkeypatch.setattr(
        dashboard,
        "notice_source_status",
        lambda _db, _ts, _cov=None: (
            source_status
            or {
                "state": "no_notices",
                "checked_at": instant - timedelta(minutes=5),
                "last_successful_check_at": instant - timedelta(minutes=5),
            }
        ),
    )

    app.dependency_overrides[get_db] = lambda: _FakeRootSession()
    try:
        with TestClient(app) as client:
            resp = client.get("/api/area-overview", params={"location_id": str(loc.id)})
            assert resp.status_code == 200, resp.text
            body = resp.json()
            # Validate strict Pydantic schema compliance as well
            AreaStatus.model_validate(body)
            return body
    finally:
        app.dependency_overrides.pop(get_db, None)


def test_zero_notices_and_zero_reports_returns_unknown(monkeypatch):
    instant = datetime(2026, 12, 25, 14, 0, tzinfo=DHAKA)
    payload = _run_area_overview_via_http(
        monkeypatch,
        instant,
        schedule_pairs=(),
        latest_event=None,
        community=_empty_community(instant),
        source_status={
            "state": "no_notices",
            "checked_at": instant - timedelta(minutes=3),
            "last_successful_check_at": instant - timedelta(minutes=3),
        },
    )

    assert payload["area_status"] == "UNKNOWN"
    assert payload["area_status"] not in {"Power ON", "POWER_ON", "LIVE"}
    assert payload["source_type"] == "none"
    assert payload["source_name"] is None
    assert payload["source_url"] is None
    assert payload["is_stale"] is False
    assert payload["scheduled_start_at"] is None
    assert payload["scheduled_end_at"] is None
    assert payload["actual_started_at"] is None
    assert payload["actual_restored_at"] is None

    # When source check is stale or unchecked, UNKNOWN is also marked is_stale=True
    stale_payload = _run_area_overview_via_http(
        monkeypatch,
        instant,
        schedule_pairs=(),
        latest_event=None,
        community=_empty_community(instant),
        source_status={
            "state": "stale",
            "checked_at": instant - timedelta(hours=30),
            "last_successful_check_at": instant - timedelta(hours=30),
        },
    )
    assert stale_payload["area_status"] == "UNKNOWN"
    assert stale_payload["is_stale"] is True


def test_expired_scheduled_end_at_does_not_populate_actual_restored_at(monkeypatch):
    instant = datetime(2026, 12, 25, 15, 0, tzinfo=DHAKA)
    notice = _make_notice(instant)
    # Scheduled outage window ended 1 hour ago (12:00 - 14:00 +06:00, now 15:00 +06:00)
    loc_probe = _make_location()
    expired_schedule = _make_schedule(
        notice,
        loc_probe.id,
        starts_at=instant - timedelta(hours=3),
        ends_at=instant - timedelta(hours=1),
    )

    # 1. Expired schedule with no verified OutageEvent: actual_restored_at MUST remain None and status UNKNOWN
    loc_id = expired_schedule.location_id
    coverage = AreaCoverage(
        location_id=loc_id,
        ancestor_ids=frozenset(),
        changed_at=instant - timedelta(days=2),
        breadcrumb=[{"id": loc_id, "name_bn": "৪ নম্বর ওয়ার্ড"}],
    )
    active_pair, next_pair, ended_pair = dashboard._classify_window_pairs(
        [(expired_schedule, notice)],
        coverage,
        instant,
        instant + timedelta(days=7),
    )
    assert active_pair is None
    assert ended_pair == (expired_schedule, notice)

    fields_no_event = dashboard.derive_area_status_fields(
        instant,
        active_pair=active_pair,
        reference_pair=ended_pair,
        latest_event=None,
        community=_empty_community(instant),
        source_status={
            "state": "verified_notice",
            "checked_at": instant - timedelta(minutes=10),
            "last_successful_check_at": instant - timedelta(minutes=10),
        },
    )
    assert fields_no_event["scheduled_start_at"] == instant - timedelta(hours=3)
    assert fields_no_event["scheduled_end_at"] == instant - timedelta(hours=1)
    assert fields_no_event["actual_started_at"] is None
    assert fields_no_event["actual_restored_at"] is None
    assert fields_no_event["area_status"] == "UNKNOWN"

    # 2. Expired schedule WITH an open OutageEvent: actual_restored_at MUST still remain None
    open_event = _make_event(
        loc_id,
        started_at=instant - timedelta(hours=3),
        restored_at=None,
    )
    fields_open_event = dashboard.derive_area_status_fields(
        instant,
        active_pair=active_pair,
        reference_pair=ended_pair,
        latest_event=open_event,
        community=_empty_community(instant),
        source_status={
            "state": "verified_notice",
            "checked_at": instant - timedelta(minutes=10),
            "last_successful_check_at": instant - timedelta(minutes=10),
        },
    )
    assert fields_open_event["scheduled_end_at"] == instant - timedelta(hours=1)
    assert fields_open_event["actual_started_at"] == instant - timedelta(hours=3)
    assert fields_open_event["actual_restored_at"] is None
    assert fields_open_event["area_status"] == "CONFIRMED_OUTAGE"

    # 3. Schedule and OutageEvent serializers also keep scheduled vs actual fields strictly disjoint
    sched_payload = schedule_json(expired_schedule, instant, notice)
    assert sched_payload["window_state"] == "announced_window_ended"
    assert sched_payload["scheduled_end_at"] == instant - timedelta(hours=1)
    assert sched_payload["actual_started_at"] is None
    assert sched_payload["actual_restored_at"] is None

    ev_payload = event_json(open_event)
    assert ev_payload["actual_started_at"] == instant - timedelta(hours=3)
    assert ev_payload["actual_restored_at"] is None
    assert ev_payload["scheduled_start_at"] is None
    assert ev_payload["scheduled_end_at"] is None


def test_four_state_contract_and_provenance_fields(monkeypatch):
    instant = datetime(2026, 12, 25, 11, 0, tzinfo=DHAKA)
    cfg = get_settings()

    # 1. VERIFIED_SCHEDULED_OUTAGE during active verified official notice window
    notice = _make_notice(instant)
    notice_payload = notice_json(notice, instant)
    NoticeContract.model_validate(notice_payload)
    assert notice_payload["source_type"] == "official_notice"
    assert notice_payload["source_name"] == "বিপিডিবি সিলেট বিতরণ অঞ্চল"
    assert notice_payload["source_url"] == "https://bpdb.gov.bd/notices/sylhet-482"
    assert notice_payload["last_verified_at"] == notice.verified_at
    assert notice_payload["is_stale"] is False

    loc = _make_location()
    active_sched = _make_schedule(
        notice,
        loc.id,
        starts_at=instant - timedelta(minutes=30),
        ends_at=instant + timedelta(minutes=30),
    )
    coverage = AreaCoverage(
        location_id=loc.id,
        ancestor_ids=frozenset(),
        changed_at=loc.updated_at,
        breadcrumb=[{"id": loc.id, "name_bn": loc.name_bn}],
    )
    source_ok = {
        "state": "verified_notice",
        "checked_at": instant - timedelta(minutes=5),
        "last_successful_check_at": instant - timedelta(minutes=5),
    }

    scheduled_state = dashboard.derive_area_status_fields(
        instant,
        active_pair=(active_sched, notice),
        reference_pair=(active_sched, notice),
        latest_event=None,
        community=_empty_community(instant),
        source_status=source_ok,
    )
    assert scheduled_state["area_status"] == "VERIFIED_SCHEDULED_OUTAGE"
    assert scheduled_state["source_type"] == "official_notice"
    assert scheduled_state["source_name"] == notice.publisher
    assert scheduled_state["source_url"] == notice.source_url
    assert scheduled_state["last_verified_at"] == notice.verified_at
    assert scheduled_state["is_stale"] is False

    # 2. CONFIRMED_OUTAGE from corroborated outage reports (>= community_min_reporters)
    corroborated_community = _community_result(
        {"power_off": 3, "power_back": 0, "still_off": 1},
        instant - timedelta(minutes=2),
        instant - timedelta(minutes=12),
        instant,
        cfg.community_window_minutes,
        cfg,
    )
    confirmed_state = dashboard.derive_area_status_fields(
        instant,
        active_pair=None,
        reference_pair=None,
        latest_event=None,
        community=corroborated_community,
        source_status=source_ok,
    )
    assert confirmed_state["area_status"] == "CONFIRMED_OUTAGE"
    assert confirmed_state["source_type"] == "community_reports"

    # 3. UNVERIFIED_USER_REPORTS for low-confidence or unconfirmed user reports (never Power ON)
    for counts in (
        {"power_off": 1, "power_back": 0, "still_off": 0},
        {"power_off": 0, "power_back": 4, "still_off": 0},
    ):
        unverified_community = _community_result(
            counts,
            instant - timedelta(minutes=4),
            instant - timedelta(minutes=8),
            instant,
            cfg.community_window_minutes,
            cfg,
        )
        unverified_state = dashboard.derive_area_status_fields(
            instant,
            active_pair=None,
            reference_pair=None,
            latest_event=None,
            community=unverified_community,
            source_status=source_ok,
        )
        assert unverified_state["area_status"] == "UNVERIFIED_USER_REPORTS"
        assert unverified_state["source_type"] == "community_reports"
    assert coverage.location_id == loc.id


def test_dhaka_0030_boundary_resolves_to_correct_dhaka_date_and_next_7_days(
    monkeypatch,
):
    # 00:30 +06:00 on 2026-12-25 is 18:30 UTC on the PREVIOUS day (2026-12-24)!
    dhaka_early = datetime(2026, 12, 25, 0, 30, tzinfo=timezone(timedelta(hours=6)))
    utc_equivalent = dhaka_early.astimezone(UTC)
    assert utc_equivalent.date() == date(2026, 12, 24)

    # Both representations must resolve to 2026-12-25 in Asia/Dhaka
    assert dhaka_today_date(dhaka_early) == date(2026, 12, 25)
    assert dhaka_today_date(utc_equivalent) == date(2026, 12, 25)

    today_start, today_end = dhaka_today_window(utc_equivalent)
    assert today_start == datetime(2026, 12, 25, 0, 0, tzinfo=DHAKA)
    assert today_end == datetime(2026, 12, 26, 0, 0, tzinfo=DHAKA)

    horizon_start, horizon_end = dhaka_next_7_days_window(utc_equivalent)
    assert horizon_start == datetime(2026, 12, 25, 0, 0, tzinfo=DHAKA)
    assert horizon_end == datetime(2027, 1, 1, 0, 0, tzinfo=DHAKA)

    # Naive datetime (e.g. datetime.utcnow()-style timestamps) must be rejected
    with pytest.raises(ValueError, match="Timezone-aware"):
        dhaka_now(datetime(2026, 12, 25, 0, 30))

    # Endpoint /api/area-overview uses the exact Asia/Dhaka boundary at 00:30 +06:00
    overview = _run_area_overview_via_http(monkeypatch, utc_equivalent)
    assert datetime.fromisoformat(overview["schedules"]["from"]) == datetime(
        2026, 12, 25, 0, 0, tzinfo=DHAKA
    )
    assert datetime.fromisoformat(overview["schedules"]["until"]) == datetime(
        2027, 1, 1, 0, 0, tzinfo=DHAKA
    )
