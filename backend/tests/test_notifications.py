from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from uuid import UUID

import pytest
from test_dashboard import accounts as accounts

from app.db import SessionLocal
from app.models import User
from app.security import now


@pytest.fixture
def setup(accounts):
    client, areas, people, headers = accounts
    with SessionLocal.begin() as db:
        db.get(User, UUID(people[0]["user"]["id"])).role = "admin"
    for user, area in [(1, 0), (2, 0), (3, 1)]:
        result = client.put(
            "/api/me/selected-area",
            headers=headers[user],
            json={"location_id": areas[area]},
        )
        assert result.status_code == 200
    notice = client.post(
        "/api/admin/notices",
        headers=headers[0],
        json={
            "title": "নোটিফিকেশন পরীক্ষার নোটিশ",
            "body": "কেবল পরীক্ষার জন্য তৈরি নোটিশ।",
            "publisher": "পরীক্ষার উৎস",
            "source_url": "https://example.com/fictional-notification-source",
        },
    ).json()
    for action, version in [("verify", 1), ("publish", 2)]:
        response = client.post(
            f"/api/admin/notices/{notice['id']}/{action}",
            headers=headers[0],
            json={"version": version},
        )
        assert response.status_code == 200, response.text
    return client, areas, headers, notice


def prepare_schedule(setup):
    client, areas, headers, notice = setup
    start = now() + timedelta(hours=6)
    payload = {
        "location_id": areas[0],
        "notice_id": notice["id"],
        "starts_at": start.isoformat(),
        "ends_at": (start + timedelta(hours=2)).isoformat(),
    }
    response = client.post("/api/admin/schedules", headers=headers[0], json=payload)
    assert response.status_code == 201, response.text
    return response.json(), payload


def publish(setup, schedule):
    client, _, headers, _ = setup
    return client.post(
        f"/api/admin/schedules/{schedule['id']}/publish",
        headers=headers[0],
        json={"version": schedule["version"]},
    )


def inbox(setup, user=1):
    client, _, headers, _ = setup
    response = client.get("/api/notifications", headers=headers[user])
    assert response.status_code == 200, response.text
    return response.json()


def test_new_verified_notice_only_after_scoped_publication_and_dedupes(setup):
    client, areas, headers, notice = setup
    schedule, payload = prepare_schedule(setup)
    assert inbox(setup)["total"] == 0
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: publish(setup, schedule), range(2)))
    assert sorted(result.status_code for result in results) == [200, 409]
    row = inbox(setup)["items"][0]
    assert row["kinds"] == ["new_notice"]
    assert row["notice_id"] == notice["id"] and row["location_id"] == areas[0]
    detail = f"/api/notifications/{row['id']}/notice"
    assert client.get(detail, headers=headers[1]).json()["id"] == notice["id"]
    assert client.get(detail, headers=headers[3]).status_code == 404
    assert inbox(setup, user=3)["total"] == 0
    assert inbox(setup)["unread"] == 1
    assert (
        client.post(
            f"/api/notifications/{row['id']}/read", headers=headers[3]
        ).status_code
        == 404
    )
    assert (
        client.post(f"/api/notifications/{row['id']}/read", headers=headers[1]).json()[
            "unread"
        ]
        == 0
    )
    republish = next(result.json() for result in results if result.status_code == 200)
    assert publish(setup, republish).status_code == 200
    duplicate = client.post(
        "/api/admin/schedules", headers=headers[0], json=payload
    ).json()
    assert publish(setup, duplicate).status_code == 200
    assert inbox(setup)["total"] == 1
    assert inbox(setup)["unread"] == 0


