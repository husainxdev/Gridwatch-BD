"""Small process-local cache for anonymous notice GETs."""

from collections import OrderedDict
from datetime import timedelta
from functools import wraps
from inspect import signature
from threading import Lock

from sqlalchemy import event
from sqlalchemy.orm import Session

from .config import get_settings
from .data_mode import is_demo_mode
from .models import Location, Notice, NoticeSourceCheck, Schedule

_cache = OrderedDict()
_lock = Lock()
_generation = 0
_cache_models = (Location, Notice, NoticeSourceCheck, Schedule)


def cached_public_notice(clock):
    def decorate(endpoint):
        parameters = signature(endpoint)

        @wraps(endpoint)
        def request(*args, **kwargs):
            ttl = get_settings().notice_cache_seconds
            if not ttl:
                return endpoint(*args, **kwargs)
            bound = parameters.bind(*args, **kwargs)
            bound.apply_defaults()
            bind = bound.arguments["db"].get_bind()
            key = (
                getattr(bind, "engine", bind),
                is_demo_mode(),
                endpoint.__name__,
                tuple(
                    (name, value)
                    for name, value in bound.arguments.items()
                    if name != "db"
                ),
            )
            current = clock()
            with _lock:
                generation = _generation
                hit = _cache.get(key)
                if hit and hit[0] <= current < hit[1]:
                    _cache.move_to_end(key)
                    return hit[2]
            value = endpoint(*args, **kwargs)
            with _lock:
                if generation == _generation:
                    _cache[key] = current, current + timedelta(seconds=ttl), value
                    _cache.move_to_end(key)
                    while len(_cache) > 256:
                        _cache.popitem(last=False)
            return value

        return request

    return decorate


@event.listens_for(Session, "before_flush")
def track_notice_write(session, context, instances):
    if any(
        isinstance(item, _cache_models)
        for items in (session.new, session.deleted, session.dirty)
        for item in items
    ):
        session.info["clear_public_notice_cache"] = True


@event.listens_for(Session, "after_commit")
def clear_after_notice_write(session):
    if session.info.pop("clear_public_notice_cache", False):
        global _generation
        with _lock:
            _generation += 1
            _cache.clear()


@event.listens_for(Session, "after_rollback")
def forget_notice_write(session):
    session.info.pop("clear_public_notice_cache", None)
