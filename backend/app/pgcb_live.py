"""Fetch and cache live national hourly demand/generation/loadshed from PGCB."""

from __future__ import annotations

import json
import logging
import re
import threading
from datetime import UTC, datetime
from html.parser import HTMLParser
from typing import Literal
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from fastapi import APIRouter
from pydantic import BaseModel, Field

log = logging.getLogger(__name__)

PGCB_LOADSHED_URL = (
    "https://erp.powergrid.gov.bd/web/generations/view_demand_supply_loadshed?d_gen=1"
)
PGCB_HOST = "erp.powergrid.gov.bd"
MAX_BYTES = 1_000_000
CACHE_TTL_SECONDS = 900
STALE_MAX_SECONDS = 7200

_BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
_NUM_RE = re.compile(r"-?\d+(?:,\d{3})*(?:\.\d+)?")
_DATE_RE = re.compile(r"\d{2,4}[-/]\d{1,2}[-/]\d{2,4}")
_TIME_RE = re.compile(r"\b\d{1,2}:\d{2}(?:\s*[APap][Mm])?\b")


class PgcbHourlyPoint(BaseModel):
    date: str
    time: str
    demand_mw: float | None = None
    generation_mw: float | None = None
    loadshed_mw: float | None = None


class PgcbLiveResponse(BaseModel):
    status: Literal["ok", "stale", "unavailable"]
    source_name: str = "Power Grid Bangladesh PLC (PGCB)"
    source_url: str = PGCB_LOADSHED_URL
    fetched_at: datetime | None = None
    latest: PgcbHourlyPoint | None = None
    history: list[PgcbHourlyPoint] = Field(default_factory=list)
    note: str | None = None


