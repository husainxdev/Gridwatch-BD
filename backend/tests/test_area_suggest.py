import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import SessionLocal, get_db
from app.location_catalog import import_catalog
from app.main import app

client = TestClient(app)


@pytest.mark.parametrize(
    ("entered", "normalized"),
    [
        ("ওয়ার্ড ১", "ward 1"),
        ("ওয়ার্ড ০০১", "ward 1"),
        ("Ward-01", "ward 1"),
        ("  WARD    0001  ", "ward 1"),
        ("১ নম্বর ওয়ার্ড", "ward 1"),
        ("০১ নং ওয়ার্ড", "ward 1"),
        ("ওয়া\u200cর্ড ০১", "ward 1"),
        ("ＷＡＲＤ ０１", "ward 1"),
        ("SiLhEt", "sylhet"),
        ("Silet", "sylhet"),
        (" সিলেট , ওয়ার্ড ১১ ", "সিলেট ward 11"),
        ("০", "0"),
        ("  ,  ", ""),
    ],
)
def test_normalization(entered, normalized):
    with SessionLocal() as db:
        assert (
            db.scalar(text("SELECT area_suggest_normalize(:query)"), {"query": entered})
            == normalized
        )


@pytest.fixture(scope="module")
def catalog():
    with SessionLocal() as db:
        import_catalog(db)
        app.dependency_overrides[get_db] = lambda: db
        try:
            yield
        finally:
            app.dependency_overrides.pop(get_db, None)
            db.rollback()


def test_drawer_browse_routes_work_for_guest(catalog):
    roots = client.get(
        "/api/locations", params={"roots_only": "true", "page_size": 100}
    )
    assert roots.status_code == 200, roots.text
    division = next(
        row for row in roots.json()["items"] if row["slug"] == "sylhet-division"
    )
    children = client.get(
        f"/api/locations/{division['id']}/children", params={"page_size": 100}
    )
    assert children.status_code == 200, children.text
    assert any(row["kind"] == "district" for row in children.json()["items"])


@pytest.mark.parametrize(
    ("query", "slug"),
    [
        ("ওয়ার্ড ১", "sylhet-city-ward-01"),
        ("Ward 01", "sylhet-city-ward-01"),
        ("ward 1", "sylhet-city-ward-01"),
        ("  WARD-００１ ", "sylhet-city-ward-01"),
        ("১ নম্বর ওয়ার্ড", "sylhet-city-ward-01"),
        ("সিলেট ওয়ার্ড ০০১", "sylhet-city-ward-01"),
        ("sylhet ward 01", "sylhet-city-ward-01"),
        ("ওয়ার্ড ১১", "sylhet-city-ward-11"),
    ],
)
def test_exact_ward_and_ancestors(catalog, query, slug):
    response = client.get("/api/areas/suggest", params={"q": query})
    assert response.status_code == 200, response.text
    first = response.json()["items"][0]
    assert first["area"]["slug"] == slug
    assert first["match"] == "exact"
    assert [area["kind"] for area in first["ancestors"]] == [
        "division",
        "district",
        "city_corporation",
    ]


@pytest.mark.parametrize(
    ("query", "classification"),
    [
        ("স", "prefix"),
        ("sy", "prefix"),
        ("সি", "prefix"),
        ("sylhet", "exact"),
        ("সিলেট", "exact"),
        ("sylht", "fuzzy"),
    ],
)
def test_first_character_and_rank_tiers(catalog, query, classification):
    response = client.get("/api/areas/suggest", params={"q": query, "limit": 2})
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    assert 0 < len(items) <= 2
    if query in {"সি", "sylhet"}:
        assert "সিলেট" in items[0]["area"]["name_bn"]
    assert items[0]["match"] == classification
    assert all(row["area"]["verification_status"] == "verified" for row in items)


@pytest.mark.parametrize("query", ["", "  ", "ওয়ার্ড ৯৯৯", "zzzxxy-not-available"])
def test_no_suggestions(catalog, query):
    response = client.get("/api/areas/suggest", params={"q": query})
    assert response.status_code == 200
    assert response.json() == {"items": []}


@pytest.mark.parametrize("limit", [0, 9, 100])
def test_limit_is_bounded(limit):
    assert (
        client.get("/api/areas/suggest", params={"q": "স", "limit": limit}).status_code
        == 422
    )


def test_selected_city_wins_between_exact_ward_matches(catalog):
    from app.models import Location

    db = app.dependency_overrides[get_db]()
    first = client.get("/api/areas/suggest", params={"q": "Ward 1"}).json()["items"][0]
    original = db.get(Location, first["area"]["id"])
    city = Location(
        name_bn="নমুনা সিটি কর্পোরেশন",
        parent_id=db.get(Location, original.parent_id).parent_id,
        slug="fixture-suggestion-city",
        kind="city_corporation",
        verification_status="verified",
        source_url="https://example.com/",
        verified_at=original.verified_at,
    )
    db.add(city)
    db.flush()
    ward = Location(
        name_bn=original.name_bn,
        name_en=original.name_en,
        aliases=["ওয়ার্ড ১", "ward 1"],
        parent_id=city.id,
        slug="fixture-suggestion-ward",
        kind="ward",
        verification_status="verified",
        source_url=city.source_url,
        verified_at=original.verified_at,
    )
    db.add(ward)
    db.flush()
    result = client.get(
        "/api/areas/suggest",
        params={"q": "ওয়ার্ড ১", "selected_area": str(ward.id)},
    )
    assert result.status_code == 200
    assert result.json()["items"][0]["area"]["slug"] == ward.slug
    qualified = client.get(
        "/api/areas/suggest",
        params={"q": "সিলেট ওয়ার্ড ১", "selected_area": str(ward.id)},
    )
    # Do not attribute another city's ward to Sylhet.
    assert qualified.json()["items"][0]["area"]["slug"] == original.slug


@pytest.mark.parametrize("query", ["WARD 01 SYLHET", "sylht WaDr 01", "০১ ওয়ার্ড সিলেট"])
def test_reordered_or_misspelled_ward_keeps_exact_number(catalog, query):
    response = client.get("/api/areas/suggest", params={"q": query})
    assert response.status_code == 200
    assert response.json()["items"][0]["area"]["slug"] == "sylhet-city-ward-01"
