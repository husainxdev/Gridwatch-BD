"""Allow device-scoped community reports without a personal account."""

import sqlalchemy as sa

from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("reports", "user_id", nullable=True)
    op.create_check_constraint(
        "report_actor_required",
        "reports",
        "user_id IS NOT NULL OR device_hash IS NOT NULL",
    )
    op.create_index(
        "uq_guest_report_retry",
        "reports",
        ["device_hash", "idempotency_key"],
        unique=True,
        postgresql_where=sa.text("user_id IS NULL"),
    )


def downgrade():
    op.alter_column("reports", "user_id", nullable=False)
    op.drop_index("uq_guest_report_retry", table_name="reports")
    op.drop_constraint("report_actor_required", "reports", type_="check")
