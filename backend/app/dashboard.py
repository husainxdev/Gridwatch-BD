"""Public area evidence and private dashboard snapshots; plans never imply power state."""

import uuid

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
    dhaka_next_7_days_window,
    effective_window,
    is_notice_stale,
    notice_json,
    notice_source_status,
    public_schedules,
    report_json,
    schedule_json,
    serialize,
    started_notices,
)
from .models import (
    Location,
    Notice,
    OutageEvent,
    PersonalEpisode,
    Report,
    Schedule,
    User,
)
from .security import current_user, now

router = APIRouter(prefix="/api", tags=["user dashboard"])


def derive_area_status_fields(
    instant,
    active_pair,
    reference_pair,
    latest_event,
    community,
    source_status,
):
    """Derive the truthful 4-state status contract and keep scheduled vs actual times disjoint."""
    config = get_settings()
    scheduled_start_at = None
    scheduled_end_at = None
    if reference_pair is not None:
        scheduled_start_at, scheduled_end_at = effective_window(*reference_pair)

    # Actual times come strictly from verified OutageEvent records, never from schedule expiry.
    actual_started_at = latest_event.started_at if latest_event is not None else None
    actual_restored_at = latest_event.restored_at if latest_event is not None else None

    stale_source = source_status["state"] in {"stale", "fetch_failed", "unchecked"}
    stale_after = config.notice_source_stale_hours

    if active_pair is not None:
        _, active_notice = active_pair
        last_verified = (
            active_notice.verified_at or source_status["last_successful_check_at"]
        )
        return {
            "area_status": "VERIFIED_SCHEDULED_OUTAGE",
            "source_type": "official_notice",
            "source_name": active_notice.publisher,
            "source_url": active_notice.source_url,
            "published_at_source": active_notice.published_at,
            "last_verified_at": last_verified,
            "is_stale": is_notice_stale(active_notice, instant)
            and source_status["state"] in {"stale", "fetch_failed"},
            "scheduled_start_at": scheduled_start_at,
            "scheduled_end_at": scheduled_end_at,
            "actual_started_at": actual_started_at,
            "actual_restored_at": actual_restored_at,
        }

    if latest_event is not None and latest_event.restored_at is None:
        event_age_hours = (instant - latest_event.verified_at).total_seconds() / 3600.0
        return {
            "area_status": "CONFIRMED_OUTAGE",
            "source_type": "verified_event",
            "source_name": "যাচাইকৃত বিভ্রাট রেকর্ড",
            "source_url": None,
            "published_at_source": None,
            "last_verified_at": latest_event.verified_at,
            "is_stale": event_age_hours > stale_after,
            "scheduled_start_at": scheduled_start_at,
            "scheduled_end_at": scheduled_end_at,
            "actual_started_at": actual_started_at,
            "actual_restored_at": actual_restored_at,
        }

    corroborated_outage = (
        not community["low_confidence"]
        and community["without_power"] >= config.community_min_reporters
        and community["without_power"] > community["with_power"]
    )
    if corroborated_outage:
        return {
            "area_status": "CONFIRMED_OUTAGE",
            "source_type": "community_reports",
            "source_name": "ব্যবহারকারীর ব্যক্তিগত পর্যবেক্ষণ",
            "source_url": None,
            "published_at_source": None,
            "last_verified_at": source_status["last_successful_check_at"],
            "is_stale": False,
            "scheduled_start_at": scheduled_start_at,
            "scheduled_end_at": scheduled_end_at,
            "actual_started_at": actual_started_at,
            "actual_restored_at": actual_restored_at,
        }

    if community["unique_reporters"] > 0:
        return {
            "area_status": "UNVERIFIED_USER_REPORTS",
            "source_type": "community_reports",
            "source_name": "ব্যবহারকারীর ব্যক্তিগত পর্যবেক্ষণ",
            "source_url": None,
            "published_at_source": None,
            "last_verified_at": source_status["last_successful_check_at"],
            "is_stale": False,
            "scheduled_start_at": scheduled_start_at,
            "scheduled_end_at": scheduled_end_at,
            "actual_started_at": actual_started_at,
            "actual_restored_at": actual_restored_at,
        }

    return {
        "area_status": "UNKNOWN",
        "source_type": "none",
        "source_name": None,
        "source_url": None,
        "published_at_source": None,
        "last_verified_at": source_status["last_successful_check_at"],
        "is_stale": stale_source,
        "scheduled_start_at": scheduled_start_at,
        "scheduled_end_at": scheduled_end_at,
        "actual_started_at": actual_started_at,
        "actual_restored_at": actual_restored_at,
    }


