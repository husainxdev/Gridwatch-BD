import hashlib
import os
from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


def deployment_tag() -> str | None:
    """Stable public identifier for matching a proxy to its Render service."""
    service = os.environ.get("RENDER_SERVICE_ID")
    if not service or not service.startswith("srv-"):
        return None
    return hashlib.sha256(service.encode()).hexdigest()[:24]


VERCEL_SITE = "https://gridwatch-bd.vercel.app"
NETLIFY_SITE = "https://gridwatchbd.netlify.app"

# Public proxy pairings verified through /api/health/live on both sites.
# Only correct the two crossed legacy values. Custom domains and other
# environments retain their own settings. Never infer trust from a request.
_CROSSED_ORIGINS = {
    ("3d50963533685131b900eaf9", NETLIFY_SITE): VERCEL_SITE,
    ("2f46ea42aa422dc695a79268", VERCEL_SITE): NETLIFY_SITE,
}


def canonical_web_origin(value: str) -> str:
    """Match the browser serialization of a configured HTTP(S) origin."""
    value = value.strip()
    parsed = urlsplit(value)
    if (
        parsed.scheme not in ("http", "https")
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.path not in ("", "/")
        or "?" in value
        or "#" in value
        or "\\" in value
        or any(c.isspace() for c in value)
    ):
        raise ValueError("Expected a web origin without credentials or path")
    host = parsed.hostname
    if ":" in host:
        host = f"[{host}]"
    port = parsed.port
    suffix = (
        "" if port in (None, 443 if parsed.scheme == "https" else 80) else f":{port}"
    )
    return f"{parsed.scheme}://{host}{suffix}"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", extra="ignore", hide_input_in_errors=True
    )
    db_pool_size: int = Field(default=5, ge=1, le=20)
    db_max_overflow: int = Field(default=5, ge=0, le=20)
    db_pool_timeout: int = Field(default=10, ge=1, le=60)
    db_pool_recycle: int = Field(default=300, ge=30, le=3600)
    release_revision: str = Field(
        default="unversioned", pattern=r"^(unversioned|[0-9a-f]{40})$"
    )
    demo_instance: bool = False
    notice_cache_seconds: int = Field(default=15, ge=0, le=60)
    notice_feed_url: str | None = None
    notice_feed_area_slug: str | None = None
    notice_source_stale_hours: int = Field(default=24, ge=1, le=720)
    community_min_reporters: int = Field(default=3, ge=3, le=100)
    community_window_minutes: int = Field(default=60, ge=5, le=1440)
    report_backdate_hours: int = Field(default=24, ge=1, le=168)
    report_future_seconds: int = Field(default=300, ge=0, le=600)
    report_rate_limit: int = Field(default=20, ge=1, le=1000)
    report_cooldown_seconds: int = Field(default=1800, ge=0, le=3600)
    guest_report_ip_limit: int = Field(default=10, ge=1, le=1000)
    guest_report_ip_window_seconds: int = Field(default=600, ge=60, le=3600)
    report_ip_burst_limit: int = Field(default=60, ge=1, le=1000)
    report_ip_burst_window_seconds: int = Field(default=60, ge=10, le=3600)
    auth_rate_limit: int = Field(default=60, ge=1, le=10000)
    auth_rate_window_seconds: int = Field(default=60, ge=1, le=86400)
    database_url: str
    database_url_unpooled: str | None = None
    jwt_secret: str | None = None
    smtp_host: str | None = None
    smtp_port: int = 1025
    smtp_starttls: bool = False
    smtp_username: str | None = None
    smtp_password: str | None = None
    mail_from: str = "no-reply@gridwatch.local"
    frontend_url: str = "http://localhost:5173"
    app_env: Literal["development", "test", "production"] = "development"
    demo_enabled: bool = False
    cors_origins: list[str] = ["http://localhost:5173"]

    @field_validator("frontend_url")
    @classmethod
    def frontend_origin(cls, value):
        return canonical_web_origin(value)

    @field_validator("cors_origins")
    @classmethod
    def explicit_origins(cls, value):
        if "*" in value:
            raise ValueError("Credentialed CORS requires explicit origins")
        return [canonical_web_origin(origin) for origin in value]

    @field_validator("database_url")
    @classmethod
    def postgres_url(cls, value):
        if value.startswith("postgres://"):
            value = "postgresql+psycopg://" + value[len("postgres://") :]
        elif value.startswith("postgresql://"):
            value = "postgresql+psycopg://" + value[len("postgresql://") :]
        try:
            parsed = make_url(value)
            if parsed.drivername != "postgresql+psycopg" or not parsed.database:
                raise ValueError
            _ = parsed.port
        except Exception:
            raise ValueError(
                "A valid PostgreSQL psycopg connection URL is required"
            ) from None
        return parsed.render_as_string(hide_password=False)

    @field_validator("database_url_unpooled", mode="before")
    @classmethod
    def optional_unpooled_postgres_url(cls, value):
        if value is None:
            return None
        if isinstance(value, str) and not value.strip():
            return None
        return cls.postgres_url(str(value))

    @model_validator(mode="after")
    def release_configuration(self):
        url = make_url(self.database_url)
        unpooled_url = (
            make_url(self.database_url_unpooled) if self.database_url_unpooled else None
        )
        for candidate in (url, unpooled_url):
            if candidate is None:
                continue
            if self.demo_instance and not (candidate.database or "").startswith(
                "gridwatch_demo_"
            ):
                raise ValueError(
                    "Demo instances require a separate gridwatch_demo_ database"
                )
            if (candidate.database or "").startswith(
                "gridwatch_demo_"
            ) and not self.demo_instance:
                raise ValueError(
                    "A gridwatch_demo_ database must keep DEMO_INSTANCE=true"
                )
        if self.app_env == "production":
            front = urlsplit(self.frontend_url)
            if (
                front.scheme != "https"
                or not front.hostname
                or front.username
                or front.password
                or front.path not in ("", "/")
                or front.query
                or front.fragment
            ):
                raise ValueError(
                    "Production FRONTEND_URL must be a trusted HTTPS origin"
                )
            if self.cors_origins != [self.frontend_url.rstrip("/")]:
                raise ValueError(
                    "Production CORS must contain only the exact trusted frontend origin"
                )
            if url.query.get("sslmode") not in ("require", "verify-ca", "verify-full"):
                raise ValueError(
                    "Production PostgreSQL requires an explicit TLS sslmode"
                )
            if unpooled_url is not None and unpooled_url.query.get("sslmode") not in (
                "require",
                "verify-ca",
                "verify-full",
            ):
                raise ValueError(
                    "Production PostgreSQL requires an explicit TLS sslmode"
                )
            if self.release_revision == "unversioned":
                raise ValueError(
                    "Production RELEASE_REVISION must identify the full Git commit"
                )
            if (
                not self.jwt_secret
                or len(self.jwt_secret) < 32
                or any(
                    x in self.jwt_secret.upper()
                    for x in ("CHANGE_ME", "REPLACE_", "SET_A_")
                )
            ):
                raise ValueError(
                    "Production JWT_SECRET must be a securely generated signing secret"
                )
            if self.demo_enabled or self.demo_instance:
                raise ValueError("Public production instances cannot enable demo data")
            # Correct only after validating the original, single-origin pair.
            corrected = _CROSSED_ORIGINS.get((deployment_tag(), self.frontend_url))
            if corrected:
                self.frontend_url = corrected
                self.cors_origins = [corrected]
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
