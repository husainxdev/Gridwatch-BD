import re
import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import SessionLocal
from app.main import app
from app.models import EvidenceAudit, User


def register(client):
    response = client.post(
        "/api/auth/register",
        json={
            "email": f"{uuid.uuid4().hex}@example.com",
            "password": "test-password",
            "display_name": "নমুনা অ্যাকাউন্ট",
        },
    )
    assert response.status_code == 201
    data = response.json()
    return uuid.UUID(data["user"]["id"]), {
        "Authorization": f"Bearer {data['access_token']}"
    }


def test_admin_routes_reject_anonymous_and_normal_accounts():
    client = TestClient(app)
    _, headers = register(client)
    checked = []
    parameters = {
        "entity": "notices",
        "action": "publish",
    }
    for path, operations in app.openapi()["paths"].items():
        for method, operation in operations.items():
            if not path.startswith("/api/admin") and not operation.get(
                "operationId", ""
            ).startswith("admin_"):
                continue
            endpoint = re.sub(
                r"{([^}]+)}",
                lambda match: parameters.get(match[1], str(uuid.uuid4())),
                path,
            )
            for authorization, status in (({}, 401), (headers, 403)):
                response = client.request(
                    method.upper(), endpoint, headers=authorization, json={}
                )
                assert response.status_code == status, (method, path, response.text)
            checked.append((method, path))
    assert len(checked) >= 20


def test_admin_grant_is_audited_once():
    client = TestClient(app)
    admin, headers = register(client)
    target, _ = register(client)
    with SessionLocal.begin() as db:
        db.get(User, admin).role = "admin"
        assert db.get(User, target).role == "user"
    for _ in range(2):
        response = client.put(f"/api/admin/users/{target}/admin-role", headers=headers)
        assert response.json() == {"role": "admin"}
    with SessionLocal() as db:
        audits = db.scalars(
            select(EvidenceAudit).where(EvidenceAudit.entity_id == target)
        ).all()
        assert len(audits) == 1
        assert audits[0].actor_id == admin
        assert audits[0].snapshot == {"role": {"before": "user", "after": "admin"}}
