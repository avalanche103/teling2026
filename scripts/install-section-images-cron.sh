#!/usr/bin/env bash
# Install daily section-images snapshot cron on the VPS (UTC clock).
# 00:00 Europe/Minsk = 21:00 UTC (Belarus has no DST). Do not use CRON_TZ.
#
# Usage on VPS:
#   bash /opt/teling/scripts/install-section-images-cron.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WRAPPER="$ROOT/scripts/section-images-daily.sh"
MARKER="# teling-section-images-daily"

if [[ ! -f "$WRAPPER" ]]; then
  echo "Missing wrapper: $WRAPPER" >&2
  exit 1
fi

chmod +x "$WRAPPER" "$ROOT/scripts/install-section-images-cron.sh"

EXISTING="$(crontab -l 2>/dev/null || true)"

FILTERED="$(
  printf '%s\n' "$EXISTING" | awk -v marker="$MARKER" '
    $0 ~ marker { next }
    { print }
  '
)"

BLOCK=$(cat <<EOF
0 21 * * * $WRAPPER $MARKER
EOF
)

TMP="$(mktemp)"
{
  printf '%s\n' "$FILTERED" | sed '/^[[:space:]]*$/d'
  printf '%s\n' "$BLOCK"
} >"$TMP"

crontab "$TMP"
rm -f "$TMP"

echo "Installed section-images daily cron (21:00 UTC = 00:00 Europe/Minsk):"
crontab -l | grep -F "$MARKER" || crontab -l
echo
echo "Wrapper: $WRAPPER"
echo "Requires: SECTION_IMAGES_CRON_SECRET or PRICE_ANALYSIS_CRON_SECRET in $ROOT/.env.production"
echo "Logs:    $ROOT/data/section-images-cron-stdout.log"
echo "Manual:  $WRAPPER"
