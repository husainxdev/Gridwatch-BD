"""Publication, provenance and administrative coverage for electricity evidence."""

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import and_, func, or_, select, text, true

from .config import get_settings
from .data_mode import evidence_visibility
from .models import Location, Notice, NoticeSourceCheck, Schedule
from .security import now

DHAKA = ZoneInfo("Asia/Dhaka")


def dhaka_now(instant: datetime | None = None) -> datetime:
    """Convert an aware instant into Asia/Dhaka; reject naive datetimes."""
    value = now() if instant is None else instant
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("Timezone-aware datetime required; naive UTC is prohibited")
    return value.astimezone(DHAKA)


def dhaka_today_date(instant: datetime | None = None) -> date:
    """Resolve today's calendar date strictly in Asia/Dhaka (UTC+6)."""
    return dhaka_now(instant).date()


def dhaka_today_window(instant: datetime | None = None) -> tuple[datetime, datetime]:
    """Return [00:00, next 00:00) for today in Asia/Dhaka."""
    start = dhaka_now(instant).replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=1)


def dhaka_next_7_days_window(
    instant: datetime | None = None,
) -> tuple[datetime, datetime]:
    """Return [today 00:00, today 00:00 + 7 days) strictly in Asia/Dhaka."""
    start, _ = dhaka_today_window(instant)
    return start, start + timedelta(days=7)


