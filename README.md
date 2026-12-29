# AXP Africa — Public Website

The public website for AXP Africa: a React single-page app with a small Hono API
that connects it to the AXP CRM. The site and the API deploy together to one
Vercel project on one origin.

## Layout

- `apps/client` — React 19, Vite, Tailwind CSS v4, react-router. Also holds
  `api/index.js`, the Vercel Function that serves `/api/*`.
- `apps/server` — the Hono API. Routes in `routes/*.route.ts` auto-mount at
  `/api/<name>`.
- `packages/shared` — the API response envelope (`@repo/shared/http`).

## API

| Route | What it does |
| --- | --- |
| `GET /api/health` | Liveness check |
| `GET /api/knowledge` | Knowledge Centre posts. None for now: the site shows its built-in guides (see below) |
| `GET /api/properties`, `GET /api/properties/:slug` | Published listings from the listings database (see below) |
| `/api/account/*` | Answers 410 `ACCOUNTS_MOVED`: customers sign in to the customer portal |
| `/api/homeready/*` | HomeReady sign-up for `/register`: register, verify, resend (see below) |

The site owns no schema. Its server reads and inserts in databases whose
schemas the CRM repo owns, each with its own least-privilege login. The old
Supabase CRM is retired and nothing calls it. The unused `POST /api/leads`
enquiry route went with it: visitors register interest through `/register`.
Customers sign in at the customer portal (`app.axpafrica.com`); `/auth`,
`/sign-in`, `/login`, `/sign-up` and `/dashboard` redirect there.

Listings are published from the AXP CRM's Properties module. When an SPG
Senior approves an estate for the website, the CRM writes it to the
`axp_listings` database; unpublishing removes it. With `LISTINGS_DB_URL` set,
`/api/properties` reads the `published_properties` view there as
`listings_website`, a role that can read that view and nothing else
(`apps/server/services/listings-db.ts`). Without it, or when the database
cannot be read, the route answers 502 `LISTINGS_UNAVAILABLE`. When someone presses Register interest on
a listing's page, `/register` carries the listing's slug and the lead is saved
with it in `"listingSlug"`, so the CRM files the case under that estate.

Knowledge Centre articles used to come from the old CRM's Supabase, which has
been off since December 2026. The new CRM does not send any to the website yet,
so the page shows the guides in `apps/client/src/data/knowledge.ts`. To bring
articles back, read them in `apps/server/services/knowledge.ts`: the page, the
article pages, the home page event card and the sitemap follow.

## Local development

```bash
pnpm install
cp .env.example .env   # then fill in the settings you need
cd apps/client && pnpm dev
```

Open `http://localhost:3100`. The Vite dev server runs the Hono API in-process
under `/api/*`, so there is nothing else to start.

## Environment

