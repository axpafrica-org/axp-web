# Building and deploying from the build box

`deploy/build.sh` tests one commit, builds its images, pushes them to the
private registry and has the server deploy them. It replaces the GitHub Actions
workflows once the move to DigitalOcean is done. Until then the workflows and
ghcr.io keep working as they are.

The registry and the build box are shared with the CRM. Their setup (the
registry, its storage, the SSH tunnel, the build user and the buildx builder) is
described once, in
[deploy/BUILD.md of axp-hsg-admin](https://github.com/axpafrica-org/axp-hsg-admin/blob/dev/deploy/BUILD.md).
This page covers only what is specific to the website.

## Usage

On the build box, in a checkout of this repository, with the tunnel open:

```bash
deploy/build.sh <40-char commit sha> dev --push --deploy
```

```bash
deploy/build.sh <40-char commit sha> prod --push --deploy
```

| | `dev` | `prod` |
| --- | --- | --- |
| Images | `axp-web-api:dev-<sha>`, `axp-web-site:dev-<sha>` | `axp-web-api:<sha>` |
| Server files | `deploy/server-dev` | `deploy/server` |
| Frontend | In the site image | Not deployed from here: Vercel builds it |

Without `--push` the images stay in the build box's Docker engine. Without
`--deploy` no server is touched.

The script works on a clean copy of the commit, so the checkout's branch and
uncommitted changes do not matter. In order, it:

1. checks what can be known to fail early: the commit, the builder, the registry
   (with `--push`), and that the server's deploy files are this commit's (with
   `--deploy`);
2. runs `pnpm lint`, `pnpm test` and the builds in a `node:24` container, with a
   throwaway Postgres on a Docker network of its own for the leads integration
   test. Both containers and the network are removed afterwards;
3. builds the images with the buildx builder and loads them into the local
   engine. For `prod`, when dev built exactly the same files (the same git
   tree), it tags that `dev-<sha>` image as `<sha>` instead;
4. pushes from the local engine, and prints each image, tag and digest;
5. asks the server's deploy user to deploy the commit. `deploy.sh` there waits
   for `/api/health` (and `/version.txt` on dev), and rolls back on failure.

Any failure stops it, so nothing untested is pushed or deployed.

## Setup for the website

The build box needs Docker with buildx, git, ssh, curl and flock. Node and pnpm
are not needed: the checks run in a container.

`--deploy` reads one file per target, `~/.config/axp-web/dev.env` and
`~/.config/axp-web/prod.env`:

```bash
DEPLOY_HOST=<server address>
DEPLOY_USER=web-deploy-dev
# Optional: the full path of the private key, when ssh would not pick it itself.
DEPLOY_KEY_FILE=<path>
```

`DEPLOY_USER` is `web-deploy-dev` for dev and `web-deploy` for prod: the same
users the workflows use, whose keys can only run `deploy.sh`. The server's host
key must already be in the build user's `~/.ssh/known_hosts`.

Settings, all optional, from the environment:

| Variable | Default | What |
| --- | --- | --- |
| `BUILD_REGISTRY` | `127.0.0.1:5000` | Where images are tagged and pushed. Must be the server's `IMAGE_REGISTRY` |
| `BUILDX_BUILDER` | `axp-builder` | The buildx builder |
| `TEST_PG_VERSION` | `18` | Postgres version for the integration test |
| `BUILD_CPUS` | `1` | CPU limit of the checks. The builder has its own |
| `BUILD_CONFIG_DIR` | `~/.config/axp-web` | Where `dev.env` and `prod.env` are |
| `BUILD_WORK_DIR` | `~/.cache/axp-web-build` | Temporary copies and the pnpm store |

## On the server

`deploy.sh` and `compose.yml` take the images from `IMAGE_REGISTRY` in the
server's `.env`:

| Server | `IMAGE_REGISTRY` |
| --- | --- |
| Current server | Leave it out: `ghcr.io/axpafrica-org` |
| DigitalOcean droplet | `127.0.0.1:5000` |

- When every image of the commit is already in the server's Docker engine,
  `deploy.sh` logs `using local images` and does not pull.
- The GitHub token the workflows send is used for ghcr.io only.
- Rollback starts the previous commit from the same `IMAGE_REGISTRY`. When you
  change it on a server that is already running, first give the running image its
  name in the new registry (`docker tag <old name> <new name>`), or the first
  deploy has nothing to roll back to. Images under the old name are no longer
  cleaned up; remove them by hand.
- `compose.yml`, `compose.db-network.yml` and `deploy.sh` are root-owned copies.
  When they change, install the commit's copies before deploying it.
