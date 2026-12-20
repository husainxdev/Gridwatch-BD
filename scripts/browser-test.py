"""Browser journey against its own disposable database and servers (ports 18000/15173)."""

import os
import secrets
import subprocess
import sys
import time
import uuid
from pathlib import Path
from urllib.request import urlopen

from disposable_db import disposable_url
from qa_mailbox import Mailbox

root = Path(__file__).resolve().parents[1]
backend = root / "backend"
python = str(
    backend / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
)
name = "gridwatch_browser_" + uuid.uuid4().hex[:12]
processes = []
mailbox = Mailbox()
development = os.environ.get("GRIDWATCH_BROWSER_MODE") == "development"


def run(args, **kwargs):
    subprocess.run(args, cwd=kwargs.pop("cwd", root), check=True, **kwargs)


def wait_ready(url, process):
    for _ in range(100):
        if process.poll() is not None:
            raise RuntimeError("Test server exited; check test server output")
        try:
            with urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except OSError:
            pass
        time.sleep(0.1)
    raise RuntimeError("Test server did not become ready")


test_url = disposable_url(backend, name)
run(["docker", "compose", "up", "-d", "--wait", "db"])
run(["docker", "compose", "exec", "-T", "db", "createdb", "-U", "gridwatch", name])
try:
    browser_password = secrets.token_urlsafe(24)
    env = dict(
        os.environ,
        BROWSER_TEST_PASSWORD=browser_password,
        DATABASE_URL=test_url,
        FRONTEND_URL="http://localhost:15173",
        APP_ENV="test",
        DEMO_INSTANCE="false",
        NEXT_PUBLIC_DEMO_INSTANCE="false",
        AUTH_RATE_LIMIT="500",
        GUEST_REPORT_IP_LIMIT="500",
        REPORT_IP_BURST_LIMIT="500",
        CORS_ORIGINS='["http://localhost:15173"]',
        GRIDWATCH_API_TARGET="http://127.0.0.1:18000",
        GRIDWATCH_TEST_BUILD="1",
        NEXT_PUBLIC_E2E_TEST="1",
        NEXT_TELEMETRY_DISABLED="1",
        MAIL_FROM="no-reply@qa.example.test",
        SMTP_HOST="127.0.0.1",
        SMTP_PORT=str(mailbox.smtp.server_address[1]),
        SMTP_STARTTLS="false",
        SMTP_USERNAME="",
        SMTP_PASSWORD="",
        QA_MAILBOX_URL=f"http://127.0.0.1:{mailbox.http.server_address[1]}",
    )
    run([python, "-m", "alembic", "upgrade", "head"], cwd=backend, env=env)
    # Fictional fixtures exist ONLY inside this disposable browser database.
    run(
        [
            python,
            "-c",
            """
from datetime import datetime, UTC
from app.db import SessionLocal
from app.models import Location, User
from app.security import hash_password
from app.location_catalog import import_catalog
from app.supplied_directory import import_supplied_directory
import os
with SessionLocal.begin() as db:
    import_catalog(db)
    import_supplied_directory(db)
    db.add(User(email="phase-admin@example.com",display_name="Phase test admin",password_hash=hash_password(os.environ["BROWSER_TEST_PASSWORD"]),role="admin"))
    root = Location(name_bn="পরীক্ষামূলক বিভাগ", name_en="Browser test division", slug="browser-division", kind="division")
    db.add(root)
    db.flush()
    db.add(Location(name_bn="দ্বিতীয় পরীক্ষামূলক জেলা", name_en="Browser alternate district", slug="browser-alternate", kind="district", parent_id=root.id, aliases=["Alternate area alias"], verification_status="verified", source_url="https://example.com/fictional-alternate", verified_at=datetime.now(UTC)))
    db.add(Location(name_bn="পরীক্ষামূলক জেলা", name_en="Browser test district", slug="browser-district", kind="district", parent_id=root.id, aliases=["Browser district alias"], verification_status="verified", source_url="https://example.com/fictional-test-only", verified_at=datetime.now(UTC)))
    for width in (390, 1440):
        db.add(Location(name_bn=f"রিপোর্ট পরীক্ষা {width}", name_en=f"Release journey {width}", slug=f"release-journey-{width}", kind="district", parent_id=root.id, aliases=[f"Journey alias {width}"], verification_status="verified", source_url="https://example.com/fictional-journey", verified_at=datetime.now(UTC)))
    db.add(Location(name_bn="স্বতন্ত্র সূচি জেলা", name_en="Schedule isolation fixture", slug="isolated-schedule-fixture", kind="district", parent_id=root.id, aliases=["Isolated schedule fixture"], verification_status="verified", source_url="https://example.com/fictional-test-only", verified_at=datetime.now(UTC)))
    from app.models import SavedArea
    paging = User(email="qa-many@example.com",display_name="Fictional QA paging user",password_hash=hash_password(os.environ["BROWSER_TEST_PASSWORD"]),role="user")
    db.add(paging)
    db.flush()
    for number in range(105):
        loc = Location(name_bn=f"কাল্পনিক QA এলাকা {number:03}",name_en=f"Fictional QA paging {number:03}",slug=f"qa-paging-{number}",kind="district",parent_id=root.id,verification_status="verified",source_url="https://example.com/fictional-qa-paging",verified_at=datetime.now(UTC))
        db.add(loc)
        db.flush()
        db.add(SavedArea(user_id=paging.id,location_id=loc.id,is_default=number==0))

""",
        ],
        cwd=backend,
        env=env,
    )
    api = subprocess.Popen(
        [python, "-m", "uvicorn", "app.main:app", "--port", "18000", "--no-access-log"],
        cwd=backend,
        env=env,
    )
    processes.append(api)
    wait_ready("http://127.0.0.1:18000/api/health/ready", api)
    if not development:
        run(
            ["node", "node_modules/next/dist/bin/next", "build"],
            cwd=root / "frontend",
            env=env,
        )
    web = subprocess.Popen(
        [
            "node",
            "node_modules/next/dist/bin/next",
            "dev" if development else "start",
            "--hostname",
            "127.0.0.1",
            "--port",
            "15173",
        ],
        cwd=root / "frontend",
        env=env,
    )
    processes.append(web)
    wait_ready("http://127.0.0.1:15173", web)
    run(
        ["node", "node_modules/@playwright/test/cli.js", "test", *sys.argv[1:]],
        cwd=root / "frontend",
        env=env,
    )
finally:
    mailbox.close()
    for process in reversed(processes):
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
    run(
        [
            "docker",
            "compose",
            "exec",
            "-T",
            "db",
            "dropdb",
            "-U",
            "gridwatch",
            "--force",
            name,
        ]
    )
