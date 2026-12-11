"""Consent-based transactional email alerts, with an optional HTTPS provider."""

import asyncio
import json
import logging
import secrets
from contextlib import asynccontextmanager
from datetime import timedelta
from urllib.request import HTTPRedirectHandler, Request, build_opener

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import alert_push
from .config import get_settings
from .db import SessionLocal, get_db
from .limiting import limit_auth
from .models import (
    AlertEmailPreference,
    EmailAlertDelivery,
    Notice,
    Notification,
    NotificationPreference,
    User,
)
from .security import current_user, digest, now

router = APIRouter(prefix="/api/alert-channels/email", tags=["email alerts"])
log = logging.getLogger(__name__)


def configured():
    settings = get_settings()
    return bool(
        settings.alert_email_enabled
        and settings.alert_email_api_key
        and settings.alert_email_from
        and not settings.demo_instance
    )


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def send_email(address, subject, body, key):
    settings = get_settings()
    if not configured():
        raise RuntimeError("Email delivery disabled")
    request = Request(
        "https://api.resend.com/emails",
        data=json.dumps(
            {
                "from": settings.alert_email_from,
                "to": [address],
                "subject": subject,
                "text": body,
            }
        ).encode(),
        headers={
            "Authorization": "Bearer " + settings.alert_email_api_key,
            "Content-Type": "application/json",
            "Idempotency-Key": key,
            "User-Agent": "GridWatchBD/1.0",
        },
        method="POST",
    )
    with build_opener(NoRedirect()).open(request, timeout=8) as response:
        if not 200 <= response.status < 300:
            raise RuntimeError("Email provider rejected delivery")


def preferences(db, user, *, lock=False):
    if lock:
        db.execute(
            insert(AlertEmailPreference)
            .values(user_id=user.id)
            .on_conflict_do_nothing()
        )
        return db.scalar(
            select(AlertEmailPreference)
            .where(AlertEmailPreference.user_id == user.id)
            .with_for_update()
        )
    return db.get(AlertEmailPreference, user.id)


def status(row):
    return {
        "configured": configured(),
        "enabled": bool(row and row.enabled_at),
        "pending": bool(row and row.token_hash and row.token_expires_at > now()),
    }


