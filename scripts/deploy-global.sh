#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

npm run data:snapshot
wrangler r2 object put spacemining-data-global/current/mission-data.json \
  --file artifacts/mission-data.json \
  --content-type application/json \
  --remote
wrangler deploy
