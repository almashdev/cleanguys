#!/usr/bin/env bash
# The one combined check run of a release, the same steps and order as .github/workflows/ci.yml:
#   text, lint, types, migration guard, unit, database suite, generated types, build, smoke, contract test, SEO audit,
#   end to end at 375 and 1440 with axe, Lighthouse, dependency audit.
# Needs PostgreSQL binaries and Chrome. Ports: CLEANGUYS_LOCAL_PORT (database), PORT (web, default 3103); the desktop width
# has its own web, hub and sign-in ports, 1000 higher.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; cd "$ROOT"
PORT="${PORT:-3103}"; HUB_PORT="${FAKE_HUB_PORT:-3193}"; SB_PORT="${FAKE_SUPABASE_PORT:-3194}"
PORT2=$((PORT + 1000)); HUB_PORT2=$((HUB_PORT + 1000)); SB_PORT2=$((SB_PORT + 1000))
step() { echo; echo "=== $1"; }
PIDS=()
cleanup() { for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null || true; done; }
trap cleanup EXIT

step "1 text check"; bash scripts/check-text.sh; npm run -s learn:check; npm run -s check:old-features
step "check-in wording"; node node_modules/@almash/kit/bin/check-checkin-wording.mjs
step "2 lint"; npx eslint --max-warnings=0 src tests scripts
step "3 types"; npx tsc --noEmit
step "4 migration guard"; node node_modules/@almash/kit/bin/check-migrations.mjs
step "4b notification registry (REQ-030)"; node node_modules/@almash/kit/bin/check-notification-registry.mjs
step "4c role agents: docs/agents and the migrations agree (REQ-050)"; node node_modules/@almash/kit/bin/agents-sql.mjs --check
step "4d notification map: every event, its phone surfaces and the screen a tap opens (REQ-120)"; npm run -s check:notifications
step "5 unit tests (schema marker, page metadata, emails, writing kit, ledger package, mobile contract)"; npm test --silent
step "5b native app (unit tests)"; (cd apps/cleanguys-native && npm test --silent)
step "6 database suite"; bash scripts/test-db.sh
step "6b ledger package suite"; PGURL_BASE="postgresql://postgres@127.0.0.1:${CLEANGUYS_LOCAL_PORT:-54403}" bash node_modules/@almash/kit/bin/ledger-test-db.sh
step "7 generated types are current"; node scripts/gen-types.mjs; git diff --exit-code -- src/lib/db/types.ts
step "8 build"; npm run -s build
step "9 start the build, the fake hub and the fake sign-in service"
# One whole stack: stack <name for the logs> <database> <web port> <hub port> <sign-in port> <folder of the build>
stack() {
  CLEANGUYS_LOCAL_DB="$2" bash scripts/local-db.sh reset
  FAKE_HUB_PORT="$4" APP_URL="http://localhost:$3" node --experimental-strip-types --no-warnings tests/tools/fake-hub.mjs > "/tmp/$1-hub.log" 2>&1 & PIDS+=($!)
  FAKE_SUPABASE_PORT="$5" SUPABASE_SERVICE_ROLE_KEY="${SUPABASE_SERVICE_ROLE_KEY:-local-service}" node tests/tools/fake-supabase.mjs > "/tmp/$1-supabase.log" 2>&1 & PIDS+=($!)
  CLEANGUYS_LOCAL_DB="$2" FAKE_SUPABASE_PORT="$5" STANDALONE_DIR="$6" HUB_INTERNAL_URL="http://127.0.0.1:$4" HUB_PUBLIC_URL="http://127.0.0.1:$4" CAREERS_FEED_URL="http://127.0.0.1:$4" bash scripts/serve-local.sh "$3" > "/tmp/$1-server.log" 2>&1 & PIDS+=($!)
  for _ in $(seq 1 60); do curl -fsS "http://127.0.0.1:$3/api/health" > /dev/null 2>&1 && return; sleep 1; done
  echo "the $1 server did not start, see /tmp/$1-server.log" >&2; return 1
}
# The server keeps rendered pages in its own folder, so the desktop stack runs from a copy of the build
rm -rf .next/standalone-desktop; cp -a .next/standalone .next/standalone-desktop
stack cleanguys cleanguys_e2e "$PORT" "$HUB_PORT" "$SB_PORT" "$ROOT/.next/standalone"
stack cleanguys-desktop cleanguys_e2e_desktop "$PORT2" "$HUB_PORT2" "$SB_PORT2" "$ROOT/.next/standalone-desktop"
step "10 smoke (with one real tick)"; TICK_SECRET="${TICK_SECRET:-local-only-tick-secret-0123}" node scripts/smoke.mjs "http://127.0.0.1:$PORT"
step "11 contract test"
ACTORS="$(curl -fsS "http://127.0.0.1:$HUB_PORT/__actors")"
ALMASH_CONTRACT_KEY_ID=ci ALMASH_CONTRACT_SECRET=ci-secret ALMASH_CONTRACT_OTHER_KEY_ID=hub-to-other ALMASH_CONTRACT_OTHER_SECRET=other-secret \
  ALMASH_CONTRACT_ACTOR_MONEY="$(node -pe 'JSON.parse(process.argv[1]).money' "$ACTORS")" ALMASH_CONTRACT_ACTOR_NOMONEY="$(node -pe 'JSON.parse(process.argv[1]).noMoney' "$ACTORS")" \
  node --experimental-strip-types --no-warnings node_modules/@almash/kit/bin/contract-test.mjs "http://127.0.0.1:$PORT" | grep -v '^ok' 