@router.get("")
def get_status(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return status(preferences(db, user))


@router.post("/request", dependencies=[Depends(limit_auth)])
def request_code(db: Session = Depends(get_db), user: User = Depends(current_user)):
    if not configured():
        raise HTTPException(503, "ইমেইল সেবা এখনো চালু করা হয়নি।")
    row = preferences(db, user, lock=True)
    if row.enabled_at:
        return status(row)
    instant = now()
    if row.requested_at and row.requested_at > instant - timedelta(minutes=10):
        raise HTTPException(429, "নতুন কোডের জন্য ১০ মিনিট অপেক্ষা করুন।")
    token = secrets.token_urlsafe(24)
    row.requested_at = instant
    row.token_hash = digest(token)
    row.token_expires_at = instant + timedelta(minutes=20)
    db.commit()
    try:
        send_email(
            user.email,
            "GridWatch BD — ইমেইল যাচাই",
            "আপনি ইমেইল নোটিফিকেশন চালু করতে চেয়েছেন। ২০ মিনিটের মধ্যে "
            "সেটিংসে এই কোডটি লিখুন: " + token + "\nআপনি অনুরোধ না করলে বার্তাটি উপেক্ষা করুন।",
            "verify-" + digest(token),
        )
    except Exception:
        raise HTTPException(503, "ইমেইল পাঠানো যায়নি। পরে আবার চেষ্টা করুন।") from None
    return status(row)


class ConfirmCode(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str = Field(min_length=20, max_length=100)


@router.post("/confirm", dependencies=[Depends(limit_auth)])
def confirm_code(
    body: ConfirmCode, db: Session = Depends(get_db), user: User = Depends(current_user)
):
    if not configured():
        raise HTTPException(503, "ইমেইল সেবা এখনো চালু করা হয়নি।")
    row = preferences(db, user, lock=True)
    if (
        not row.token_hash
        or row.token_expires_at <= now()
        or not secrets.compare_digest(row.token_hash, digest(body.code.strip()))
    ):
        raise HTTPException(400, "কোডটি ভুল অথবা মেয়াদ শেষ হয়েছে।")
    row.enabled_at = now()
    row.token_hash = None
    row.token_expires_at = None
    db.commit()
    return status(row)


@router.delete("")
def disable(db: Session = Depends(get_db), user: User = Depends(current_user)):
    row = preferences(db, user, lock=True)
    row.enabled_at = None
    row.token_hash = None
    row.token_expires_at = None
    db.commit()
    return status(row)


def enqueue_email(db, notification_id, values):
    # Never backfill historical notices or send demonstration content.
    if values["is_demo"] or not (values["new_notice"] or values["time_changed"]):
        return
    row = db.get(AlertEmailPreference, values["user_id"])
    if not row or not row.enabled_at or values["created_at"] < row.enabled_at:
        return
    instant = now()
    db.execute(
        insert(EmailAlertDelivery)
        .values(
            notification_id=notification_id,
            queued_at=instant,
            next_attempt_at=instant,
        )
        .on_conflict_do_nothing()
    )


def deliver_one():
    if not configured():
        return False
    with SessionLocal.begin() as db:
        delivery = db.scalar(
            select(EmailAlertDelivery)
            .where(
                EmailAlertDelivery.state == "pending",
                EmailAlertDelivery.next_attempt_at <= now(),
            )
            .order_by(EmailAlertDelivery.next_attempt_at)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if delivery is None:
            return False
        note = db.get(Notification, delivery.notification_id)
        user = db.get(User, note.user_id)
        pref = db.scalar(
            select(AlertEmailPreference)
            .where(AlertEmailPreference.user_id == note.user_id)
            .with_for_update()
        )
        kinds = db.get(NotificationPreference, (note.user_id, note.location_id))
        notice = db.get(Notice, note.notice_id)
        eligible = (
            user.is_active
            and pref
            and pref.enabled_at
            and pref.enabled_at <= delivery.queued_at
            and not note.is_demo
            and notice.lifecycle == "published"
            and notice.verification_status == "verified"
            and not notice.is_demo
            and delivery.queued_at > now() - timedelta(hours=12)
            and (
                (note.new_notice and (not kinds or kinds.new_notice))
                or (note.time_changed and (not kinds or kinds.time_changed))
            )
        )
        if not eligible:
            delivery.state = "skipped"
            return True
        delivery.attempts += 1
        try:
            # Fixed text keeps the provider idempotency payload stable on retries.
            send_email(
                user.email,
                "GridWatch BD — নতুন বিদ্যুৎ নোটিশ",
                "আপনার এলাকার যাচাইকৃত ঘোষণার আপডেট দেখুন: "
                + get_settings().frontend_url.rstrip("/")
                + f"/notifications/{note.id}/notice"
                + "\nইমেইল বন্ধ করতে নোটিফিকেশন সেটিংস ব্যবহার করুন।",
                f"gridwatch-notice-{note.id}",
            )
        except Exception:
            delivery.state = "failed" if delivery.attempts >= 3 else "pending"
            delivery.next_attempt_at = now() + timedelta(minutes=10)
        else:
            delivery.state = "sent"
        return True


async def delivery_loop():
    while True:
        try:
            for delivery in (deliver_one, alert_push.deliver_one):
                for _ in range(5):
                    if not await asyncio.to_thread(delivery):
                        break
        except Exception:
            log.warning("Email alert queue temporarily unavailable")
        await asyncio.sleep(30)


@asynccontextmanager
async def alert_lifespan(_app):
    # Nothing runs until the operator explicitly configures and enables delivery.
    task = (
        asyncio.create_task(delivery_loop())
        if configured() or alert_push.configured()
        else None
    )
    try:
        yield
    finally:
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
