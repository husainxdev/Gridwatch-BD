"""Publish site notifications in the same transaction as the domain change."""

from datetime import UTC, datetime
from types import SimpleNamespace
from uuid import UUID

from sqlalchemy import and_, func, or_, select
from sqlalchemy.dialects.postgresql import insert

from .alert_email import enqueue_email
from .alert_push import enqueue_push
from .config import get_settings
from .evidence_service import announced_schedules, area_coverage, effective_window
from .models import (
    Activity,
    EvidenceAudit,
    Location,
    Notification,
    NotificationNoticeState,
    NotificationPreference,
    SavedArea,
    User,
)
from .security import now

KINDS = ("new_notice", "time_changed", "task_clash")


def lock_notification_changes(db):
    # The local pilot serializes publication and task writes. This prevents the
    # publisher and a simultaneous task save from both missing the other's uncommitted row.
    db.execute(select(func.pg_advisory_xact_lock(34141)))


def selected_location():
    fallback = (
        select(SavedArea.location_id)
        .where(SavedArea.user_id == User.id, SavedArea.is_default.is_(True))
        .correlate(User)
        .scalar_subquery()
    )
    return func.coalesce(User.selected_location_id, fallback)


def enabled(preference, kind):
    return preference is None or getattr(preference, kind)


def snapshot(schedule, notice):
    def utc(value):
        return value.astimezone(UTC).isoformat() if value is not None else None

    return {
        "scope": schedule.coverage_scope,
        "location": str(schedule.location_id),
        "covered": sorted(
            {str(schedule.location_id)} | {row["id"] for row in schedule.coverage}
        ),
        "times": [
            utc(value)
            for value in (
                schedule.starts_at,
                schedule.ends_at,
                *effective_window(schedule, notice),
            )
        ],
    }


def visible(schedule, notice, instant):
    start, end = effective_window(schedule, notice)
    return (
        notice.lifecycle == "published"
        and notice.verification_status == "verified"
        and schedule.lifecycle == "published"
        and schedule.status == "announced"
        and (get_settings().demo_instance or not (schedule.is_demo or notice.is_demo))
        and end > max(instant, start)
    )


def notice_state(db, notice):
    state = db.get(NotificationNoticeState, notice.id)
    if state is None:
        state = NotificationNoticeState(
            notice_id=notice.id, change_version=0, publications={}
        )
        db.add(state)
        db.flush()
    return state


def remember_published_schedule(db, schedule, notice, instant):
    """Capture pre-upgrade publications before a transition takes them offline."""
    if not visible(schedule, notice, instant):
        return
    state = notice_state(db, notice)
    key = str(schedule.id)
    if key not in state.publications:
        state.publications = state.publications | {
            key: {
                "signature": snapshot(schedule, notice),
                "version": state.change_version,
                "created_at": schedule.created_at.isoformat(),
            }
        }


def old_scope_matches(coverage, publication):
    signature = publication["signature"]
    saved = SimpleNamespace(
        location_id=UUID(signature["location"]),
        coverage=[{"id": value} for value in signature["covered"]],
        coverage_scope=signature["scope"],
        created_at=datetime.fromisoformat(publication["created_at"]),
    )
    return coverage.confirms(coverage.match(saved))


def recipient_rows(db, schedule):
    named = {schedule.location_id} | {UUID(row["id"]) for row in schedule.coverage}
    areas = select(Location.id).where(Location.id.in_(named))
    if schedule.coverage_scope == "entire_administrative_area":
        tree = areas.cte(recursive=True)
        tree = tree.union(
            select(Location.id).join(tree, Location.parent_id == tree.c.id)
        )
        areas = select(tree.c.id)
    return db.execute(
        select(User.id, Location, NotificationPreference)
        .select_from(User)
        .join(
            Location,
            or_(
                Location.id == selected_location(),
                select(SavedArea.location_id)
                .where(
                    SavedArea.user_id == User.id,
                    SavedArea.location_id == Location.id,
                )
                .exists(),
            ),
        )
        .outerjoin(
            NotificationPreference,
            and_(
                NotificationPreference.user_id == User.id,
                NotificationPreference.location_id == Location.id,
            ),
        )
        .where(
            User.is_active.is_(True),
            Location.verification_status == "verified",
            Location.id.in_(areas),
        )
        .order_by(User.id, (Location.id == selected_location()).desc(), Location.id)
    ).all()


def write_notification(db, values):
    statement = insert(Notification).values(**values)
    if values["task_clash"]:
        statement = statement.on_conflict_do_update(
            constraint="uq_notification_event_user",
            set_={
                "task_clash": True,
                "read_at": None,
                "location_id": values["location_id"],
                "created_at": values["created_at"],
            },
            where=Notification.task_clash.is_(False),
        )
    else:
        statement = statement.on_conflict_do_nothing(
            constraint="uq_notification_event_user"
        )
    notification_id = db.execute(
        statement.returning(Notification.id)
    ).scalar_one_or_none()
    if notification_id is not None:
        enqueue_email(db, notification_id, values)
        enqueue_push(db, notification_id, values)


