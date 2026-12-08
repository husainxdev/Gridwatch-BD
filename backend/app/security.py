"""Token and password primitives; never persist raw refresh or reset tokens."""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import update
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import RefreshSession, SavedArea, User

bearer = HTTPBearer(auto_error=False)


def now():
    return datetime.now(UTC)


def digest(value: str):
    return hashlib.sha256(value.encode()).hexdigest()


def secret_key():
    key = get_settings().jwt_secret
    if not key or len(key) < 32:
        raise RuntimeError("JWT_SECRET must be at least 32 characters")
    return key


def hash_password(value: str):
    if not 8 <= len(value.encode("utf-8")) <= 72:
        raise ValueError("Password must be 8–72 UTF-8 bytes")
    return bcrypt.hashpw(value.encode(), bcrypt.gensalt()).decode()


def check_password(value: str, hashed: str):
    if len(value.encode()) > 72:
        return False
    try:
        return bcrypt.checkpw(value.encode(), hashed.encode())
    except ValueError:
        return False


def access_token(user: User, session_id: uuid.UUID):
    issued = now()
    return jwt.encode(
        {
            "sub": str(user.id),
            "role": user.role,
            "sid": str(session_id),
            "type": "access",
            "iat": issued,
            "exp": issued + timedelta(minutes=15),
        },
        secret_key(),
        algorithm="HS256",
    )


def new_refresh(db: Session, user: User, family: uuid.UUID | None = None):
    raw = secrets.token_urlsafe(48)
    session = RefreshSession(
        id=uuid.uuid4(),
        user_id=user.id,
        token_hash=digest(raw),
        family_id=family or uuid.uuid4(),
        expires_at=now() + timedelta(days=7),
    )
    db.add(session)
    return raw, session.id


def revoke_family(db: Session, family: uuid.UUID):
    db.execute(
        update(RefreshSession)
        .where(RefreshSession.family_id == family, RefreshSession.revoked_at.is_(None))
        .values(revoked_at=now())
    )


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(401, "প্রবেশ করুন।")
    try:
        claims = jwt.decode(
            credentials.credentials,
            secret_key(),
            algorithms=["HS256"],
            options={"require": ["sub", "sid", "type", "exp", "iat"]},
        )
        if claims.get("type") != "access":
            raise ValueError("Wrong token type")
        if not isinstance(claims["sub"], str) or not isinstance(claims["sid"], str):
            raise ValueError("Invalid identity claim")
        uid = uuid.UUID(claims["sub"])
        sid = uuid.UUID(claims["sid"])
    except (jwt.PyJWTError, ValueError, KeyError):
        raise HTTPException(401, "সেশনের মেয়াদ শেষ হয়েছে। আবার প্রবেশ করুন।") from None
    session = db.get(RefreshSession, sid)
    if (
        not session
        or session.user_id != uid
        or session.revoked_at
        or session.expires_at <= now()
    ):
        raise HTTPException(401, "সেশনের মেয়াদ শেষ হয়েছে। আবার প্রবেশ করুন।")
    user = db.get(User, uid)
    if user is None or not user.is_active:
        raise HTTPException(401, "অ্যাকাউন্টটি সক্রিয় নেই।")
    return user


# current_user validates both authentication and active status.
active_user = current_user


def owned_saved_area(
    location_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(active_user),
):
    """Ownership is the server-derived composite key, never a submitted user_id."""
    return db.get(SavedArea, {"user_id": user.id, "location_id": location_id})


def admin_user(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role != "admin":
        raise HTTPException(403, "এই কাজের জন্য অ্যাডমিনের অনুমতি প্রয়োজন।")
    db.info["audit_actor"] = user.id
    return user


def require_cookie_origin(request: Request):
    settings = get_settings()
    origin = request.headers.get("origin")
    if origin != settings.frontend_url.rstrip("/"):
        raise HTTPException(403, "Untrusted origin")
    csrf = request.cookies.get("gridwatch_csrf")
    header = request.headers.get("x-csrf-token")
    if not csrf or not header or not secrets.compare_digest(csrf, header):
        raise HTTPException(403, "CSRF token required")


def put_auth_cookies(response, refresh: str, csrf: str):
    secure = get_settings().app_env == "production"
    response.set_cookie(
        "gridwatch_refresh",
        refresh,
        httponly=True,
        secure=secure,
        samesite="strict",
        path="/api/auth",
        max_age=7 * 86400,
    )
    response.set_cookie(
        "gridwatch_csrf",
        csrf,
        httponly=False,
        secure=secure,
        samesite="strict",
        path="/",
        max_age=7 * 86400,
    )


def clear_auth_cookies(response):
    for name in ("gridwatch_refresh", "gridwatch_csrf"):
        response.delete_cookie(
            name,
            path="/" if name == "gridwatch_csrf" else "/api/auth",
            secure=get_settings().app_env == "production",
            httponly=name == "gridwatch_refresh",
            samesite="strict",
        )
