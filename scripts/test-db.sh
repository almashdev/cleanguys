#!/usr/bin/env bash
# One command: a fresh test database on the local stack, every migration, the kit test helpers, every db/tests/*.sql.
# A failed assertion prints a WARNING line and is listed in the summary; the script exits 1 when any failed.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export CLEANGUYS_LOCAL_DB=cleanguys_test
bash "$ROOT/scripts/local-db.sh" reset
URL="$(bash "$ROOT/scripts/local-db.sh" url)"
# psql's own error lines can carry table values (DETAIL, literal): the log shows them hidden (scripts/mask-sql-errors.sed).
run() { psql -X -q -v ON_ERROR_STOP=1 "$@" 2> >(sed -E -f "$ROOT/scripts/mask-sql-errors.sed" >&2); }
run "$URL" -f "$ROOT/node_modules/@almash/kit/src/sql/test-helpers.sql" >/dev/null
run "$URL" -c "grant usage on schema test to anon, authenticated, service_role" -c "grant execute on all functions in schema test to anon, authenticated, service_role"
echo "== tests"
for f in "$ROOT"/db/tests/[0-9]*.sql; do
  echo "   $(basename "$f")"
  run "$URL" -f "$f" >/dev/null
done
echo "== summary"
psql -X -q -At "$URL" -c "select suite || ': ' || count(*) filter (where passed) || ' passed, ' || count(*) filter (where not passed) || ' failed' from test.results group by suite order by suite"
psql -X -q -At "$URL" -c "select 'FAIL ' || suite || ': ' || name || coalesce(' (' || detail || ')', '') from test.results where not passed"
FAILED="$(psql -X -q -At "$URL" -c "select count(*) from test.results where not passed")"
TOTAL="$(psql -X -q -At "$URL" -c "select count(*) from test.results")"
[ "$FAILED" = "0" ] || { echo "FAILED: $FAILED of $TOTAL assertion(s)"; exit 1; }
echo "ALL $TOTAL ASSERTIONS PASSED"
