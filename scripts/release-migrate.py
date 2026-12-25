from alembic.util import CommandError

"""One controlled migration owner, expected-target guard and backup gate."""

import argparse
import os

from release_common import BACKEND, expected_database, load_settings, revision
from sqlalchemy.exc import SQLAlchemyError


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expected-database", required=True)
    parser.add_argument(
        "--backup-reference", default=os.environ.get("MIGRATION_BACKUP_REFERENCE", "")
    )
    args = parser.parse_args()
    # Render supplies RENDER_GIT_COMMIT before the web process starts.
    if os.environ.get("RENDER_GIT_COMMIT") or os.environ.get("APP_ENV") == "production":
        os.environ["RELEASE_REVISION"] = revision()
    settings = load_settings()
    expected_database(settings, args.expected_database)
    from alembic import command
    from alembic.config import Config
    from alembic.script import ScriptDirectory
    from sqlalchemy import create_engine, inspect, text
    from sqlalchemy.engine import make_url
    from sqlalchemy.pool import NullPool

    migration_url = settings.database_url_unpooled or settings.database_url
    if make_url(migration_url).database != args.expected_database:
        raise ValueError(
            "Unpooled migration database does not match the explicit expected database name"
        )
    migration_engine = create_engine(
        migration_url,
        poolclass=NullPool,
        connect_args={"connect_timeout": 10},
    )

    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "alembic"))
    head = ScriptDirectory.from_config(config).get_current_head()
    try:
        with migration_engine.connect() as connection:
            connection.execute(text("SELECT pg_advisory_lock(34131)"))
            connection.commit()
            try:
                tables = inspect(connection).get_table_names()
                current = (
                    connection.execute(
                        text("SELECT version_num FROM alembic_version")
                    ).scalar_one_or_none()
                    if "alembic_version" in tables
                    else None
                )
                if current == head:
                    print("Schema already current; no migration executed.")
                    return
                if tables and not args.backup_reference.strip():
                    raise ValueError(
                        "Existing database requires a recorded backup/restore reference before upgrade"
                    )
                connection.commit()
                config.attributes["connection"] = connection
                command.upgrade(config, "head")
                print("Controlled migration completed.")
            finally:
                connection.rollback()
                connection.execute(text("SELECT pg_advisory_unlock(34131)"))
                connection.commit()
    finally:
        migration_engine.dispose()


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, SQLAlchemyError, CommandError):
        raise SystemExit(
            "Migration stopped: verify expected target, configuration, backup reference and database access. No secrets displayed."
        ) from None
