import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

from test_dashboard import accounts as accounts

from app import dashboard, evidence
from app.config import get_settings
from app.security import now


def send(accounts, *, user=0, area=0, kind="power_off", **more):
    client, locations, _, headers = accounts
    return client.post(
        "/api/reports",
        headers=headers[user],
        json={
            "location_id": locations[area],
            "kind": kind,
            "idempotency_key": str(uuid.uuid4()),
            **more,
        },
    )


def test_expired_report_moves_to_history_and_drops_from_summary(accounts, monkeypatch):
    client, locations, _, _ = accounts
    config = get_settings()
    monkeypatch.setattr(config, "community_window_minutes", 60)
    clock = now()
    monkeypatch.setattr(evidence, "now", lambda: clock)
    monkeypatch.setattr(dashboard, "now", lambda: clock)
    submitted = send(accounts, note=" <ব্যক্তিগত>\u202e  তথ্য\n ")
    assert submitted.status_code == 201
    report_id = submitted.json()["id"]
    params = {"location_id": locations[0]}

    def overview():
        response = client.get("/api/area-overview", params=params)
        assert response.status_code == 200, response.text
        return response.json()

    current = overview()
    assert current["community"]["unique_reporters"] == 1
    assert current["community"]["low_confidence"] is True
    assert current["recent_reports"][0]["id"] == report_id
    assert current["recent_reports"][0]["location_name"] == current["area"]["name_bn"]
    assert current["older_reports"] == []

    clock += timedelta(minutes=61)
    expired = overview()
    assert expired["community"]["unique_reporters"] == 0
    assert expired["recent_reports"] == []
    assert expired["older_reports_total"] == 1
    assert expired["older_reports"][0]["id"] == report_id
    assert expired["older_reports"][0]["age_minutes"] == 61
    assert expired["older_reports"][0]["status"] == "expired"
    assert "note" not in expired["older_reports"][0]
    mine = client.get("/api/me/reports", headers=accounts[3][0]).json()["items"][0]
    assert mine["note"] == "ব্যক্তিগত তথ্য"
    assert not {"device_id", "device_hash"} & mine.keys()
    older = client.get("/api/reports", params=params | {"period": "older"}).json()
    assert older["items"][0]["id"] == report_id
    assert (
        client.get("/api/reports", params=params | {"period": "current"}).json()[
            "total"
        ]
        == 0
    )


def test_fluctuation_report_is_recorded_without_changing_binary_status(accounts):
    client, locations, _, headers = accounts
    assert client.get("/api/reports/capabilities").json() == {"fluctuating": True}
    first = send(accounts)
    assert first.status_code == 201
    area = {"location_id": locations[0]}
    key = str(uuid.uuid4())
    payload = area | {"kind": "fluctuating", "idempotency_key": key}

    report = client.post("/api/reports", headers=headers[0], json=payload)
    assert report.status_code == 201, report.text
    assert report.json()["kind"] == "fluctuating"
    assert report.json()["episode_id"] is None
    retry = client.post("/api/reports", headers=headers[0], json=payload)
    assert retry.status_code == 201
    assert retry.json()["id"] == report.json()["id"]
    guest = client.post(
        "/api/reports/guest",
        json=payload | {"device_id": str(uuid.uuid4())},
    )
    assert guest.status_code == 201, guest.text
    assert guest.json()["kind"] == "fluctuating"

    history = client.get("/api/me/reports", headers=headers[0], params=area).json()
    assert {item["kind"] for item in history["items"]} == {"power_off", "fluctuating"}
    overview = client.get("/api/area-overview", params=area).json()
    assert overview["community"]["unique_reporters"] == 1
    assert overview["community"]["without_power"] == 1
    assert overview["community"]["with_power"] == 0
    assert [row["kind"] for row in overview["recent_reports"]] == ["power_off"]
    restored = send(accounts, kind="power_back")
    assert restored.status_code == 201
    assert restored.json()["episode_id"] == first.json()["episode_id"]


def test_same_type_cooldown_applies_across_intervening_types_and_browser_accounts(
    accounts,
):
    browser = str(uuid.uuid4())
    other_browser = str(uuid.uuid4())
    assert send(accounts, device_id=browser).status_code == 201
    assert send(accounts, kind="power_back", device_id=browser).status_code == 201
    for response in (
        send(accounts, device_id=other_browser),
        send(accounts, user=1, device_id=browser),
    ):
        assert response.status_code == 429
        assert "আপনি ইতিমধ্যে রিপোর্ট করেছেন" in response.json()["detail"]
        assert 1 <= int(response.headers["Retry-After"]) <= 600
    assert send(accounts, user=1, device_id=other_browser).status_code == 201
    assert send(accounts, area=1, device_id=browser).status_code == 201


