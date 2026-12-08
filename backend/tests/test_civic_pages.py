from datetime import datetime, timedelta
from uuid import uuid4

from test_dashboard import accounts as accounts
from test_managed_notices import MANAGE, form, grant_admin

from app.planning import DHAKA
from app.security import now


def test_guest_report_is_idempotent_and_outside_personal_history(accounts):
    client, areas, _, headers = accounts
    payload = {
        "location_id": areas[0],
        "kind": "power_off",
        "device_id": str(uuid4()),
        "idempotency_key": str(uuid4()),
    }
    first = client.post("/api/reports/guest", json=payload)
    assert first.status_code == 201, first.text
    assert "user_id" not in first.json()
    assert (
        client.post("/api/reports/guest", json=payload).json()["id"]
        == first.json()["id"]
    )
    assert (
        client.post(
            "/api/reports/guest", json=payload | {"idempotency_key": str(uuid4())}
        ).status_code
        == 429
    )
    pulse = client.get("/api/reports/pulse", params={"location_id": areas[0]}).json()
    assert pulse["recent"]["without_power"] == 1
    assert pulse["without_power_by_interval"] == [0, 0, 0, 0, 0, 1]
    assert client.get("/api/me/reports", headers=headers[0]).json()["total"] == 0


def test_revised_notice_exposes_previous_window_and_accepts_private_feedback(accounts):
    client, areas, people, headers = accounts
    grant_admin(people)
    fields = form(areas[0]) | {"verified": True, "publication": "published"}
    original = client.post(MANAGE, headers=headers[0], json=fields)
    assert original.status_code == 201, original.text
    published = original.json()
    path = MANAGE + "/" + published["id"]
    next_end = datetime.fromisoformat(fields["ends_at"]) + timedelta(hours=1)
    revision = client.put(
        path,
        headers=headers[0],
        json=fields
        | {
            "ends_at": next_end.isoformat(),
            "version": published["version"],
            "schedule_version": published["managed_schedule"]["version"],
        },
    )
    assert revision.status_code == 200, revision.text
    page = client.get(
        "/api/notices", params={"location_id": areas[0], "include_schedule": "true"}
    )
    item = next(
        notice for notice in page.json()["items"] if notice["id"] == published["id"]
    )
    assert datetime.fromisoformat(
        item["schedule"]["previous_ends_at"]
    ) == datetime.fromisoformat(fields["ends_at"])
    assert datetime.fromisoformat(item["schedule"]["ends_at"]) == next_end
    history = item["schedule"]["history"]
    assert history[0]["change_type"] == "extended"
    assert datetime.fromisoformat(history[0]["new_ends_at"]) == next_end
    assert "actor_id" not in history[0]
    feedback = f"/api/notices/{published['id']}/feedback"
    assert client.post(feedback, json={"reason": "time"}).status_code == 401
    assert (
        client.post(
            feedback, json={"reason": "time", "note": "সময় মেলেনি।"}, headers=headers[1]
        ).status_code
        == 201
    )
    assert (
        client.post(feedback, json={"reason": "time"}, headers=headers[1]).status_code
        == 429
    )
    audit = client.get(
        "/api/admin/list/audit", params={"search": published["id"]}, headers=headers[0]
    )
    assert any(
        row["action"] == "feedback" and row["snapshot"]["reason"] == "time"
        for row in audit.json()["items"]
    )

    schedule = revision.json()["managed_schedule"]
    moved = client.put(
        path,
        headers=headers[0],
        json=fields
        | {
            "starts_at": (
                datetime.fromisoformat(fields["starts_at"]) + timedelta(hours=1)
            ).isoformat(),
            "ends_at": (next_end + timedelta(hours=1)).isoformat(),
            "version": revision.json()["version"],
            "schedule_version": schedule["version"],
        },
    )
    assert moved.status_code == 200, moved.text
    schedule = moved.json()["managed_schedule"]
    cancelled = client.post(
        f"/api/admin/schedules/{schedule['id']}/cancel",
        json={"version": schedule["version"], "reason": "নমুনা বাতিল"},
        headers=headers[0],
    )
    assert cancelled.status_code == 200, cancelled.text
    notices = client.get(
        "/api/notices", params={"location_id": areas[0], "include_schedule": "true"}
    ).json()
    item = next(
        notice for notice in notices["items"] if notice["id"] == published["id"]
    )
    assert item["schedule"]["status"] == "cancelled"
    assert [entry["change_type"] for entry in item["schedule"]["history"][:3]] == [
        "cancelled",
        "rescheduled",
        "extended",
    ]


def test_task_series_and_auto_plan_use_stored_schedules(accounts):
    client, areas, people, headers = accounts
    grant_admin(people)
    start = (now().astimezone(DHAKA) + timedelta(days=1)).replace(
        hour=9, minute=0, second=0, microsecond=0
    )
    area = areas[0]
    check = {
        "day": start.date().isoformat(),
        "location_id": area,
        "tasks": [{"title": "পড়া", "minutes": 90}, {"title": "ক্লাস", "minutes": 60}],
    }
    assert (
        client.post("/api/activities/auto-plan", json=check, headers=headers[1]).json()[
            "items"
        ]
        == []
    )
    notice = client.post(
        MANAGE,
        headers=headers[0],
        json=form(area)
        | {
            "starts_at": start.isoformat(),
            "ends_at": (start + timedelta(hours=2)).isoformat(),
            "verified": True,
            "publication": "published",
        },
    )
    assert notice.status_code == 201, notice.text
    repeated = client.post(
        "/api/activities",
        headers=headers[1],
        json={
            "location_id": area,
            "title": "পড়া",
            "starts_at": start.isoformat(),
            "ends_at": (start + timedelta(hours=1)).isoformat(),
            "repeat": "daily",
        },
    )
    assert repeated.status_code == 201, repeated.text
    assert repeated.json()["saved_count"] == 7
    assert (
        client.get(
            "/api/activities", headers=headers[1], params={"location_id": area}
        ).json()["total"]
        == 7
    )
    suggestion = client.post(
        "/api/activities/auto-plan", json=check, headers=headers[1]
    )
    assert suggestion.status_code == 200, suggestion.text
    first, second = [row["slot"] for row in suggestion.json()["items"]]
    assert datetime.fromisoformat(first["starts_at"]) >= start + timedelta(hours=2)
    assert datetime.fromisoformat(second["starts_at"]) >= datetime.fromisoformat(
        first["ends_at"]
    )
    insight = client.get("/api/area-insights", params={"location_id": area})
    assert insight.status_code == 200, insight.text
    assert insight.json()["recorded_days"] == 0
    assert len(insight.json()["days"]) == 30
