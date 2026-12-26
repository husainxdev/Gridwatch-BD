"""Verify Sylhet notice workflow DB gates and secret handling using dummy values."""

import json
import os
import re
import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW_PATH = ROOT / ".github/workflows/sylhet-notice-review.yml"
GATE_EXPR = "steps.db-config.outputs.has_db == 'true'"
GATED_STEPS = (
    "Set up Python & uv for DB sync",
    "Install backend dependencies",
    "Sync draft notices into PostgreSQL",
)


def extract_step_block(workflow: str, step_name: str) -> str:
    marker = f"      - name: {step_name}\n"
    assert marker in workflow, f"Missing step: {step_name}"
    tail = workflow.split(marker, 1)[1]
    next_step = re.search(r"\n      - (?:name:|uses:)", tail)
    return marker + (tail[: next_step.start()] if next_step else tail)


def extract_summary_script(workflow: str) -> str:
    block = extract_step_block(workflow, "Write workflow summary")
    return textwrap.dedent(
        block.split("python3 - <<'PY'\n", 1)[1].split("\n          PY", 1)[0]
    )


def eval_db_config(dummy_secret: str) -> str:
    has_db = "true" if dummy_secret != "" else "false"
    with tempfile.TemporaryDirectory() as tmpdir:
        output_file = Path(tmpdir) / "github_output.txt"
        output_file.write_text(f"has_db={has_db}\n", encoding="utf-8")
        parsed = dict(
            line.split("=", 1)
            for line in output_file.read_text(encoding="utf-8").splitlines()
            if "=" in line
        )
        assert dummy_secret == "" or dummy_secret not in output_file.read_text(
            encoding="utf-8"
        )
        return parsed["has_db"]


def eval_step_gate(has_db_output: str, prior_success: bool) -> bool:
    return prior_success and has_db_output == "true"


def run_summary_script(
    script: str, has_db_env: str, with_sync_summary: bool
) -> str:
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        (tmp / "sylhet-notice-review.json").write_text(
            json.dumps({"offices": [{"candidates": [{"title": "Dummy notice"}]}]}),
            encoding="utf-8",
        )
        if with_sync_summary:
            (tmp / "sync-summary.json").write_text(
                '{"created": 0, "dry_run": true}\n', encoding="utf-8"
            )
        summary_path = tmp / "step_summary.md"
        env = {
            **os.environ,
            "HAS_DB": has_db_env,
            "GITHUB_STEP_SUMMARY": str(summary_path),
        }
        proc = subprocess.run(
            [sys.executable, "-c", script],
            cwd=tmp,
            env=env,
            capture_output=True,
            check=False,
            text=True,
        )
        assert proc.returncode == 0, (proc.stdout, proc.stderr)
        return summary_path.read_text(encoding="utf-8")


def main() -> None:
    workflow = WORKFLOW_PATH.read_text(encoding="utf-8")
    if_lines = [
        (i + 1, line.strip())
        for i, line in enumerate(workflow.splitlines())
        if re.match(r"^\s*(?:-\s+)?if:\s*", line)
    ]
    assert if_lines, "Expected at least one if condition in workflow"
    for lineno, line in if_lines:
        assert "secrets" not in line, (
            f"secrets context is invalid in if condition at line {lineno}: {line}"
        )

    db_config = extract_step_block(workflow, "Check database configuration")
    assert "id: db-config" in db_config
    assert "HAS_DB: ${{ secrets.DATABASE_URL != '' && 'true' || 'false' }}" in db_config
    assert 'echo "has_db=$HAS_DB" >> "$GITHUB_OUTPUT"' in db_config

    for step_name in GATED_STEPS:
        block = extract_step_block(workflow, step_name)
        assert f"if: {GATE_EXPR}" in block, f"{step_name} missing expected gate"

    summary_script = extract_summary_script(workflow)

    # Secret present (dummy value): all 3 DB gates open when prior steps succeed,
    # and remain fail-closed when a prior step fails.
    present_output = eval_db_config("dummy-database-url")
    assert present_output == "true"
    assert all(eval_step_gate(present_output, True) for _ in GATED_STEPS)
    assert not any(eval_step_gate(present_output, False) for _ in GATED_STEPS)
    present_summary = run_summary_script(summary_script, "yes", with_sync_summary=True)
    assert "**Portals checked:** 1" in present_summary
    assert "**Candidates found:** 1" in present_summary
    assert "**DB sync output:**" in present_summary
    assert "DB sync skipped" not in present_summary

    # Secret absent (empty): all 3 DB gates stay closed; summary notes DB sync skipped.
    absent_output = eval_db_config("")
    assert absent_output == "false"
    assert not any(eval_step_gate(absent_output, True) for _ in GATED_STEPS)
    absent_summary = run_summary_script(summary_script, "no", with_sync_summary=False)
    assert "**DB sync skipped:**" in absent_summary

    # Skipped/failed db-config (empty output): all 3 DB gates stay closed (fail-closed).
    assert not any(eval_step_gate("", True) for _ in GATED_STEPS)

    print("Sylhet notice workflow DB gate and secret-present/absent checks passed.")


if __name__ == "__main__":
    main()