def notification_values(notice, location_id, user_id, version, instant, **flags):
    return (
        {
            "notice_id": notice.id,
            "location_id": location_id,
            "user_id": user_id,
            "notice_title": notice.title,
            "change_version": version,
            "created_at": instant,
            "is_demo": notice.is_demo or get_settings().demo_instance,
        }
        | dict.fromkeys(KINDS, False)
        | flags
    )


def record_window_change(db, schedule, notice, actor_id, before, after, kind):
    db.add(
        EvidenceAudit(
            actor_id=actor_id,
            entity_id=schedule.id,
            entity_type="schedules",
            action="public_window_change",
            snapshot={
                "notice_id": str(notice.id),
                "version": schedule.version,
                "change_type": kind,
                "previous_starts_at": before[0],
                "previous_ends_at": before[1],
                "new_starts_at": after[0],
                "new_ends_at": after[1],
            },
        )
    )


def record_schedule_cancellation(db, schedule, notice, actor_id, instant):
    if visible(schedule, notice, instant):
        record_window_change(
            db,
            schedule,
            notice,
            actor_id,
            snapshot(schedule, notice)["times"],
            (None, None),
            "cancelled",
        )


def notify_publication(db, schedule, notice, instant):
    if not visible(schedule, notice, instant):
        return
    state = notice_state(db, notice)
    key = str(schedule.id)
    signature = snapshot(schedule, notice)
    previous = state.publications.get(key)
    before = previous["signature"]["times"][:2] if previous else [None, None]
    after = signature["times"][:2]
    if before != after:
        kind = "created" if previous is None else "rescheduled"
        if (
            previous
            and before[0] == after[0]
            and datetime.fromisoformat(after[1]) > datetime.fromisoformat(before[1])
        ):
            kind = "extended"
        record_window_change(
            db,
            schedule,
            notice,
            schedule.updated_by or notice.updated_by,
            before,
            after,
            kind,
        )
    prior = list(state.publications.values())
    equivalent = next((item for item in prior if item["signature"] == signature), None)
    if equivalent is not None:
        state.publications = state.publications | {key: equivalent}
        return

    state.change_version += 1
    state.publications = state.publications | {
        key: {
            "signature": signature,
            "version": state.change_version,
            "created_at": schedule.created_at.isoformat(),
        }
    }
    recipients = recipient_rows(db, schedule)
    if not recipients:
        return
    start, end = effective_window(schedule, notice)
    clashing = set(
        db.execute(
            select(Activity.user_id, Activity.location_id).where(
                Activity.user_id.in_([row[0] for row in recipients]),
                Activity.location_id.in_({row[1].id for row in recipients}),
                Activity.starts_at < end,
                Activity.ends_at > max(start, instant),
            )
        ).all()
    )
    coverage_cache = {}
    for user_id, location, preference in recipients:
        if location.id not in coverage_cache:
            coverage_cache[location.id] = area_coverage(db, location)
        coverage = coverage_cache[location.id]
        if not coverage.confirms(coverage.match(schedule)):
            continue
        old_in_area = [item for item in prior if old_scope_matches(coverage, item)]
        same_times = any(
            item["signature"]["times"] == signature["times"] for item in old_in_area
        )
        kind = "time_changed" if old_in_area else "new_notice"
        flags = {
            kind: not same_times and enabled(preference, kind),
            "task_clash": (
                not same_times
                and (user_id, location.id) in clashing
                and enabled(preference, "task_clash")
            ),
        }
        if any(flags.values()):
            write_notification(
                db,
                notification_values(
                    notice, location.id, user_id, state.change_version, instant, **flags
                ),
            )


def notify_task(db, task):
    instant = now()
    selected = db.scalar(select(selected_location()).where(User.id == task.user_id))
    if selected != task.location_id or task.ends_at <= instant:
        return
    preference = db.get(NotificationPreference, (task.user_id, task.location_id))
    if not enabled(preference, "task_clash"):
        return
    location = db.get(Location, task.location_id)
    coverage = area_coverage(db, location)
    statement, start, end = announced_schedules()
    matched = db.execute(
        statement.where(
            coverage.confirmed_candidates(),
            start < task.ends_at,
            end > max(task.starts_at, instant),
        )
    ).all()
    newest = {}
    for schedule, notice in matched:
        remember_published_schedule(db, schedule, notice, instant)
        publication = notice_state(db, notice).publications[str(schedule.id)]
        previous = newest.get(notice.id)
        if previous is None or publication["version"] > previous[1]:
            newest[notice.id] = notice, publication["version"]
    for notice, version in newest.values():
        write_notification(
            db,
            notification_values(
                notice, location.id, task.user_id, version, instant, task_clash=True
            ),
        )
