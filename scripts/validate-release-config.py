"""Local consistency checks only; not provider account/schema/billing validation."""

import json
import tomllib
from pathlib import Path


def unique_messages(pairs):
    messages = {}
    for key, value in pairs:
        key = " ".join(key.split())
        if key in messages:
            raise ValueError(f"Duplicate translation key: {key}")
        messages[key] = value
    return messages


root = Path(__file__).resolve().parents[1]
for locale in (root / "frontend/src/locales").glob("*.json"):
    json.loads(locale.read_text(encoding="utf-8"), object_pairs_hook=unique_messages)

provider = json.loads((root / "deploy/provider-settings.json").read_text())
web = tomllib.loads((root / "netlify.toml").read_text())
package = json.loads((root / "frontend/package.json").read_text())
assert (
    provider["frontend"]["provider"] == "Vercel"
    and provider["legacy_frontend"]["provider"] == "Netlify"
    and provider["database"]["provider"] == "Neon"
    and provider["backend"]["provider"] == "Render"
)
assert (
    web["build"]["base"] == "frontend"
    and web["build"]["publish"] == ".next"
    and web["build"]["command"] == "npm run build"
)
assert provider["backend"]["workers"] == provider["backend"]["instances"] == 1
assert provider["backend"]["auto_deploy"] is False
assert provider["backend"]["build_command"] == "sh scripts/render-build.sh"
frontend = provider["frontend"]
assert frontend["config_file"] == "frontend/vercel.json"
vercel = json.loads((root / frontend["config_file"]).read_text())
assert frontend["root_directory"] == "frontend"
assert vercel["framework"] == frontend["framework"] == "nextjs"
assert vercel["installCommand"] == frontend["install_command"] == "npm ci"
assert vercel["buildCommand"] == frontend["build_command"] == "npm run build"
origin = frontend["public_origin"]
assert origin == "https://gridwatch-bd.vercel.app"
assert (
    f'export const siteOrigin = "{origin}"'
    in (root / "frontend/app/site-metadata.ts").read_text()
)
assert f'VERCEL_SITE = "{origin}"' in (root / "backend/app/config.py").read_text()
assert provider["backend"]["public_origin"] is None
assert "reload" not in provider["backend"]["start_command"]
assert "--workers 1" in provider["backend"]["start_command"]
assert provider["backend"]["health_check_path"] == "/healthz"
render_manifest = (root / "render.yaml").read_text(encoding="utf-8")
assert "--workers 1" in render_manifest
assert "healthCheckPath: /healthz" in render_manifest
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
