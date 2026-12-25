#!/usr/bin/env bash
# Copies the variables from a local env file into your Vercel project (Production).
#
#   1. npm i -g vercel && vercel login && vercel link     (one time, in this folder)
#   2. cp .env.example .env.production.local              (then fill in the values)
#   3. bash scripts/push-env-to-vercel.sh                 (or pass another file name)
#
# Empty values are skipped. Existing variables with the same name are overwritten.
set -euo pipefail

FILE="${1:-.env.production.local}"
ENVIRONMENT="${2:-production}"

if [ ! -f "$FILE" ]; then
  echo "Can't find $FILE. Copy .env.example to $FILE and fill it in first." >&2
  exit 1
fi
if ! command -v vercel >/dev/null 2>&1; then
  echo "The Vercel CLI isn't installed. Run: npm i -g vercel" >&2
  exit 1
fi

count=0
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in ''|\#*) continue ;; esac
  key="${line%%=*}"
  value="${line#*=}"
  # strip optional surrounding quotes
  value="${value%\"}"; value="${value#\"}"
  [ -z "$value" ] && continue
  printf '%s' "$value" | vercel env add "$key" "$ENVIRONMENT" --force >/dev/null
  echo "  set $key ($ENVIRONMENT)"
  count=$((count + 1))
done < "$FILE"

echo "Done: $count variable(s) added. Redeploy for them to take effect:  vercel --prod"
