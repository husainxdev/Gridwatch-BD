"""Regression tests for Phase 3-4 security, functionality, and query fixes."""

import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app import limiting
from app.db import SessionLocal
from app.main import app
from app.models import Location, Report, User
from app.security import now


def _register(client, name="Test User"):
    response = client.post(
        "/api/auth/register",
        json={
            "email": f"{uuid.uuid4().hex}@example.com",
            "password": "valid-test-password",
            "display_name": name,
        },
    )
    assert response.status_code == 201, response.text
    data = response.json()
    return data["user"], {"Authorization": f"Bearer {data['access_token']}"}


def test_limiter_bounds_memory_and_throttles_reset_email(monkeypatch):
    limiting._buckets.clear()
    monkeypatch.setattr(limiting, "MAX_BUCKETS", 5)
    for i in range(12):
        assert limiting.allow_request("probe", f"host-{i}", 2, 60) is True
    assert len(limiting._buckets) == 5

    client = TestClient(app)
    user, _ = _register(client)
    sent = []

    class DummySMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self, **kwargs):
            pass

        def login(self, *args):
            pass

        def send_message(self, msg):
            sent.append(msg["To"])

    monkeypatch.setattr("app.auth.smtplib.SMTP", DummySMTP)
    for _ in range(7):
        res = client.post(
            "/api/auth/password-reset/request", json={"email": user["email"]}
        )
        assert res.status_code == 202
    assert len(sent) == 5
    limiting._buckets.clear()


def test_managed_notice_includes_ancestor_ids_for_parent_lookup():
    client = TestClient(app)
    admin, admin_headers = _register(client, "Admin")
    with SessionLocal.begin() as db:
        db.get(User, uuid.UUID(admin["id"])).role = "admin"
        division = Location(
            name_bn="অডিট বিভাগ " + uuid.uuid4().hex[:6],
            name_en="Audit Div " + uuid.uuid4().hex[:6],
            kind="division",
            slug="audit-div-" + uuid.uuid4().hex[:8],
            verification_status="verified",
            source_url="https://example.com/div",
            verified_at=now(),
        )
        db.add(division)
        db.flush()
        district = Location(
            name_bn="অডিট জেলা " + uuid.uuid4().hex[:6],
            name_en="Audit Dist " + uuid.uuid4().hex[:6],
            kind="district",
            parent_id=division.id,
            slug="audit-dist-" + uuid.uuid4().hex[:8],
            verification_status="verified",
            source_url="https://example.com/dist",
            verified_at=now(),
        )
        db.add(district)
        db.flush()
        div_id, dist_id = str(division.id), str(district.id)

    starts = (now() + timedelta(hours=1)).isoformat()
    ends = (now() + timedelta(hours=2)).isoformat()
    created = client.post(
        "/api/admin/managed-notices",
        headers=admin_headers,
        json={
            "title": "Ancestor coverage check",
            "body": "Testing managed notice ancestor coverage",
            "publisher": "Audit Office",
            "source_url": "https://example.com/notice",
            "location_id": dist_id,
            "starts_at": starts,
            "ends_at": ends,
            "verified": True,
            "publication": "published",
        },
    )
    assert created.status_code == 201, created.text
    overview = client.get(f"/api/area-overview?location_id={div_id}")
    assert overview.status_code == 200
    items = overview.json()["schedules"]["items"]
    assert any(item["notice"]["title"] == "Ancestor coverage check" for item in items)


def test_like_wildcards_are_escaped_in_search():
    client = TestClient(app)
    admin, admin_headers = _register(client, "Admin Search")
    with SessionLocal.begin() as db:
        db.get(User, uuid.UUID(admin["id"])).role = "admin"
        loc = Location(
            name_bn="ওয়াইল্ডকার্ড এলাকা " + uuid.uuid4().hex[:6],
            name_en="Wildcard Area " + uuid.uuid4().hex[:6],
            kind="division",
            slug="wildcard-" + uuid.uuid4().hex[:8],
            verification_status="verified",
            source_url="https://example.com/loc",
            verified_at=now(),
        )
        db.add(loc)
        db.flush()
        loc_id = str(loc.id)

    starts = (now() + timedelta(hours=1)).isoformat()
    ends = (now() + timedelta(hours=2)).isoformat()
    res = client.post(
        "/api/admin/managed-notices",
        headers=admin_headers,
        json={
            "title": "Normal Alpha Notice " + uuid.uuid4().hex[:6],
            "body": "Normal notice without wildcards",
            "publisher": "Alpha Office",
            "source_url": "https://example.com/alpha",
            "location_id": loc_id,
            "starts_at": starts,
            "ends_at": ends,
            "verified": True,
            "publication": "published",
        },
    )
    assert res.status_code == 201
    assert client.get("/api/notices", params={"search": "%"}).json()["total"] == 0
    assert client.get("/api/schedules", params={"search": "____"}).json()["total"] == 0
    assert (
        client.get(
            "/api/admin/list/notices", headers=admin_headers, params={"search": "%"}
        ).json()["total"]
        == 0
    )


