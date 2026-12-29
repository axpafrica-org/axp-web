#!/bin/bash
# Deploy one commit of the website dev copy (API and frontend) on the AXP server.
#
# Called by .github/workflows/deploy-dev.yml over SSH as the forced command of
# the dev deploy key, so the key can run nothing else:
#   echo "$GITHUB_TOKEN" | ssh web-deploy-dev@<server> deploy <40-char commit sha>
# The token (stdin, optional) is used only to pull from ghcr.io and is never stored.
# By hand on the server:  /opt/axp-web-dev/deploy.sh deploy <sha> </dev/null
#
# Steps: pull both images, restart both containers, wait until /api/health
# reports this commit and the site serves it in /version.txt. If either never
# does, the previous commit is started again.
set -euo pipefail

APP_DIR=/opt/axp-web-dev
STATE="$APP_DIR/state"
API_REPO=ghcr.io/axpafrica-org/axp-web-api
SITE_REPO=ghcr.io/axpafrica-org/axp-web-site

cmd="${SSH_ORIGINAL_COMMAND:-$*}"
read -r action sha extra <<<"$cmd" || true

# `check` prints the SHA-256 of the deploy files installed here. The workflow
# compares them with the commit's copies and stops before deploying if they
# differ: these root-owned copies are only ever updated by hand.
if [[ "${action:-}" == check && -z "${sha:-}" ]]; then
  cd "$APP_DIR" && sha256sum compose.yml compose.db-network.yml deploy.sh
  exit 0
fi
if [[ "${action:-}" != deploy || ! "${sha:-}" =~ ^[0-9a-f]{40}$ || -n "${extra:-}" ]]; then
  echo "usage: deploy <40-char commit sha> | check" >&2
  exit 2
fi

cd "$APP_DIR"
exec 9>"$STATE/deploy.lock"
flock -n 9 || { echo "another deploy is running" >&2; exit 1; }

log() { echo "[$(date -u +%FT%TZ)] $*"; }

# Databases in the axp-backoffice-postgres container are reachable only through
# the override. /api/health does not touch them, so a deploy without it would
# look healthy and break every database call: refuse before changing anything.
if grep -Eq '^[A-Z_]*_DB_URL=.*@axp-backoffice-postgres[:/]' .env \
  && ! grep -Eq '^COMPOSE_FILE=.*compose[.]db-network[.]yml' .env; then
  log "REFUSED: .env uses axp-backoffice-postgres but has no COMPOSE_FILE=compose.yml:compose.db-network.yml"
  exit 1
fi

# Registry login in a throwaway Docker config, so no credential stays on disk.
export DOCKER_CONFIG; DOCKER_CONFIG=$(mktemp -d)
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
token=$(timeout 5 head -c 4096 || true)
if [[ -n "$token" ]]; then
  printf '%s' "$token" | docker login ghcr.io -u x-access-token --password-stdin >/dev/null
fi

prev=$(cat "$STATE/current" 2>/dev/null || true)
export IMAGE_TAG="$sha"

log "pull $sha"
docker compose pull --quiet api site

log "start api and site"
docker compose up -d api site

log "wait for /api/health and /version.txt to report $sha"
for _ in $(seq 1 30); do
  api=$(curl -fsS --max-time 5 http://127.0.0.1:3003/api/health 2>/dev/null || true)
  site=$(curl -fsS --max-time 5 http://127.0.0.1:3004/version.txt 2>/dev/null || true)
  if [[ "$api" == *'"ok":true'* && "$api" == *"\"commit\":\"$sha\""* && "$site" == "$sha" ]]; then
    echo "$sha" > "$STATE/current"
    [[ -n "$prev" && "$prev" != "$sha" ]] && echo "$prev" > "$STATE/previous"
    log "live: api $api, site $site"
    # Keep images for this and the previous commit only.
    docker images --format '{{.Repository}}:{{.Tag}}' \
      | grep -E "^($API_REPO|$SITE_REPO):dev-[0-9a-f]{40}$" \
      | grep -vE ":dev-($sha|${prev:-none})$" \
      | xargs -r docker rmi >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 2
done

log "FAILED: $sha did not become healthy. API: ${api:-none}; site: ${site:-none}"
docker logs --tail 40 axp-web-api-dev 2>&1 || true
docker logs --tail 20 axp-web-site-dev 2>&1 || true
if [[ -n "$prev" && "$prev" != "$sha" ]]; then
  log "rolling back to $prev"
  IMAGE_TAG="$prev" docker compose up -d api site
fi
exit 1
