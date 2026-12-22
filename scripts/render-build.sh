#!/bin/sh
# Configure as the Render build command, never as a startup/restart check.
set -eu
test -n "${RENDER_GIT_COMMIT:-}"
test "$(git rev-parse HEAD)" = "$RENDER_GIT_COMMIT"
node frontend/scripts/verify-production.mjs render
pip install uv==0.12.23
uv sync --project backend --python 3.12 --frozen --no-dev