def test_time_change_writes_distinct_event_and_honors_area_preferences(setup):
    client, areas, headers, _ = setup
    schedule, payload = prepare_schedule(setup)
    posted = publish(setup, schedule).json()
    preferences = {"new_notice": True, "time_changed": False, "task_clash": True}
    assert (
        client.put(
            f"/api/notifications/settings/{areas[0]}",
            headers=headers[2],
            json=preferences,
        ).json()
        == preferences
    )
    assert client.get(
        f"/api/notifications/settings/{areas[1]}", headers=headers[2]
    ).json()["time_changed"]
    payload["ends_at"] = (now() + timedelta(hours=9)).isoformat()
    revised = client.put(
        f"/api/admin/schedules/{posted['id']}",
        headers=headers[0],
        json=payload | {"version": posted["version"]},
    )
    assert revised.status_code == 200, revised.text
    assert inbox(setup)["total"] == 1
    assert publish(setup, revised.json()).status_code == 200
    assert [row["kinds"] for row in inbox(setup)["items"]] == [
        ["time_changed"],
        ["new_notice"],
    ]
    assert [row["kinds"] for row in inbox(setup, user=2)["items"]] == [["new_notice"]]
    assert (
        client.post("/api/notifications/read-all", headers=headers[1]).json()["unread"]
        == 0
    )
    assert inbox(setup, user=2)["unread"] == 1


def test_task_clash_is_merged_and_task_saved_after_publication_alerts(setup):
    client, areas, headers, _ = setup
    schedule, payload = prepare_schedule(setup)

    def save(user):
        return client.post(
            "/api/activities",
            headers=headers[user],
            json={
                "location_id": areas[0],
                "starts_at": payload["starts_at"],
                "ends_at": payload["ends_at"],
                "title": "পরীক্ষার সংরক্ষিত কাজ",
            },
        )

    assert save(1).status_code == 201
    assert publish(setup, schedule).status_code == 200
    assert [row["kinds"] for row in inbox(setup)["items"]] == [
        ["new_notice", "task_clash"]
    ]
    assert inbox(setup, user=2)["items"][0]["kinds"] == ["new_notice"]
    assert (
        client.post("/api/notifications/read-all", headers=headers[2]).json()["unread"]
        == 0
    )
    assert save(2).status_code == 201
    assert inbox(setup, user=2)["items"][0]["kinds"] == ["new_notice", "task_clash"]
    assert inbox(setup, user=2)["unread"] == 1
    assert (
        client.post("/api/notifications/read-all", headers=headers[2]).json()["unread"]
        == 0
    )
    assert save(2).status_code == 201
    assert inbox(setup, user=2)["unread"] == 0
    assert inbox(setup, user=2)["total"] == 1


def test_notified_user_can_read_notice_of_future_valid_window(setup):
    from app.models import Notice

    client, _, headers, notice = setup
    with SessionLocal.begin() as db:
        db.get(Notice, UUID(notice["id"])).valid_from = now() + timedelta(hours=5)
    schedule, _ = prepare_schedule(setup)
    assert publish(setup, schedule).status_code == 200
    item = inbox(setup)["items"][0]
    assert client.get(f"/api/notices/{notice['id']}").status_code == 404
    response = client.get(f"/api/notifications/{item['id']}/notice", headers=headers[1])
    assert response.status_code == 200
    assert (
        response.json()["source_url"]
        == "https://example.com/fictional-notification-source"
    )


def test_saved_area_receives_verified_notice(setup):
    client, areas, headers, _ = setup
    response = client.post(f"/api/saved-areas/{areas[0]}", headers=headers[3])
    assert response.is_success, response.text
    schedule, _ = prepare_schedule(setup)
    assert publish(setup, schedule).status_code == 200
    assert inbox(setup, user=3)["items"][0]["location_id"] == areas[0]