def test_device_cooldown_serializes_different_accounts(accounts):
    browser = str(uuid.uuid4())
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = pool.map(
            lambda user: send(accounts, user=user, device_id=browser), range(2)
        )
        assert sorted(result.status_code for result in results) == [201, 429]


def test_hourly_limit_applies_to_each_account_and_device(accounts, monkeypatch):
    monkeypatch.setattr(get_settings(), "report_rate_limit", 2)
    browser = str(uuid.uuid4())
    assert send(accounts, device_id=browser).status_code == 201
    assert send(accounts, area=1, device_id=browser).status_code == 201
    for response in (
        send(accounts, kind="power_back", device_id=str(uuid.uuid4())),
        send(accounts, user=1, kind="power_back", device_id=browser),
    ):
        assert response.status_code == 429
        assert "এক ঘণ্টায় রিপোর্টের সীমা" in response.json()["detail"]
        assert int(response.headers["Retry-After"]) > 0
    assert send(accounts, user=1, device_id=str(uuid.uuid4())).status_code == 201


def test_summary_counts_latest_account_and_browser_once(accounts):
    client, locations, *_ = accounts
    browser = str(uuid.uuid4())
    assert send(accounts, device_id=browser).status_code == 201
    assert (
        send(accounts, user=1, kind="power_back", device_id=browser).status_code == 201
    )
    assert (
        send(accounts, user=1, kind="still_off", device_id=browser).status_code == 201
    )
    summary = client.get(
        "/api/reports/summary", params={"location_id": locations[0]}
    ).json()
    assert summary["counts"] == {"power_off": 0, "power_back": 0, "still_off": 1}
    assert summary["unique_reporters"] == 1 and summary["low_confidence"]


def test_guest_idempotency_and_account_device_rate_limit(accounts, monkeypatch):
    client, locations, _, _ = accounts
    monkeypatch.setattr(get_settings(), "report_rate_limit", 2)
    browser = str(uuid.uuid4())
    body = {
        "location_id": locations[0],
        "kind": "power_off",
        "device_id": browser,
        "idempotency_key": str(uuid.uuid4()),
    }
    first = client.post("/api/reports/guest", json=body)
    assert first.status_code == 201
    retry = client.post("/api/reports/guest", json=body)
    assert retry.status_code == 201
    assert retry.json()["id"] == first.json()["id"]
    duplicate = client.post(
        "/api/reports/guest", json=body | {"idempotency_key": str(uuid.uuid4())}
    )
    assert duplicate.status_code == 429
    assert int(duplicate.headers["Retry-After"]) > 0
    assert send(accounts, device_id=browser).status_code == 429
    restored = client.post(
        "/api/reports/guest",
        json=body | {"kind": "power_back", "idempotency_key": str(uuid.uuid4())},
    )
    assert restored.status_code == 201
    assert send(accounts, area=1, device_id=browser).status_code == 429


def test_summary_expiry_uses_earliest_counted_observation(accounts, monkeypatch):
    client, locations, _, _ = accounts
    monkeypatch.setattr(get_settings(), "community_window_minutes", 60)
    clock = now()
    monkeypatch.setattr(evidence, "now", lambda: clock)
    assert (
        send(
            accounts, observed_at=(clock - timedelta(minutes=59)).isoformat()
        ).status_code
        == 201
    )
    assert send(accounts, user=1, kind="power_back").status_code == 201
    params = {"location_id": locations[0]}

    def summary():
        response = client.get("/api/reports/summary", params=params)
        assert response.status_code == 200
        return response.json()

    mixed = summary()
    assert mixed["evidence_label"] == "mixed"
    assert mixed["area_status"] == "unknown"
    assert datetime.fromisoformat(mixed["next_report_expiry_at"]) == (
        clock + timedelta(minutes=1)
    )
    clock += timedelta(minutes=2)
    remaining = summary()
    assert remaining["without_power"] == 0
    assert remaining["with_power"] == 1
    assert remaining["evidence_label"] == "restoration_reports"
    clock += timedelta(minutes=60)
    empty = summary()
    assert empty["unique_reporters"] == 0
    assert empty["next_report_expiry_at"] is None
