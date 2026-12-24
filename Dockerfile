# syntax=docker/dockerfile:1
#
# Account — single canonical Dockerfile for the platform.
#
# Built from the repository root: the whole monorepo is one pnpm workspace with
# a single `pnpm-lock.yaml`, so only the root context is ever used.
#
#   docker build -t account .                       # platform image (default target)
#   docker build --target dev -t account-dev .      # development image
#   docker build --target status -t account-status .
#   docker buildx build --target platform .
#
# Stages / targets
#   base        Node + pnpm toolchain
#   dev         dependencies only, runs `next dev` or the backend dev server
#   builder     installs + compiles the app, deploys a pruned /prod/account
#   status      standalone status page (separate product, not part of the stack)
#   platform    client AND api in one artifact — LAST => default target
#
# One official image for both contexts, never one per service: `self` and `cloud`
# publish the same `account` image with different build args
# (.github/workflows/docker-publish.yml), and the role of a container is chosen
# at runtime rather than at build time:
#
#   ACCOUNT_ROLE=client   `next start`                    (port 3000)
#   ACCOUNT_ROLE=api      `node dist/server.mjs`          (port 4000)
#   ACCOUNT_ROLE=migrate  one-shot migrations, then exit
#
# Client and API therefore always come from the same digest and can never drift
# apart. The production images never run as root, never carry build tooling, and
# never need the host Docker socket. All launch logic lives in entrypoint.sh.

# ---------------------------------------------------------------------------
# Toolchain
# ---------------------------------------------------------------------------
FROM node:24.4.0-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
# Compile native addons (node-pty, bcrypt, ssh2, cpu-features) against the
# headers already shipped in the Node image. Without this node-gyp downloads
# node-v24.4.0-headers.tar.gz from nodejs.org during pnpm install, which fails
# on networks that only allow the npm registry.
ENV npm_config_nodedir=/usr/local
# Matches the `packageManager` field of the root package.json and therefore the
# lockfile that `--frozen-lockfile` validates against.
ARG PNPM_VERSION=12.16.1
RUN npm install -g pnpm@${PNPM_VERSION}
# ca-certificates keeps outbound TLS verification working in the slim image.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# ---------------------------------------------------------------------------
# Development image (dependencies + sources, never a production build). The
# client bind-mounts apps/account and packages from the host, while the API gets
# them through Compose's `develop.watch`; both dev servers run the host code.
# `ACCOUNT_ROLE` selects which one the entrypoint starts.
# ---------------------------------------------------------------------------
FROM base AS dev
COPY . /usr/src/app
WORKDIR /usr/src/app