| Variable | Where | Purpose |
| --- | --- | --- |
| `LEADS_DB_URL` | server | Leads database as `leads_website` (INSERT only). See "HomeReady sign-up". |
| `LISTINGS_DB_URL` | server | Listings database as `listings_website` (reads `published_properties` only). Unset, listings answer 502. |
| `ANALYTICS_DB_URL` | server, optional | Website activity database as `analytics_website` (INSERT only). |
| `HOMEREADY_STORE_DB_URL` | server | Leads database as `leads_website_otp` (the `website_otp` schema only). |
| `HOMEREADY_OTP_SECRET` | server | 32+ random bytes, e.g. `openssl rand -hex 32`. Hashes codes and rate-limit keys. |
| `RESEND_API_KEY` | server | Resend API key (`re_...`). |
| `RESEND_FROM` | server | Sender, e.g. `AXP HomeReady <homeready@axpafrica.com>`, on a domain verified in Resend. |
| `DATABASE_CA_CERT` | server, optional | PEM of the database CA (on DigitalOcean, the cluster's CA certificate). Turns on certificate verification for every database connection. `\n` may stand for line breaks. The old name `SUPABASE_DB_CA_CERT` is still read for one release. |
| `VITE_LISTINGS_API_BASE_URL` | browser | Listings feed base URL |
| `VITE_API_BASE_URL` | browser, optional | Points the site at a different API origin. In production, `https://webapi.axpcrm.cloud` once the API runs on the AXP server (below); unset, the site uses its own Vercel Function. |
| `VITE_SITE_URL` | build, optional | The site's own address, for the structured data in `index.html`. Unset, the live Vercel build uses `https://www.axpafrica.com`, a preview uses its own address, and any other build leaves it out. The dev site image sets it. |

Browser variables must start with `VITE_` and are public. Never put a secret in one.

## HomeReady sign-up (`/register`)

A visitor fills in the form, confirms their email with a 6-digit code, and the
server inserts **one row** into `public.leads` in the leads database. The HSG
admin app reads new rows from `public.homeready_leads` every 5 minutes and opens
a case per row. The website never updates or deletes a lead, and never reads one.

`/register` sits alongside the existing "Register interest" route on
`/contact`; it does not replace it, and it is left out of the sitemap.

**Flow.** `POST /api/homeready/register` validates the form, keeps it in the
website's own `website_otp` schema with an HMAC of the code, and emails the code
through Resend. `POST /api/homeready/verify` checks the code and inserts the
lead with `verificationMethod = 'OTP'`, `verifiedAt` = now and `consentAt` = the
time of the original submission, then deletes the pending copy.
`POST /api/homeready/resend` sends a new code. Codes expire after 10 minutes,
allow 5 wrong tries, and can be resent once a minute. Per hour: 10 sign-ups per
IP, 5 code emails per email address, 5 sign-ups per phone, 30 verifications and
10 resends per IP. A filled honeypot field gets a normal-looking answer and
nothing is stored. Repeat sign-ups are inserted like any other: the admin app
flags duplicates, and the website never says whether an email is known.

If any HomeReady variable under "Environment" is missing, or `PRIVACY_NOTICE` is unset,
the endpoints answer 503 and the rest of the site carries on.

Nothing personal is logged: database errors log their Postgres code only, and
email errors log Resend's error name and HTTP status.

**Leads database roles** (run once by the database owner):

```sql
-- INSERT on public.leads only. No SELECT, so the website never uses RETURNING.
create role leads_website with login password '<secret>';
grant usage on schema public to leads_website;
grant insert on public.leads to leads_website;
create policy "leads_website can insert" on public.leads for insert to leads_website with check (true);
```

Then run [`docs/homeready-website-otp.sql`](docs/homeready-website-otp.sql),
which creates the `website_otp` schema and the `leads_website_otp` role. It does
not touch `public.leads` or the view.

Use a direct connection, not a transaction-mode pooler. On DigitalOcean
Managed PostgreSQL that is the private host on port 25060:

```
LEADS_DB_URL=postgresql://leads_website:<secret>@<private-host>:25060/axp_leads?sslmode=verify-full
HOMEREADY_STORE_DB_URL=postgresql://leads_website_otp:<secret>@<private-host>:25060/axp_leads?sslmode=verify-full
DATABASE_CA_CERT="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"
```

TLS is on for non-local hosts. With `DATABASE_CA_CERT` set, the server
certificate is verified against that CA; without it the connection is only
encrypted. `sslmode=disable` turns TLS off, for the database container on the
current server. Any other `sslmode` in the URL is ignored.

**Privacy notice version.** `PRIVACY_NOTICE` in
`packages/shared/src/homeready.ts` holds the notice's URL and version string
(for example `PN-2026-01`). The version is written to `"consentVersion"` with
every lead, so change it whenever the notice's wording changes. It is currently
`https://axpafrica.com`, version `0.1.0`. Set it to `null` to close
registration: the form still renders, but registrations are refused.

**Lead sources.** `"leadSource"` must match, ignoring case, an active lead
source in the admin app's Settings → Leads, or the case gets no source. It
defaults to `Website`. If the visitor arrived with `utm_source` or
`utm_campaign` (for example `?utm_source=instagram` on an Instagram link), the
first value seen in that tab is kept until they submit, and mapped through
`LEAD_SOURCE_MAP` in `packages/shared/src/homeready.ts`:

| UTM value (any case) | Lead source |
| --- | --- |
| `instagram`, `ig` | `Instagram` |
| anything else / none | `Website` |

Add a line to the map when a new campaign source is created in the admin app.

**Tests.** `apps/server/__tests__/homeready-validation.test.ts` covers the
shared rules and the UTM mapping, `homeready-flow.test.ts` covers the code
flow, and `homeready-db.integration.test.ts` rebuilds the leads contract in a
throwaway Postgres database. The integration test is skipped unless
`HOMEREADY_TEST_PG_URL` is set:

```bash
docker run --rm -d -p 55432:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16
HOMEREADY_TEST_PG_URL=postgres://postgres@127.0.0.1:55432/postgres pnpm test
```

## Sitemap

`/sitemap.xml` is an index of three sitemaps, and `robots.txt` points to it:

| Sitemap | Lists | Comes from |
| --- | --- | --- |
| `/sitemap-pages.xml` | The fixed pages | `apps/client/scripts/generate-sitemap.mjs`, after every build |
| `/sitemap-estates.xml` | Published estates | `GET /api/sitemap/estates`, from the listings database |
| `/sitemap-articles.xml` | Published Knowledge Centre posts, once they have a source | `GET /api/sitemap/articles`, from `services/knowledge.ts` |

The script reads the routes in `App.tsx`, leaving out redirects, `/register` and
the old account addresses. It uses the address in `VITE_SITE_URL` (see
Environment); a build without one gets no sitemap.

The other two are read on every request, so an estate is listed when it is
published and dropped when it is unpublished, with no build. When a source is
down they answer 503 and the fixed pages still work. In production
`apps/client/vercel.json` sends them to the API on the AXP server, because the
site's own Vercel Function has no listings database; on dev,
`deploy/site/nginx.conf` does.

## Deploying (Vercel)

- Root Directory: `apps/client`, with "Include files outside the root directory" on.
- Vercel runs `vercel-build`, which bundles the API into `apps/client/api/_server/`
  and then builds the site into `dist/`.
- `apps/client/vercel.json` rewrites `/api/*` to the function and everything else
  to `index.html`.
- Set the server and browser variables above in the Vercel project.

## API on the AXP server

The API can also run as a container on the AXP server, next to the leads
database, at `https://webapi.axpcrm.cloud`. The frontend stays on Vercel and
calls it through `VITE_API_BASE_URL`; the server variables then live on the AXP
server instead of in Vercel.

- **Image.** `Dockerfile` bundles `apps/server` into one file
  (`pnpm --filter server run build:node`, entry `_core/node-server.ts`) and ships
  it on `node:24-alpine` with no `node_modules`. About 23 MB of RAM at idle; the
  container is capped at 192 MB and the heap at 128 MB.
- **Pipeline.** `.github/workflows/deploy-api.yml`, on pushes to `main` that touch
  the API (or by hand): tests (with a Postgres service for the leads SQL), build
  and push `ghcr.io/axpafrica-org/axp-web-api:<sha>`, then SSH to the server as
  `web-deploy`, whose key can only run `deploy/server/deploy.sh deploy <sha>`. That
  pulls (unless the server already has the image), restarts, waits for
  `/api/health` to report the commit and rolls back to the previous one if it
  does not.
- **Server.** `/opt/axp-web-api/` holds `compose.yml` and `deploy.sh` (copies of
  `deploy/server/`; `deploy.sh` is owned by root, so update it by hand),
  `compose.db-network.yml` and `.env` (see `deploy/server/env.example`). Caddy reaches
  the container over `axp-edge`.
- **Images.** `IMAGE_REGISTRY` in `.env` says where the image comes from; unset,
  `ghcr.io/axpafrica-org`. Building on our own build box and the private registry
  are described in [deploy/BUILD.md](deploy/BUILD.md).
- **Database network.** `compose.yml` joins `axp-edge` only. On the server whose
  databases run in the `axp-backoffice-postgres` container, `.env` sets
  `COMPOSE_FILE=compose.yml:compose.db-network.yml`, which also joins
  `axp-backoffice-postgres_net` (`sslmode=disable`: the traffic never leaves the
  host). `deploy.sh` refuses to deploy there without that line. A server with a
  managed database leaves `COMPOSE_FILE` out; install the unused override anyway,
  because the check below covers it.
- **Server deploy files.** Before deploying, the workflow compares the server's
  `compose.yml`, `compose.db-network.yml` and `deploy.sh` with `deploy/server/` in the commit
  (`deploy.sh check`) and stops with a clear error if they differ. When a change
  touches `deploy/server/`, install the new copies on the server first (keep
  backups, same owner and mode), then re-run the job.
- **GitHub.** Environment `production`: secrets `DEPLOY_SSH_KEY`,
  `DEPLOY_KNOWN_HOSTS`; variables `DEPLOY_HOST`, `DEPLOY_USER=web-deploy`,
  `API_URL=https://webapi.axpcrm.cloud`.

## Dev copy on the AXP server

The `dev` branch runs at **https://dev.axpafrica.com**, frontend and API on one address, deployed by [deploy-dev.yml](.github/workflows/deploy-dev.yml) on every push to `dev`. Production is unchanged: the API deploys from `main` (`deploy-api.yml`), the frontend stays on Vercel.

| | Production | Dev |
|---|---|---|
| Address | `www.axpafrica.com` (Vercel), `api.axpafrica.com` | `dev.axpafrica.com` (Caddy: `/api/*` to the API, the rest to the site) |
| Frontend | Vercel build | Container `axp-web-site-dev`: the same build, served by nginx ([deploy/site](deploy/site)) |
| API | `axp-web-api` | `axp-web-api-dev` |
| Images | `axp-web-api:<sha>` | `axp-web-api:dev-<sha>`, `axp-web-site:dev-<sha>` |
| Server folder, deploy user | `/opt/axp-web-api`, `web-deploy` | `/opt/axp-web-dev`, `web-deploy-dev` |
| GitHub environment | `production` | `development` (branch `dev` only) |
| Leads database | `axp_leads` | `axp_leads_dev`, read by the dev backoffice |

- The site has no `VITE_API_BASE_URL`: it calls `/api` on its own origin.
- `deploy/site/nginx.conf` mirrors `apps/client/vercel.json` (files first, then `index.html`). Mirror any new Vercel-specific behaviour there.
- `/version.txt` on the site holds the commit it was built from; `deploy.sh` and the workflow wait for it and for `/api/health`.
- As in production, `compose.yml`, `compose.db-network.yml` (selected by `COMPOSE_FILE` in `.env`) and the root-owned `deploy.sh` in `/opt/axp-web-dev` are copies of [deploy/server-dev](deploy/server-dev) installed by hand. The workflow checks them before deploying; install new copies first when they change.
- As in production, `IMAGE_REGISTRY` in `.env` says where the images come from ([deploy/BUILD.md](deploy/BUILD.md)).
- GitHub environment `development`: secrets `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`; variables `DEPLOY_HOST`, `DEPLOY_USER=web-deploy-dev`, `SITE_URL=https://dev.axpafrica.com`.

## Checks

```bash
pnpm lint    # ESLint + type checks
pnpm test    # client and server tests
```
