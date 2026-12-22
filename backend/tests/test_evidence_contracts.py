from datetime import datetime, timedelta

from test_planning_admin import phase as phase

from app.security import now


def test_notice_publication_permissions_and_expiry(phase, monkeypatch):
    client, _, (admin, user, _), _ = phase
    instant = now()
    clock = instant
    monkeypatch.setattr("app.evidence.now", lambda: clock)
    monkeypatch.setattr("app.evidence_service.now", lambda: clock)
    payload = {
        "title": "মেয়াদ যাচাইয়ের নোটিশ",
        "body": "স্বয়ংক্রিয় পরীক্ষার নোটিশ।",
        "publisher": "পরীক্ষার দপ্তর",
        "source_url": "https://example.com/validity.pdf",
        "published_at": instant.isoformat(),
        "valid_from": (instant + timedelta(hours=1)).isoformat(),
        "valid_to": (instant + timedelta(hours=2)).isoformat(),
    }
    collection = "/api/admin/notices"
    assert client.post(collection, json=payload).status_code == 401
    assert client.post(collection, headers=user, json=payload).status_code == 403
    response = client.post(collection, headers=admin, json=payload)
    assert response.status_code == 201, response.text
    created = response.json()
    assert created["status"] == "draft" and not created["verified"]
    detail = "/api/notices/" + created["id"]
    edit = collection + "/" + created["id"]
    assert client.get(detail).status_code == 404
    assert client.put(edit, headers=user, json=payload).status_code == 403
    assert client.post(edit + "/publish", json={"version": 1}).status_code == 401
    assert (
        client.post(edit + "/publish", headers=user, json={"version": 1}).status_code
        == 403
    )
    assert (
        client.post(edit + "/publish", headers=admin, json={"version": 1}).status_code
        == 422
    )
    review = client.post(edit + "/verify", headers=admin, json={"version": 1})
    assert review.json()["verified"] and review.json()["status"] == "draft"
    assert (
        client.post(edit + "/publish", headers=admin, json={"version": 2}).status_code
        == 200
    )
    assert client.get(detail).status_code == 404
    clock = instant + timedelta(hours=1)
    active = client.get(detail).json()
    assert active["status"] == "published" and active["verified"]
    assert active["source_name"] == payload["publisher"]
    assert active["source_url"] == payload["source_url"]
    assert active["published_at_source"] == created["published_at_source"]
    assert set(active).isdisjoint({"created_by", "updated_by", "verified_by"})
    clock = instant + timedelta(hours=2)
    expired = client.get(detail).json()
    assert expired["status"] == "expired"
    assert expired["fetched_at"] is None
    assert (
        client.post(edit + "/publish", headers=admin, json={"version": 3}).status_code
        == 422
    )
    archived = client.post(
        edit + "/withdraw", headers=admin, json={"version": 3, "reason": "উৎস প্রত্যাহার"}
    )
    assert archived.status_code == 200 and archived.json()["status"] == "expired"
    assert client.get(detail).status_code == 404


def test_clash_and_public_coverage_use_the_same_verified_notice(phase):
    client, (parent, child), (admin, user, _), _ = phase
    instant = now()
    start = instant + timedelta(hours=1)
    cutoff = start + timedelta(minutes=30)
    end = start + timedelta(hours=1)
    response = client.post(
        "/api/admin/notices",
        headers=admin,
        json={
            "title": "সময় ও আওতা যাচাই",
            "body": "স্বয়ংক্রিয় পরীক্ষার নোটিশ।",
            "publisher": "পরীক্ষার দপ্তর",
            "source_url": "https://example.com/clash.pdf",
            "valid_to": cutoff.isoformat(),
        },
    )
    assert response.status_code == 201, response.text
    key = response.json()["id"]
    for action, version in (("verify", 1), ("publish", 2)):
        assert (
            client.post(
                f"/api/admin/notices/{key}/{action}",
                headers=admin,
                json={"version": version},
            ).status_code
            == 200
        )
    schedule = client.post(
        "/api/admin/schedules",
        headers=admin,
        json={
            "notice_id": key,
            "location_id": parent,
            "coverage_scope": "entire_administrative_area",
            "starts_at": start.isoformat(),
            "ends_at": end.isoformat(),
        },
    )
    assert schedule.status_code == 201, schedule.text
    query = {"location_id": child, "search": key}
    assert client.get("/api/notices", params=query).json()["total"] == 0
    publish = client.post(
        f"/api/admin/schedules/{schedule.json()['id']}/publish",
        headers=admin,
        json={"version": 1},
    )
    assert publish.status_code == 200
    assert client.get("/api/notices", params=query).json()["total"] == 1
    public = client.get(
        "/api/notices", params=query | {"include_schedule": True}
    ).json()
    preview = public["items"][0]["schedule"]
    assert preview["id"] == schedule.json()["id"]
    assert preview["scope_confirmed"] is True
    assert preview["window_state"] == "upcoming"
    assert datetime.fromisoformat(preview["effective_starts_at"]) == start
    assert datetime.fromisoformat(preview["effective_ends_at"]) == cutoff
    assert datetime.fromisoformat(preview["ends_at"]) == end
    global_row = client.get(
        "/api/notices", params={"search": key, "include_schedule": True}
    ).json()["items"][0]["schedule"]
    assert global_row["scope_confirmed"] is False
    area = client.get("/api/area-overview", params={"location_id": child}).json()
    assert area["verified"] and area["status"] == "published"
    row = area["schedules"]["items"][0]
    assert not row["partial_coverage"] and row["notice"]["id"] == key
    assert row["notice"]["source_name"] == "পরীক্ষার দপ্তর"
    result = client.post(
        "/api/activities/check",
        headers=user,
        json={
            "location_id": child,
            "starts_at": start.isoformat(),
            "ends_at": end.isoformat(),
        },
    ).json()
    assert result["verdict"] == "conflict" and result["affected_minutes"] == 30
    assert (
        result["conflicts"][0]["coverage_confirmed"]
        and result["conflicts"][0]["notice"]["id"] == key
    )
    boundary = client.post(
        "/api/activities/check",
        headers=user,
        json={
            "location_id": child,
            "starts_at": cutoff.isoformat(),
            "ends_at": end.isoformat(),
        },
    ).json()
    assert boundary["verdict"] == "clear" and boundary["affected_minutes"] == 0
