#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

value() { docker compose config --environment | tr -d '\r' | sed -n "s/^$1=//p"; }

UMAMI_DB_PASSWORD=$(value UMAMI_DB_PASSWORD)
UMAMI_APP_SECRET=$(value UMAMI_APP_SECRET)
UMAMI_ADMIN_PASSWORD=$(value UMAMI_ADMIN_PASSWORD)

for secret in "$UMAMI_DB_PASSWORD" "$UMAMI_APP_SECRET" "$UMAMI_ADMIN_PASSWORD"; do
  case "$secret" in *[!A-Za-z0-9]*|'')
    echo "[ERROR] Set UMAMI_DB_PASSWORD, UMAMI_APP_SECRET and UMAMI_ADMIN_PASSWORD in .env (letters and digits only)." >&2
    exit 1
  esac
done
if [ "${#UMAMI_ADMIN_PASSWORD}" -lt 12 ]; then
  echo "[ERROR] UMAMI_ADMIN_PASSWORD needs at least 12 characters." >&2
  exit 1
fi
export UMAMI_DB_PASSWORD UMAMI_ADMIN_PASSWORD

docker compose up -d --wait postgres
docker exec -i -e UMAMI_DB_PASSWORD gym-tracker-sql \
  sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f -' <<'SQL'
\getenv password UMAMI_DB_PASSWORD
SELECT 'CREATE ROLE umami LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'umami') \gexec
ALTER ROLE umami PASSWORD :'password';
SELECT 'CREATE DATABASE umami OWNER umami' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'umami') \gexec
SQL

docker compose up -d --wait --wait-timeout 180 umami
docker exec -i -e UMAMI_ADMIN_PASSWORD gym-tracker-umami node --input-type=module - <<'JS'
const { UMAMI_ADMIN_PASSWORD: password, WEBSITE_ID: id } = process.env;

const call = async (path, body, token) => {
  const response = await fetch(`http://127.0.0.1:3000/api${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  return response.ok ? response.json() : null;
};
const fail = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const login = (password) => call("/auth/login", { username: "admin", password });

let session = await login(password);
if (!session) {
  const initial = await login("umami");
  if (!initial) fail("The admin password was changed in the panel: put that one in UMAMI_ADMIN_PASSWORD.");
  session = await call("/me/password", { currentPassword: "umami", newPassword: password }, initial.token);
  if (!session) fail("Could not change the default admin password.");
}
if (!(await call(`/websites/${id}`, null, session.token))) {
  const website = { id, name: "Gym Tracker", domain: "localhost" };
  if (!(await call("/websites", website, session.token))) fail("Could not create the website.");
}
JS

echo "Umami ready: http://localhost:3001 on this machine, user admin."
