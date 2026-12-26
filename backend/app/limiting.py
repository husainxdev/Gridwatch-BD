"""Thread-safe bounded process-local limiter. Multi-worker deployments need ingress limits."""

from collections import OrderedDict, deque
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request

from .config import get_settings

MAX_BUCKETS = 10_000
_buckets: OrderedDict[tuple[str, str, int], deque[float]] = OrderedDict()
_lock = Lock()


def _prune_expired(instant: float) -> None:
    expired = [
        k
        for k, values in _buckets.items()
        if not values or values[-1] <= instant - k[2]
    ]
    for k in expired:
        del _buckets[k]


def allow_request(bucket: str, identity: str, limit: int, window: int) -> bool:
    """Record a hit for (bucket, identity) and return False when over limit."""
    key = (identity, bucket, window)
    with _lock:
        instant = monotonic()
        if len(_buckets) >= MAX_BUCKETS:
            _prune_expired(instant)
        values = _buckets.get(key)
        if values is None:
            while len(_buckets) >= MAX_BUCKETS:
                _buckets.popitem(last=False)
            values = deque()
            _buckets[key] = values
        else:
            _buckets.move_to_end(key)
        while values and values[0] <= instant - window:
            values.popleft()
        if len(values) >= limit:
            return False
        values.append(instant)
        return True


def limit_auth(request: Request):
    if request.method != "POST":
        return
    settings = get_settings()
    host = request.client.host if request.client else "unknown"
    if not allow_request(
        request.url.path,
        host,
        settings.auth_rate_limit,
        settings.auth_rate_window_seconds,
    ):
        raise HTTPException(
            429,
            "Too many attempts; try again later",
            headers={"Retry-After": str(settings.auth_rate_window_seconds)},
        )


def limit_guest_report(request: Request):
    if request.method != "POST":
        return
    settings = get_settings()
    host = request.client.host if request.client else "unknown"
    if not allow_request(
        "guest-report",
        host,
        settings.guest_report_ip_limit,
        settings.guest_report_ip_window_seconds,
    ):
        raise HTTPException(
            429,
            "অল্প সময়ে অনেকবার রিপোর্ট করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
            headers={"Retry-After": str(settings.guest_report_ip_window_seconds)},
        )


def limit_report(request: Request):
    if request.method != "POST":
        return
    settings = get_settings()
    host = request.client.host if request.client else "unknown"
    if not allow_request(
        "auth-report",
        host,
        settings.report_ip_burst_limit,
        settings.report_ip_burst_window_seconds,
    ):
        raise HTTPException(
            429,
            "অল্প সময়ে অনেকবার রিপোর্ট করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
            headers={"Retry-After": str(settings.report_ip_burst_window_seconds)},
        )


def limit_write(request: Request):
    if request.method not in ("POST", "PUT", "PATCH", "DELETE"):
        return
    settings = get_settings()
    host = request.client.host if request.client else "unknown"
    if not allow_request(
        "api-write",
        host,
        settings.write_rate_limit,
        settings.write_rate_window_seconds,
    ):
        raise HTTPException(
            429,
            "Too many write requests; try again later",
            headers={"Retry-After": str(settings.write_rate_window_seconds)},
        )
