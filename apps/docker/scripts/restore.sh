#!/bin/sh
set -eu

CONTAINER=gym-tracker-sql
case "${DB:-app}" in
  app) PREFIX=gym-prod SERVICE=gym-tracker-api OWN_TABLE='"Workout"' CONNECT='-U "$POSTGRES_USER" -d "$POSTGRES_DB"' ;;
  umami) PREFIX=umami SERVICE=gym-tracker-umami OWN_TABLE=website_event CONNECT='-U umami -d umami' ;;
  *) echo "[ERROR] DB must be app or umami." >&2; exit 1 ;;
esac
BACKUP=${1:-}

if [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null)" != "true" ]; then
  echo "[ERROR] Container $CONTAINER is not running. Start it first." >&2
  exit 1
fi

if [ -z "$BACKUP" ]; then
  BACKUP=$(ls -t "$(cd "$(dirname "$0")/.." && pwd)"/backups/"$PREFIX"_*.sql 2>/dev/null | head -n 1)
fi
if [ -z "$BACKUP" ] || [ ! -f "$BACKUP" ]; then
  echo "[ERROR] No backup found: create one with backup.sh or pass its path as the 2nd argument." >&2
  exit 1
fi
if ! grep -q '^CREATE TABLE public._prisma_migrations ' "$BACKUP"; then
  echo "[ERROR] $BACKUP is not a full backup (it's data-only, from before the format change)." >&2
  echo "  Restore it with the previous version of restore.sh (see apps/docker/README.md)." >&2
  exit 1
fi
if ! grep -q "^CREATE TABLE public.$OWN_TABLE " "$BACKUP"; then
  echo "[ERROR] $BACKUP is not a backup of the ${DB:-app} database." >&2
  exit 1
fi

echo "RESTORE of the ${DB:-app} database on $(hostname) (container $CONTAINER)"
echo "Backup:  $BACKUP"
echo "This DELETES the whole database and leaves it exactly as in the backup."
printf "Type 'yes' to continue: "
read -r CONFIRM
[ "$CONFIRM" = "yes" ] || { echo "Cancelled."; exit 1; }

if [ "$(docker inspect -f '{{.State.Running}}' "$SERVICE" 2>/dev/null)" = "true" ]; then
  docker stop "$SERVICE" > /dev/null
  trap 'docker start "$SERVICE" > /dev/null && echo "$SERVICE started: it applies pending migrations (docker logs $SERVICE)."' EXIT
fi

{
  echo 'SET client_min_messages = warning;'
  echo 'DROP SCHEMA public CASCADE;'
  echo 'CREATE SCHEMA public AUTHORIZATION pg_database_owner;'
  echo 'GRANT USAGE ON SCHEMA public TO PUBLIC;'
  cat "$BACKUP"
} | docker exec -i "$CONTAINER" sh -c "psql -q -o /dev/null $CONNECT --single-transaction -v ON_ERROR_STOP=1 -f -"

echo "Restore complete."
