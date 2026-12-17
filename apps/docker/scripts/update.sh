#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

f=$(sh scripts/backup.sh)
echo "pre-deploy backup: $f"
export COMPOSE_FILE=compose.yaml:compose.prod.yaml
docker compose pull api web
if ! docker compose up -d --wait --wait-timeout 180 api web cloudflared; then
  docker compose ps
  docker compose logs --tail 50 api web
  exit 1
fi
docker compose up -d || echo "[WARN] An optional service did not start; the app is not affected."
docker image prune -f
docker compose ps
