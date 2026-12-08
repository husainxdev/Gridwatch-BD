import json
from datetime import timedelta
from uuid import UUID

from sqlalchemy import event, select
from test_dashboard import accounts as accounts

from app.db import SessionLocal, engine
from app.models import Location, Notice, NoticeFeedCache, User
from app.notice_feed import run_once
from app.security import now

MANAGE = "/api/admin/managed-notices"
SOURCE = "https://example.com/test-ward-feed.json"


def form(area):
    instant = now()
    return {
        "location_id": area,
        "title": "পরীক্ষার বিদ্যুৎ নোটিশ",
        "body": "শুধু বিচ্ছিন্ন পরীক্ষার জন্য নোটিশ।",
        "publisher": "পরীক্ষার উৎস",
        "source_url": "https://example.com/test-original-notice",
        "starts_at": (instant + timedelta(hours=2)).isoformat(),
        "ends_at": (instant + timedelta(hours=3)).isoformat(),
    }


def grant_admin(people):
    with SessionLocal.begin() as db:
        db.get(User, UUID(people[0]["user"]["id"])).role = "admin"


def test_admin_form_validates_and_publishes_atomically(accounts):
    client, areas, people, headers = accounts
    grant_admin(people)
    fields = form(areas[0])
    assert client.post(MANAGE, headers=headers[1], json=fields).status_code == 403
    assert (
        client.post(
            MANAGE, headers=headers[0], json=fields | {"ends_at": fields["starts_at"]}
        ).status_code
        == 422
    )
    assert (
        client.post(
            MANAGE,
            headers=headers[0],
            json=fields | {"source_url": None, "verified": True},
        ).status_code
        == 422
    )
    assert (
        client.post(
            MANAGE, headers=headers[0], json=fields | {"publication": "published"}
        ).status_code
        == 422
    )
    response = client.post(
        MANAGE, headers=headers[0], json=fields | {"source_url": None}
    )
    assert response.status_code == 201, response.text
    draft = response.json()
    assert draft["source_url"] == "" and not draft["verified"]
    assert client.get("/api/notices/" + draft["id"]).status_code == 404
    update = fields | {
        "verified": True,
        "publication": "published",
        "version": draft["version"],
        "schedule_version": draft["managed_schedule"]["version"],
    }
    response = client.put(MANAGE + "/" + draft["id"], headers=headers[0], json=update)
    assert response.status_code == 200, response.text
    notice = response.json()
    assert notice["managed_schedule"]["location_id"] == areas[0]
    assert (
        client.get("/api/notices", params={"location_id": areas[0]}).json()["items"][0][
            "id"
        ]
        == notice["id"]
    )
    assert (
        client.get("/api/notices", params={"location_id": areas[1]}).json()["items"]
        == []
    )
    copied = client.post(
        MANAGE + "/" + notice["id"] + "/duplicate",
        headers=headers[0],
        json={"version": notice["version"]},
    )
    assert copied.status_code == 201
    assert copied.json()["status"] == "draft" and not copied.json()["verified"]
    changes = client.get(
        "/api/admin/list/audit", params={"search": notice["id"]}, headers=headers[0]
    ).json()
    assert any(
        row["actor_name"] == people[0]["user"]["display_name"]
        for row in changes["items"]
    )


def test_public_cache_hits_and_invalidates_on_unpublish(accounts):
    client, areas, people, headers = accounts
    grant_admin(people)
    notice = client.post(
        MANAGE,
        headers=headers[0],
        json=form(areas[0])
        | {
            "verified": True,
            "publication": "published",
        },
    ).json()
    path = f"/api/notices/{notice['id']}"
    assert client.get(path).status_code == 200
    statements = []

    def capture(conn, cursor, statement, parameters, context, executemany):
        statements.append(statement)

    event.listen(engine, "before_cursor_execute", capture)
    try:
        assert client.get(path).status_code == 200
        assert statements == []
    finally:
        event.remove(engine, "before_cursor_execute", capture)
    assert (
        client.post(
            f"/api/admin/notices/{notice['id']}/withdraw",
            headers=headers[0],
            json={
                "version": notice["version"],
                "reason": "পরীক্ষার জন্য প্রকাশ বন্ধ করা হয়েছে",
            },
        ).status_code
        == 200
    )
    assert client.get(path).status_code == 404


def test_failed_feed_keeps_last_success_draft_and_marks_failed(accounts, caplog):
    client, areas, _, _ = accounts
    area_id = UUID(areas[0])
    record = form(areas[0])
    record.pop("location_id")
    payload = json.dumps({"items": [record | {"external_id": "test-1"}]}).encode()
    with SessionLocal() as db:
        area = db.get(Location, area_id)
        slug = area.slug
        assert run_once(db, SOURCE, slug, lambda _: payload)
        assert run_once(db, SOURCE, slug, lambda _: payload)
        cache = db.get(NoticeFeedCache, (SOURCE, area_id))
        last_at = cache.fetched_at
        draft_id = UUID(cache.imports["test-1"]["notice_id"])
        assert (
            db.scalar(
                select(Notice)
                .where(Notice.source_url == record["source_url"])
                .order_by(Notice.created_at.desc())
            ).id
            == draft_id
        )
        assert db.get(Notice, draft_id).lifecycle == "draft"

        def unavailable(_):
            raise TimeoutError("controlled test failure")

        assert run_once(db, SOURCE, slug, unavailable) is False
        cache = db.get(NoticeFeedCache, (SOURCE, area_id))
        assert (
            cache.fetched_at == last_at
            and cache.payload["items"][0]["title"] == record["title"]
        )
        assert db.get(Notice, draft_id).fetched_at == last_at
    status = client.get("/api/notices", params={"location_id": area_id}).json()[
        "source_status"
    ]
    assert status["state"] == "fetch_failed"
    assert status["last_successful_check_at"] is not None
    assert "Notice feed check failed: TimeoutError" in caplog.text
