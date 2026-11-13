#!/usr/bin/env bash
# The local stack: a PostgreSQL server with the Supabase shim and every migration of db/migrations.
#
#   scripts/local-db.sh up      start the server; build the database on first run
#   scripts/local-db.sh reset   drop and rebuild the database (CLEANGUYS_LOCAL_DB names it, default cleanguys)
#   scripts/local-db.sh down    stop the server
#   scripts/local-db.sh url     print DATABASE_URL
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${CLEANGUYS_LOCAL_PORT:-54403}"
DB="${CLEANGUYS_LOCAL_DB:-cleanguys}"

find_bin() {
  local b
  if command -v "$1" >/dev/null 2>&1; then command -v "$1"; return; fi
  for b in /usr/lib/postgresql/*/bin/"$1" /usr/local/opt/postgresql*/bin/"$1" /opt/homebrew/opt/postgresql*/bin/"$1"; do
    [ -x "$b" ] && { echo "$b"; return; }
  done
  echo "missing PostgreSQL program: $1" >&2; exit 2
}
PSQL="$(find_bin psql)"; INITDB="$(find_bin initdb)"; PG_CTL="$(find_bin pg_ctl)"
AS_PG=()
if [ "$(id -u)" = "0" ]; then
  AS_PG=(runuser -u postgres --)
  DIR="${CLEANGUYS_LOCAL_DIR:-$(getent passwd postgres | cut -d: -f6)/cleanguys-local}"
else
  DIR="${CLEANGUYS_LOCAL_DIR:-$HOME/.cleanguys-local}"
fi
ADMIN="postgresql://postgres@127.0.0.1:$PORT/postgres"
URL="postgresql://postgres@127.0.0.1:$PORT/$DB"
run() { "$PSQL" -X -q -v ON_ERROR_STOP=1 "$@"; }

start() {
  if [ ! -d "$DIR/data" ]; then
    mkdir -p "$DIR"; [ ${#AS_PG[@]} -eq 0 ] || chown postgres "$DIR"
    ${AS_PG[@]+"${AS_PG[@]}"} "$INITDB" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C >/dev/null
  fi
  if ! ${AS_PG[@]+"${AS_PG[@]}"} "$PG_CTL" -D "$DIR/data" status >/dev/null 2>&1; then
    ${AS_PG[@]+"${AS_PG[@]}"} "$PG_CTL" -D "$DIR/data" -l "$DIR/log" -w \
      -o "-p $PORT -c listen_addresses=127.0.0.1 -c timezone=UTC -k $DIR -c max_connections=60 -c shared_buffers=64MB -c fsync=off" start >/dev/null
  fi
}

build() {
  echo "== database $DB on port $PORT"
  run "$ADMIN" -c "drop database if exists $DB with (force)" -c "create database $DB"
  run "$URL" -c "alter database $DB set timezone to 'UTC'"
  run "$URL" -f "$ROOT/db/tests/shim/00_supabase_shim.sql" >/dev/null
  for f in "$ROOT"/db/migrations/[0-9][0-9][0-9][0-9]_*.sql; do
    run "$URL" -1 -f "$f" >/dev/null || { echo "migration failed: $f" >&2; exit 1; }
  done
  echo "   migrations applied: $(ls "$ROOT"/db/migrations/*.sql | wc -l), schema marker $("$PSQL" -X -At "$URL" -c 'select version from app.schema_marker')"
}

case "${1:-up}" in
  up)
    start
    if ! "$PSQL" -X -At "$ADMIN" -c "select 1 from pg_database where datname = '$DB'" | grep -q 1; then build; fi
    echo "DATABASE_URL=$URL" ;;
  reset) start; build ;;
  down) ${AS_PG[@]+"${AS_PG[@]}"} "$PG_CTL" -D "$DIR/data" -m fast stop ;;
  url) echo "$URL" ;;
  *) echo "usage: $0 up|reset|down|url" >&2; exit 2 ;;
esac
