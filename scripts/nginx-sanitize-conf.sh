#!/bin/bash
# Neutralize FastPanel conf.d directives that break Ubuntu nginx 1.24.
# Safe for ExecStartPre and watchdog. Always exits 0.
# Deploy to: /opt/teling/scripts/nginx-sanitize-conf.sh
set +e
LOG=/opt/teling/nginx-sanitize.log
CONF_D=/etc/nginx/conf.d
stamp() { date -u '+%Y-%m-%dT%H:%M:%SZ'; }
log() { echo "$(stamp) $*" >> "$LOG"; }

mkdir -p /opt/teling
touch "$LOG" 2>/dev/null || true

changed=0

backup_once() {
  local f="$1"
  local stamp_s
  stamp_s=$(date -u +%Y%m%d%H%M%S)
  cp -a "$f" "${f}.bak.sanitize.${stamp_s}" 2>/dev/null || true
}

# 1) quic listen breaks nginx 1.24
CONF_REUSE="${CONF_D}/reuseport.conf"
if [ -f "$CONF_REUSE" ] && grep -qE '^\s*listen .*quic' "$CONF_REUSE"; then
  backup_once "$CONF_REUSE"
  sed -i 's/^\(\s*listen .*quic.*\)$/# DISABLED_FOR_SYSTEM_NGINX \1/' "$CONF_REUSE"
  log "commented quic listen in reuseport.conf"
  changed=1
fi

# 2) duplicate ssl_prefer_server_ciphers vs nginx.conf
CONF_SSL="${CONF_D}/ssl.conf"
if [ -f "$CONF_SSL" ] && grep -qE '^\s*ssl_prefer_server_ciphers' "$CONF_SSL"; then
  backup_once "$CONF_SSL"
  sed -i 's/^\(\s*ssl_prefer_server_ciphers\s\)/# DISABLED_DUP \1/' "$CONF_SSL"
  log "commented duplicate ssl_prefer_server_ciphers in ssl.conf"
  changed=1
fi

# 3) parking default_server can steal HTTPS
CONF_PARK="${CONF_D}/parking.conf"
if [ -f "$CONF_PARK" ] && grep -qE 'default_server' "$CONF_PARK"; then
  stamp_s=$(date -u +%Y%m%d%H%M%S)
  mv "$CONF_PARK" "${CONF_D}/parking.conf.disabled-sanitize.${stamp_s}" 2>/dev/null
  if [ ! -f "$CONF_PARK" ]; then
    log "disabled parking.conf default_server"
    changed=1
  else
    log "FAILED to move parking.conf"
  fi
fi

if [ "$changed" -eq 1 ]; then
  log "sanitize applied changes=1"
else
  log "sanitize noop"
fi

# Signal to callers via stdout (watchdog may capture)
if [ "$changed" -eq 1 ]; then
  echo "changed"
else
  echo "noop"
fi
exit 0
