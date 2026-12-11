"""Opt-in Web Push for verified notice events. No private payloads or arbitrary URLs."""

import base64
import binascii
import json
import re
from datetime import timedelta
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from pywebpush import WebPushException, webpush
from requests import Session as HTTPSession
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .config import get_settings
from .db import SessionLocal, get_db
from .limiting import limit_auth
from .models import (
    Notice,
    Notification,
    NotificationPreference,
    PushAlertDelivery,
    PushSubscription,
    User,
)
from .security import current_user, digest, now

router = APIRouter(prefix="/api/alert-channels/push", tags=["web push"])


def configured():
    settings = get_settings()
    return bool(
        settings.alert_push_enabled
        and settings.alert_push_private_key
        and settings.alert_push_public_key
        and settings.alert_push_subject
        and not settings.demo_instance
    )


def endpoint_allowed(endpoint):
    try:
        url = urlsplit(endpoint)
        host = url.hostname or ""
        return (
            url.scheme == "https"
            and url.port in (None, 443)
            and url.username is None
            and url.password is None
            and not url.fragment
            and "\\" not in endpoint
            and bool(url.path.strip("/"))
            and not any(ord(c) < 33 or ord(c) == 127 for c in endpoint)
            and (
                host == "fcm.googleapis.com"
                or host == "android.googleapis.com"
                or host == "updates.push.services.mozilla.com"
                or host == "web.push.apple.com"
                or host.endswith(".push.apple.com")
                or host.endswith(".notify.windows.com")
            )
        )
    except ValueError:
        return False


def key_bytes(value, size):
    if not re.fullmatch(r"[A-Za-z0-9_-]+={0,2}", value):
        raise ValueError("Invalid push key")
    try:
        raw = base64.urlsafe_b64decode(
            value.rstrip("=") + "=" * (-len(value.rstrip("=")) % 4)
        )
    except (ValueError, binascii.Error):
        raise ValueError("Invalid push key") from None
    if len(raw) != size or (size == 65 and raw[0] != 4):
        raise ValueError("Invalid push key")
    return value


class EndpointBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    endpoint: str = Field(min_length=10, max_length=2048)

    @field_validator("endpoint")
    @classmethod
    def valid_endpoint(cls, value):
        if not endpoint_allowed(value):
            raise ValueError("Unsupported browser push service")
        return value


class PushKeys(BaseModel):
    model_config = ConfigDict(extra="forbid")
    p256dh: str = Field(max_length=128)
    auth: str = Field(max_length=64)

    @field_validator("p256dh")
    @classmethod
    def valid_public(cls, value):
        return key_bytes(value, 65)

    @field_validator("auth")
    @classmethod
    def valid_auth(cls, value):
        return key_bytes(value, 16)


class SubscriptionBody(EndpointBody):
    keys: PushKeys


@router.get("")
def push_config(user: User = Depends(current_user)):
    enabled = configured()
    return {
        "configured": enabled,
        "public_key": get_settings().alert_push_public_key if enabled else None,
    }


