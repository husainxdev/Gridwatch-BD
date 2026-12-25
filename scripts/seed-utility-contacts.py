"""Idempotently seed/update verified Sylhet electricity offices and bilingual search aliases."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.db import SessionLocal
from app.utility_contacts import seed_sylhet_utilities


def main() -> None:
    with SessionLocal.begin() as db:
        summary = seed_sylhet_utilities(db)
    print(
        "Verified Sylhet utility seed complete:",
        f"offices_created={summary['offices_created']}",
        f"offices_updated={summary['offices_updated']}",
        f"locations_enriched={summary['locations_enriched']}",
        f"directory_places_enriched={summary['directory_places_enriched']}",
    )


if __name__ == "__main__":
    main()
