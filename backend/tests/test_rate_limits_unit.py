"""Pure-Python unit tests for rate limits, validation, and data-trust rules (no DB required)."""

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from pydantic import HttpUrl, ValidationError

from app.api import NoticeInput
from app.config import get_settings
from app.evidence import Observation, _community_result
from app.limiting import limit_guest_report, limit_report


def _fake_request(host: str, path: str = "/api/reports/guest"):
    return SimpleNamespace(
        method="POST",
        client=SimpleNamespace(host=host),
        url=SimpleNamespace(path=path),
    )


def test_guest_report_ip_rate_limit_blocks_after_threshold():
    settings = get_settings()
    req = _fake_request("203.0.113.10")
    for _ in range(settings.guest_report_ip_limit):
        limit_guest_report(req)

    with pytest.raises(HTTPException) as exc:
        limit_guest_report(req)
    assert exc.value.status_code == 429
    assert exc.value.headers["Retry-After"] == str(
        settings.guest_report_ip_window_seconds
    )

    # A different client IP must remain unaffected.
    limit_guest_report(_fake_request("203.0.113.11"))


def test_authenticated_report_burst_rate_limit_blocks_flood():
    settings = get_settings()
    req = _fake_request("203.0.113.20", "/api/reports")
    for _ in range(settings.report_ip_burst_limit):
        limit_report(req)

    with pytest.raises(HTTPException) as exc:
        limit_report(req)
    assert exc.value.status_code == 429
    assert exc.value.headers["Retry-After"] == str(
        settings.report_ip_burst_window_seconds
    )


def test_observation_validation_strips_html_and_forbids_extra_fields():
    obs = Observation(
        location_id=uuid.uuid4(),
        kind="power_off",
        idempotency_key=uuid.uuid4(),
        note="  <b>Transformer</b>\x00 tripped  ",
    )
    assert "<" not in obs.note
    assert ">" not in obs.note
    assert obs.note == "bTransformer/b tripped"

    with pytest.raises(ValidationError):
        Observation(
            location_id=uuid.uuid4(),
            kind="power_off",
            idempotency_key="not-a-uuid",
        )

    with pytest.raises(ValidationError):
        Observation(
            location_id=uuid.uuid4(),
            kind="power_off",
            idempotency_key=uuid.uuid4(),
            unexpected_field="attack",
        )


def test_notice_source_url_requires_https_without_credentials():
    assert NoticeInput.https_source(HttpUrl("https://bpdb.gov.bd/notice"))
    with pytest.raises(ValueError):
        NoticeInput.https_source(HttpUrl("http://bpdb.gov.bd/notice"))
    with pytest.raises(ValueError):
        NoticeInput.https_source(HttpUrl("https://user:pass@bpdb.gov.bd/notice"))


def test_community_summary_enforces_min_reporters_and_never_fakes_power_on():
    now = datetime.now(UTC)
    config = get_settings()

    empty = _community_result(
        {"power_off": 0, "power_back": 0, "still_off": 0},
        None,
        None,
        now,
        60,
        config,
    )
    assert empty["low_confidence"] is True
    assert empty["evidence_label"] == "no_recent_reports"
    assert empty["area_status"] == "unknown"

    low = _community_result(
        {"power_off": 0, "power_back": 2, "still_off": 0},
        now,
        now - timedelta(minutes=5),
        now,
        60,
        config,
    )
    assert low["low_confidence"] is True
    assert low["unique_reporters"] == 2
    assert low["next_report_expiry_at"] == now - timedelta(minutes=5) + timedelta(
        minutes=60
    )

    confirmed = _community_result(
        {"power_off": 0, "power_back": 3, "still_off": 0},
        now,
        now - timedelta(minutes=5),
        now,
        60,
        config,
    )
    assert confirmed["low_confidence"] is False
    assert confirmed["unique_reporters"] == 3
    assert confirmed["evidence_label"] == "restoration_reports"


def test_report_json_supports_fluctuating_kind_label():
    from app.evidence_service import report_json
    from app.models import Report

    instant = datetime.now(UTC)
    report = Report(
        id=uuid.uuid4(),
        user_id=None,
        location_id=uuid.uuid4(),
        kind="fluctuating",
        observed_at=instant,
        created_at=instant,
        idempotency_key=uuid.uuid4(),
        moderation="accepted",
        device_hash="0" * 64,
        note="",
        is_demo=False,
        version=1,
    )
    payload = report_json(report, instant, location_name="সিলেট")
    assert payload["kind"] == "fluctuating"
    assert payload["kind_label"] == "বারবার যাচ্ছে-আসছে"
    assert payload["source_type"] == "community_reports"
