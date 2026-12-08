"""Persist notice retrieval and independently recorded source checks."""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("notices", sa.Column("fetched_at", sa.DateTime(timezone=True)))
    op.create_table(
        "notice_source_checks",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "location_id",
            UUID(as_uuid=True),
            sa.ForeignKey("locations.id", ondelete="CASCADE"),
        ),
        sa.Column(
            "recorded_by",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
        ),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("succeeded", sa.Boolean(), nullable=False),
        sa.Column("is_demo", sa.Boolean(), nullable=False),
    )
    op.create_index(
        "ix_notice_source_checks_scope",
        "notice_source_checks",
        ["is_demo", "location_id", "checked_at"],
    )


def downgrade():
    op.drop_table("notice_source_checks")
    op.drop_column("notices", "fetched_at")
