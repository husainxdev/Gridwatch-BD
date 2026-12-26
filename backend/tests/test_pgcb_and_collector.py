"""Pure-Python unit tests for PGCB live fetcher and Sylhet multi-source collector."""

import importlib.util
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.pgcb_live import clear_pgcb_cache, get_pgcb_live, parse_pgcb_html

SAMPLE_PGCB_HTML = """
<table>
  <tr>
    <th>Date</th><th>Time</th><th>Demand (MW)</th><th>Generation (MW)</th><th>Loadshed (MW)</th>
  </tr>
  <tr>
    <td>26-12-2026</td><td>21:00</td><td>12,450</td><td>12,150</td><td>300</td>
  </tr>
  <tr>
    <td>২৬-১২-২০২৬</td><td>২০:০০</td><td>১২,২০০</td><td>১২,২০০</td><td>০</td>
  </tr>
</table>
"""


def test_parse_pgcb_html_english_and_bangla_digits():
    points = parse_pgcb_html(SAMPLE_PGCB_HTML)
    assert len(points) == 2
    assert points[0].date == "26-12-2026"
    assert points[0].time == "21:00"
    assert points[0].demand_mw == 12450.0
    assert points[0].generation_mw == 12150.0
    assert points[0].loadshed_mw == 300.0
    assert points[1].demand_mw == 12200.0
    assert points[1].loadshed_mw == 0.0


def test_pgcb_cache_and_stale_fallback():
    clear_pgcb_cache()
    t0 = datetime(2026, 12, 26, 15, 0, tzinfo=timezone.utc)
    calls = 0

    def ok_fetch():
        nonlocal calls
        calls += 1
        return SAMPLE_PGCB_HTML

    first = get_pgcb_live(fetcher=ok_fetch, now_fn=lambda: t0)
    second = get_pgcb_live(
        fetcher=ok_fetch, now_fn=lambda: t0 + timedelta(seconds=120)
    )
    assert first.status == "ok"
    assert second.status == "ok"
    assert calls == 1

    def broken_fetch():
        raise OSError("upstream down")

    stale = get_pgcb_live(
        fetcher=broken_fetch,
        now_fn=lambda: t0 + timedelta(seconds=1000),
    )
    assert stale.status == "stale"
    assert stale.latest is not None
    assert stale.latest.loadshed_mw == 300.0
    clear_pgcb_cache()


def test_pgcb_endpoint_openapi_and_response(monkeypatch):
    clear_pgcb_cache()
    monkeypatch.setattr("app.pgcb_live.fetch_pgcb_html", lambda: SAMPLE_PGCB_HTML)
    client = TestClient(app)
    response = client.get("/api/grid/pgcb-live")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["latest"]["demand_mw"] == 12450.0
    assert "/api/grid/pgcb-live" in app.openapi()["paths"]
    clear_pgcb_cache()


def test_multi_source_collector_covers_bpdb_1_to_5_and_pbs():
    script_path = (
        Path(__file__).resolve().parents[2] / "scripts" / "discover-sylhet-notices.py"
    )
    spec = importlib.util.spec_from_file_location(
        "discover_sylhet_notices", script_path
    )
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    codes = {office["code"] for office in module.OFFICES}
    assert {"pdb1", "pdb2", "pdb3", "pdb4", "pdb5", "pbs1", "pbs2"}.issubset(codes)

    hints = module.extract_hints(
        "৩৩/১১ কেভি খাদিম ফিডার এবং উপশহর ফিডার "
        "সকাল ০৮:০০ হতে দুপুর ১২:০০ পর্যন্ত বন্ধ থাকবে।"
    )
    assert hints["feeders"]
    assert hints["time_windows"]