def test_email_opt_in_delivery_and_disable(setup, monkeypatch):
    from app import alert_email

    client, _, headers, _ = setup
    path = "/api/alert-channels/email"
    sent = []
    monkeypatch.setattr(alert_email, "configured", lambda: True)
    monkeypatch.setattr(alert_email, "send_email", lambda *args: sent.append(args))
    assert client.get(path, headers=headers[1]).json()["enabled"] is False
    assert client.post(path + "/request", headers=headers[1]).status_code == 200
    token = sent[0][2].split("কোডটি লিখুন: ")[1].splitlines()[0]
    assert client.post(path + "/request", headers=headers[1]).status_code == 429
    assert (
        client.post(
            path + "/confirm", headers=headers[2], json={"code": token}
        ).status_code
        == 400
    )
    assert (
        client.post(path + "/confirm", headers=headers[1], json={"code": token}).json()[
            "enabled"
        ]
        is True
    )
    schedule, payload = prepare_schedule(setup)
    published = publish(setup, schedule)
    assert published.status_code == 200
    assert alert_email.deliver_one() is True
    assert alert_email.deliver_one() is False
    assert len(sent) == 2
    assert sent[0][0] == sent[1][0]
    assert sent[1][3].startswith("gridwatch-notice-")
    payload["ends_at"] = (now() + timedelta(hours=10)).isoformat()
    updated = client.put(
        f"/api/admin/schedules/{schedule['id']}",
        headers=headers[0],
        json=payload | {"version": published.json()["version"]},
    )
    assert updated.status_code == 200, updated.text
    assert publish(setup, updated.json()).status_code == 200
    assert client.delete(path, headers=headers[1]).json()["enabled"] is False
    assert alert_email.deliver_one() is True
    assert len(sent) == 2


def test_push_consent_scope_and_delivery(setup, monkeypatch):
    import base64

    from app import alert_push

    client, _, headers, _ = setup
    path = "/api/alert-channels/push"
    sent = []
    monkeypatch.setattr(alert_push, "configured", lambda: True)
    monkeypatch.setattr(
        alert_push, "send_push", lambda sub, nid: sent.append((sub.id, nid)) or 201
    )
    body = {
        "endpoint": "https://fcm.googleapis.com/fcm/send/test-isolated",
        "keys": {
            "p256dh": base64.urlsafe_b64encode(bytes([4]) + b"x" * 64).decode(),
            "auth": base64.urlsafe_b64encode(b"x" * 16).decode(),
        },
    }
    assert client.post(path + "/subscribe", json=body).status_code == 401
    assert (
        client.post(
            path + "/subscribe",
            headers=headers[1],
            json=body | {"endpoint": "https://127.0.0.1/private"},
        ).status_code
        == 422
    )
    assert (
        client.post(path + "/subscribe", headers=headers[1], json=body).status_code
        == 200
    )
    assert (
        client.post(path + "/subscribe", headers=headers[2], json=body).status_code
        == 409
    )
    endpoint = {"endpoint": body["endpoint"]}
    assert client.post(path + "/status", headers=headers[2], json=endpoint).json() == {
        "enabled": False
    }
    assert (
        client.post(
            path + "/unsubscribe", headers=headers[2], json=endpoint
        ).status_code
        == 200
    )
    assert client.post(path + "/status", headers=headers[1], json=endpoint).json() == {
        "enabled": True
    }
    schedule, _ = prepare_schedule(setup)
    assert publish(setup, schedule).status_code == 200
    assert alert_push.deliver_one() is True
    assert alert_push.deliver_one() is False
    assert len(sent) == 1
    assert (
        client.post(
            path + "/unsubscribe", headers=headers[1], json=endpoint
        ).status_code
        == 200
    )
    assert client.post(path + "/status", headers=headers[1], json=endpoint).json() == {
        "enabled": False
    }
    assert (
        client.post(path + "/subscribe", headers=headers[1], json=body).status_code
        == 200
    )
    payload = {
        "location_id": setup[1][0],
        "notice_id": setup[3]["id"],
        "starts_at": (now() + timedelta(hours=8)).isoformat(),
        "ends_at": (now() + timedelta(hours=10)).isoformat(),
    }
    revised = client.put(
        f"/api/admin/schedules/{schedule['id']}",
        headers=headers[0],
        json=payload | {"version": 2},
    )
    assert revised.status_code == 200, revised.text
    assert publish(setup, revised.json()).status_code == 200
    monkeypatch.setattr(alert_push, "send_push", lambda sub, nid: 410)
    assert alert_push.deliver_one() is True
    assert client.post(path + "/status", headers=headers[1], json=endpoint).json() == {
        "enabled": False
    }