# Build toolchain for the native modules installed by pnpm.
RUN apt-get update && apt-get install -y python3 make g++ git pkg-config libsecret-1-dev \
    && rm -rf /var/lib/apt/lists/*

RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

ENV NODE_ENV=development
ENV NEXT_TELEMETRY_DISABLED=1

# All launch logic (wait for DB, optional migrations, server) lives in entrypoint.sh.
COPY --chmod=0755 entrypoint.sh /usr/local/bin/entrypoint.sh
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]

# ---------------------------------------------------------------------------
# Builder (production artifacts, shared by every runtime artifact below)
# ---------------------------------------------------------------------------
FROM base AS builder
COPY . /usr/src/app
WORKDIR /usr/src/app

RUN apt-get update && apt-get install -y python3 make g++ git pkg-config libsecret-1-dev \
    && rm -rf /var/lib/apt/lists/*

# Install dependencies
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# Next.js otherwise phones home (telemetry) during the build; disabling it removes
# a network round-trip from every build without changing the produced artifacts.
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* values are inlined by Next at build time. Declared here so the
# `client` and `api` services can pass the exact same build args for the one
# shared image instead of silently ignoring the arg.
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
# Legacy Templates gallery (inherited from Notploy). Off by default; the matching
# server flag is ACCOUNT_TEMPLATES_ENABLED (wired in docker-compose.yml).
ARG NEXT_PUBLIC_ACCOUNT_TEMPLATES_ENABLED=false
ENV NEXT_PUBLIC_ACCOUNT_TEMPLATES_ENABLED=${NEXT_PUBLIC_ACCOUNT_TEMPLATES_ENABLED}

# Server bundle (esbuild: dist/server.mjs, dist/migration.mjs, …) and Next build.
RUN pnpm --filter=./apps/account run build

# Pruned production deployment: package.json + the node_modules subset the runtime
# needs, with the workspace packages resolved. Every runtime artifact copies from here.
RUN pnpm --filter=./apps/account --prod deploy --legacy /prod/account

# ---------------------------------------------------------------------------
# Account Status — the standalone status page (apps/status + the
# packages/status engine). Deliberately independent from the platform: no
# PostgreSQL, no Redis, no workers. The engine owns a dedicated SQLite file under
# STATUS_DATA_DIR, so the whole product is one container and one volume.
#
#   docker build --target status -t account-status .
#
# Kept before `platform` so `platform` stays the default target (the last stage).
# ---------------------------------------------------------------------------
FROM base AS status-builder
COPY . /usr/src/app
WORKDIR /usr/src/app
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Status engine bundle (seed CLI included) and the Next status app.
RUN pnpm --filter=@account/status run build
RUN pnpm --filter=@account/status-app run build
# Pruned production deployment of the status app.
RUN pnpm --filter=./apps/status --prod deploy --legacy /prod/status

FROM base AS status
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=4200
RUN apt-get update && apt-get install -y --no-install-recommends tini \
    && rm -rf /var/lib/apt/lists/*

COPY --from=status-builder /prod/status/package.json ./package.json
COPY --from=status-builder /prod/status/node_modules ./node_modules
COPY --from=status-builder /usr/src/app/apps/status/.next ./.next
COPY --from=status-builder /usr/src/app/apps/status/public ./public
COPY --from=status-builder /usr/src/app/apps/status/next.config.mjs ./next.config.mjs
# Seed CLI (bundled): resolves its dependencies from the node_modules above.
COPY --from=status-builder /usr/src/app/packages/status/dist ./engine-dist

ARG ACCOUNT_VERSION=dev
LABEL org.opencontainers.image.title="account-status" \
      org.opencontainers.image.description="Account Status — status page, incidents and uptime history" \
      org.opencontainers.image.source="https://github.com/skygenesisenterprise/account" \
      org.opencontainers.image.version="${ACCOUNT_VERSION}" \
      org.opencontainers.image.licenses="Apache-2.0"

EXPOSE 4200

# The probe is role-aware (entrypoint.sh healthcheck reads ACCOUNT_ROLE).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=5 \
  CMD ["/usr/local/bin/entrypoint.sh", "healthcheck"]

COPY --chmod=0755 entrypoint.sh /usr/local/bin/entrypoint.sh
ENV ACCOUNT_ROLE=status
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/entrypoint.sh"]

# ---------------------------------------------------------------------------
# Platform — the single image of the self and cloud contexts.
#
# It carries both runtimes, and nothing else:
#
#   client role   `.next`, `public`, `next.config.mjs`. `next start` serves the UI
#                 and rewrites `/api/*` to the API service (API_INTERNAL_URL).
#   api role      `dist/` (server + migration bundles) and `drizzle/`. tRPC and
#                 OpenAPI routes, better-auth, WebSockets, BullMQ workers and cron
#                 jobs. It is the only role that receives database and Redis
#                 credentials, and the only one that applies migrations.
#
# The edition is baked in as a default (`ACCOUNT_FLAVOR` /
# `ACCOUNT_PRODUCT`, the values docker-publish.yml passes) and can be
# overridden at runtime, which is what `make docker-up self|cloud` does.
# ---------------------------------------------------------------------------
FROM base AS platform
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Default port of the api role; the client role runs with PORT=3000 (Compose sets it).
ENV PORT=4000

RUN apt-get update && apt-get install -y --no-install-recommends tini \
    && rm -rf /var/lib/apt/lists/*

# --- Backend artifacts ------------------------------------------------------
COPY --from=builder /prod/account/package.json ./package.json
COPY --from=builder /prod/account/node_modules ./node_modules
COPY --from=builder /prod/account/drizzle ./drizzle
COPY --from=builder /usr/src/app/apps/account/dist ./dist

# --- Frontend artifacts -----------------------------------------------------
COPY --from=builder /prod/account/next.config.mjs ./next.config.mjs
COPY --from=builder /prod/account/public ./public
COPY --from=builder /usr/src/app/apps/account/.next ./.next

# Unprivileged runtime: neither role writes outside its temp directory.
RUN groupadd --system --gid 1001 aether \
    && useradd --system --uid 1001 --gid aether --home-dir /app aether \
    && chown -R aether:aether /app

ARG ACCOUNT_VERSION=dev
ARG ACCOUNT_FLAVOR=selfhosted
ARG ACCOUNT_PRODUCT=self
ENV ACCOUNT_FLAVOR=${ACCOUNT_FLAVOR}
ENV ACCOUNT_PRODUCT=${ACCOUNT_PRODUCT}
LABEL org.opencontainers.image.title="account" \
      org.opencontainers.image.description="Account platform — client and API in one image" \
      org.opencontainers.image.source="https://github.com/skygenesisenterprise/account" \
      org.opencontainers.image.version="${ACCOUNT_VERSION}" \
      org.opencontainers.image.licenses="Apache-2.0"

# Both roles are served by this image; Compose publishes the one the service needs.
EXPOSE 3000 4000

# Role-aware probe: `client` checks `/login`, `api` checks `/api/health`.
HEALTHCHECK --interval=30s --timeout=10s --start-period=90s --retries=5 \
  CMD ["/usr/local/bin/entrypoint.sh", "healthcheck"]

COPY --chmod=0755 entrypoint.sh /usr/local/bin/entrypoint.sh
# Default role; every Compose service states its own explicitly.
ENV ACCOUNT_ROLE=api

USER aether
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/entrypoint.sh"]
