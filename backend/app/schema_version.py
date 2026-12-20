"""Database versions supported during rollout."""

SCHEMA_HEAD = "0018"
FLUCTUATION_SCHEMA = "0018"


def can_serve(revision: str) -> bool:
    # The old schemas still support binary observations. The report endpoint
    # only enables the new observation kind on a migrated database.
    return revision == SCHEMA_HEAD or (
        SCHEMA_HEAD == FLUCTUATION_SCHEMA and revision in {"0016", "0017"}
    )
