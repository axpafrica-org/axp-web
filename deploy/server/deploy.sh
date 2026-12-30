#!/bin/bash
# Deploy one commit of the website API on the AXP server.
#
# Called by .github/workflows/deploy-api.yml, or by deploy/build.sh on the build
# box, over SSH as the forced command of the deploy key, so the key can run
# nothing else:
#   echo "$GITHUB_TOKEN" | ssh web-deploy@<server> deploy <40-char commit sha>
# The token (stdin, optional) is used only to pull from ghcr.io and is never stored.
# By hand on the server:  /opt/axp-web-api/deploy.sh deploy <sha> </dev/null
#
# The image is $IMAGE_REGISTRY/axp-web-api:<sha>, with IMAGE_REGISTRY from .env
# (default ghcr.io/axpafrica-org).
#
# Steps: pull the image unless this machine already has it, restart the API,
# wait until /api/health reports this commit. If it never gets healthy, the
# previous commit is started again.
set -euo pipefail

APP_DIR=/opt/axp-web-api
STATE="$APP_DIR/state"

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

# Where the images are: IMAGE_REGISTRY in .env, with compose.yml's default.
# Exported, so compose uses exactly the value checked here.
IMAGE_REGISTRY=$(sed -n 's/^IMAGE_REGISTRY=//p' .env | tail -n 1 \
  | sed 's/[[:space:]]#.*//' | tr -d "\"'[:space:]")
export IMAGE_REGISTRY="${IMAGE_REGISTRY:-ghcr.io/axpafrica-org}"
if [[ ! "$IMAGE_REGISTRY" =~ ^[a-z0-9.-]+(:[0-9]+)?(/[a-z0-9._-]+)*$ ]]; then
  log "REFUSED: IMAGE_REGISTRY in .env is not a registry address like 127.0.0.1:5000 or ghcr.io/axpafrica-org"
  exit 1
fi
REPO="$IMAGE_REGISTRY/axp-web-api"

# Registry login in a throwaway Docker config, so no credential stays on disk.
export DOCKER_CONFIG; DOCKER_CONFIG=$(mktemp -d)
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
# The token is a GitHub one: it goes to ghcr.io and to no other registry.
token=$(timeout 5 head -c 4096 || true)
if [[ -n "$token" && "$IMAGE_REGISTRY/" == ghcr.io/* ]]; then
  printf '%s' "$token" | docker login ghcr.io -u x-access-token --password-stdin >/dev/null
fi

prev=$(cat "$STATE/current" 2>/dev/null || true)
export IMAGE_TAG="$sha"

if docker image inspect "$REPO:$sha" >/dev/null 2>&1; then
  log "using local images"
else
  # A failed pull stops here, before anything changes.
  log "pull $sha"
  docker compose pull --quiet api
fi

log "start api"
docker compose up -d api

log "wait for /api/health to report $sha"
for _ in $(seq 1 30); do
  body=$(curl -fsS --max-time 5 http://127.0.0.1:3001/api/health 2>/dev/null || true)
  if [[ "$body" == *'"ok":true'* && "$body" == *"\"commit\":\"$sha\""* ]]; then
    echo "$sha" > "$STATE/current"
    [[ -n "$prev" && "$prev" != "$sha" ]] && echo "$prev" > "$STATE/previous"
    log "live: $body"
    # Keep images for this and the previous commit only.
    docker images --format '{{.Repository}}:{{.Tag}}' \
      | grep -E "^$REPO:[0-9a-f]{40}$" \
      | grep -vE ":($sha|${prev:-none})$" \
      | xargs -r docker rmi >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 2
done

log "FAILED: $sha did not become healthy. Last response: ${body:-none}"
docker logs --tail 60 axp-web-api 2>&1 || true
if [[ -n "$prev" && "$prev" != "$sha" ]]; then
  log "rolling back to $prev"
  IMAGE_TAG="$prev" docker compose up -d api
fi
exit 1
