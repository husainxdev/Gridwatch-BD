"""Store a pseudonymous browser key for report cooldown and counting."""

import sqlalchemy as sa

from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("reports", sa.Column("device_hash", sa.String(64)))
    op.create_index("ix_report_device_recent", "reports", ["device_hash", "created_at"])


def downgrade():
    op.drop_index("ix_report_device_recent", table_name="reports")
    op.drop_column("reports", "device_hash")