class _SameHostRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urlsplit(newurl)
        if parsed.scheme != "https" or parsed.hostname != PGCB_HOST:
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class PgcbTableParser(HTMLParser):
    """Extract hourly demand, generation, and loadshed rows from PGCB HTML tables."""

    def __init__(self) -> None:
        super().__init__()
        self._in_cell = False
        self._cell_parts: list[str] = []
        self._current_row: list[str] | None = None
        self.rows: list[list[str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "tr":
            self._current_row = []
        elif tag in ("td", "th") and self._current_row is not None:
            self._in_cell = True
            self._cell_parts = []

    def handle_data(self, data: str) -> None:
        if self._in_cell:
            self._cell_parts.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag in ("td", "th") and self._in_cell and self._current_row is not None:
            text = " ".join("".join(self._cell_parts).split())
            self._current_row.append(text)
            self._in_cell = False
            self._cell_parts = []
        elif tag == "tr" and self._current_row is not None:
            if any(self._current_row):
                self.rows.append(self._current_row)
            self._current_row = None


def _parse_float(value: str) -> float | None:
    ascii_text = value.translate(_BN_DIGITS).strip()
    match = _NUM_RE.search(ascii_text)
    if not match:
        return None
    try:
        return float(match.group(0).replace(",", ""))
    except ValueError:
        return None


def parse_pgcb_html(html: str, limit: int = 24) -> list[PgcbHourlyPoint]:
    """Parse PGCB hourly demand/supply/loadshed rows into structured points."""
    parser = PgcbTableParser()
    parser.feed(html)
    parser.close()

    points: list[PgcbHourlyPoint] = []
    for row in parser.rows:
        if len(row) < 4:
            continue
        norm = [cell.translate(_BN_DIGITS) for cell in row]
        date_idx = next((i for i, c in enumerate(norm) if _DATE_RE.search(c)), None)
        if date_idx is None:
            continue
        date_val = norm[date_idx]
        time_val = ""
        rest_start = date_idx + 1
        if date_idx + 1 < len(norm) and _TIME_RE.search(norm[date_idx + 1]):
            time_val = norm[date_idx + 1]
            rest_start = date_idx + 2
        elif _TIME_RE.search(date_val):
            match = _TIME_RE.search(date_val)
            time_val = match.group(0) if match else ""

        nums = [_parse_float(cell) for cell in norm[rest_start:]]
        nums = [n for n in nums if n is not None]
        if len(nums) < 2:
            continue
        demand = nums[0]
        generation = nums[1]
        loadshed = (
            nums[2] if len(nums) >= 3 else max(0.0, round(demand - generation, 2))
        )
        points.append(
            PgcbHourlyPoint(
                date=date_val,
                time=time_val,
                demand_mw=demand,
                generation_mw=generation,
                loadshed_mw=loadshed,
            )
        )
        if len(points) >= limit:
            break
    return points


def fetch_pgcb_html(url: str = PGCB_LOADSHED_URL, timeout: int = 10) -> str:
    req = Request(
        url,
        headers={
            "Accept": "text/html,application/xhtml+xml",
            "User-Agent": "GridWatch-BD/0.4",
        },
    )
    opener = build_opener(_SameHostRedirect)
    with opener.open(req, timeout=timeout) as response:
        final = urlsplit(response.url)
        if final.scheme != "https" or final.hostname != PGCB_HOST:
            raise ValueError("Unexpected PGCB redirect host")
        raw = response.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError("PGCB response exceeds size limit")
    return raw.decode("utf-8", errors="replace")


_cache_lock = threading.Lock()
_cached_snapshot: PgcbLiveResponse | None = None
_cached_at: datetime | None = None


def clear_pgcb_cache() -> None:
    global _cached_snapshot, _cached_at
    with _cache_lock:
        _cached_snapshot = None
        _cached_at = None


def get_pgcb_live(
    *,
    fetcher=None,
    now_fn=None,
    ttl_seconds: int = CACHE_TTL_SECONDS,
) -> PgcbLiveResponse:
    """Return cached or freshly fetched PGCB national hourly grid metrics."""
    global _cached_snapshot, _cached_at
    active_fetcher = fetch_pgcb_html if fetcher is None else fetcher
    instant = datetime.now(UTC) if now_fn is None else now_fn()
    with _cache_lock:
        if (
            _cached_snapshot is not None
            and _cached_at is not None
            and (instant - _cached_at).total_seconds() < ttl_seconds
        ):
            return _cached_snapshot

    try:
        html = active_fetcher()
        points = parse_pgcb_html(html)
        if not points:
            raise ValueError("No hourly demand/loadshed rows parsed from PGCB page")
        snapshot = PgcbLiveResponse(
            status="ok",
            fetched_at=instant,
            latest=points[0],
            history=points,
        )
        with _cache_lock:
            _cached_snapshot = snapshot
            _cached_at = instant
        return snapshot
    except (HTTPError, URLError, OSError, ValueError) as error:
        log.warning("PGCB live fetch failed: %s", type(error).__name__)
        with _cache_lock:
            if (
                _cached_snapshot is not None
                and _cached_at is not None
                and (instant - _cached_at).total_seconds() <= STALE_MAX_SECONDS
            ):
                return _cached_snapshot.model_copy(
                    update={
                        "status": "stale",
                        "note": "PGCB লাইভ পোর্টাল সাময়িকভাবে সাড়া দিচ্ছে না; সর্বশেষ সংরক্ষিত তথ্য দেখানো হচ্ছে।",
                    }
                )
        return PgcbLiveResponse(
            status="unavailable",
            fetched_at=instant,
            note="PGCB লাইভ গ্রিড তথ্য এই মুহূর্তে আনা যায়নি।",
        )


router = APIRouter(prefix="/api/grid", tags=["live grid"])


@router.get("/pgcb-live", response_model=PgcbLiveResponse)
def pgcb_live() -> PgcbLiveResponse:
    return get_pgcb_live()


def main() -> int:
    logging.basicConfig(level=logging.INFO)
    result = get_pgcb_live()
    print(json.dumps(result.model_dump(mode="json"), ensure_ascii=False, indent=2))
    return 0 if result.status == "ok" else 1


if __name__ == "__main__":
    raise SystemExit(main())
