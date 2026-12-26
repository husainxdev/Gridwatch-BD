"""Sync discovered Sylhet utility notices into PostgreSQL as draft records for review.

Reads JSON produced by `scripts/discover-sylhet-notices.py` (or runs it live via `--live`)
and imports candidates through GridWatch BD's trusted `apply_feed` pipeline so:
- Every imported notice starts as `draft` + `unverified` (never auto-published without review).
- Deduplication uses a stable SHA-256 `external_id` derived from `source_url`.
- `NoticeSourceCheck` records are updated so public `source_status` reflects real check times.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from sqlalchemy import select  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import Location, NoticeSourceCheck  # noqa: E402
from app.notice_feed import FeedItem, FeedPayload, apply_feed  # noqa: E402
from app.notification_service import lock_notification_changes  # noqa: E402
from app.security import now  # noqa: E402

log = logging.getLogger(__name__)
DHAKA_TZ = timezone(timedelta(hours=6))


def external_id_for(source_url: str) -> str:
    return "sylhet-" + hashlib.sha256(source_url.encode("utf-8")).hexdigest()[:24]


def _default_window(instant: datetime) -> tuple[datetime, datetime]:
    local = instant.astimezone(DHAKA_TZ)
    start = local.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
    end = start + timedelta(hours=4)
    return start, end


def candidate_to_feed_item(
    candidate: dict,
    *,
    publisher: str,
    instant: datetime,
) -> FeedItem | None:
    source_url = (candidate.get("source_url") or "").strip()
    if not source_url.startswith("https://"):
        return None
    listing = " ".join((candidate.get("listing_text") or "").split())
    excerpt = " ".join((candidate.get("excerpt") or "").split())
    title = (listing or "বিদ্যুৎ সরবরাহ বন্ধের বিজ্ঞপ্তি")[:180]
    body_parts = [p for p in (listing, excerpt) if p]
    attachment = candidate.get("attachment")
    if attachment:
        body_parts.append(f"সংযুক্ত PDF: {attachment}")
    body = "\n\n".join(body_parts) or title
    starts_at, ends_at = _default_window(instant)
    return FeedItem(
        external_id=external_id_for(source_url),
        title=title,
        body=body[:4000],
        publisher=publisher[:120],
        source_url=source_url,
        published_at=None,
        starts_at=starts_at,
        ends_at=ends_at,
    )


def resolve_verified_area(db, preferred_slug: str | None) -> Location | None:
    if preferred_slug:
        found = db.scalar(
            select(Location).where(
                Location.slug == preferred_slug,
                Location.verification_status == "verified",
            )
        )
        if found is not None:
            return found
    for slug in ("sylhet-city-corporation", "sylhet-district", "sylhet-division"):
        found = db.scalar(
            select(Location).where(
                Location.slug == slug,
                Location.verification_status == "verified",
            )
        )
        if found is not None:
            return found
    return db.scalar(
        select(Location)
        .where(
            Location.verification_status == "verified",
            Location.name_en.ilike("%sylhet%"),
        )
        .order_by(Location.kind)
    )


def sync_report(
    report: list[dict],
    *,
    area_slug: str | None = None,
    dry_run: bool = False,
) -> dict:
    instant = now()
    summary = {
        "sources": len(report),
        "imported": 0,
        "failed_sources": 0,
        "dry_run": dry_run,
    }

    with SessionLocal() as db:
        area = resolve_verified_area(db, area_slug)
        if area is None:
            raise ValueError("No verified Sylhet location found in database")

        for entry in report:
            source_url = entry.get("source") or ""
            publisher = entry.get("office_name_bn") or "সিলেট বিদ্যুৎ অফিস"
            succeeded = "error" not in entry
            if not succeeded:
                summary["failed_sources"] += 1

            items: list[FeedItem] = []
            seen_ids: set[str] = set()
            for cand in entry.get("candidates") or []:
                item = candidate_to_feed_item(
                    cand, publisher=publisher, instant=instant
                )
                if item is not None and item.external_id not in seen_ids:
                    seen_ids.add(item.external_id)
                    items.append(item)

            summary["imported"] += len(items)
            if dry_run:
                continue

            if succeeded and items:
                lock_notification_changes(db)
                apply_feed(db, area, source_url, FeedPayload(items=items), instant)

            if source_url.startswith("https://"):
                db.add(
                    NoticeSourceCheck(
                        location_id=area.id,
                        source_url=source_url,
                        checked_at=instant,
                        succeeded=succeeded,
                        is_demo=get_settings().demo_instance,
                    )
                )
        if not dry_run:
            db.commit()
    return summary


def load_report(args: argparse.Namespace) -> list[dict]:
    if args.live:
        proc = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "discover-sylhet-notices.py")],
            capture_output=True,
            text=True,
            check=False,
        )
        if not proc.stdout.strip():
            raise RuntimeError(f"Collector returned no output (exit {proc.returncode})")
        return json.loads(proc.stdout)
    if args.input:
        return json.loads(Path(args.input).read_text(encoding="utf-8"))
    raise ValueError("Pass either --input <json-file> or --live")


def main() -> int:
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", help="Path to discover-sylhet-notices.py JSON output")
    parser.add_argument(
        "--live",
        action="store_true",
        help="Run discover-sylhet-notices.py live before syncing",
    )
    parser.add_argument(
        "--area-slug",
        default=None,
        help="Target verified Location.slug (defaults to Sylhet city/district)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Parse and count candidates without writing to PostgreSQL",
    )
    args = parser.parse_args()
    report = load_report(args)
    summary = sync_report(report, area_slug=args.area_slug, dry_run=args.dry_run)
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
