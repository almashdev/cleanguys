#!/usr/bin/env bash
# The one combined check run of a release, the same steps and order as .github/workflows/ci.yml:
#   text, lint, types, migration guard, unit, database suite, generated types, build, smoke, contract test, SEO audit,
#   end to end at 375 and 1440 with axe, Lighthouse, dependency audit.
# Needs PostgreSQL binaries and Chrome. Ports: CLEANGUYS_LOCAL_PORT (database), PORT (web, default 3103).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; cd "$ROOT"
PORT="${PORT:-3103}"; HUB_PORT="${FAKE_HUB_PORT:-3193}"; export FAKE_SUPABASE_PORT="${FAKE_SUPABASE_PORT:-3194}"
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
CLEANGUYS_LOCAL_DB=cleanguys_e2e bash scripts/local-db.sh reset
FAKE_HUB_PORT="$HUB_PORT" APP_URL="http://localhost:$PORT" node --experimental-strip-types --no-warnings tests/tools/fake-hub.mjs > /tmp/cleanguys-hub.log 2>&1 & PIDS+=($!)
SUPABASE_SERVICE_ROLE_KEY="${SUPABASE_SERVICE_ROLE_KEY:-local-service}" node tests/tools/fake-supabase.mjs > /tmp/cleanguys-supabase.log 2>&1 & PIDS+=($!)
CLEANGUYS_LOCAL_DB=cleanguys_e2e HUB_INTERNAL_URL="http://127.0.0.1:$HUB_PORT" HUB_PUBLIC_URL="http://127.0.0.1:$HUB_PORT" CAREERS_FEED_URL="http://127.0.0.1:$HUB_PORT" bash scripts/serve-local.sh "$PORT" > /tmp/cleanguys-server.log 2>&1 & PIDS+=($!)
for i in $(seq 1 60); do curl -fsS "http://127.0.0.1:$PORT/api/health" > /dev/null 2>&1 && break; sleep 1; done
step "10 smoke (with one real tick)"; TICK_SECRET="${TICK_SECRET:-local-only-tick-secret-0123}" node scripts/smoke.mjs "http://127.0.0.1:$PORT"
step "11 contract test"
ACTORS="$(curl -fsS "http://127.0.0.1:$HUB_PORT/__actors")"
ALMASH_CONTRACT_KEY_ID=ci ALMASH_CONTRACT_SECRET=ci-secret ALMASH_CONTRACT_OTHER_KEY_ID=hub-to-other ALMASH_CONTRACT_OTHER_SECRET=other-secret \
  ALMASH_CONTRACT_ACTOR_MONEY="$(node -pe 'JSON.parse(process.argv[1]).money' "$ACTORS")" ALMASH_CONTRACT_ACTOR_NOMONEY="$(node -pe 'JSON.parse(process.argv[1]).noMoney' "$ACTORS")" \
  node --experimental-strip-types --no-warnings node_modules/@almash/kit/bin/contract-test.mjs "http://127.0.0.1:$PORT" | grep -v '^ok' 
step "12 SEO audit"
node --experimental-strip-types --no-warnings node_modules/@almash/kit/bin/seo-audit.mjs "http://localhost:$PORT" --site-types=Organization,WebSite --noindex=/sign-in,/staff,/my-request,/unsubscribe --require=BreadcrumbList --must-disallow=/staff,/admin,/account,/fleet,/api/,/internal/ | tail -n 12
step "13 end to end (375 and 1440, axe, every role)"
CLEANGUYS_LOCAL_DB=cleanguys_e2e E2E_BASE="http://localhost:$PORT" FAKE_HUB_URL="http://127.0.0.1:$HUB_PORT" npx playwright test
step "13a SEO pages never run off the screen (kit seo-overflow, 375 and 1440, must print 0 problems)"
BASE_URL="http://localhost:$PORT" npx almash-seo-overflow --scope ".vz"
step "13b floating parts never overlap (kit float-overlap, 375 and 1440, must print 0 problems)"
BASE_URL="http://localhost:$PORT" node node_modules/@almash/kit/bin/float-overlap.mjs --wait 4
step "13c no page scrolls sideways (kit page-width, 375 and 1440, must print 0 problems)"
BASE_URL="http://localhost:$PORT" node node_modules/@almash/kit/bin/page-width.mjs --max 40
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
