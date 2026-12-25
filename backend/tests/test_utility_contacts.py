"""Acceptance tests for Sylhet utility contact mappings, bilingual search, tel: links, and idempotent seeding."""

import uuid

from fastapi.testclient import TestClient

from app.main import app
from app.models import DirectoryPlace, ElectricityOffice, Location
from app.utility_contacts import (
    SYLHET_UTILITY_CONTACTS,
    search_utility_contacts,
    seed_sylhet_utilities,
)


def test_all_verified_sylhet_utility_numbers_and_tel_links_present():
    by_id = {item["id"]: item for item in SYLHET_UTILITY_CONTACTS}

    # Existing IDs preserved
    for preserved_id in ("bpdb", "palli", "ambarkhana", "pbs1-hq", "pbs2-hq"):
        assert preserved_id in by_id

    expected_numbers = {
        # National
        "power-division": ["16999"],
        "palli": ["16899"],
        "pgcb": ["02-226600969"],
        # BPDB Sylhet
        "bpdb-sylhet-ce": ["01755-582412"],
        "bpdb-snd1-xen": ["01755-582335"],
        "ambarkhana": ["02997700427", "01786-958120"],
        "bpdb-mirzajangal": ["0821-717037"],
        "bpdb-snd4-xen": ["01766-675044"],
        # Sylhet PBS-1
        "pbs1-hq": ["01769-401877"],
        "pbs1-dakshin-surma": ["01769-401886"],
        "pbs1-golapganj": ["01769-401870"],
        "pbs1-beanibazar": ["01769-401869"],
        "pbs1-osmani-nagar": ["01769-401872"],
        "pbs1-bishwanath": ["01769-401873"],
        "pbs1-zakiganj": ["01769-401871"],
        "pbs1-fenchuganj": ["01769-401874"],
        "pbs1-balaganj": ["01769-401875"],
        # Sylhet PBS-2
        "pbs2-hq": ["01769-401895"],
        "pbs2-gowainghat": ["01769-401896"],
        "pbs2-shiber-bazar": ["01769-401898"],
        "pbs2-gachbari": ["01769-401900"],
        "pbs2-kanaighat": ["01769-400802"],
        "pbs2-companiganj": ["01769-400803"],
        "pbs2-salutikor": ["01769-401897"],
    }

    for contact_id, numbers in expected_numbers.items():
        record = by_id[contact_id]
        assert [p["number"] for p in record["phones"]] == numbers
        for phone_entry in record["phones"]:
            assert phone_entry["tel"].startswith("tel:")
            assert phone_entry["tel"].removeprefix("tel:").isdigit()


def test_searching_golapganj_bn_and_en_resolves_to_sylhet_pbs1():
    with TestClient(app) as client:
        for query in ("গোলাপগঞ্জ", "Golapganj", "golapganj"):
            resp = client.get("/api/utility-contacts", params={"q": query})
            assert resp.status_code == 200
            payload = resp.json()
            assert "বিদ্যুৎ বিলে" in payload["boundary_note_bn"]
            assert payload["total"] >= 1
            top = payload["items"][0]
            assert top["id"] == "pbs1-golapganj"
            assert top["provider_en"] == "Sylhet PBS-1"
            assert top["phones"] == [
                {"number": "01769-401870", "tel": "tel:01769401870"}
            ]


def test_searching_ambarkhana_resolves_to_bpdb_sylhet_snd1():
    with TestClient(app) as client:
        for query in ("আম্বরখানা", "Ambarkhana"):
            resp = client.get("/api/utility-contacts", params={"q": query})
            assert resp.status_code == 200
            payload = resp.json()
            assert payload["total"] >= 2
            top = payload["items"][0]
            assert top["provider_en"] == "BPDB Sylhet S&D-1"
            returned_ids = {item["id"] for item in payload["items"]}
            assert {"ambarkhana", "bpdb-snd1-xen"}.issubset(returned_ids)


def test_bilingual_search_covers_pbs1_pbs2_and_bpdb_localities():
    cases = [
        ("দক্ষিণ সুরমা", "pbs1-dakshin-surma", "01769-401886"),
        ("Dakshin Surma", "pbs1-dakshin-surma", "01769-401886"),
        ("Beanibazar", "pbs1-beanibazar", "01769-401869"),
        ("বিয়ানীবাজার", "pbs1-beanibazar", "01769-401869"),
        ("Osmani Nagar", "pbs1-osmani-nagar", "01769-401872"),
        ("Gowainghat", "pbs2-gowainghat", "01769-401896"),
        ("Shiber Bazar", "pbs2-shiber-bazar", "01769-401898"),
        ("Gachbari", "pbs2-gachbari", "01769-401900"),
        ("Kanaighat", "pbs2-kanaighat", "01769-400802"),
        ("Companiganj", "pbs2-companiganj", "01769-400803"),
        ("Salutikor", "pbs2-salutikor", "01769-401897"),
        ("Mirzajangal", "bpdb-mirzajangal", "0821-717037"),
        ("PGCB", "pgcb", "02-226600969"),
    ]
    for query, expected_id, expected_phone in cases:
        results = search_utility_contacts(query)
        assert results, f"No match for {query}"
        assert results[0]["id"] == expected_id
        assert results[0]["phones"][0]["number"] == expected_phone


def test_seed_sylhet_utilities_preserves_existing_ids_and_enriches_aliases():
    existing_office_id = uuid.uuid4()
    existing_office = ElectricityOffice(
        id=existing_office_id,
        name_bn="পুরোনো নাম",
        name_en="Sylhet Palli Bidyut Samity-1 (Sylhet PBS-1)",
        source_url="https://pbs1.sylhet.gov.bd/",
        is_active=True,
    )
    golapganj_loc_id = uuid.uuid4()
    golapganj_loc = Location(
        id=golapganj_loc_id,
        name_bn="গোলাপগঞ্জ",
        name_en=None,
        kind="upazila",
        slug="directory-golapganj",
        aliases=["গোলাপগঞ্জ", "sylhet golapganj"],
        verification_status="verified",
    )

    added = []

    class _FakeScalars:
        def __init__(self, items):
            self._items = items

        def all(self):
            return list(self._items)

    class _FakeSession:
        def scalar(self, stmt):
            sql = str(stmt)
            if "electricity_offices" in sql:
                for item in [existing_office, *added]:
                    if (
                        isinstance(item, ElectricityOffice)
                        and item.name_en == existing_office.name_en
                    ):
                        existing_office_match = item
                        break
                else:
                    existing_office_match = None
                # Match only the pre-existing PBS-1 office on its first lookup
                if (
                    existing_office_match
                    and not getattr(self, "_matched_pbs1", False)
                    and len(added) == 6
                ):
                    self._matched_pbs1 = True
                    return existing_office
            return None

        def scalars(self, stmt):
            sql = str(stmt)
            if "FROM locations" in sql:
                return _FakeScalars([golapganj_loc])
            if "FROM directory_places" in sql:
                return _FakeScalars([])
            return _FakeScalars([])

        def add(self, obj):
            added.append(obj)

        def flush(self):
            return None

    assert DirectoryPlace.__tablename__ == "directory_places"
    summary = seed_sylhet_utilities(_FakeSession())
    assert existing_office.id == existing_office_id
    assert golapganj_loc.id == golapganj_loc_id
    assert golapganj_loc.name_en is None
    assert "Golapganj" in golapganj_loc.aliases
    assert summary["locations_enriched"] == 1
