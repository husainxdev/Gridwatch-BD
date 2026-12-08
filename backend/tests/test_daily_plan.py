from datetime import UTC, datetime, timedelta
from uuid import UUID

from test_dashboard import accounts as accounts

from app import dashboard
from app.db import SessionLocal
from app.models import Activity, Notice, Schedule

TODAY = datetime(2026, 12, 7, tzinfo=UTC)


def add_schedule(
    db,
    owner,
    area,
    title,
    start,
    end,
    *,
    lifecycle="published",
    status="announced",
    **validity,
):
    notice = Notice(
        title=title,
        body="Fictional test schedule",
        source_url="https://example.com/test-daily-plan",
        publisher="পরীক্ষার উৎস",
        lifecycle=lifecycle,
        verification_status="verified",
        verified_by=owner,
        verified_at=TODAY - timedelta(days=1),
        **validity,
    )
    db.add(notice)
    db.flush()
    item = Schedule(
        location_id=area,
        notice_id=notice.id,
        lifecycle="published",
        status=status,
        starts_at=TODAY + timedelta(hours=start),
        ends_at=TODAY + timedelta(hours=end),
    )
    db.add(item)


def test_today_plan_returns_only_selected_ward_and_account_with_safe_alternative(
    accounts, monkeypatch
):
    client, areas, people, headers = accounts
    monkeypatch.setattr(dashboard, "now", lambda: TODAY + timedelta(hours=1))
    area, other_area = map(UUID, areas)
    owner, other = [UUID(person["user"]["id"]) for person in people[:2]]
    with SessionLocal.begin() as db:
        add_schedule(db, owner, area, "আজকের ঘোষণা", 2, 4)
        add_schedule(
            db,
            owner,
            area,
            "সীমিত মেয়াদের ঘোষণা",
            3,
            5,
            valid_to=TODAY + timedelta(hours=4),
        )
        add_schedule(db, owner, area, "বাতিল ঘোষণা", 1, 6, status="cancelled")
        add_schedule(db, owner, area, "খসড়া ঘোষণা", 1, 6, lifecycle="draft")
        add_schedule(db, owner, other_area, "পাশের এলাকার ঘোষণা", 1, 6)
        for title, user, location, start, end in [
            ("অনলাইন ক্লাস", owner, area, 2, 3),
            ("বিদ্যুৎ-বিরতির ঠিক পরে", owner, area, 4, 5),
            ("একই এলাকার অন্য ব্যবহারকারী", other, area, 0, 5),
            ("আমার অন্য এলাকার কাজ", owner, other_area, 0, 5),
            ("আগামী দিনের কাজ", owner, area, 19, 20),
        ]:
            db.add(
                Activity(
                    title=title,
                    user_id=user,
                    location_id=location,
                    starts_at=TODAY + timedelta(hours=start),
                    ends_at=TODAY + timedelta(hours=end),
                )
            )
    parameters = {"location_id": area}
    response = client.get("/api/dashboard", headers=headers[0], params=parameters)
    assert response.status_code == 200, response.text
    assert (
        "today_plan" not in client.get("/api/area-overview", params=parameters).json()
    )
    values = response.json()["today_plan"]
    assert datetime.fromisoformat(values["day_start"]).hour == 0
    assert datetime.fromisoformat(values["day_start"]).utcoffset() == timedelta(hours=6)
    assert values["upcoming"]["title"] == "আজকের ঘোষণা"
    assert values["upcoming"]["source_url"] == "https://example.com/test-daily-plan"
    items = {row["title"]: row for row in values["entries"]}
    assert set(items) == {
        "আজকের ঘোষণা",
        "অনলাইন ক্লাস",
        "বিদ্যুৎ-বিরতির ঠিক পরে",
        "সীমিত মেয়াদের ঘোষণা",
    }
    assert items["আজকের ঘোষণা"]["offset_minutes"] == 8 * 60
    assert items["সীমিত মেয়াদের ঘোষণা"]["duration_minutes"] == 60
    assert items["সীমিত মেয়াদের ঘোষণা"]["lane"] == 1
    assert items["অনলাইন ক্লাস"]["clash_status"] == "conflict"
    slot = items["অনলাইন ক্লাস"]["alternative"]
    assert datetime.fromisoformat(slot["starts_at"]) == TODAY + timedelta(hours=1)
    assert datetime.fromisoformat(slot["ends_at"]) == TODAY + timedelta(hours=2)
    assert items["বিদ্যুৎ-বিরতির ঠিক পরে"]["clash_status"] == "clear"


def test_today_plan_clips_midnight_and_never_suggests_from_stale_sources(
    accounts, monkeypatch
):
    client, areas, people, headers = accounts
    monkeypatch.setattr(dashboard, "now", lambda: TODAY + timedelta(hours=17))
    area = UUID(areas[0])
    owner = UUID(people[0]["user"]["id"])
    with SessionLocal.begin() as db:
        add_schedule(db, owner, area, "মধ্যরাত পেরোনো ঘোষণা", 17, 19)
        add_schedule(db, owner, area, "পরের দিনের ঘোষণা", 22, 23)
        db.add(
            Activity(
                title="মধ্যরাত পেরোনো কাজ",
                user_id=owner,
                location_id=area,
                starts_at=TODAY + timedelta(hours=17),
                ends_at=TODAY + timedelta(hours=19),
            )
        )
    monkeypatch.setattr(
        dashboard,
        "notice_source_status",
        lambda *args: {
            "state": "stale",
            "checked_at": TODAY,
            "last_successful_check_at": TODAY,
        },
    )
    result = client.get(
        "/api/dashboard", headers=headers[0], params={"location_id": area}
    ).json()
    plan = result["today_plan"]
    assert plan["upcoming"]["title"] == "পরের দিনের ঘোষণা"
    assert plan["suggestions_available"] is False
    assert [row["duration_minutes"] for row in plan["entries"]] == [60, 60]
    assert [
        row["clash_status"] for row in plan["entries"] if row["kind"] == "task"
    ] == ["conflict"]
    assert all(row.get("alternative") is None for row in plan["entries"])
