"""Moderated suggestions only. No change to location or feeder records."""

import re
import uuid
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .limiting import limit_write
from .models import EvidenceAudit, User
from .security import admin_user, current_user, now

router = APIRouter(
    prefix="/api", tags=["area review"], dependencies=[Depends(limit_write)]
)


class Suggestion(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    reason: Literal["missing", "mapping", "information"]
    area: str = Field(min_length=2, max_length=85)
    district: str = Field(min_length=2, max_length=50)

    @field_validator("area", "district")
    @classmethod
    def public_name(cls, value: str) -> str:
        if (
            not re.fullmatch(r"[a-zA-Z0-9\u0980-\u09ff .,'’()-]+", value)
            or not any(c.isalpha() for c in value)
            or sum(c.isdigit() for c in value) > 4
        ):
            raise ValueError("Enter a public place name only")
        return value


class Ticket(Suggestion):
    id: uuid.UUID
    created_at: datetime


def pending():
    return select(EvidenceAudit).where(
        EvidenceAudit.entity_type == "area_review", EvidenceAudit.action == "pending"
    )


@router.post("/areas/feedback", status_code=201)
def submit(
    body: Suggestion, db: Session = Depends(get_db), actor: User = Depends(current_user)
) -> dict[str, bool]:
    db.scalar(select(User.id).where(User.id == actor.id).with_for_update())
    recent = db.scalar(
        select(EvidenceAudit.id)
        .where(
            EvidenceAudit.actor_id == actor.id,
            EvidenceAudit.entity_type == "area_review",
            EvidenceAudit.created_at >= now() - timedelta(minutes=10),
        )
        .limit(1)
    )
    if recent:
        raise HTTPException(
            429, "Please wait 10 minutes before submitting another area."
        )
    db.add(
        EvidenceAudit(
            actor_id=actor.id,
            entity_id=uuid.uuid4(),
            entity_type="area_review",
            action="pending",
            snapshot=body.model_dump(),
        )
    )
    db.commit()
    return {"received": True}


@router.get("/admin/area-feedback")
def queue(
    db: Session = Depends(get_db), actor: User = Depends(admin_user)
) -> list[Ticket]:
    rows = db.scalars(
        pending().order_by(EvidenceAudit.created_at, EvidenceAudit.id).limit(25)
    )
    return [
        Ticket(id=row.entity_id, created_at=row.created_at, **row.snapshot)
        for row in rows
    ]


@router.post("/admin/area-feedback/{key}/review")
def review(
    key: uuid.UUID, db: Session = Depends(get_db), actor: User = Depends(admin_user)
) -> dict[str, bool]:
    item = db.scalar(pending().where(EvidenceAudit.entity_id == key).with_for_update())
    if not item:
        raise HTTPException(404, "No pending review")
    item.action = "reviewed"
    db.add(
        EvidenceAudit(
            actor_id=actor.id,
            entity_id=key,
            entity_type="area_review_decision",
            action="acknowledge",
            snapshot={},
        )
    )
    db.commit()
    return {"reviewed": True}


@router.get("/admin/area-search-metrics")
def counters(actor: User = Depends(admin_user)) -> dict[str, int]:
    from .search_metrics import metrics

    return metrics.snapshot()
