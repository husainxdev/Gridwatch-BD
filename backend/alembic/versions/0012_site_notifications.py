"""Add transactional notice notifications and per-area preferences."""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID

from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "notification_preferences",
        sa.Column(
            "user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "location_id",
            UUID(as_uuid=True),
            sa.ForeignKey("locations.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        *[
            sa.Column(name, sa.Boolean(), server_default=sa.true(), nullable=False)
            for name in ("new_notice", "time_changed", "task_clash")
        ],
    )
    op.create_table(
        "notification_notice_state",
        sa.Column(
            "notice_id",
            UUID(as_uuid=True),
            sa.ForeignKey("notices.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("change_version", sa.Integer(), nullable=False),
        sa.Column("publications", JSONB(), nullable=False),
    )
    op.create_table(
        "notifications",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "notice_id",
            UUID(as_uuid=True),
            sa.ForeignKey("notices.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "location_id",
            UUID(as_uuid=True),
            sa.ForeignKey("locations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("change_version", sa.Integer(), nullable=False),
        sa.Column("notice_title", sa.String(240), nullable=False),
        *[
            sa.Column(name, sa.Boolean(), nullable=False)
            for name in ("new_notice", "time_changed", "task_clash", "is_demo")
        ],
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint(
            "notice_id", "change_version", "user_id", name="uq_notification_event_user"
        ),
    )
    op.create_index(
        "ix_notifications_user_time", "notifications", ["user_id", "created_at", "id"]
    )
    op.create_index(
        "ix_notifications_unread",
        "notifications",
        ["user_id"],
        postgresql_where=sa.text("read_at IS NULL"),
    )


def downgrade():
    op.drop_table("notifications")
    op.drop_table("notification_notice_state")
    op.drop_table("notification_preferences")
