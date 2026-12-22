# syntax=docker/dockerfile:1
#
# The website frontend (apps/client) as static files behind nginx, for the dev
# copy on the AXP server (dev.axpafrica.com). Production is built by Vercel,
# not from this file. Same build as Vercel: full workspace install, then the
# root `build` script (vite build + postbuild prerender).
#
# Build from the repo root:
#   docker build -f deploy/site/Dockerfile --build-arg GIT_SHA=<sha> .
# Its ignore file is deploy/site/Dockerfile.dockerignore (the root
# .dockerignore is for the API image and leaves the client out).

FROM node:24-alpine AS build
WORKDIR /src
RUN npm install -g pnpm@10 --no-fund --no-audit --loglevel=error
COPY . .
RUN pnpm install --frozen-lockfile
# The dev site links to the dev customer portal; production (Vercel) uses the
# default in apps/client/src/lib/portal.ts.
ARG VITE_PORTAL_URL=https://dev.app.axpafrica.com
ENV VITE_PORTAL_URL=$VITE_PORTAL_URL
# The address in the home page's structured data (apps/client/site-url.ts).
ARG VITE_SITE_URL=https://dev.axpafrica.com
ENV VITE_SITE_URL=$VITE_SITE_URL
RUN pnpm run build
# /version.txt lets deploy.sh and the workflow see which commit is served.
ARG GIT_SHA=unknown
RUN printf '%s\n' "$GIT_SHA" > apps/client/dist/version.txt

FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
COPY deploy/site/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/apps/client/dist /usr/share/nginx/html
EXPOSE 8080