step "12 SEO audit"
node --experimental-strip-types --no-warnings node_modules/@almash/kit/bin/seo-audit.mjs "http://localhost:$PORT" --site-types=Organization,WebSite --noindex=/sign-in,/staff,/my-request,/unsubscribe --require=BreadcrumbList --must-disallow=/staff,/admin,/account,/fleet,/api/,/internal/ | tail -n 12
step "13 end to end (375 and 1440 side by side, each on its own stack, axe, every role); 13a to 13c follow the phone run"
# e2e <project> <database> <web port> <hub port> <sign-in port>
e2e() { CLEANGUYS_LOCAL_DB="$2" E2E_BASE="http://localhost:$3" FAKE_HUB_URL="http://127.0.0.1:$4" FAKE_SUPABASE_PORT="$5" npx playwright test --project "$1" --output "test-results/$1"; }
(
  e2e phone-375 cleanguys_e2e "$PORT" "$HUB_PORT" "$SB_PORT"
  export BASE_URL="http://localhost:$PORT"
  step "13a SEO pages never run off the screen (kit seo-overflow, 375 and 1440, must print 0 problems)"
  npx almash-seo-overflow --scope ".vz"
  step "13b floating parts never overlap (kit float-overlap, 375 and 1440, must print 0 problems)"
  node node_modules/@almash/kit/bin/float-overlap.mjs --wait 4
  step "13c no page scrolls sideways (kit page-width, 375 and 1440, must print 0 problems)"
  node node_modules/@almash/kit/bin/page-width.mjs --max 40
) > /tmp/cleanguys-e2e-phone.log 2>&1 & PHONE=$!; PIDS+=("$PHONE")
e2e desktop-1440 cleanguys_e2e_desktop "$PORT2" "$HUB_PORT2" "$SB_PORT2" > /tmp/cleanguys-e2e-desktop.log 2>&1 & DESKTOP=$!; PIDS+=("$DESKTOP")
# both run to their end and print their whole log, then one failure fails the run
PHONE_RC=0; wait "$PHONE" || PHONE_RC=$?; cat /tmp/cleanguys-e2e-phone.log
DESKTOP_RC=0; wait "$DESKTOP" || DESKTOP_RC=$?; cat /tmp/cleanguys-e2e-desktop.log
[ "$PHONE_RC" = 0 ] && [ "$DESKTOP_RC" = 0 ] || { echo "end to end failed: phone $PHONE_RC, desktop $DESKTOP_RC" >&2; exit 1; }
# REQ-789 (Dec 6): Lighthouse is a report, not a gate; LIGHTHOUSE=1 runs it
if [ "${LIGHTHOUSE:-}" = 1 ]; then
step "13b Lighthouse (LCP under 2.5 s, no layout shift, accessibility and SEO scores; budgets in .lighthouserc.json, port 3103)"
[ "$PORT" = "3103" ] || { echo "Lighthouse reads port 3103 from .lighthouserc.json: run with PORT=3103" >&2; exit 2; }
npx --yes @lhci/cli@0.15 autorun --config=.lighthouserc.json || {
  node -e "const fs=require('fs'),d='test-results/lighthouse';for(const f of fs.readdirSync(d).filter(x=>/^lhr.*\\.json\$/.test(x))){const r=JSON.parse(fs.readFileSync(d+'/'+f));console.log(r.finalUrl,'CLS',r.audits['cumulative-layout-shift'].numericValue);for(const i of(r.audits['layout-shifts']?.details?.items||[]))console.log('  shift',i.score,(i.node?.snippet||'').slice(0,160))}" || true
  exit 1
}
fi
step "14 dependency audit"; npm audit --omit=dev --audit-level=high
echo; echo "ALL CHECKS PASSED"