def _classify_window_pairs(pairs, coverage, instant, horizon):
    active_pair = None
    next_pair = None
    recent_ended_pair = None
    for scheduled, notice in pairs:
        if scheduled.status != "announced" or notice.verification_status != "verified":
            continue
        starts_at, ends_at = effective_window(scheduled, notice)
        if starts_at >= ends_at:
            continue
        confirmed = coverage.confirms(coverage.match(scheduled))
        if confirmed and starts_at <= instant < ends_at and active_pair is None:
            active_pair = (scheduled, notice)
        if starts_at > instant and starts_at < horizon:
            if next_pair is None or (starts_at, str(scheduled.id)) < (
                effective_window(*next_pair)[0],
                str(next_pair[0].id),
            ):
                next_pair = (scheduled, notice)
        if confirmed and ends_at <= instant:
            if (
                recent_ended_pair is None
                or ends_at > effective_window(*recent_ended_pair)[1]
            ):
                recent_ended_pair = (scheduled, notice)
    return active_pair, next_pair, recent_ended_pair


def build_area_overview(db, area, coverage, instant, page):
    location_id = area.id
    day_start, horizon = dhaka_next_7_days_window(instant)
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
    paged_rows = db.execute(
        statement.add_columns(func.count().over().label("_total"))
        .order_by(Schedule.starts_at, Schedule.id)
        .offset((page - 1) * 10)
        .limit(10)
    ).all()
    if paged_rows:
        total = paged_rows[0]._total
    elif page == 1:
        total = 0
    else:
        total = (
            db.scalar(
                select(func.count()).select_from(statement.order_by(None).subquery())
            )
            or 0
        )
    rows = [(s, n) for s, n, _ in paged_rows]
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
    if page == 1 and len(rows) == total:
        active_pair, next_row, recent_ended_pair = _classify_window_pairs(
            rows, coverage, instant, horizon
        )
    elif total == 0:
        active_pair = next_row = recent_ended_pair = None
    else:
        upcoming, starts, ends = announced_schedules()
        window_rows = db.execute(
            upcoming.where(
                started_notices(instant),
                coverage.candidates(),
                Notice.verification_status == "verified",
                ends > day_start,
                starts < horizon,
            ).order_by(starts, Schedule.id)
        ).all()
        active_pair, next_row, recent_ended_pair = _classify_window_pairs(
            window_rows, coverage, instant, horizon
        )
    next_notice = None
    if next_row:
        scheduled, notice = next_row
        starts_at, ends_at = effective_window(scheduled, notice)
        next_notice = {
            "title": notice.title,
            "source_type": "official_notice",
            "source_name": notice.publisher,
            "source_url": notice.source_url,
            "last_verified_at": notice.verified_at,
            "is_stale": is_notice_stale(notice, instant),
            "starts_at": starts_at,
            "ends_at": ends_at,
            "scheduled_start_at": starts_at,
            "scheduled_end_at": ends_at,
            "coverage_label": coverage_result(coverage, scheduled)["coverage_label"],
        }
    latest_event = db.scalar(
        select(OutageEvent)
        .where(
            OutageEvent.location_id == location_id,
            OutageEvent.started_at <= instant,
        )
        .order_by(
            OutageEvent.restored_at.is_(None).desc(),
            OutageEvent.started_at.desc(),
            OutageEvent.id.desc(),
        )
        .limit(1)
    )
    community = build_community_summary(db, location_id, instant)
    current_reports, older_reports, older_total = area_report_timeline(
        db, area, instant
    )
    verified = area.verification_status == "verified"
    source_status = notice_source_status(db, instant, coverage)
    reference_pair = active_pair or recent_ended_pair or next_row
    status_fields = derive_area_status_fields(
        instant,
        active_pair,
        reference_pair,
        latest_event,
        community,
        source_status,
    )
    return {
        "area": loc_json(area),
        "available": verified,
        "notice_source_status": source_status,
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
    } | status_fields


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
