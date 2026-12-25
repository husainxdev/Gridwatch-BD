"""Acceptance tests for Render Free + Neon Free DB pooling, Alembic URL routing, /healthz, /readyz, and --workers 1."""

import importlib.util
import json
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app import db as app_db
from app import main as app_main
from app.config import Settings
from app.db import engine, get_db
from app.main import API_CONTRACT_VERSION, app

ROOT = Path(__file__).resolve().parents[2]


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_runtime_engine_uses_pooled_neon_defaults():
    cfg = Settings(
        _env_file=None,
        database_url="postgres://user:pass@ep-pooler.neon.tech/neondb?sslmode=require",
    )
    assert cfg.db_pool_size == 5
    assert cfg.db_max_overflow == 5
    assert cfg.db_pool_recycle == 300
    assert engine.pool._pre_ping is True
    assert engine.pool.size() == 5
    assert engine.pool._max_overflow == 5
    assert engine.pool._recycle == 300


def test_alembic_env_prefers_unpooled_url_and_falls_back_to_pooled(monkeypatch):
    alembic_env = _load_module(
        "alembic_env_test", ROOT / "backend" / "alembic" / "env.py"
    )
    pooled = "postgres://app:secret@ep-pooler.us-east-1.aws.neon.tech/gridwatch?sslmode=require"
    unpooled = "postgres://app:secret@ep-direct.us-east-1.aws.neon.tech/gridwatch?sslmode=require"

    monkeypatch.setenv("DATABASE_URL", pooled)
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", unpooled)
    resolved_unpooled = alembic_env.get_migration_url()
    assert "ep-direct.us-east-1.aws.neon.tech" in resolved_unpooled
    assert resolved_unpooled.startswith("postgresql+psycopg://")

    monkeypatch.setenv("DATABASE_URL_UNPOOLED", "   ")
    resolved_fallback = alembic_env.get_migration_url()
    assert "ep-pooler.us-east-1.aws.neon.tech" in resolved_fallback
    assert resolved_fallback.startswith("postgresql+psycopg://")

    monkeypatch.delenv("DATABASE_URL_UNPOOLED", raising=False)
    resolved_unset = alembic_env.get_migration_url()
    assert "ep-pooler.us-east-1.aws.neon.tech" in resolved_unset

    # Also verify real Alembic offline CLI execution uses env.py cleanly with DATABASE_URL_UNPOOLED
    from alembic.config import Config

    from alembic import command

    monkeypatch.setenv("DATABASE_URL_UNPOOLED", unpooled)
    cfg = Config(str(ROOT / "backend" / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "backend" / "alembic"))
    import io

    sql_buffer = io.StringIO()
    cfg.output_buffer = sql_buffer
    command.upgrade(cfg, "0001", sql=True)
    assert "alembic_version" in sql_buffer.getvalue()


def test_healthz_executes_zero_db_queries_even_when_db_session_raises(monkeypatch):
    db_touched = False

    def exploding_get_db():
        nonlocal db_touched
        db_touched = True
        raise RuntimeError(
            "Database session exploded: postgresql://admin:topsecret@ep-neon.tech/gridwatch"
        )

    def exploding_session_local(*_args, **_kwargs):
        nonlocal db_touched
        db_touched = True
        raise OperationalError(
            "SessionLocal should never be called by /healthz", {}, None
        )

    def exploding_connect(*_args, **_kwargs):
        nonlocal db_touched
        db_touched = True
        raise OperationalError(
            "engine.connect should never be called by /healthz", {}, None
        )

    monkeypatch.setattr(app_db, "SessionLocal", exploding_session_local)
    monkeypatch.setattr(engine, "connect", exploding_connect)
    monkeypatch.setenv("RENDER_GIT_COMMIT", "a1b2c3d4" * 5)
    app.dependency_overrides[get_db] = exploding_get_db
    try:
        response = TestClient(app).get("/healthz")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert db_touched is False
    payload = response.json()
    assert payload == {
        "status": "ok",
        "git_sha": "a1b2c3d4" * 5,
        "api_contract_version": API_CONTRACT_VERSION,
    }


def test_readyz_returns_200_when_db_select_1_succeeds():
    executed_queries: list[str] = []

    class HealthyResult:
        def scalar_one(self):
            return 1

    class HealthySession:
        def execute(self, statement):
            executed_queries.append(str(statement))
            return HealthyResult()

    def healthy_get_db():
        yield HealthySession()

    app.dependency_overrides[get_db] = healthy_get_db
    try:
        response = TestClient(app).get("/readyz")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}
    assert executed_queries == ["SELECT 1"]


def test_readyz_returns_sanitized_503_when_db_fails():
    class FailingSession:
        def execute(self, _statement):
            raise OperationalError(
                "connection failed: postgresql://neon_owner:SuperSecretPass123@ep-shy-pond.neon.tech/neondb",
                {},
                None,
            )

    def failing_get_db():
        yield FailingSession()

    app.dependency_overrides[get_db] = failing_get_db
    try:
        response = TestClient(app).get("/readyz")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 503
    body_text = response.text
    assert "SuperSecretPass123" not in body_text
    assert "neon_owner" not in body_text
    assert "ep-shy-pond" not in body_text
    assert "Traceback" not in body_text
    assert response.json() == {"detail": "Database unavailable"}


def test_readyz_enforces_timeout_and_returns_sanitized_503(monkeypatch):
    monkeypatch.setattr(app_main, "READY_TIMEOUT_SECONDS", 0.15)
    assert app_main.READY_TIMEOUT_SECONDS == 0.15

    class HangingSession:
        def execute(self, _statement):
            time.sleep(0.6)

    def hanging_get_db():
        yield HangingSession()

    app.dependency_overrides[get_db] = hanging_get_db
    start = time.monotonic()
    try:
        response = TestClient(app).get("/readyz")
    finally:
        app.dependency_overrides.clear()
    elapsed = time.monotonic() - start

    assert response.status_code == 503
    assert elapsed < 1.0
    assert response.json() == {"detail": "Database readiness check timed out"}


def test_render_start_command_enforces_single_worker(monkeypatch):
    provider = json.loads(
        (ROOT / "deploy" / "provider-settings.json").read_text(encoding="utf-8")
    )
    assert "--workers 1" in provider["backend"]["start_command"]
    assert provider["backend"]["workers"] == 1
    assert provider["backend"]["health_check_path"] == "/healthz"

    render_yaml = (ROOT / "render.yaml").read_text(encoding="utf-8")
    assert (
        "startCommand: backend/.venv/bin/python scripts/serve.py --workers 1"
        in render_yaml
    )
    assert "healthCheckPath: /healthz" in render_yaml

    monkeypatch.syspath_prepend(str(ROOT / "scripts"))
    serve = _load_module("serve_entrypoint_test", ROOT / "scripts" / "serve.py")
    assert serve.parse_args([]).workers == 1
    assert serve.parse_args(["--workers", "1"]).workers == 1
    with pytest.raises(ValueError, match="--workers 1"):
        serve.parse_args(["--workers", "2"])
    sys.modules.pop("serve_entrypoint_test", None)
