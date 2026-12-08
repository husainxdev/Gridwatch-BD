"""Remember the last confirmed area separately from the saved default."""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("selected_location_id", UUID(as_uuid=True)))
    op.create_foreign_key(
        "fk_users_selected_location",
        "users",
        "locations",
        ["selected_location_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_users_selected_location_id", "users", ["selected_location_id"])


def downgrade():
    op.drop_index("ix_users_selected_location_id", table_name="users")
    op.drop_constraint("fk_users_selected_location", "users", type_="foreignkey")
    op.drop_column("users", "selected_location_id")