def escape_like(value: str) -> str:
    """Escape SQL LIKE wildcard characters for literal substring matching."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def build_location_coverage(db, location_ids: list[UUID]) -> list[dict]:
    """Build schedule coverage entries with verified lineage ancestor_ids."""
    ids = list(dict.fromkeys(location_ids))
    if not ids:
        return []
    ancestor_rows = db.execute(
        text("""
        WITH RECURSIVE chain AS (
          SELECT id AS root,id,parent_id,ARRAY[id] AS path FROM locations WHERE id=ANY(:keys)
          UNION ALL
          SELECT c.root,p.id,p.parent_id,c.path || p.id FROM chain c
          JOIN locations p ON p.id=c.parent_id WHERE NOT p.id=ANY(c.path)
        ) SELECT root,id FROM chain WHERE root!=id
    """),
        {"keys": ids},
    ).all()
    ancestors: dict[UUID, list[str]] = {key: [] for key in ids}
    for root, ancestor in ancestor_rows:
        ancestors[root].append(str(ancestor))
    nodes = {
        loc.id: loc
        for loc in db.scalars(select(Location).where(Location.id.in_(ids))).all()
    }
    coverage = []
    for key in ids:
        loc = nodes.get(key)
        if not loc:
            raise HTTPException(404, "Record not found")
        if loc.verification_status != "verified":
            raise HTTPException(422, "Verified locations required")
        coverage.append(
            {
                "id": str(loc.id),
                "name_bn": loc.name_bn,
                "kind": loc.kind,
                "ancestor_ids": ancestors[key],
            }
        )
    return coverage


def serialize(item):
    return {
        column.name: getattr(item, column.name) for column in item.__table__.columns
    }


def public_notice():
    # Expired records remain readable as historical evidence.
    return (
        Notice.lifecycle == "published",
        Notice.verification_status == "verified",
        evidence_visibility(Notice),
    )


def notice_status(notice, instant):
    if notice.lifecycle in {"withdrawn", "archived"}:
        return "expired"
    if notice.lifecycle != "published" or notice.verification_status != "verified":
        return "draft"
    if notice.valid_to is not None and instant >= notice.valid_to:
        return "expired"
    if notice.valid_from is not None and instant < notice.valid_from:
        return "draft"
    return "published"


def started_notices(instant):
    return or_(Notice.valid_from.is_(None), Notice.valid_from <= instant)


def require_notice_source(notice):
    if not notice.source_url:
        raise HTTPException(422, "যাচাইয়ের আগে মূল উৎসের লিংক দিন।")


def require_verified_notice(notice, instant, *, must_be_published=False):
    require_notice_source(notice)
    if notice.verification_status != "verified" or (
        must_be_published and notice.lifecycle != "published"
    ):
        raise HTTPException(422, "প্রকাশের আগে অ্যাডমিনকে উৎস যাচাই করতে হবে।")
    if notice.valid_to is not None and instant >= notice.valid_to:
        raise HTTPException(422, "নোটিশটির মেয়াদ শেষ হয়েছে।")


def apply_notice_action(notice, action, actor_id, instant):
    if action == "verify":
        require_notice_source(notice)
        notice.verification_status = "verified"
        notice.verified_by = actor_id
        notice.verified_at = instant
    elif action == "publish":
        require_verified_notice(notice, instant)
        notice.lifecycle = "published"
    else:
        notice.lifecycle = "withdrawn" if action == "withdraw" else "archived"


def is_notice_stale(notice, instant: datetime | None = None) -> bool:
    instant = instant or now()
    if notice_status(notice, instant) != "published":
        return True
    reference = notice.verified_at or notice.fetched_at or notice.published_at
    if reference is None:
        return True
    if notice.valid_to is not None and instant < notice.valid_to:
        return False
    stale_after = timedelta(hours=get_settings().notice_source_stale_hours)
    return (instant - reference) > stale_after


def notice_json(notice, instant=None, *, private=False, include_body=True):
    instant = instant or now()
    fields = serialize(notice)
    if not private:
        for key in ("created_by", "updated_by", "verified_by"):
            del fields[key]
    if not include_body:
        del fields["body"]
    return fields | {
        "source_type": "official_notice",
        "source_name": notice.publisher,
        "published_at_source": notice.published_at,
        "fetched_at": notice.fetched_at,
        "last_verified_at": notice.verified_at,
        "is_stale": is_notice_stale(notice, instant),
        "status": notice_status(notice, instant),
        "verified": notice.verification_status == "verified",
    }


def source_check_state(checks, has_notice, instant, stale_after):
    last_attempt = max((attempt for attempt, _ in checks), default=None)
    last_success = max((success for _, success in checks if success), default=None)
    if any(success is None or success < attempt for attempt, success in checks):
        state = "fetch_failed"
    elif any(instant - success > stale_after for _, success in checks):
        state = "stale"
    elif has_notice:
        state = "verified_notice"
    elif last_success is not None:
        state = "no_notices"
    else:
        state = "unchecked"
    return {
        "state": state,
        "checked_at": last_attempt,
        "last_successful_check_at": last_success,
    }


def notice_source_status(db, instant, coverage=None):
    checks = (
        select(
            func.max(NoticeSourceCheck.checked_at).label("attempt"),
            func.max(NoticeSourceCheck.checked_at)
            .filter(NoticeSourceCheck.succeeded)
            .label("success"),
        )
        .where(
            NoticeSourceCheck.location_id
            == (coverage.location_id if coverage else None),
            NoticeSourceCheck.checked_at <= instant,
            evidence_visibility(NoticeSourceCheck),
        )
        .group_by(NoticeSourceCheck.source_url)
        .subquery()
    )
    active = select(Notice.id).where(
        *public_notice(),
        started_notices(instant),
        or_(Notice.valid_to.is_(None), Notice.valid_to > instant),
    )
    if coverage is not None:
        active = active.where(
            Notice.id.in_(
                select(Schedule.notice_id).where(
                    Schedule.lifecycle == "published",
                    evidence_visibility(Schedule),
                    coverage.confirmed_candidates(),
                )
            )
        )
    availability = select(active.exists().label("has_notice")).subquery()
    rows = db.execute(
        select(
            availability.c.has_notice, checks.c.attempt, checks.c.success
        ).select_from(availability.outerjoin(checks, true()))
    ).all()
    return source_check_state(
        [(row.attempt, row.success) for row in rows if row.attempt is not None],
        rows[0].has_notice,
        instant,
        timedelta(hours=get_settings().notice_source_stale_hours),
    )


def public_schedules():
    return (
        *public_notice(),
        Schedule.lifecycle == "published",
        evidence_visibility(Schedule),
    )


LOAD_SHEDDING = ("load shedding", "loadshedding", "লোডশেডিং", "লোড শেডিং")


def load_shedding_schedule():
    category = func.replace(
        func.replace(func.lower(func.trim(Schedule.category)), "_", " "), "-", " "
    )
    return category.in_(LOAD_SHEDDING)


def category_label(value):
    category = value.strip().lower().replace("_", " ").replace("-", " ")
    if category in LOAD_SHEDDING:
        return "লোডশেডিং"
    return {
        "maintenance": "রক্ষণাবেক্ষণ",
        "রক্ষণাবেক্ষণ": "রক্ষণাবেক্ষণ",
        "emergency": "জরুরি",
        "জরুরি": "জরুরি",
    }.get(category, "ঘোষণা")


def effective_window(schedule, notice):
    starts = (
        max(schedule.starts_at, notice.valid_from)
        if notice and notice.valid_from
        else schedule.starts_at
    )
    ends = (
        min(schedule.ends_at, notice.valid_to)
        if notice and notice.valid_to
        else schedule.ends_at
    )
    return starts, ends


def intersect_windows(start, end, other_start, other_end):
    first, last = max(start, other_start), min(end, other_end)
    return (first, last) if first < last else None


def announced_schedules():
    starts = func.greatest(Schedule.starts_at, Notice.valid_from)
    ends = func.least(Schedule.ends_at, Notice.valid_to)
    statement = (
        select(Schedule, Notice)
        .join(Notice)
        .where(*public_schedules(), Schedule.status == "announced", starts < ends)
    )
    return statement, starts, ends


def schedule_state(schedule, instant, notice=None):
    starts, ends = effective_window(schedule, notice)
    state = (
        "announced_window_ended"
        if instant >= ends or starts >= ends
        else "upcoming"
        if instant < starts
        else "within_announced_window"
    )
    label = {
        "upcoming": "আসন্ন ঘোষিত বিভ্রাট",
        "within_announced_window": "ঘোষিত সময়ের মধ্যে",
        "announced_window_ended": "ঘোষিত সময় শেষ",
    }[state]
    label = {"cancelled": "বাতিল", "superseded": "সংশোধিত"}.get(schedule.status, label)
    overview = {
        "cancelled": "বাতিল · পরিকল্পনায় গণ্য নয়",
        "superseded": "পরিবর্তিত ঘোষণা",
    }.get(
        schedule.status, label if state == "announced_window_ended" else "ঘোষিত সময়সূচি"
    )
    return {
        "window_state": state,
        "status_label": label,
        "overview_label": overview,
        "status_badge": label
        if schedule.status in {"cancelled", "superseded"}
        else None,
    }


def schedule_json(schedule, instant=None, notice=None):
    instant = instant or now()
    entire = schedule.coverage_scope == "entire_administrative_area"
    scheduled_start_at, scheduled_end_at = effective_window(schedule, notice)
    return (
        serialize(schedule)
        | schedule_state(schedule, instant, notice)
        | {
            "scheduled_start_at": scheduled_start_at,
            "scheduled_end_at": scheduled_end_at,
            "actual_started_at": None,
            "actual_restored_at": None,
            "source_type": "official_notice",
            "source_name": notice.publisher if notice else None,
            "source_url": notice.source_url if notice else None,
            "last_verified_at": notice.verified_at if notice else None,
            "is_stale": is_notice_stale(notice, instant) if notice else None,
            "category_label": category_label(schedule.category),
            "coverage_scope_label": "মূল ঘোষণায় সমগ্র নির্বাচিত প্রশাসনিক এলাকার আওতা"
            if entire
            else "শুধু নামযুক্ত এলাকা; পুরো এলাকা ধরে নেওয়া হয়নি",
        }
    )


@dataclass(frozen=True)
class AreaCoverage:
    location_id: UUID
    ancestor_ids: frozenset[str]
    changed_at: datetime
    breadcrumb: list[dict]

    def candidates(self):
        own = str(self.location_id)
        return or_(
            Schedule.location_id == self.location_id,
            Schedule.coverage.contains([{"id": own}]),
            Schedule.coverage.contains([{"ancestor_ids": [own]}]),
            *(
                Schedule.coverage.contains([{"id": parent}])
                for parent in self.ancestor_ids
            ),
        )

    def confirmed_candidates(self):
        own = str(self.location_id)
        return or_(
            Schedule.location_id == self.location_id,
            Schedule.coverage.contains([{"id": own}]),
            *(
                and_(
                    Schedule.coverage_scope == "entire_administrative_area",
                    Schedule.created_at >= self.changed_at,
                    Schedule.coverage.contains([{"id": parent}]),
                )
                for parent in self.ancestor_ids
            ),
        )

    @staticmethod
    def confirms(match):
        return match in {"named", "entire"}

    def match(self, schedule):
        own = str(self.location_id)
        selected = {item.get("id") for item in schedule.coverage}
        if schedule.location_id == self.location_id or own in selected:
            return "named"
        if (
            schedule.coverage_scope == "entire_administrative_area"
            and self.changed_at <= schedule.created_at
            and selected.intersection(self.ancestor_ids)
        ):
            return "entire"
        if any(own in item.get("ancestor_ids", []) for item in schedule.coverage):
            return "partial"
        return "uncertain"


def area_coverage(db, area):
    rows = db.execute(
        text("""
            WITH RECURSIVE lineage AS (
              SELECT id, parent_id, name_bn, updated_at, 0 AS depth, ARRAY[id] AS path
              FROM locations WHERE id = :key
              UNION ALL
              SELECT p.id, p.parent_id, p.name_bn, p.updated_at, a.depth + 1, a.path || p.id
              FROM locations p JOIN lineage a ON p.id = a.parent_id
              WHERE NOT p.id = ANY(a.path)
            )
            SELECT id, name_bn, updated_at FROM lineage ORDER BY depth DESC
        """),
        {"key": area.id},
    ).all()
    return AreaCoverage(
        area.id,
        frozenset(str(row.id) for row in rows if row.id != area.id),
        max((row.updated_at for row in rows), default=area.updated_at),
        [{"id": row.id, "name_bn": row.name_bn} for row in rows],
    )


def coverage_result(coverage, schedule):
    match = coverage.match(schedule)
    return {
        "partial_coverage": not coverage.confirms(match),
        "coverage_label": {
            "named": "নোটিশে এই এলাকার নাম রয়েছে।",
            "entire": "মূল নোটিশে এই এলাকাসহ সমগ্র প্রশাসনিক এলাকার আওতা রয়েছে।",
            "partial": "এই প্রশাসনিক এলাকার আংশিক আওতা; নিজের পাড়া মিলিয়ে নিন।",
            "uncertain": "এই এলাকার আওতা নিশ্চিত করা যায়নি; মূল নোটিশ মিলিয়ে নিন।",
        }[match],
    }


def report_json(
    report, instant=None, *, private=False, compact=False, location_name=None
):
    instant = instant or now()
    valid_to = report.observed_at + timedelta(
        minutes=get_settings().community_window_minutes
    )
    status = "draft"
    if report.moderation == "accepted":
        status = "expired" if instant > valid_to else "published"
    fields = serialize(report)
    del fields["device_hash"]
    if not private:
        for key in ("user_id", "idempotency_key", "note", "candidate_event_id"):
            del fields[key]
    if compact:
        for key in ("episode_id", "moderation"):
            del fields[key]
    return fields | {
        "scope": "individual_connection",
        "location_name": location_name or report.location.name_bn,
        "age_minutes": max(
            0, int((instant - report.observed_at).total_seconds() // 60)
        ),
        "source_type": "community_reports",
        "source_name": "ব্যবহারকারীর ব্যক্তিগত পর্যবেক্ষণ",
        "source_url": None,
        "published_at_source": None,
        "fetched_at": instant,
        "last_verified_at": None,
        "is_stale": status == "expired",
        "valid_from": report.observed_at,
        "valid_to": valid_to,
        "status": status,
        "verified": False,
        "kind_label": {
            "power_off": "বিদ্যুৎ নেই",
            "power_back": "বিদ্যুৎ আছে",
            "still_off": "আমার এখনো আসেনি",
            "fluctuating": "বারবার যাচ্ছে-আসছে",
        }[report.kind],
        "moderation_label": {
            "accepted": "গৃহীত ব্যক্তিগত পর্যবেক্ষণ",
            "pending": "পর্যালোচনাধীন",
            "rejected": "সারাংশ থেকে বাদ",
        }[report.moderation],
    }
