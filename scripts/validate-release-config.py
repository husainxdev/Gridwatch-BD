"""Local consistency checks only; not provider account/schema/billing validation."""

import json
import tomllib
from pathlib import Path

root = Path(__file__).resolve().parents[1]
provider = json.loads((root / "deploy/provider-settings.json").read_text())
web = tomllib.loads((root / "netlify.toml").read_text())
package = json.loads((root / "frontend/package.json").read_text())
assert (
    provider["frontend"]["provider"] == "Netlify"
    and provider["backend"]["provider"] == "Render"
)
assert (
    web["build"]["base"] == "frontend"
    and web["build"]["publish"] == ".next"
    and web["build"]["command"] == "npm run build"
)
assert provider["backend"]["workers"] == provider["backend"]["instances"] == 1
assert provider["backend"]["auto_deploy"] is False
assert (
    provider["frontend"]["public_origin"] is None
    and provider["backend"]["public_origin"] is None
)
assert "reload" not in provider["backend"]["start_command"]
assert package["dependencies"]["next"] == "16.4.5"
lock = json.loads((root / "frontend/package-lock.json").read_text())
assert (
    lock["packages"]["node_modules/next"]["version"] == package["dependencies"]["next"]
)
assert (root / "backend/uv.lock").exists() and (
    root / "frontend/package-lock.json"
).exists()
print(
    "Local release settings consistent; provider account, plan and deployment remain unverified."
)
