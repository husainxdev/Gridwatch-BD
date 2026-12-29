import uuid

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.main import app
from app.models import User
from app.search_metrics import SearchMetrics


def test_review_queue():
    client = TestClient(app)
    body = dict(reason="missing", area="Test ward 2", district="সিলেট")
    path = "/api/areas/feedback"
    admin = "/api/admin/area-feedback"
    assert client.post(path, json=body).status_code == 401
    result = client.post(
        "/api/auth/register",
        json={
            "email": f"{uuid.uuid4().hex}@example.com",
            "password": "dummy-password",
            "display_name": "Dummy",
        },
    ).json()
    headers = {"Authorization": "Bearer " + result["access_token"]}
    assert (
        client.post(
            path, json=body | {"area": "Test ০১৭১২৩৪৫৬৭৮"}, headers=headers
        ).status_code
        == 422
    )
    assert client.post(path, json=body, headers=headers).status_code == 201
    assert client.post(path, json=body, headers=headers).status_code == 429
    assert client.get(admin, headers=headers).status_code == 403
    with SessionLocal() as db:
        db.get(User, uuid.UUID(result["user"]["id"])).role = "admin"
        db.commit()
    row = next(
        item
        for item in client.get(admin, headers=headers).json()
        if item["area"] == body["area"]
    )
    assert "actor_id" not in row
    url = admin + "/" + row["id"] + "/review"
    assert client.post(url, headers=headers).status_code == 200
    assert client.post(url, headers=headers).status_code == 404


def test_metrics(caplog):
    m = SearchMetrics()
    for _ in range(4):
        m.record(0.05, error=True)
    m.record(0.05, empty=True)
    assert m.snapshot() == dict(requests=5, errors=4, no_match=1, mean_ms=50)
    assert caplog.messages == ["area_search repeated failures"]
