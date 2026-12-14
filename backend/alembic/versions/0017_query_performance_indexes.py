"""Add composite and foreign-key indexes for hot query paths."""

import sqlalchemy as sa

from alembic import op

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index(
        "ix_notices_public_created",
        "notices",
        ["lifecycle", "verification_status", "is_demo", "created_at"],
    )
    op.create_index(
        "ix_schedules_public_lookup",
        "schedules",
        ["notice_id", "lifecycle", "status", "starts_at"],
    )
    op.create_index(
        "ix_reports_public_area_observed",
        "reports",
        ["location_id", "observed_at", "created_at"],
        postgresql_where=sa.text("moderation = 'accepted' AND is_demo = false"),
    )
    op.create_index(
        "ix_personal_episodes_location_id",
        "personal_episodes",
        ["location_id"],
    )
    op.create_index(
        "ix_evidence_audit_entity_action",
        "evidence_audit",
        ["entity_type", "entity_id", "action", "created_at"],
    )
    op.create_index(
        "ix_activities_location_id",
        "activities",
        ["location_id"],
    )
    op.create_index(
        "ix_notifications_notice_id",
        "notifications",
        ["notice_id"],
    )
    op.create_index(
        "ix_notifications_location_id",
        "notifications",
        ["location_id"],
    )


def downgrade():
    op.drop_index("ix_notifications_location_id", table_name="notifications")
    op.drop_index("ix_notifications_notice_id", table_name="notifications")
    op.drop_index("ix_activities_location_id", table_name="activities")
    op.drop_index("ix_evidence_audit_entity_action", table_name="evidence_audit")
    op.drop_index("ix_personal_episodes_location_id", table_name="personal_episodes")
    op.drop_index("ix_reports_public_area_observed", table_name="reports")
    op.drop_index("ix_schedules_public_lookup", table_name="schedules")
    op.drop_index("ix_notices_public_created", table_name="notices")
