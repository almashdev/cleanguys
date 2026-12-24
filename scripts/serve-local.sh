#!/usr/bin/env bash
# Run the production build the way the container does (node .next/standalone/server.js), against the local stack.
# Used by the smoke, contract, SEO and end-to-end checks.   scripts/serve-local.sh [port]
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${1:-${PORT:-3103}}"
[ -f "$ROOT/.next/standalone/server.js" ] || { echo "build first: npm run build" >&2; exit 2; }
rm -rf "$ROOT/.next/standalone/.next/static" "$ROOT/.next/standalone/public"
cp -r "$ROOT/.next/static" "$ROOT/.next/standalone/.next/static"
cp -r "$ROOT/public" "$ROOT/.next/standalone/public"
DB_PORT="${CLEANGUYS_LOCAL_PORT:-54403}"
export NODE_ENV=production APP_ENV="${APP_ENV:-test}" PORT HOSTNAME=127.0.0.1
export SITE_ORIGIN="${SITE_ORIGIN:-http://localhost:$PORT}"
export DATABASE_URL="${DATABASE_URL:-postgresql://cg_app@127.0.0.1:$DB_PORT/${CLEANGUYS_LOCAL_DB:-cleanguys}}"
export SESSION_SECRET="${SESSION_SECRET:-local-only-session-secret-0123456789abcdef}"
export HUB_INTERNAL_URL="${HUB_INTERNAL_URL:-http://127.0.0.1:3193}" HUB_PUBLIC_URL="${HUB_PUBLIC_URL:-http://127.0.0.1:3193}"
# the client sign-in: the fake hub answers for it (tests/e2e/helpers.ts signInClient); without a cookie nobody is signed in
export NEXT_PUBLIC_SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL:-$HUB_INTERNAL_URL}" NEXT_PUBLIC_SUPABASE_ANON_KEY="${NEXT_PUBLIC_SUPABASE_ANON_KEY:-local-anon}"
export INTERNAL_KEY_ID="${INTERNAL_KEY_ID:-ci}" INTERNAL_KEY_SECRET="${INTERNAL_KEY_SECRET:-ci-secret}"
export HUB_KEY_ID="${HUB_KEY_ID:-cleanguys-to-hub-local}" HUB_KEY_SECRET="${HUB_KEY_SECRET:-local-only-hub-secret}"
export TICK_SECRET="${TICK_SECRET:-local-only-tick-secret-0123}" RATE_SALT="${RATE_SALT:-local-salt}"
export CAREERS_FEED_URL="${CAREERS_FEED_URL:-http://127.0.0.1:3193}"
# client and crew sign-in and private files: tests/tools/fake-supabase.mjs, used when it runs. FAKE_SUPABASE_PORT set by the
# caller means it was started for this server, so wait for it; without it nobody can sign in as a client or a crew.
SB="http://127.0.0.1:${FAKE_SUPABASE_PORT:-3194}"
for _ in $(seq 1 "$([ -n "${FAKE_SUPABASE_PORT:-}" ] && echo 20 || echo 1)"); do
  if curl -fsS "$SB/__state" > /dev/null 2>&1; then
    export NEXT_PUBLIC_SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL:-$SB}" NEXT_PUBLIC_SUPABASE_ANON_KEY="${NEXT_PUBLIC_SUPABASE_ANON_KEY:-local-anon}" SUPABASE_SERVICE_ROLE_KEY="${SUPABASE_SERVICE_ROLE_KEY:-local-service}"
    break
  fi
  sleep 0.25
done
export EMAIL_PROVIDER=fake PAYMENTS_PROVIDER=fake INSECURE_COOKIES=1 ALLOW_HEADLESS=1
exec node "$ROOT/.next/standalone/server.js"
