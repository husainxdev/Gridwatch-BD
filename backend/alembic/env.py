import os

from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool

from alembic import context
from app import models  # noqa: F401 — register metadata
from app.config import Settings, get_settings
from app.db import Base


def get_migration_url() -> str:
    """Prefer DATABASE_URL_UNPOOLED for DDL migrations; fallback to DATABASE_URL."""
    raw_unpooled = os.environ.get("DATABASE_URL_UNPOOLED", "").strip()
    if raw_unpooled:
        return Settings.postgres_url(raw_unpooled)
    settings = get_settings()
    if settings.database_url_unpooled:
        return settings.database_url_unpooled
    raw_pooled = os.environ.get("DATABASE_URL", "").strip()
    if raw_pooled:
        return Settings.postgres_url(raw_pooled)
    return settings.database_url


def run():
    if context.is_offline_mode():
        context.configure(
            url=get_migration_url(),
            target_metadata=Base.metadata,
            literal_binds=True,
        )
        with context.begin_transaction():
            context.run_migrations()
    elif context.config.attributes.get("connection") is not None:
        connection = context.config.attributes["connection"]
        context.configure(
            connection=connection, target_metadata=Base.metadata, compare_type=True
        )
        with context.begin_transaction():
            context.run_migrations()
    else:
        migration_engine = create_engine(
            get_migration_url(),
            poolclass=NullPool,
            connect_args={"connect_timeout": 10},
        )
        try:
            with migration_engine.connect() as connection:
                context.configure(
                    connection=connection,
                    target_metadata=Base.metadata,
                    compare_type=True,
                )
                with context.begin_transaction():
                    context.run_migrations()
        finally:
            migration_engine.dispose()


def _in_alembic_context() -> bool:
    try:
        return context.config is not None
    except (AttributeError, NameError):
        return False


if _in_alembic_context():
    run()
