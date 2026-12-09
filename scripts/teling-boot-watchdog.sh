#!/bin/bash
# Auto-heal teling nginx/Next after reboot or FastPanel config regressions; email on unrecovered failure.
# Deploy to: /opt/teling/scripts/teling-boot-watchdog.sh
set -u
LOG=/opt/teling/watchdog.log
APP=/opt/teling
SANITIZE=/opt/teling/scripts/nginx-sanitize-conf.sh
ALERT_TO=ant.izotov@gmail.com
STATE_DIR=/opt/teling/data
ALERT_STATE="$STATE_DIR/watchdog-alert.state"
ALERT_COOLDOWN_SEC=1800
MODE="${1:-boot}"   # boot | check

stamp() { date -u '+%Y-%m-%dT%H:%M:%SZ'; }
log() { echo "$(stamp) [$MODE] $*" >> "$LOG"; }

mkdir -p "$STATE_DIR"
touch "$LOG"

if [ "$MODE" = "boot" ]; then
  sleep 45
fi

nginx_needs_reload=0

# Single heal path for FastPanel conf.d poison
if [ -x "$SANITIZE" ]; then
  sanitize_out=$("$SANITIZE" 2>>"$LOG" || true)
  if echo "$sanitize_out" | grep -q changed; then
    nginx_needs_reload=1
    log "sanitize reported changes"
  fi
else
  log "sanitize missing or not executable: $SANITIZE"
fi

# Ensure system nginx is up on :80/:443
if ! ss -ltn | grep -qE ':80\s'; then
  if /usr/sbin/nginx -t >>"$LOG" 2>&1; then
    systemctl start nginx >>"$LOG" 2>&1 || true
    log "started nginx.service"
    sleep 2
  else
    log "nginx -t FAILED; not starting"
  fi
elif ! systemctl is-active --quiet nginx; then
  systemctl start nginx >>"$LOG" 2>&1 || true
  log "nginx inactive but :80 present; attempted start"
elif [ "$nginx_needs_reload" -eq 1 ]; then
  if /usr/sbin/nginx -t >>"$LOG" 2>&1; then
    systemctl reload nginx >>"$LOG" 2>&1 || systemctl restart nginx >>"$LOG" 2>&1 || true
    log "reloaded nginx after sanitize"
  else
    log "nginx -t FAILED after sanitize; not reloading"
  fi
fi

# Ensure Next on 127.0.0.1:10024
next_ok() { curl -s -o /dev/null --max-time 5 http://127.0.0.1:10024/; }
if ! next_ok; then
  if [ -x /usr/bin/node ] && [ -f "$APP/scripts/start-next.cjs" ]; then
    ss -ltnp 2>/dev/null | grep ':10024' | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | xargs -r kill 2>/dev/null || true
    sleep 2
    cd "$APP"
    nohup /usr/bin/node scripts/start-next.cjs > "$APP/next-only.log" 2>&1 </dev/null &
    log "restarted next via start-next.cjs"
    sleep 5
  fi
fi

NEXT_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 http://127.0.0.1:10024/ || echo 000)
NGX_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -H 'Host: teling.by' http://127.0.0.1/ || echo 000)
PUB_CODE=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 12 --resolve teling.by:443:127.0.0.1 https://teling.by/ || echo 000)
log "health next=$NEXT_CODE nginx_http=$NGX_CODE local_https=$PUB_CODE"

healthy=1
case "$NEXT_CODE" in 200|301|302|304|308) ;; *) healthy=0 ;; esac
case "$NGX_CODE" in 200|301|302|304|308) ;; *) healthy=0 ;; esac
case "$PUB_CODE" in 200|301|302|304|308) ;; *) healthy=0 ;; esac

send_alert() {
  local subject="$1"
  local body="$2"
  local now last
  now=$(date +%s)
  last=0
  if [ -f "$ALERT_STATE" ]; then
    last=$(cat "$ALERT_STATE" 2>/dev/null || echo 0)
  fi
  if [ $((now - last)) -lt "$ALERT_COOLDOWN_SEC" ]; then
    log "alert suppressed (cooldown); last=$last"
    return 0
  fi
  python3 - "$ALERT_TO" "$subject" "$body" <<'PY' >>"$LOG" 2>&1
import sys, smtplib, pathlib
from email.mime.text import MIMEText

to, subject, body = sys.argv[1], sys.argv[2], sys.argv[3]
env = {}
path = pathlib.Path("/opt/teling/.env.production")
if path.exists():
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")

host = env.get("SMTP_HOST")
user = env.get("SMTP_USER")
password = env.get("SMTP_PASS")
port = int(env.get("SMTP_PORT") or "465")
secure = env.get("SMTP_SECURE", "true").lower() != "false"
frm = env.get("SMTP_FROM") or (f'"Teling Watchdog" <{user}>' if user else None)
if not all([host, user, password, frm]):
    print("SMTP incomplete in .env.production; cannot send alert")
    sys.exit(2)

msg = MIMEText(body, "plain", "utf-8")
msg["Subject"] = subject
msg["From"] = frm
msg["To"] = to

if secure or port == 465:
    with smtplib.SMTP_SSL(host, port, timeout=30) as s:
        s.login(user, password)
        s.sendmail(user, [to], msg.as_string())
else:
    with smtplib.SMTP(host, port, timeout=30) as s:
        s.starttls()
        s.login(user, password)
        s.sendmail(user, [to], msg.as_string())
print("alert mailed to", to)
PY
  if [ $? -eq 0 ]; then
    echo "$now" > "$ALERT_STATE"
    log "alert mailed to $ALERT_TO"
  else
    log "alert mail FAILED"
  fi
}

if [ "$healthy" -eq 1 ]; then
  rm -f "$ALERT_STATE"
  exit 0
fi

send_alert \
  "Teling DOWN: next=$NEXT_CODE nginx=$NGX_CODE https=$PUB_CODE" \
  "Host: $(hostname) at $(stamp)
MODE=$MODE
next(127.0.0.1:10024)=$NEXT_CODE
nginx(http Host teling.by)=$NGX_CODE
local_https(SNI teling.by)=$PUB_CODE

Watchdog attempted auto-heal. Check /opt/teling/watchdog.log
ss: $(ss -ltn | grep -E ':80|:443|:10024' | tr '\n' ' ')"
exit 1