def test_reports_pulse_single_query_matches_buckets():
    client = TestClient(app)
    user, user_headers = _register(client, "Pulse Reporter")
    with SessionLocal.begin() as db:
        loc = Location(
            name_bn="পালস এলাকা " + uuid.uuid4().hex[:6],
            name_en="Pulse Area " + uuid.uuid4().hex[:6],
            kind="division",
            slug="pulse-" + uuid.uuid4().hex[:8],
            verification_status="verified",
            source_url="https://example.com/pulse",
            verified_at=now(),
        )
        db.add(loc)
        db.flush()
        loc_id = loc.id
        instant = datetime.now(UTC)
        # 25 minutes ago: falls into offset=20 (30m..20m ago)
        db.add(
            Report(
                user_id=uuid.UUID(user["id"]),
                location_id=loc_id,
                kind="power_off",
                observed_at=instant - timedelta(minutes=25),
                created_at=instant - timedelta(minutes=25),
                idempotency_key=uuid.uuid4(),
                moderation="accepted",
            )
        )
        # 2 minutes ago: falls into offset=0 (10m..now) and recent
        db.add(
            Report(
                user_id=None,
                device_hash="a" * 64,
                location_id=loc_id,
                kind="power_off",
                observed_at=instant - timedelta(minutes=2),
                created_at=instant - timedelta(minutes=2),
                idempotency_key=uuid.uuid4(),
                moderation="accepted",
            )
        )
    pulse = client.get(f"/api/reports/pulse?location_id={loc_id}").json()
    assert pulse["recent"]["without_power"] == 1
    assert pulse["without_power_by_interval"] == [0, 0, 0, 1, 0, 1]


def test_admin_users_listing_enforces_rbac_and_hides_hashes():
    client = TestClient(app)
    admin, admin_headers = _register(client, "Admin Directory")
    target, user_headers = _register(client, "Regular Member")
    with SessionLocal.begin() as db:
        db.get(User, uuid.UUID(admin["id"])).role = "admin"

    assert client.get("/api/admin/users").status_code == 401
    assert client.get("/api/admin/users", headers=user_headers).status_code == 403
    rows = client.get(
        "/api/admin/users", headers=admin_headers, params={"search": target["email"]}
    )
    assert rows.status_code == 200
    items = rows.json()["items"]
    assert len(items) == 1
    assert items[0]["email"] == target["email"]
    assert "password_hash" not in items[0]


def test_production_hides_swagger_docs():
    from app.config import Settings
    from app.main import create_app

    prod = Settings(
        _env_file=None,
        app_env="production",
        database_url="postgresql+psycopg://u:p@127.0.0.1:55432/gridwatch?sslmode=require",
        jwt_secret="x" * 40,
        frontend_url="https://gridwatch-bd.vercel.app",
        cors_origins=["https://gridwatch-bd.vercel.app"],
        release_revision="a" * 40,
        demo_enabled=False,
        demo_instance=False,
    )
    prod_app = create_app(prod)
    assert prod_app.docs_url is None
    assert prod_app.redoc_url is None
    assert prod_app.openapi_url is None


def test_short_window_cannot_clear_long_reset_limit(monkeypatch):
    monkeypatch.setattr(limiting, "MAX_BUCKETS", 3)
    monkeypatch.setattr(limiting, "monotonic", lambda: 1)
    assert limiting.allow_request("reset", "person", 1, 900)
    assert limiting.allow_request("login", "host", 1, 60)
    assert limiting.allow_request("login", "other", 1, 60)
    monkeypatch.setattr(limiting, "monotonic", lambda: 65)
    assert limiting.allow_request("login", "host", 1, 60)
    assert not limiting.allow_request("reset", "person", 1, 900)
