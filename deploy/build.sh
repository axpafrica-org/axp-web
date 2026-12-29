#!/bin/bash
# Test and build one commit on the build box, then push and deploy it.
#
#   deploy/build.sh <40-char commit sha> dev|prod [--push] [--deploy]
#
#   dev       axp-web-api:dev-<sha> and axp-web-site:dev-<sha>
#   prod      axp-web-api:<sha> (the production site is on Vercel). When dev
#             was built from exactly the same files, its image is tagged again
#             instead of building.
#   --push    push the images from the local engine to $BUILD_REGISTRY
#   --deploy  have the server deploy <sha>, through its deploy user
#
# It works on a clean copy of the commit, never on this checkout's files.
# Setup, settings and the config file for --deploy: deploy/BUILD.md.
set -euo pipefail

BUILD_REGISTRY="${BUILD_REGISTRY:-127.0.0.1:5000}"
BUILDER="${BUILDX_BUILDER:-axp-builder}"
CPUS="${BUILD_CPUS:-1}"   # for the checks; the builder has its own limit
WORK="${BUILD_WORK_DIR:-$HOME/.cache/axp-web-build}"
CONFIG_DIR="${BUILD_CONFIG_DIR:-$HOME/.config/axp-web}"
SOURCE_LABEL=org.opencontainers.image.source=https://github.com/axpafrica-org/axp-web

log() { echo "[$(date -u +%FT%TZ)] $*"; }
die() { echo "build.sh: $*" >&2; exit 1; }
usage() { echo "usage: deploy/build.sh <40-char commit sha> dev|prod [--push] [--deploy]" >&2; exit 2; }

[[ $# -ge 2 && "$1" =~ ^[0-9a-f]{40}$ ]] || usage
sha=$1 target=$2 push='' deploy=''
shift 2
for arg in "$@"; do
  case "$arg" in
    --push) push=1 ;;
    --deploy) deploy=1 ;;
    *) usage ;;
  esac
done
case "$target" in
  dev) tag="dev-$sha" server_files=deploy/server-dev ;;
  prod) tag="$sha" server_files=deploy/server ;;
  *) usage ;;
esac
api="$BUILD_REGISTRY/axp-web-api"
site="$BUILD_REGISTRY/axp-web-site"

cd "$(dirname "${BASH_SOURCE[0]}")/.."

# One build at a time: the box may have a single CPU to spare.
mkdir -p "$WORK"
exec 9>"$WORK/build.lock"
flock -n 9 || die "another build is running"

run="axp-web-build-$$"   # names this run's containers and network
rm -rf "$WORK"/run.*   # left by a run that was killed; the lock says none is active
tmp=$(mktemp -d "$WORK/run.XXXXXX")
cleanup() {
  docker rm -fv "$run-checks" "$run-postgres" >/dev/null 2>&1 || true
  docker network rm "$run" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# --- What can be known to fail is checked first, before the long part --------

git fetch --quiet origin +refs/heads/dev:refs/remotes/origin/dev
git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch --quiet origin "$sha" \
  || die "commit $sha is not in this repository"

docker buildx inspect "$BUILDER" >/dev/null 2>&1 \
  || die "no buildx builder \"$BUILDER\" (see deploy/BUILD.md)"

if [[ -n "$push" && "$BUILD_REGISTRY" =~ ^(127\.0\.0\.1|localhost): ]]; then
  curl -sS -o /dev/null --max-time 10 "http://$BUILD_REGISTRY/v2/" \
    || die "no registry at $BUILD_REGISTRY: is the SSH tunnel open? (see deploy/BUILD.md)"
fi

setting() { sed -n "s/^$1=//p" "$CONFIG_DIR/$target.env" | tail -n 1 | tr -d "\"'[:space:]"; }
if [[ -n "$deploy" ]]; then
  [[ -r "$CONFIG_DIR/$target.env" ]] || die "--deploy needs $CONFIG_DIR/$target.env (see deploy/BUILD.md)"
  host=$(setting DEPLOY_HOST) user=$(setting DEPLOY_USER) key_file=$(setting DEPLOY_KEY_FILE)
  [[ "$host" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ && "$user" =~ ^[a-z_][a-z0-9_-]*$ ]] \
    || die "DEPLOY_HOST and DEPLOY_USER must be set in $CONFIG_DIR/$target.env"
  ssh_options=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o ServerAliveInterval=30)
  [[ -z "$key_file" ]] || ssh_options+=(-i "$key_file" -o IdentitiesOnly=yes)
fi
# The deploy key can only run the server's deploy.sh: `check` or `deploy <sha>`.
# shellcheck disable=SC2029
on_server() { ssh "${ssh_options[@]}" "$user@$host" "$@" </dev/null; }

