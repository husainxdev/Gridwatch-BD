"""Database versions supported while rolling out the index-only migration."""

SCHEMA_HEAD = "0017"


def can_serve(revision: str) -> bool:
    # Pin both ends. A future migration must not inherit this exception.
    # 0017 adds only non-unique indexes, no data, columns or constraints.
    return revision == SCHEMA_HEAD or (SCHEMA_HEAD, revision) == ("0017", "0016")
