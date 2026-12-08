"""Allow explicit validity bounds without expiring historical notices by default."""

import sqlalchemy as sa

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = depends_on = None


def upgrade():
    op.add_column("notices", sa.Column("valid_from", sa.DateTime(timezone=True)))
    op.add_column("notices", sa.Column("valid_to", sa.DateTime(timezone=True)))
    op.create_check_constraint(
        "notice_validity_interval",
        "notices",
        "valid_from IS NULL OR valid_to IS NULL OR valid_from < valid_to",
    )


def downgrade():
    op.drop_constraint("notice_validity_interval", "notices", type_="check")
    op.drop_column("notices", "valid_to")
    op.drop_column("notices", "valid_from")