# The server's compose files and deploy.sh are root-owned copies installed by
# hand. As in the workflows, stop if they are not this commit's.
check_server_files() {
  local file expected actual
  expected=$(for file in compose.yml compose.db-network.yml deploy.sh; do
    printf '%s  %s\n' "$(git show "$sha:$server_files/$file" | sha256sum | cut -d ' ' -f 1)" "$file"
  done)
  actual=$(on_server check) || die "the $target server did not answer \"check\""
  [[ "$actual" == "$expected" ]] || die "the $target server's deploy files differ from $server_files in this commit.
Install this commit's copies on the server first.
This commit:
$expected
On the server:
$actual"
}
[[ -z "$deploy" ]] || check_server_files

# --- Checks: the same as CI --------------------------------------------------

copy_of_commit() { mkdir "$1" && git archive "$sha" | tar -x -C "$1"; }

log "check $sha: lint, tests, builds"
copy_of_commit "$tmp/checks"
docker network create "$run" >/dev/null
docker run -d --name "$run-postgres" --network "$run" --network-alias postgres --cpus "$CPUS" \
  -e POSTGRES_HOST_AUTH_METHOD=trust "postgres:${TEST_PG_VERSION:-18}" >/dev/null
# Over TCP: while the image sets itself up it answers on its socket only.
for _ in $(seq 1 60); do
  docker exec "$run-postgres" pg_isready -q -h 127.0.0.1 -U postgres && break
  sleep 1
done
docker exec "$run-postgres" pg_isready -q -h 127.0.0.1 -U postgres || die "the test Postgres did not start"

# The site image builds the site, so for dev only the API bundle is built here.
if [[ "$target" == dev ]]; then build_script=build:api; else build_script=vercel-build; fi

# In the background, because bash handles Ctrl-C during `wait` but not while a
# command runs in the foreground. Leaving removes the container.
docker run --rm --name "$run-checks" --network "$run" --cpus "$CPUS" --user "$(id -u):$(id -g)" \
  -v "$WORK:/work" -w "/work/${tmp##*/}/checks" \
  -e HOME=/work/home -e CI=true -e BUILD_SCRIPT="$build_script" \
  -e HOMEREADY_TEST_PG_URL="postgres://postgres@postgres:5432/postgres?sslmode=disable" \
  node:24-slim bash -euc '
    npm install --prefix /work/pnpm --no-fund --no-audit --loglevel=error pnpm@10
    export PATH="/work/pnpm/node_modules/.bin:$PATH"
    pnpm install --frozen-lockfile --store-dir /work/pnpm-store
    pnpm lint
    pnpm test
    pnpm --filter client run "$BUILD_SCRIPT"
  ' &
wait "$!"

# --- Images ------------------------------------------------------------------

copy_of_commit "$tmp/source"
summary=()

build() { # <image> <docker build arguments>
  local image=$1; shift
  log "build $image:$tag"
  docker buildx build --builder "$BUILDER" --load --provenance=false \
    --label "$SOURCE_LABEL" --tag "$image:$tag" "$@" "$tmp/source"
}

# The API image does not contain its commit (compose passes it in as GIT_SHA),
# so an image dev built from the same files is the image this would build.
reuse_dev_image() {
  local commit tree want
  want=$(git rev-parse "$sha^{tree}")
  while read -r commit tree; do
    [[ "$tree" == "$want" ]] || continue
    if docker image inspect "$api:dev-$commit" >/dev/null 2>&1 \
      || docker pull --quiet "$api:dev-$commit" >/dev/null 2>&1; then
      docker tag "$api:dev-$commit" "$api:$tag" || return 1
      log "dev built the same files: tagged $api:dev-$commit as $tag"
      return 0
    fi
  done < <(git log -n 200 --format='%H %T' refs/remotes/origin/dev "$sha")
  return 1
}

if [[ "$target" == prod ]] && reuse_dev_image; then
  how=retagged
else
  build "$api" --file "$tmp/source/Dockerfile"
  how=built
fi
images=("$api")
if [[ "$target" == dev ]]; then
  build "$site" --file "$tmp/source/deploy/site/Dockerfile" --build-arg "GIT_SHA=$sha"
  images+=("$site")
fi

for image in "${images[@]}"; do
  if [[ -n "$push" ]]; then
    log "push $image:$tag"
    pushed=$(docker push "$image:$tag") || die "pushing $image:$tag failed"
    digest=$(sed -n 's/.*digest: \(sha256:[0-9a-f]\{64\}\).*/\1/p' <<<"$pushed" | tail -n 1)
    summary+=("$image|$tag|${digest:-unknown}|$how, pushed")
  else
    # A registry digest exists only after a push; this is the engine's image ID.
    summary+=("$image|$tag|$(docker image inspect --format '{{.Id}}' "$image:$tag")|$how, not pushed (image ID)")
  fi
done

echo
for line in "${summary[@]}"; do
  IFS='|' read -r image image_tag digest status <<<"$line"
  printf 'image:  %s\ntag:    %s\ndigest: %s\nstatus: %s\n\n' "$image" "$image_tag" "$digest" "$status"
done

# --- Deploy ------------------------------------------------------------------

if [[ -n "$deploy" ]]; then
  check_server_files   # again: the build took a while
  log "deploy $sha to $target"
  on_server deploy "$sha"
fi
log "done"
