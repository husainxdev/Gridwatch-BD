"""Security, CORS, rate-limiting, auth access control, env placeholder, and CI YAML audit tests."""

import re
import subprocess
import uuid
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app import limiting
from app.config import VERCEL_SITE, Settings, get_settings
from app.db import get_db
from app.limiting import limit_write
from app.main import app
from app.security import current_user

ROOT = Path(__file__).resolve().parents[2]
WRITE_METHODS = {"post", "put", "patch", "delete"}


def test_cors_restricts_to_explicit_origins_and_rejects_wildcards():
    base_prod = {
        "_env_file": None,
        "database_url": "postgresql+psycopg://qa:placeholder@localhost/gridwatch?sslmode=require",
        "jwt_secret": "ephemeral-unit-test-signing-key-with-32plus-chars",
        "app_env": "production",
        "release_revision": "a" * 40,
        "frontend_url": VERCEL_SITE,
        "cors_origins": [VERCEL_SITE],
        "demo_enabled": False,
    }
    prod_settings = Settings(**base_prod)
    assert prod_settings.cors_origins == [VERCEL_SITE]

    for bad_origins in (
        [],
        ["*"],
        ["https://*.vercel.app"],
        [VERCEL_SITE, "*"],
        [VERCEL_SITE, "http://localhost:5173"],
    ):
        with pytest.raises(ValidationError):
            Settings(**(base_prod | {"cors_origins": bad_origins}))

    client = TestClient(app)
    allowed = client.options(
        "/api/reports/guest",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert allowed.headers["access-control-allow-credentials"] == "true"

    disallowed = client.options(
        "/api/reports/guest",
        headers={
            "Origin": "https://evil.example.org",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert "access-control-allow-origin" not in disallowed.headers


def test_every_write_and_report_endpoint_has_rate_limiting(monkeypatch):
    params = {"entity": "notices", "action": "publish"}

    def fill_path(template: str) -> str:
        return re.sub(
            r"{([^}]+)}",
            lambda m: params.get(m.group(1), str(uuid.uuid4())),
            template,
        )

    write_ops = [
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        for method in operations
        if method.lower() in WRITE_METHODS
    ]
    assert len(write_ops) >= 25

    settings = get_settings()
    monkeypatch.setattr(settings, "auth_rate_limit", 1)
    monkeypatch.setattr(settings, "guest_report_ip_limit", 1)
    monkeypatch.setattr(settings, "report_ip_burst_limit", 1)
    monkeypatch.setattr(settings, "write_rate_limit", 1)

    client = TestClient(app)
    for method, path in write_ops:
        limiting._buckets.clear()
        endpoint = fill_path(path)
        client.request(method, endpoint, json={})
        second = client.request(method, endpoint, json={})
        assert second.status_code == 429, (
            f"Write route {method} {path} did not enforce 429 rate limit (got {second.status_code})"
        )
        assert "retry-after" in second.headers

    limiting._buckets.clear()
    monkeypatch.setattr(settings, "write_rate_limit", 2)
    monkeypatch.setattr(settings, "write_rate_window_seconds", 45)
    req = SimpleNamespace(
        method="POST",
        client=SimpleNamespace(host="198.51.100.77"),
        url=SimpleNamespace(path="/api/notices/feedback"),
    )
    limit_write(req)
    limit_write(req)
    with pytest.raises(HTTPException) as exc_info:
        limit_write(req)
    assert exc_info.value.status_code == 429
    assert exc_info.value.headers["Retry-After"] == "45"
    limiting._buckets.clear()


def test_admin_and_private_endpoints_enforce_401_and_403_without_db():
    client = TestClient(app)
    params = {"entity": "notices", "action": "publish"}

    def fill_path(template: str) -> str:
        return re.sub(
            r"{([^}]+)}",
            lambda m: params.get(m.group(1), str(uuid.uuid4())),
            template,
        )

    admin_operations = [
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        for method, operation in operations.items()
        if path.startswith("/api/admin")
        or operation.get("operationId", "").startswith("admin_")
    ]
    assert len(admin_operations) >= 20

    def dummy_db():
        yield SimpleNamespace(info={})

    app.dependency_overrides[get_db] = dummy_db
    try:
        # 1. Anonymous requests to admin endpoints must return 401
        for method, path in admin_operations:
            resp = client.request(method, fill_path(path), json={})
            assert resp.status_code == 401, (method, path, resp.status_code)

        # 2. Anonymous requests to private user endpoints must return 401
        private_probes = [
            ("GET", "/api/auth/me"),
            ("GET", "/api/me/selected-area"),
            ("PUT", "/api/me/selected-area"),
            ("GET", "/api/saved-areas"),
            ("POST", f"/api/saved-areas/{uuid.uuid4()}"),
            ("GET", "/api/activities"),
            ("POST", "/api/activities"),
            ("GET", "/api/notifications"),
            ("GET", "/api/notifications/unread"),
            ("POST", "/api/reports"),
        ]
        for method, path in private_probes:
            resp = client.request(method, path, json={})
            assert resp.status_code == 401, (method, path, resp.status_code)

        # 3. Authenticated non-admin user requests to admin endpoints must return 403
        normal_user = SimpleNamespace(
            id=uuid.uuid4(),
            email="normal@example.test",
            display_name="Normal User",
            role="user",
            is_active=True,
        )
        app.dependency_overrides[current_user] = lambda: normal_user
        for method, path in admin_operations:
            resp = client.request(method, fill_path(path), json={})
            assert resp.status_code == 403, (method, path, resp.status_code)
    finally:
        app.dependency_overrides.pop(current_user, None)
        app.dependency_overrides.pop(get_db, None)


def test_no_committed_env_secrets_and_examples_use_placeholders():
    tracked = subprocess.run(
        ["git", "ls-files"],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.splitlines()

    forbidden_env_files = [
        path
        for path in tracked
        if Path(path).name.startswith(".env") and not path.endswith(".env.example")
    ]
    assert forbidden_env_files == [], (
        f"Tracked secret env files found: {forbidden_env_files}"
    )

    root_env = (ROOT / ".env.example").read_text(encoding="utf-8")
    backend_env = (ROOT / "backend/.env.example").read_text(encoding="utf-8")
    frontend_env = (ROOT / "frontend/.env.example").read_text(encoding="utf-8")

    assert "POSTGRES_PASSWORD=CHANGE_ME" in root_env
    assert "CHANGE_ME" in backend_env
    assert "SET_A_LONG_RANDOM_VALUE" in backend_env
    for content in (root_env, backend_env, frontend_env):
        assert "npg_" not in content
        assert "sk_live_" not in content
        assert "ghp_" not in content


def test_ci_workflow_structure_and_read_only_safety():
    ci_file = ROOT / ".github/workflows/ci.yml"
    assert ci_file.exists()
    content = ci_file.read_text(encoding="utf-8")

    assert "permissions:\n  contents: read" in content
    assert "backend-check:" in content
    assert "frontend-check:" in content
    assert "postgres:17-alpine" in content
    assert "ruff check backend scripts" in content
    assert "alembic upgrade head" in content
    assert "alembic check" in content
    assert "scripts/test.py" in content
    assert "npm run lint" in content
    assert "npx tsc --noEmit" in content
    assert "npm run build" in content
    assert "persist-credentials: false" in content
    # Ensure zero production deploy hooks or write permissions in CI
    assert "RENDER_DEPLOY_HOOK" not in content
    assert "VERCEL_TOKEN" not in content
    assert "contents: write" not in content