@router.post("/status")
def push_status(
    body: EndpointBody,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    row = db.get(PushSubscription, digest(body.endpoint))
    return {"enabled": bool(row and row.user_id == user.id)}


@router.post("/subscribe", dependencies=[Depends(limit_auth)])
def subscribe(
    body: SubscriptionBody,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if not configured():
        raise HTTPException(503, "পুশ নোটিফিকেশন সেবা এখনো চালু করা হয়নি।")
    # Serialize per-user quota checks and use the endpoint hash as a unique key.
    db.scalar(select(User).where(User.id == user.id).with_for_update())
    key = digest(body.endpoint)
    row = db.get(PushSubscription, key)
    if row:
        if row.user_id != user.id:
            raise HTTPException(409, "এই ডিভাইসে অন্য অ্যাকাউন্টের সাবস্ক্রিপশন রয়েছে।")
        if row.p256dh != body.keys.p256dh or row.auth != body.keys.auth:
            db.delete(row)
            db.flush()
            row = None
    if not row:
        count = db.scalar(
            select(func.count())
            .select_from(PushSubscription)
            .where(PushSubscription.user_id == user.id)
        )
        if count >= 10:
            raise HTTPException(429, "সর্বোচ্চ ১০টি ডিভাইস ব্যবহার করা যাবে।")
        result = db.execute(
            insert(PushSubscription)
            .values(
                id=key,
                user_id=user.id,
                endpoint=body.endpoint,
                p256dh=body.keys.p256dh,
                auth=body.keys.auth,
                enabled_at=now(),
            )
            .on_conflict_do_nothing()
            .returning(PushSubscription.id)
        ).scalar_one_or_none()
        if not result:
            raise HTTPException(409, "সাবস্ক্রিপশনটি ইতিমধ্যে ব্যবহৃত হচ্ছে।")
    db.commit()
    return {"enabled": True}


@router.post("/unsubscribe")
def unsubscribe(
    body: EndpointBody,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    row = db.scalar(
        select(PushSubscription)
        .where(
            PushSubscription.id == digest(body.endpoint),
            PushSubscription.user_id == user.id,
        )
        .with_for_update()
    )
    if row:
        db.delete(row)
    db.commit()
    return {"enabled": False}


def enqueue_push(db, notification_id, values):
    if (
        not configured()
        or values["is_demo"]
        or not (values["new_notice"] or values["time_changed"])
    ):
        return
    instant = now()
    subscriptions = db.scalars(
        select(PushSubscription).where(
            PushSubscription.user_id == values["user_id"],
            PushSubscription.enabled_at <= values["created_at"],
        )
    ).all()
    if subscriptions:
        db.execute(
            insert(PushAlertDelivery)
            .values(
                [
                    {
                        "notification_id": notification_id,
                        "subscription_id": row.id,
                        "queued_at": instant,
                        "next_attempt_at": instant,
                    }
                    for row in subscriptions
                ]
            )
            .on_conflict_do_nothing()
        )


class NoRedirectSession(HTTPSession):
    def request(self, *args, **kwargs):
        kwargs["allow_redirects"] = False
        return super().request(*args, **kwargs)


def send_push(subscription, notification_id):
    if not endpoint_allowed(subscription.endpoint):
        return 410
    settings = get_settings()
    with NoRedirectSession() as session:
        session.trust_env = False
        try:
            response = webpush(
                subscription_info={
                    "endpoint": subscription.endpoint,
                    "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
                },
                data=json.dumps({"id": str(notification_id)}),
                vapid_private_key=settings.alert_push_private_key,
                vapid_claims={"sub": settings.alert_push_subject},
                ttl=1800,
                timeout=8,
                requests_session=session,
            )
        except WebPushException as exc:
            return exc.response.status_code if exc.response is not None else 503
        return response.status_code


def deliver_one():
    if not configured():
        return False
    with SessionLocal.begin() as db:
        delivery = db.scalar(
            select(PushAlertDelivery)
            .where(
                PushAlertDelivery.state == "pending",
                PushAlertDelivery.next_attempt_at <= now(),
            )
            .order_by(PushAlertDelivery.next_attempt_at)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if delivery is None:
            return False
        sub = db.get(PushSubscription, delivery.subscription_id)
        note = db.get(Notification, delivery.notification_id)
        user = db.get(User, note.user_id)
        notice = db.get(Notice, note.notice_id)
        pref = db.get(NotificationPreference, (note.user_id, note.location_id))
        eligible = (
            sub
            and sub.user_id == note.user_id
            and user.is_active
            and sub.enabled_at <= delivery.queued_at
            and not note.is_demo
            and not notice.is_demo
            and notice.lifecycle == "published"
            and notice.verification_status == "verified"
            and delivery.queued_at > now() - timedelta(hours=12)
            and (
                (note.new_notice and (not pref or pref.new_notice))
                or (note.time_changed and (not pref or pref.time_changed))
            )
        )
        if not eligible:
            delivery.state = "skipped"
            return True
        delivery.attempts += 1
        try:
            result = send_push(sub, note.id)
        except Exception:
            result = 503
        if result in (404, 410):
            db.delete(sub)
        elif 200 <= result < 300:
            delivery.state = "sent"
        elif result == 429 or result >= 500:
            delivery.state = "failed" if delivery.attempts >= 3 else "pending"
            delivery.next_attempt_at = now() + timedelta(minutes=10)
        else:
            delivery.state = "failed"
        return True
