"""Bounded per-worker counters. No request, query, user or location identifiers."""

import logging
from threading import Lock
from time import monotonic

logger = logging.getLogger(__name__)


class SearchMetrics:
    def __init__(self):
        self.lock = Lock()
        self.calls = self.errors = self.empty = self.ms = self.streak = 0

    def record(self, elapsed: float, *, error: bool = False, empty: bool = False):
        with self.lock:
            self.calls += 1
            self.ms += round(1000 * elapsed)
            self.errors += int(error)
            self.empty += int(empty)
            self.streak = self.streak + 1 if error else 0
            if self.streak == 3:
                logger.warning("area_search repeated failures")
            if self.calls % 100 == 0:
                logger.info(
                    "area_search total=%d errors=%d empty=%d mean_ms=%d",
                    self.calls,
                    self.errors,
                    self.empty,
                    self.ms // self.calls,
                )

    def snapshot(self):
        with self.lock:
            return dict(
                requests=self.calls,
                errors=self.errors,
                no_match=self.empty,
                mean_ms=self.ms // max(self.calls, 1),
            )


metrics = SearchMetrics()


def measured(lookup, *args):
    start = monotonic()
    try:
        result = lookup(*args)
    except Exception:
        metrics.record(monotonic() - start, error=True)
        raise
    metrics.record(monotonic() - start, empty=not result["items"])
    return result
