#!/usr/bin/env bash
# CleanGuys' own text checks, run by the kit text check: no word of another trade in this source (the build plan's
# copy check), and no long dash in the root docs the kit check does not cover.
set -euo pipefail
HITS=0
if out="$(git ls-files -z -- src db scripts tests | xargs -0 grep -n -I -i -E '\b(vehicles?|rentals?|renters?)\b' -- 2>/dev/null | grep -v -E '(\.test\.ts|check-text\.extra\.sh):')"; then echo "$out"; HITS=$((HITS + $(echo "$out" | wc -l))); fi
EM=$'\xe2\x80\x94'; EN=$' \xe2\x80\x93 '
if out="$(git ls-files -z -- CLAUDE.md infra scripts tests emails .github | xargs -0 grep -n -I -e "$EM" -e "$EN" -- 2>/dev/null)"; then echo "$out"; HITS=$((HITS + $(echo "$out" | wc -l))); fi
if [ "$HITS" -gt 0 ]; then echo "CLEANGUYS TEXT CHECK FAILED: $HITS line(s)"; exit 1; fi
