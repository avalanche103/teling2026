#!/usr/bin/env bash
# Daily section/subsection popular-image snapshot.
# Invoked by cron: 0 21 * * * UTC (= 00:00 Europe/Minsk)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

LOG_DIR="$ROOT/data"
mkdir -p "$LOG_DIR"
STDOUT_LOG="$LOG_DIR/section-images-cron-stdout.log"
STDERR_LOG="$LOG_DIR/section-images-cron-stderr.log"

# Load secret from .env.production if present (Next process has it; cron may not).
if [[ -f "$ROOT/.env.production" ]]; then
  set -a
  # shellcheck disable=SC1091
  source <(grep -E '^(SECTION_IMAGES_CRON_SECRET|PRICE_ANALYSIS_CRON_SECRET)=' "$ROOT/.env.production" | sed 's/\r$//')
  set +a
fi

SECRET="${SECTION_IMAGES_CRON_SECRET:-${PRICE_ANALYSIS_CRON_SECRET:-}}"
URL="${SECTION_IMAGES_CRON_URL:-http://127.0.0.1:10024/api/admin/section-images/cron}"

{
  echo "===== $(date '+%Y-%m-%d %H:%M:%S %Z') section-images cron start ====="
} >>"$STDOUT_LOG"

trim_log() {
  local file="$1"
  if [[ -f "$file" ]] && [[ "$(wc -c <"$file")" -gt 2000000 ]]; then
    tail -c 1000000 "$file" >"${file}.tmp" && mv "${file}.tmp" "$file"
  fi
}
trim_log "$STDOUT_LOG"
trim_log "$STDERR_LOG"

if [[ -z "$SECRET" ]]; then
  echo "SECTION_IMAGES_CRON_SECRET / PRICE_ANALYSIS_CRON_SECRET missing" >>"$STDERR_LOG"
  echo "===== $(date '+%Y-%m-%d %H:%M:%S %Z') section-images cron exit=1 (no secret) =====" >>"$STDOUT_LOG"
  exit 1
fi

set +e
HTTP_CODE=$(curl -sS -o /tmp/section-images-cron-body.json -w '%{http_code}' \
  -X POST \
  -H "Authorization: Bearer ${SECRET}" \
  -H "Content-Type: application/json" \
  --max-time 110 \
  "$URL")
CURL_EXIT=$?
set -e

{
  echo "http=$HTTP_CODE curl_exit=$CURL_EXIT"
  if [[ -f /tmp/section-images-cron-body.json ]]; then
    head -c 2000 /tmp/section-images-cron-body.json
    echo
  fi
  echo "===== $(date '+%Y-%m-%d %H:%M:%S %Z') section-images cron end ====="
} >>"$STDOUT_LOG"

if [[ "$CURL_EXIT" -ne 0 ]] || [[ "$HTTP_CODE" != "200" ]]; then
  echo "cron failed http=$HTTP_CODE curl=$CURL_EXIT" >>"$STDERR_LOG"
  exit 1
fi

exit 0
