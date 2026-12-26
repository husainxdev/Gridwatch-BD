"""Fetch one operator-configured JSON feed once; run from a scheduler."""

import logging
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from fastapi import HTTPException
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    ValidationError,
    field_validator,
)
from sqlalchemy import func, select

from .api import NoticeInput, aware
from .config import get_settings
from .db import SessionLocal
from .managed_notices import ManagedNoticeBody, schedules_for_edit, set_managed_notice
from .models import Location, Notice, NoticeFeedCache, NoticeSourceCheck
from .notification_service import lock_notification_changes
from .security import now

log = logging.getLogger(__name__)
MAX_BYTES = 512 * 1024


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class FeedItem(NoticeInput):
    model_config = ConfigDict(extra="forbid")
    external_id: str = Field(min_length=1, max_length=120)
    published_at: datetime | None = None
    starts_at: datetime
    ends_at: datetime

    @field_validator("published_at", "starts_at", "ends_at")
    @classmethod
    def check_time(cls, value):
        return aware(value) if value is not None else None


class FeedPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[FeedItem] = Field(max_length=100)


def download(source_url):
    req = Request(
        source_url,
        headers={"Accept": "application/json", "User-Agent": "GridWatch-BD/0.3"},
    )
    with build_opener(NoRedirects).open(req, timeout=12) as response:
        if response.headers.get_content_type() != "application/json":
            raise ValueError("Expected JSON feed")
        data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError("Feed response too large")
        return data


def apply_feed(db, area, source_url, payload, fetched_at):
    cache = db.get(NoticeFeedCache, (source_url, area.id))
    imports = dict(cache.imports) if cache else {}
    for entry in payload.items:
        body = ManagedNoticeBody(
            **entry.model_dump(exclude={"external_id"}),
            location_id=area.id,
            fetched_at=fetched_at,
        )
        content = entry.model_dump(mode="json")
        previous = imports.get(entry.external_id)
        existing = db.get(Notice, previous["notice_id"]) if previous else None
        schedule = None
        if existing:
            if (
                existing.lifecycle != "draft"
                or existing.verification_status != "unverified"
                or existing.version != previous["notice_version"]
            ):
                continue
            try:
                schedule = schedules_for_edit(db, existing.id)
            except HTTPException as error:
                if error.status_code != 409:
                    raise
                continue
            if schedule is None or schedule.version != previous["schedule_version"]:
                continue
        if existing and previous["content"] == content:
            existing.fetched_at = fetched_at
            continue
        notice, saved, _ = set_managed_notice(db, body, None, existing, schedule)
        imports[entry.external_id] = {
            "notice_id": str(notice.id),
            "notice_version": notice.version,
            "schedule_version": saved.version,
            "content": content,
        }
    if cache is None:
        cache = NoticeFeedCache(source_url=source_url, location_id=area.id)
        db.add(cache)
    cache.fetched_at = fetched_at
    cache.payload = payload.model_dump(mode="json")
    cache.imports = imports


def run_once(db, source_url, area_slug, fetch=download):
    source_url = str(NoticeInput.https_source(HttpUrl(source_url)))
    # One job at a time, without holding the admin workflow lock during I/O.
    if not db.scalar(select(func.pg_try_advisory_xact_lock(34142))):
        return None
    area = db.scalar(
        select(Location).where(
            Location.slug == area_slug, Location.verification_status == "verified"
        )
    )
    if area is None:
        raise ValueError("Configure a verified feed area")
    area_id = area.id
    try:
        raw = fetch(source_url)
        if len(raw) > MAX_BYTES:
            raise ValueError("Feed response too large")
        payload = FeedPayload.model_validate_json(raw)
        if len({entry.external_id for entry in payload.items}) != len(payload.items):
            raise ValueError("Duplicate identifiers in feed")
        fetched_at = now()
        lock_notification_changes(db)
        apply_feed(db, area, source_url, payload, fetched_at)
    except (HTTPError, OSError, ValueError, ValidationError, HTTPException) as error:
        fetched_at = now()
        db.rollback()
        success = False
        # Raw feeds and request URLs may contain private operational details.
        detail = ""
        if isinstance(error, HTTPError):
            detail = f" (HTTP {error.code})"
        elif isinstance(error, ValidationError):
            fields = [
                ".".join(str(part) for part in item.get("loc", ()))
                for item in error.errors()[:5]
            ]
            if fields:
                detail = f" (fields: {', '.join(fields)})"
        elif isinstance(error, ValueError):
            detail = f" ({str(error)[:120]})"
        log.warning("Notice feed check failed: %s%s", type(error).__name__, detail)
    else:
        success = True
    db.add(
        NoticeSourceCheck(
            location_id=area_id,
            source_url=source_url,
            checked_at=fetched_at,
            succeeded=success,
            is_demo=get_settings().demo_instance,
        )
    )
    db.commit()
    return success


def main():
    logging.basicConfig(level=logging.INFO)
    config = get_settings()
    if not config.notice_feed_url or not config.notice_feed_area_slug:
        log.warning(
            "Notice feed disabled: set NOTICE_FEED_URL and NOTICE_FEED_AREA_SLUG"
        )
        return 2
    with SessionLocal() as db:
        try:
            return (
                1
                if run_once(db, config.notice_feed_url, config.notice_feed_area_slug)
                is False
                else 0
            )
        except (ValueError, ValidationError):
            log.error(
                "Notice feed configuration requires an HTTPS URL and a verified area"
            )
            return 2


if __name__ == "__main__":
    raise SystemExit(main())
