"""Restrict test migration targets to newly created local databases."""

import re
from pathlib import Path
from urllib.parse import urlsplit


def disposable_url(backend: Path, name: str) -> str:
    entries = [
        line.removeprefix("DATABASE_URL=")
        for line in (backend / ".env").read_text().splitlines()
        if line.startswith("DATABASE_URL=")
    ]
    if len(entries) != 1 or not re.fullmatch(
        r"gridwatch_(test|browser)_[a-f0-9]{12}", name
    ):
        raise ValueError("Expected a single local URL and disposable database name")
    url = urlsplit(entries[0])
    if (
        url.scheme != "postgresql+psycopg"
        or url.username != "gridwatch"
        or url.hostname != "127.0.0.1"
        or not url.port
        or url.path != "/gridwatch"
        or url.query
        or url.fragment
    ):
        raise ValueError("Refusing a non-local or ambiguous PostgreSQL test target")
    return url._replace(path="/" + name).geturl()
