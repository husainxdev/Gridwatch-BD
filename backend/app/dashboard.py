"""Public area evidence and private dashboard snapshots; plans never imply power state."""

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .api import find, loc_json
from .config import get_settings
from .daily_plan import build_daily_plan
from .data_mode import evidence_visibility
from .db import get_db
from .evidence import area_report_timeline, build_community_summary
from .evidence_contracts import AreaStatus, DashboardStatus
from .evidence_service import (
    announced_schedules,
    area_coverage,
    coverage_result,
    effective_window,
    notice_json,
    notice_source_status,
    public_schedules,
    report_json,
    schedule_json,
    serialize,
    started_notices,
)
from .models import Location, Notice, PersonalEpisode, Report, Schedule, User
from .security import current_user, now

router = APIRouter(prefix="/api", tags=["user dashboard"])


def build_area_overview(db, area, coverage, instant, page):
    location_id = area.id
    dhaka = timezone(timedelta(hours=6))
    day_start = datetime.combine(
        instant.astimezone(dhaka).date(), datetime.min.time(), tzinfo=dhaka
    )
    horizon = day_start + timedelta(days=8)
    statement = (
        select(Schedule, Notice)
        .join(Notice, Notice.id == Schedule.notice_id)
        .where(
            *public_schedules(),
            started_notices(instant),
            coverage.candidates(),
            Schedule.ends_at > day_start,
            Schedule.starts_at < horizon,
        )
    )
    total = db.scalar(
        select(func.count()).select_from(statement.order_by(None).subquery())
    )
    rows = db.execute(
        statement.order_by(Schedule.starts_at, Schedule.id)
        .offset((page - 1) * 10)
        .limit(10)
    ).all()
    schedules = [
        {
            k: v
            for k, v in schedule_json(s, instant, n).items()
            if k not in {"created_by", "updated_by"}
        }
        | coverage_result(coverage, s)
        | {"notice": notice_json(n, instant, include_body=False)}
        for s, n in rows
    ]
    upcoming, starts, _ = announced_schedules()
    next_row = db.execute(
        upcoming.where(
            started_notices(instant),
            coverage.candidates(),
            Notice.verification_status == "verified",
            starts > instant,
            starts < horizon,
        )
        .order_by(starts, Schedule.id)
        .limit(1)
    ).first()
    next_notice = None
    if next_row:
        scheduled, notice = next_row
        starts_at, ends_at = effective_window(scheduled, notice)
        next_notice = {
            "title": notice.title,
            "source_url": notice.source_url,
            "starts_at": starts_at,
            "ends_at": ends_at,
            "coverage_label": coverage_result(coverage, scheduled)["coverage_label"],
        }
    community = build_community_summary(db, location_id, instant)
    current_reports, older_reports, older_total = area_report_timeline(
        db, area, instant
    )
    verified = area.verification_status == "verified"
    source_status = notice_source_status(db, instant, coverage)
    return {
        "area": loc_json(area),
        "available": verified,
        "source_name": None,
        "source_url": None,
        "notice_source_status": source_status,
        "published_at_source": None,
        "fetched_at": source_status["last_successful_check_at"],
        "valid_from": None,
        "valid_to": None,
        "status": "published" if verified else "draft",
        "verified": verified,
        "breadcrumb": coverage.breadcrumb,
        "retrieved_at": instant,
        "schedules": {
            "items": schedules,
            "total": total,
            "page": page,
            "page_size": 10,
            "from": day_start,
            "until": horizon,
        },
        "next_notice": next_notice,
        "community": community,
        "instance_mode": "demo" if get_settings().demo_instance else "pilot",
        "recent_reports": current_reports,
        "older_reports": older_reports,
        "older_reports_total": older_total,
        "restoration_estimate": None,
    }


def build_dashboard(db, user_id, location_id, page):
    area = find(db, Location, location_id)
    coverage = area_coverage(db, area)
    instant = now()
    common = build_area_overview(db, area, coverage, instant, page)
    latest = db.scalar(
        select(Report)
        .where(
            Report.user_id == user_id,
            Report.location_id == location_id,
            Report.moderation == "accepted",
            evidence_visibility(Report),
            Report.observed_at <= instant,
        )
        .order_by(Report.observed_at.desc(), Report.created_at.desc(), Report.id.desc())
        .limit(1)
    )
    episode = db.scalar(
        select(PersonalEpisode)
        .where(
            PersonalEpisode.user_id == user_id,
            PersonalEpisode.location_id == location_id,
        )
        .order_by(
            PersonalEpisode.is_open.desc(),
            PersonalEpisode.last_observed_at.desc(),
            PersonalEpisode.id.desc(),
        )
        .limit(1)
    )
    recent = db.scalars(
        select(Report)
        .where(Report.user_id == user_id, Report.location_id == location_id)
        .order_by(Report.created_at.desc(), Report.id.desc())
        .limit(5)
    ).all()
    history = db.scalars(
        select(PersonalEpisode)
        .where(
            PersonalEpisode.user_id == user_id,
            PersonalEpisode.location_id == location_id,
        )
        .order_by(PersonalEpisode.last_observed_at.desc(), PersonalEpisode.id.desc())
        .limit(5)
    ).all()

    def episode_json(item):
        end = item.ended_at or instant
        duration = (
            max(0, int((end - item.started_at).total_seconds()))
            if item.started_at
            else None
        )
        return serialize(item) | {"duration_seconds": duration}

    location_name = common["area"]["name_bn"]
    latest_report = (
        report_json(latest, instant, private=True, location_name=location_name)
        if latest
        else None
    )
    mixed_with_community = bool(
        episode and episode.is_open and common["community"]["counts"]["power_back"]
    )
    return common | {
        "today_plan": build_daily_plan(
            db,
            user_id,
            coverage,
            instant,
            common["notice_source_status"]["state"],
            common["available"],
        ),
        "personal": {
            "latest_report": latest_report,
            "status_label": latest_report["kind_label"]
            if latest_report
            else "আপনার গৃহীত রিপোর্ট নেই",
            "mixed_with_community": mixed_with_community,
            "episode": episode_json(episode) if episode else None,
            "recent": [
                report_json(r, instant, private=True, location_name=location_name)
                for r in recent
            ],
            "history": [episode_json(e) for e in history],
        },
    }


@router.get(
    "/dashboard", response_model=DashboardStatus, response_model_exclude_unset=True
)
def dashboard(
    location_id: uuid.UUID,
    page: int = Query(1, ge=1),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    # Authentication only reads. Release its lease before acquiring the snapshot,
    # so a small pool does not need two simultaneous connections per request.
    user_id = user.id
    db.rollback()
    # A consistent snapshot across the small fixed query set, after authentication.
    with (
        db.get_bind()
        .connect()
        .execution_options(isolation_level="REPEATABLE READ") as connection
    ):
        with Session(bind=connection) as snapshot:
            return build_dashboard(snapshot, user_id, location_id, page)


@router.get(
    "/area-overview", response_model=AreaStatus, response_model_exclude_unset=True
)
def area_overview(
    location_id: uuid.UUID,
    page: int = Query(1, ge=1),
    db: Session = Depends(get_db),
):
    # Public output is constructed separately: no user, session, note or history fields.
    with (
        db.get_bind()
        .connect()
        .execution_options(isolation_level="REPEATABLE READ") as connection
    ):
        with Session(bind=connection) as snapshot:
            area = find(snapshot, Location, location_id)
            return build_area_overview(
                snapshot, area, area_coverage(snapshot, area), now(), page
            )
