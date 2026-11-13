#!/usr/bin/env bash
# Text check, step 1 of the check run: the kit's rules (no long dash, no focused test, no obvious secret) over this
# repository's own files, then CleanGuys' own rules (scripts/check-text.extra.sh). The vendored kit in packages/kit
# is checked in the platform repository, not here (kit 0.1.2 has one long dash inside a regular expression in
# esign/pdf.ts, reported to the platform).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
EM=$'\xe2\x80\x94'; EN_SPACED=$' \xe2\x80\x93 '
SECRET='(AKIA[0-9A-Z]{16}|sk_live_[0-9A-Za-z]{16,}|rk_live_[0-9A-Za-z]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[0-9A-Za-z]{30,}|xox[baprs]-[0-9A-Za-z-]{10,})'
FOCUS='(\.only\(|\bfit\(|\bfdescribe\(|\btest\.only\b|\bit\.only\b|\bdescribe\.only\b)'
HITS=0
report() { while IFS= read -r line; do echo "$1:$line"; HITS=$((HITS + 1)); done <<< "$2"; }
while IFS= read -r -d '' f; do
  case "$f" in *.lock|*package-lock.json|*.png|*.jpg|*.woff2|*.svg) continue ;; esac
  [ -f "$f" ] || continue
  if out="$(LC_ALL=C grep -n -I -e "$EM" -e "$EN_SPACED" -- "$f")"; then report "$f" "$out"; fi
  case "$f" in *.test.ts|*.test.tsx|*.spec.ts) if out="$(LC_ALL=C grep -n -I -E -e "$FOCUS" -- "$f")"; then report "$f (focused test)" "$out"; fi ;; esac
  case "$f" in *check-text.sh|*.md) ;; *) if out="$(LC_ALL=C grep -n -I -E -e "$SECRET" -- "$f")"; then report "$f (secret?)" "$out"; fi ;; esac
done < <(git ls-files -z -- src db docs scripts tests infra .github README.md CLAUDE.md .env.example)
if [ "$HITS" -gt 0 ]; then echo "TEXT CHECK FAILED: $HITS line(s): long dash, focused test or secret"; exit 1; fi
bash scripts/check-text.extra.sh
echo "TEXT CHECK PASSED"
