#!/usr/bin/env bash
# One-shot local setup + run, with everything logged to run-local.log so it
# can be inspected afterward without needing to copy/paste terminal output.
set -uo pipefail
cd "$(dirname "$0")"

LOG="run-local.log"
: > "$LOG"
log() { echo "$@" | tee -a "$LOG"; }

log "=== $(date) ==="
log "--- node/npm versions ---"
node -v 2>&1 | tee -a "$LOG"
npm -v 2>&1 | tee -a "$LOG"

log "--- npm install ---"
npm install 2>&1 | tee -a "$LOG"
INSTALL_STATUS=${PIPESTATUS[0]}
log "npm install exit code: $INSTALL_STATUS"
if [ "$INSTALL_STATUS" -ne 0 ]; then
  log "STOPPED: npm install failed, see above."
  exit 1
fi

if [ ! -f .env ]; then
  log "--- creating .env from .env.example ---"
  cp .env.example .env
fi

log "--- checking for a process already on port 5432 or 3000 ---"
lsof -i :5432 2>&1 | tee -a "$LOG" || true
lsof -i :3000 2>&1 | tee -a "$LOG" || true

log "--- starting local db (db:local) in background ---"
rm -rf .pglite-data
nohup npm run db:local >> "$LOG" 2>&1 &
DB_PID=$!
log "db:local pid: $DB_PID"

log "--- waiting for local db to accept connections ---"
READY=0
for i in $(seq 1 20); do
  if (exec 3<>/dev/tcp/127.0.0.1/5432) 2>/dev/null; then
    exec 3<&- 3>&-
    READY=1
    log "db is accepting TCP connections after ${i}s"
    break
  fi
  sleep 1
done
if [ "$READY" -ne 1 ]; then
  log "STOPPED: local db never opened port 5432 after 20s. Check the db:local output above/below."
  wait "$DB_PID" 2>&1 | tee -a "$LOG"
  exit 1
fi

export DATABASE_URL="postgresql://postgres@127.0.0.1:5432/postgres"
export AUTH_SECRET="dev-only-secret-change-me-CJ8sQ2m8Kx7hT1vN4pR9wL3fA6dY0zB5"
export NEXT_PUBLIC_APP_URL="http://localhost:3000"

log "--- db:migrate ---"
npm run db:migrate 2>&1 | tee -a "$LOG"
MIGRATE_STATUS=${PIPESTATUS[0]}
log "db:migrate exit code: $MIGRATE_STATUS"
if [ "$MIGRATE_STATUS" -ne 0 ]; then
  log "STOPPED: migration failed, see above."
  exit 1
fi

log "--- db:seed ---"
npm run db:seed 2>&1 | tee -a "$LOG"
log "db:seed exit code: ${PIPESTATUS[0]}"

log "--- starting dev server in background ---"
nohup npm run dev >> "$LOG" 2>&1 &
DEV_PID=$!
log "dev server pid: $DEV_PID"

log "--- waiting for http://localhost:3000 to respond ---"
UP=0
for i in $(seq 1 20); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ 2>/dev/null || echo "000")
  if [ "$CODE" = "200" ]; then
    UP=1
    log "app responded 200 after ${i}s"
    break
  fi
  sleep 1
done

if [ "$UP" -eq 1 ]; then
  log ""
  log "=== SUCCESS: open http://localhost:3000 in your browser ==="
  log "(db:local pid $DB_PID and dev server pid $DEV_PID are running in the background — leave this terminal window open)"
else
  log ""
  log "=== FAILED: app never returned 200. Full server log is above. ==="
fi
