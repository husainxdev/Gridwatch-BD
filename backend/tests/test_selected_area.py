import uuid

from test_dashboard import accounts as accounts

from app.db import SessionLocal
from app.models import Location


def test_selected_area_is_private_persistent_and_independent_of_default(accounts):
    client, (one, two), _, headers = accounts
    alice, bob = headers[:2]
    endpoint = "/api/me/selected-area"
    assert client.get(endpoint).status_code == 401
    assert client.put(endpoint, json={"location_id": one}).status_code == 401
    assert client.get(endpoint, headers=alice).json() == {
        "area": None,
        "unavailable": None,
    }
    saved = "/api/saved-areas/" + one
    assert client.post(saved, headers=alice).status_code == 201
    assert (
        client.put(saved, headers=alice, json={"is_default": True}).status_code == 200
    )
    assert client.get(endpoint, headers=alice).json()["area"]["id"] == one
    picked = client.put(endpoint, headers=alice, json={"location_id": two})
    assert picked.status_code == 200
    assert picked.json()["area"]["id"] == two
    assert client.get(endpoint, headers=alice).json()["area"]["id"] == two
    assert client.get(endpoint, headers=bob).json()["area"] is None
    assert client.get("/api/saved-areas", headers=alice).json()["items"][0][
        "is_default"
    ]
    with SessionLocal.begin() as db:
        db.get(Location, uuid.UUID(two)).verification_status = "unverified"
    assert (
        client.put(endpoint, headers=alice, json={"location_id": two}).status_code
        == 422
    )
    assert client.get(endpoint, headers=alice).json() == {
        "area": None,
        "unavailable": "selected",
    }
