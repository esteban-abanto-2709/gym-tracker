#!/bin/sh
set -eu

CONTAINER="${CONTAINER:-gym-tracker-sql}"
case "${DB:-app}" in
  app) PREFIX=gym-prod CONNECT='-U "$POSTGRES_USER" -d "$POSTGRES_DB"' ;;
  umami) PREFIX=umami CONNECT='-U umami -d umami' ;;
  *) echo "[ERROR] DB must be app or umami." >&2; exit 1 ;;
esac
OUTDIR="${1:-$(cd "$(dirname "$0")/.." && pwd)/backups}"
FILE="$OUTDIR/${PREFIX}_$(date -u +%Y-%m-%d_%H%M%S).sql"

mkdir -p "$OUTDIR"
docker exec "$CONTAINER" sh -c "pg_dump $CONNECT --no-owner --no-privileges" > "$FILE.tmp"
mv "$FILE.tmp" "$FILE"
find "$OUTDIR" -name "${PREFIX}_*.sql" -mtime +14 -delete
echo "$FILE"
