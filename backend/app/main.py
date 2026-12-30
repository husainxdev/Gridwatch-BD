import asyncio
import inspect
import os

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from . import auditing  # noqa: F401
from . import evidence_contracts as public_out
from .admin_workspace import router as admin_workspace_router
from .api import router as api_router
from .area_insights import router as area_insights_router
from .area_review import router as area_review_router
from .area_suggest import router as area_suggest_router
from .auth import router as auth_router
from .config import NETLIFY_SITE, VERCEL_SITE, deployment_tag, get_settings
from .dashboard import router as dashboard_router
from .db import get_db
from .directory import router as directory_router
from .evidence import router as evidence_router
from .evidence_contracts import (
    DatabaseHealth,
    LivenessProbe,
    ReadinessProbe,
    ServiceHealth,
)
from .managed_notices import router as managed_notices_router
from .models import DemoArea
from .notifications import router as notifications_router
from .pgcb_live import router as pgcb_live_router
from .planning import router as planning_router
from .registry import public_router as public_registry_router
from .registry import router as registry_router
from .schema_version import SCHEMA_HEAD, can_serve
from .security import secret_key
from .utility_contacts import router as utility_contacts_router

API_CONTRACT_VERSION = "0.3.0"
READY_TIMEOUT_SECONDS = 3.0

settings = get_settings()
secret_key()  # fail startup instead of serving auth with a missing/weak signing secret


def _resolved_git_sha() -> str:
    if settings.release_revision != "unversioned":
        return settings.release_revision
    for env_key in ("RENDER_GIT_COMMIT", "GIT_SHA", "RELEASE_REVISION"):
        candidate = os.environ.get(env_key, "").strip()
        if candidate:
            return candidate
    return settings.release_revision


def _probe_database(provider) -> None:
    resource = provider()
    if inspect.isgenerator(resource):
        try:
            session = next(resource)
            result = session.execute(text("SELECT 1"))
            if hasattr(result, "scalar_one"):
                result.scalar_one()
        finally:
            resource.close()
    elif hasattr(resource, "__enter__") and hasattr(resource, "__exit__"):
        with resource as session:
            result = session.execute(text("SELECT 1"))
            if hasattr(result, "scalar_one"):
                result.scalar_one()
    else:
        result = resource.execute(text("SELECT 1"))
        if hasattr(result, "scalar_one"):
            result.scalar_one()


def create_app(app_settings=None) -> FastAPI:
    active = app_settings or settings
    return FastAPI(
        title="GridWatch BD",
        version=API_CONTRACT_VERSION,
        description="Source-reviewed plans and recorded personal observations. No live official feed.",
        docs_url=None if active.app_env == "production" else "/docs",
        redoc_url=None if active.app_env == "production" else "/redoc",
        openapi_url=None if active.app_env == "production" else "/openapi.json",
    )


app = create_app(settings)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "Authorization", "X-CSRF-Token"],
    allow_credentials=True,
)


@app.get("/healthz", response_model=LivenessProbe)
def healthz():
    """Zero-DB liveness probe so uptime pings never wake Neon compute."""
    return {
        "status": "ok",
        "git_sha": _resolved_git_sha(),
        "api_contract_version": API_CONTRACT_VERSION,
    }


@app.get("/readyz", response_model=ReadinessProbe)
async def readyz(request: Request):
    """Readiness probe running SELECT 1 with a strict 3-second timeout."""
    provider = request.app.dependency_overrides.get(get_db, get_db)
    try:
        await asyncio.wait_for(
            asyncio.to_thread(_probe_database, provider),
            timeout=READY_TIMEOUT_SECONDS,
        )
    except TimeoutError:
        raise HTTPException(503, "Database readiness check timed out") from None
    except Exception:
        raise HTTPException(503, "Database unavailable") from None
    return {"status": "ok", "database": "ok"}


@app.get("/api/health/live", response_model=ServiceHealth)
def live():
    return {
        "status": "ok",
        "service": "gridwatch-bd",
        "deployment": deployment_tag(),
        # Only identify already-public sites. Never serialize arbitrary settings.
        "frontend": {
            VERCEL_SITE: "vercel",
            NETLIFY_SITE: "netlify",
        }.get(settings.frontend_url, "other"),
        "revision": settings.release_revision,
        "instance_mode": "demo" if settings.demo_instance else "pilot",
    }


@app.get("/api/health/ready", response_model=DatabaseHealth)
def ready(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        revision = db.execute(
            text("SELECT version_num FROM alembic_version")
        ).scalar_one()
        if not can_serve(revision):
            raise HTTPException(503, "Database migration required")
        if revision != SCHEMA_HEAD:
            # Verify the last required search migration, not just its stamp.
            # No user data or table scans are needed for this probe.
            db.execute(
                text(
                    """SELECT word_similarity(
                           area_suggest_document('সিলেট', 'Sylhet', '[]'::jsonb),
                           area_suggest_normalize('Sylhet'))"""
                )
            ).scalar_one()
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable or migration required") from None
    return {"status": "ready", "database": "connected", "schema": revision}


@app.get(
    "/api/demo/areas",
    response_model=public_out.DemoLocations,
    response_model_exclude_unset=True,
)
def demo_areas(db: Session = Depends(get_db)):
    if (
        not settings.demo_enabled
        or not settings.demo_instance
        or settings.app_env == "production"
    ):
        raise HTTPException(404, "Not found")
    try:
        rows = db.scalars(select(DemoArea).order_by(DemoArea.sort_order)).all()
    except SQLAlchemyError:
        raise HTTPException(503, "Demo database unavailable") from None
    return {
        "data_mode": "demonstration",
        "items": [
            {
                "id": str(r.id),
                "name_bn": r.name_bn,
                "description": r.description,
                "updated_at": r.updated_at,
                "power_status": "unknown",
            }
            for r in rows
        ],
    }


app.include_router(auth_router)
app.include_router(dashboard_router)
app.include_router(directory_router)
app.include_router(evidence_router)
app.include_router(api_router)
app.include_router(area_insights_router)
app.include_router(area_suggest_router)
app.include_router(area_review_router)
app.include_router(admin_workspace_router)
app.include_router(planning_router)
app.include_router(notifications_router)
app.include_router(pgcb_live_router)
app.include_router(managed_notices_router)
app.include_router(registry_router)
app.include_router(public_registry_router)
app.include_router(utility_contacts_router)

# Do not reflect Pydantic's raw input (passwords/reset tokens) in API responses.


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse(
        status_code=422,
        content={
            "detail": "Invalid request",
            "fields": [
                {
                    "field": ".".join(map(str, e["loc"])),
                    "message": e["msg"],
                    "code": e["type"],
                }
                for e in exc.errors()
            ],
        },
    )


@app.exception_handler(SQLAlchemyError)
async def database_error(request, exc):
    return JSONResponse(
        status_code=503, content={"detail": "Database operation unavailable"}
    )


@app.exception_handler(IntegrityError)
async def integrity_error(request, exc):
    return JSONResponse(
        status_code=409,
        content={"detail": "Record conflicts with an existing or referenced record"},
    )


@app.middleware("http")
async def private_api_cache(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response
