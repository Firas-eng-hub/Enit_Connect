#!/usr/bin/env bash
################################################################################
# ENIT Connect — production deploy with automatic rollback
#
# Usage (from the deploy directory, normally /opt/enit-connect):
#   ./scripts/deploy.sh sha-1a2b3c4      # deploy an image tag pushed by CI
#   ./scripts/deploy.sh previous         # roll back to the images that ran before the last deploy
#
# Called by .github/workflows/cd-deploy.yml; can also be run by hand on the server.
#
# Steps:
#   1. Detect the current layout from the running containers (uploads bind mount
#      vs named volume, Backend/.env vs .env) so a deploy never orphans data.
#   2. Tag the images currently running as :previous (the rollback target).
#   3. Back up the database and uploads (scripts/backup.sh) — migrations run at
#      backend start-up and are forward-only, so this is the DB safety net.
#   4. Pull the new images and `docker compose up -d`.
#   5. Wait until the backend /ready endpoint and the site answer.
#   6. On failure, start the :previous images again and exit 1.
#
# Environment (all optional):
#   DEPLOY_DIR         directory holding docker-compose.yml   (script's parent dir)
#   READY_TIMEOUT      seconds to wait for /ready             (120)
#   SKIP_BACKUP=1      skip step 3 (not recommended)
#   SITE_URL           URL checked for the frontend           (http://localhost/)
################################################################################
set -Eeuo pipefail

TAG="${1:-}"
[[ -n "$TAG" ]] || { echo "usage: $0 <image-tag>"; exit 2; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_DIR="${DEPLOY_DIR:-$(dirname "$SCRIPT_DIR")}"
READY_TIMEOUT="${READY_TIMEOUT:-120}"
SITE_URL="${SITE_URL:-http://localhost/}"
BACKEND_IMAGE="firaskali/enit-connect-backend"
FRONTEND_IMAGE="firaskali/enit-connect-frontend"
BACKEND_CONTAINER="tic-backend"
FRONTEND_CONTAINER="tic-frontend"

log() { echo "[$(date '+%F %T')] $*"; }
fail() { log "ERROR: $*"; exit 1; }
summary() { [[ -n "${GITHUB_STEP_SUMMARY:-}" ]] && echo "$*" >> "$GITHUB_STEP_SUMMARY" || true; }

cd "$DEPLOY_DIR"
[[ -f docker-compose.yml ]] || fail "no docker-compose.yml in $DEPLOY_DIR"

# One deploy at a time.
exec 8>"/tmp/enit-deploy.lock"
flock -n 8 || fail "another deploy is already running"

container_running() { [[ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" == "true" ]]; }

# ---------------------------------------------------------------- 1. layout
if [[ -f Backend/.env ]]; then
  export BACKEND_ENV_FILE="./Backend/.env"
else
  export BACKEND_ENV_FILE="./.env"
fi
[[ -f "$BACKEND_ENV_FILE" ]] || fail "backend env file $BACKEND_ENV_FILE not found"

UPLOADS_MOUNT=""
if docker inspect "$BACKEND_CONTAINER" >/dev/null 2>&1; then
  UPLOADS_MOUNT="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/uploads"}}{{.Type}}|{{.Name}}|{{.Source}}{{end}}{{end}}' "$BACKEND_CONTAINER")"
fi
case "$UPLOADS_MOUNT" in
  bind\|*)
    export UPLOADS_SOURCE="${UPLOADS_MOUNT##*|}"          # keep the exact host path in use
    BACKUP_UPLOADS=(UPLOADS_DIR="$UPLOADS_SOURCE")
    ;;
  volume\|tic-uploads\|*|"")
    export UPLOADS_SOURCE="uploads_data"                   # named volume tic-uploads
    BACKUP_UPLOADS=(UPLOADS_VOLUME="tic-uploads")
    ;;
  *)
    fail "unexpected uploads mount '$UPLOADS_MOUNT' on $BACKEND_CONTAINER — refusing to guess"
    ;;
esac
log "Layout: env file $BACKEND_ENV_FILE, uploads $UPLOADS_SOURCE"

# ------------------------------------------------- 2. remember what is running
HAVE_PREVIOUS=false
if [[ "$TAG" != "previous" ]] && container_running "$BACKEND_CONTAINER" && container_running "$FRONTEND_CONTAINER"; then
  PREV_DESC="$(docker inspect -f '{{.Config.Image}}' "$BACKEND_CONTAINER")"
  docker tag "$(docker inspect -f '{{.Image}}' "$BACKEND_CONTAINER")" "$BACKEND_IMAGE:previous"
  docker tag "$(docker inspect -f '{{.Image}}' "$FRONTEND_CONTAINER")" "$FRONTEND_IMAGE:previous"
  echo "$PREV_DESC" > .previous-tag
  HAVE_PREVIOUS=true
  log "Rollback target: $PREV_DESC (tagged :previous)"
elif [[ "$TAG" == "previous" ]]; then
  log "Rolling back to :previous ($(cat .previous-tag 2>/dev/null || echo unknown))"
else
  log "WARN: stack not running, no rollback target for this deploy"
fi

# ------------------------------------------------------------------ 3. backup
if [[ "${SKIP_BACKUP:-0}" == "1" ]]; then
  log "WARN: SKIP_BACKUP=1, no pre-deploy backup"
elif container_running tic-db; then
  log "Pre-deploy backup"
  env "${BACKUP_UPLOADS[@]}" "$SCRIPT_DIR/backup.sh" || fail "pre-deploy backup failed, nothing was changed"
else
  log "WARN: database container not running (first install?), skipping backup"
fi

# ------------------------------------------------------------- 4. deploy
wait_ready() {
  local deadline=$((SECONDS + READY_TIMEOUT))
  while (( SECONDS < deadline )); do
    if docker exec "$BACKEND_CONTAINER" curl -fsS -o /dev/null http://localhost:3000/ready 2>/dev/null \
       && curl -fsS -o /dev/null "$SITE_URL" 2>/dev/null; then
      return 0
    fi
    sleep 3
  done
  return 1
}

start() {
  TAG="$1" docker compose up -d --remove-orphans
}

if [[ "$TAG" != "previous" ]]; then
  log "Pulling images $TAG"
  TAG="$TAG" docker compose pull backend frontend
fi

log "Starting $TAG"
DEPLOY_OK=false
if start "$TAG" && wait_ready; then
  DEPLOY_OK=true
fi

# ------------------------------------------------------ 5/6. verify / rollback
if $DEPLOY_OK; then
  echo "$TAG" > .last-good-tag
  docker image prune -f >/dev/null
  log "Deploy OK: $TAG is serving"
  summary "| Deployed | \`$TAG\` |"
  exit 0
fi

log "Deploy of $TAG failed: backend /ready or $SITE_URL did not answer within ${READY_TIMEOUT}s"
docker compose logs --tail=80 backend || true

if $HAVE_PREVIOUS; then
  log "Rolling back to :previous ($(cat .previous-tag))"
  if start previous && wait_ready; then
    log "Rollback OK: $(cat .previous-tag) is serving again"
    summary "| Deploy failed, rolled back to | \`$(cat .previous-tag)\` |"
  else
    log "ERROR: rollback did not become ready either — manual action needed"
    summary "| Deploy AND rollback failed | manual action needed |"
  fi
fi
exit 1
