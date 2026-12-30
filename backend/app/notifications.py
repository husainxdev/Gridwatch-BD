"""Account-scoped site notification inbox and preferences."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .db import get_db
from .evidence_contracts import Notice as NoticeResponse
from .evidence_service import notice_json, public_notice
from .limiting import limit_write
from .models import Location, Notice, Notification, NotificationPreference, User
from .notification_service import KINDS, lock_notification_changes
from .security import current_user, now

router = APIRouter(
    prefix="/api/notifications",
    tags=["site notifications"],
    dependencies=[Depends(limit_write)],
)


class Preferences(BaseModel):
    model_config = ConfigDict(extra="forbid")
    new_notice: bool
    time_changed: bool
    task_clash: bool


class NotificationItem(BaseModel):
    id: UUID
    notice_id: UUID
    location_id: UUID
    location_name: str
    notice_title: str
    kinds: list[Literal["new_notice", "time_changed", "task_clash"]]
    is_demo: bool
    created_at: datetime
    read_at: datetime | None


class Inbox(BaseModel):
    items: list[NotificationItem]
    total: int
    unread: int
    page: int
    page_size: int


class UnreadCount(BaseModel):
    unread: int


def unread_count(db, user_id):
    return db.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user_id, Notification.read_at.is_(None))
    )


@router.get("/unread", response_model=UnreadCount)
def unread(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return {"unread": unread_count(db, user.id)}


@router.get("", response_model=Inbox)
def inbox(
    page: int = Query(1, ge=1, le=10000),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    scope = Notification.user_id == user.id
    rows = db.execute(
        select(Notification, Location.name_bn)
        .join(Location, Location.id == Notification.location_id)
        .where(scope)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {
        "items": [
            {
                "id": item.id,
                "notice_id": item.notice_id,
                "location_id": item.location_id,
                "location_name": name,
                "notice_title": item.notice_title,
                "kinds": [kind for kind in KINDS if getattr(item, kind)],
                "is_demo": item.is_demo,
                "created_at": item.created_at,
                "read_at": item.read_at,
            }
            for item, name in rows
        ],
        "total": db.scalar(select(func.count()).select_from(Notification).where(scope)),
        "unread": unread_count(db, user.id),
        "page": page,
        "page_size": page_size,
    }


@router.post("/read-all", response_model=UnreadCount)
def mark_all_read(db: Session = Depends(get_db), user: User = Depends(current_user)):
    db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=now())
    )
    db.commit()
    return {"unread": unread_count(db, user.id)}


@router.get(
    "/{key}/notice", response_model=NoticeResponse, response_model_exclude_unset=True
)
def notification_notice(
    key: UUID, db: Session = Depends(get_db), user: User = Depends(current_user)
):
    notice = db.scalar(
        select(Notice)
        .join(Notification, Notification.notice_id == Notice.id)
        .where(
            Notification.id == key, Notification.user_id == user.id, *public_notice()
        )
    )
    if notice is None:
        raise HTTPException(404, "নোটিশটি এখন পাওয়া যাচ্ছে না।")
    return notice_json(notice)


@router.post("/{key}/read", response_model=UnreadCount)
def mark_read(
    key: UUID, db: Session = Depends(get_db), user: User = Depends(current_user)
):
    result = db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.id == key)
        .values(read_at=func.coalesce(Notification.read_at, now()))
    )
    if result.rowcount == 0:
        raise HTTPException(404, "নোটিফিকেশনটি পাওয়া যায়নি।")
    db.commit()
    return {"unread": unread_count(db, user.id)}


def verified_location(db, area_id):
    area = db.get(Location, area_id)
    if area is None or area.verification_status != "verified":
        raise HTTPException(404, "যাচাইকৃত এলাকাটি পাওয়া যায়নি।")


@router.get("/settings/{area_id}", response_model=Preferences)
def settings(
    area_id: UUID, db: Session = Depends(get_db), user: User = Depends(current_user)
):
    verified_location(db, area_id)
    preferences = db.get(NotificationPreference, (user.id, area_id))
    return {kind: getattr(preferences, kind, True) for kind in KINDS}


@router.put("/settings/{area_id}", response_model=Preferences)
def save_settings(
    area_id: UUID,
    body: Preferences,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    verified_location(db, area_id)
    lock_notification_changes(db)
    values = body.model_dump()
    db.execute(
        insert(NotificationPreference)
        .values(user_id=user.id, location_id=area_id, **values)
        .on_conflict_do_update(index_elements=["user_id", "location_id"], set_=values)
    )
    db.commit()
    return body
