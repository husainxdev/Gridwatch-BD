from app.main import app


def test_core_response_models_are_documented():
    paths = app.openapi()["paths"]
    for path in (
        "/healthz",
        "/readyz",
        "/api/health/live",
        "/api/health/ready",
        "/api/locations",
        "/api/locations/{location_id}",
        "/api/locations/{location_id}/children",
        "/api/locations/{location_id}/ancestors",
        "/api/me/selected-area",
        "/api/saved-areas",
        "/api/saved-areas/{location_id}",
        "/api/events",
        "/api/auth/me",
        "/api/auth/register",
        "/api/auth/login",
        "/api/auth/refresh",
        "/api/auth/password-reset/request",
        "/api/auth/password-reset/confirm",
        "/api/activities",
        "/api/activities/reminders",
        "/api/activities/{key}/reminder",
        "/api/areas/suggest",
        "/api/area-insights",
        "/api/notices/planned-week",
        "/api/directory",
        "/api/directory/{place_id}",
        "/api/utility-contacts",
    ):
        for op in paths[path].values():
            for status, response in op["responses"].items():
                if status in ("200", "201", "202"):
                    assert response["content"]["application/json"]["schema"].get(
                        "$ref"
                    ), path


def test_every_json_success_has_a_schema():
    for path, operations in app.openapi()["paths"].items():
        for method, operation in operations.items():
            for status, response in operation["responses"].items():
                content = response.get("content", {})
                if status.startswith("2") and "application/json" in content:
                    assert content["application/json"]["schema"], (method, path, status)
