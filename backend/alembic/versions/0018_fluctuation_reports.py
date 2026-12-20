"""Store fluctuations as distinct personal observations."""

from alembic import op

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade():
    op.drop_constraint("report_kind", "reports", type_="check")
    op.create_check_constraint(
        "report_kind",
        "reports",
        "kind IN ('power_off','power_back','still_off','fluctuating')",
    )


def downgrade():
    # PostgreSQL rejects the downgrade if a newer observation would be lost.
    op.drop_constraint("report_kind", "reports", type_="check")
    op.create_check_constraint(
        "report_kind", "reports", "kind IN ('power_off','power_back','still_off')"
    )
