"""Exercise the exact inline gate with synthetic Actions needs, without GitHub writes."""

import json
import os
import subprocess
import sys
import textwrap
from pathlib import Path

root = Path(__file__).resolve().parents[1]
workflow = (root / ".github/workflows/checks.yml").read_text()
gate = textwrap.dedent(
    workflow.split("python3 - <<'PY'\n")[1].split("\n          PY")[0]
)
sha = "a" * 40
jobs = ["frontend", "backend", *(f"browser_{n}" for n in range(1, 5))]
records = {
    job: {
        "result": "success",
        "outputs": {
            "tested": sha + ("/" + job[-1] if job.startswith("browser_") else "")
        },
    }
    for job in jobs
}


def verify(needs, success=False):
    proc = subprocess.run(
        [sys.executable, "-c", gate],
        env={**os.environ, "GITHUB_SHA": sha, "RESULTS": json.dumps(needs)},
        capture_output=True,
        check=False,
        text=True,
    )
    if (proc.returncode == 0) != success:
        raise AssertionError((needs, proc.stdout, proc.stderr))


verify(records, True)
for job in jobs:
    verify({k: v for k, v in records.items() if k != job})
    for result in ["skipped", "cancelled", "failure", "neutral"]:
        verify({**records, job: {**records[job], "result": result}})
    for outputs in [{}, {"tested": "b" * 40}]:
        verify({**records, job: {"result": "success", "outputs": outputs}})
verify({**records, "browser_4": records["browser_1"]})
print("Gate accepted complete receipts and rejected all 43 invalid candidates.")
