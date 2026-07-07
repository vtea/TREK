#!/usr/bin/env bash
# Reset (or create) a TREK admin account inside a running Docker container.
#
# The official compose file uses read_only: true and runs the app as uid 1000
# (node). Host bind mounts must be owned by 1000:1000, and reset-admin must run
# as the same user with an explicit DB path — otherwise SQLite returns
# SQLITE_READONLY.
#
# Usage (from your deploy directory, e.g. ~/trek-deploy):
#   bash /path/to/TREK/scripts/reset-admin-docker.sh
#   RESET_ADMIN_EMAIL=you@example.com RESET_ADMIN_PASSWORD='YourPass1!' \
#     bash /path/to/TREK/scripts/reset-admin-docker.sh
#
# Optional env:
#   TREK_CONTAINER   container name (default: trek)
#   DEPLOY_DIR       deploy directory when not inferrable from mounts
set -euo pipefail

CONTAINER="${TREK_CONTAINER:-trek}"
DB_PATH_IN_CONTAINER="/app/data/travel.db"

die() { echo "error: $*" >&2; exit 1; }

if ! docker inspect "$CONTAINER" >/dev/null 2>&1; then
  die "container '${CONTAINER}' not found — is TREK running? (docker compose ps)"
fi

data_host=""
uploads_host=""
while IFS= read -r line; do
  case "$line" in
    data|*) data_host="${line#data|}" ;;
    uploads|*) uploads_host="${line#uploads|}" ;;
  esac
done < <(docker inspect "$CONTAINER" --format '{{range .Mounts}}{{if eq .Destination "/app/data"}}data|{{.Source}}{{end}}{{if eq .Destination "/app/uploads"}}uploads|{{.Source}}{{end}}{{end}}')

if [[ -z "$data_host" && -n "${DEPLOY_DIR:-}" ]]; then
  data_host="${DEPLOY_DIR}/data"
  uploads_host="${DEPLOY_DIR}/uploads"
fi

if [[ -z "$data_host" || ! -d "$data_host" ]]; then
  die "could not resolve host data directory — set DEPLOY_DIR or check volume mounts (docker inspect ${CONTAINER})"
fi

fix_owner() {
  local target="$1"
  if chown -R 1000:1000 "$target" 2>/dev/null; then
    return 0
  fi
  if command -v sudo >/dev/null 2>&1 && sudo chown -R 1000:1000 "$target"; then
    return 0
  fi
  return 1
}

echo "→ Ensuring data volume is writable by container user (uid 1000)…"
if ! fix_owner "$data_host"; then
  die "failed to chown ${data_host} to 1000:1000 — run: sudo chown -R 1000:1000 ${data_host}"
fi
if [[ -n "$uploads_host" && -d "$uploads_host" ]]; then
  fix_owner "$uploads_host" || die "failed to chown ${uploads_host} to 1000:1000"
fi

if [[ ! -f "${data_host}/travel.db" ]]; then
  echo "warn: ${data_host}/travel.db not found — reset-admin will create it on first insert"
fi

echo "→ Existing users:"
docker exec -u node "$CONTAINER" node -e "
const Database = require('better-sqlite3');
const db = new Database('${DB_PATH_IN_CONTAINER}', { readonly: true });
try {
  const rows = db.prepare(\"SELECT id, email, role, username FROM users WHERE COALESCE(is_guest, 0) = 0\").all();
  if (!rows.length) console.log('  (none)');
  else rows.forEach(u => console.log('  -', u.email, '(' + u.role + ', user=' + u.username + ')'));
  const humans = rows.filter(u => u.username !== 'trek-bot');
  if (rows.length && !humans.length) {
    console.log('');
    console.log('  NOTE: only the trek-bot system user exists — no human admin was seeded.');
    console.log('  Create one: RESET_ADMIN_EMAIL=you@example.com RESET_ADMIN_PASSWORD=... $0');
  }
} finally { db.close(); }
" || echo "  (could not read users — DB may be empty or locked)"

echo "→ Running reset-admin as user node…"
exec docker exec -it -u node \
  -e "TREK_DB_FILE=${DB_PATH_IN_CONTAINER}" \
  -e "RESET_ADMIN_EMAIL=${RESET_ADMIN_EMAIL:-}" \
  -e "RESET_ADMIN_PASSWORD=${RESET_ADMIN_PASSWORD:-}" \
  "$CONTAINER" node server/reset-admin.js
