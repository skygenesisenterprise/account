# Account — developer & operator interface.
#
# A thin layer over the tools that already exist in the repository (pnpm,
# docker, docker compose). No build or deployment logic is duplicated here:
# every target just calls the corresponding tool or package script.
#
# Single cloud-only platform stack (postgres, redis, client, api):
#
#   make docker-up    build + start the platform in production mode
#   make docker-dev   build + start the platform with hot reload
#
# There are no hosting editions or mode arguments. `make docker-down` stops
# the stack while preserving its data volumes.
#
#   make help

SHELL := /bin/bash
.DEFAULT_GOAL := help

# --- Selectable configuration ---------------------------------------------
# ACCOUNT_VERSION is the image tag that is *consumed* (what Compose runs):
# `latest` by default, `v1.3.0` to pin a published release.
# ACCOUNT_REGISTRY is the registry images are pulled from/pushed to.
# ACCOUNT_PORT and ACCOUNT_API_PORT are left unset on purpose so
# docker-compose.yml keeps resolving them from .env (or from their defaults); pass
# ACCOUNT_PORT=8080 to override.
ACCOUNT_VERSION ?= latest
ACCOUNT_REGISTRY ?= ghcr.io/skygenesisenterprise
# Image of the standalone status page (separate product, not part of the stack).
STATUS_IMAGE ?= $(ACCOUNT_REGISTRY)/account-status

PNPM ?= pnpm
COMPOSE ?= docker compose
DOCKER ?= docker

# Version the *local* build is tagged with: `v<major>.<minor>.<patch>`, the same
# shape docker-publish.yml publishes. Override to reproduce a specific release.
APP_VERSION := $(shell node -p "require('./apps/account/package.json').version" 2>/dev/null || echo 0.0.0)
IMAGE_VERSION ?= v$(APP_VERSION)
GIT_SHA := $(shell git rev-parse --short HEAD 2>/dev/null || echo dev)

# One official cloud platform image, built from the root Dockerfile. Client and
# api are roles of the same image, never one image per service.
ACCOUNT_IMAGE := $(ACCOUNT_REGISTRY)/account
IMAGE_NAME := $(ACCOUNT_IMAGE)

# Published tag consumed by Compose, mirroring docker-publish.yml's tag policy.
# An explicit ACCOUNT_VERSION (command line or environment) still wins.
CONSUMED_VERSION := $(ACCOUNT_VERSION)

# Local tags of the platform image, identical to the tags a release publishes.
IMAGE_TAGS_LIST := $(IMAGE_NAME):$(IMAGE_VERSION) $(IMAGE_NAME):sha-$(GIT_SHA) $(IMAGE_NAME):latest

# Exported to every compose invocation so the runtime environment stays in sync
# with the single cloud-only deployment.
COMPOSE_ENV = ACCOUNT_IMAGE=$(ACCOUNT_IMAGE) ACCOUNT_VERSION=$(CONSUMED_VERSION) STATUS_IMAGE=$(STATUS_IMAGE) ACCOUNT_MODE=production NODE_ENV=production

# Development environment: same four services and the same single image, built
# from the `dev` target (sources + dependencies), with in-container dev servers.
# A Compose file cannot switch a service's build target from a profile, so the
# target is passed here rather than duplicated as `api-dev` / `client-dev`
# services. The dev image gets its own tag so it never overwrites a production one.
# The two local domains are likewise dev-only: docker-compose.yml falls back to
# the plain service names when these variables are absent (prod profile).
COMPOSE_DEV_DOMAINS = ACCOUNT_DEV_CLIENT_DOMAIN=dash.account.localhost ACCOUNT_DEV_API_DOMAIN=api.account.localhost
COMPOSE_ENV_DEV = ACCOUNT_IMAGE=$(ACCOUNT_IMAGE)-dev ACCOUNT_VERSION=$(CONSUMED_VERSION) STATUS_IMAGE=$(STATUS_IMAGE) ACCOUNT_BUILD_TARGET=dev ACCOUNT_MODE=development ACCOUNT_RUN_MIGRATIONS=1 $(COMPOSE_DEV_DOMAINS) NODE_ENV=development

# Both profiles are named on `down`/`ps`/`logs`/`config` so a stack started in
# either mode is always inspected and never left behind.
COMPOSE_ALL_PROFILES = --profile prod --profile dev

COMPOSE_UP = $(COMPOSE_ENV) $(COMPOSE) --profile prod up -d --build
COMPOSE_DEV = $(COMPOSE_ENV_DEV) $(COMPOSE) --profile dev up --build --watch
COMPOSE_BUILD = $(COMPOSE_ENV) $(COMPOSE) --profile prod build client api
COMPOSE_DOWN = $(COMPOSE) $(COMPOSE_ALL_PROFILES) down --remove-orphans --timeout 15
COMPOSE_PS = $(COMPOSE) $(COMPOSE_ALL_PROFILES) ps -a
COMPOSE_LOGS = $(COMPOSE) $(COMPOSE_ALL_PROFILES) logs -f
COMPOSE_RESTART = $(COMPOSE_ENV) $(COMPOSE) --profile prod restart
COMPOSE_CONFIG = $(COMPOSE_ENV) $(COMPOSE) $(COMPOSE_ALL_PROFILES) config

# Local image tags come from IMAGE_TAGS_LIST above, so `make image-build`
# then `make image-push` reproduces exactly what a release publishes.
IMAGE_TAGS = $(foreach tag,$(IMAGE_TAGS_LIST),-t $(tag))
IMAGE_PLATFORM_FLAG = $(if $(ACCOUNT_PLATFORMS),--platform $(ACCOUNT_PLATFORMS),)

.PHONY: help install deps dev build test typecheck lint \
        docker-build docker-up docker-down docker-restart docker-logs docker-ps docker-config docker-dev \
        image-build image-pull image-push image-inspect image-tags \
        migrate backup restore doctor update clean

# ---------------------------------------------------------------------------
# Help
# ---------------------------------------------------------------------------
help: ## Show this help
	@echo "Account — available commands:"
	@echo ""
	@grep -hE '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'
	@echo ""
	@echo "Image:    $(IMAGE_NAME) (tags: $(IMAGE_TAGS_LIST))"
	@echo "Consumed: $(IMAGE_NAME):$(CONSUMED_VERSION)"
	@echo ""
	@echo "Examples:  make docker-up                  # build + start the platform"
	@echo "           make docker-dev                 # hot-reloading development stack"
	@echo "           make image-build                # tag the local image with the published tags"

# ---------------------------------------------------------------------------
# Local development (host toolchain)
# ---------------------------------------------------------------------------
deps: ## Install workspace dependencies (pnpm install --frozen-lockfile)
	$(PNPM) install --frozen-lockfile

dev: ## Run the app in development mode on the host (pnpm dev)
	$(PNPM) dev

build: ## Build the workspace (pnpm build)
	$(PNPM) build

test: ## Run the test suites (pnpm test)
	$(PNPM) test

typecheck: ## Type-check the workspace (pnpm typecheck)
	$(PNPM) typecheck

lint: ## Lint/format check (pnpm lint)
	$(PNPM) lint

# ---------------------------------------------------------------------------
# Docker — single platform stack (postgres, redis, client, api)
#
#   prod profile: postgres, redis, api (node dist/server.mjs), client (next start)
#   dev profile:  the same four services, built from the `dev` target: api runs
#                 `tsx server/server.ts`, client runs `next dev`, both with watch.
#
# `client` and `api` share one image and differ only by ACCOUNT_ROLE.
# They publish ACCOUNT_PORT (3000) and ACCOUNT_API_PORT (4000)
# in both profiles, so the two modes are mutually exclusive — `make docker-down`
# stops either. PostgreSQL and Redis are never published.
# ---------------------------------------------------------------------------
install: ## Create .env from the template (if missing) and start the platform
	@test -f .env || { cp .env.example .env; echo "==> .env created from .env.example — set POSTGRES_PASSWORD, REDIS_PASSWORD and BETTER_AUTH_SECRET, then re-run"; exit 1; }
	@$(MAKE) docker-up

docker-build: ## Build the platform image
	@echo "==> building image=$(IMAGE_NAME)"
	$(COMPOSE_BUILD)

docker-up: ## Build and start the platform in production mode
	@echo "==> starting image=$(IMAGE_NAME):$(CONSUMED_VERSION)"
	$(COMPOSE_UP)

docker-dev: ## Build and start the platform with hot reload
	@echo "==> starting image=$(IMAGE_NAME) (development mode)"
	$(COMPOSE_DEV)
	@echo "==> development stack started"

docker-down: ## Stop the platform (volumes are preserved)
	@echo "==> stopping the platform (data volumes preserved)"
	$(COMPOSE_DOWN)

docker-restart: ## Restart the platform without rebuilding
	$(COMPOSE_RESTART)

docker-logs: ## Follow the logs (optionally: make docker-logs SERVICE=api)
	@if [ -n "$(SERVICE)" ]; then \
		$(COMPOSE_LOGS) $(SERVICE); \
	else \
		$(COMPOSE_LOGS); \
	fi

docker-ps: ## Show the status of the platform
	$(COMPOSE_PS)

docker-config: ## Validate and print the resolved Compose configuration
	$(COMPOSE_CONFIG)

migrate: ## Apply the database migrations once (one-off run of the `api` service)
	$(COMPOSE_ENV) $(COMPOSE) --profile prod run --rm api migrate

# ---------------------------------------------------------------------------
# Images — the same lifecycle as .github/workflows/docker-publish.yml, locally
#
# `image-build` produces the tags a release carries and loads them locally,
# so `make docker-up` runs exactly what a release would ship. Nothing leaves
# the machine unless `image-push` is asked for.
# ---------------------------------------------------------------------------
image-tags: ## Print the local image tags
	@printf '%s\n' $(IMAGE_TAGS_LIST)

image-build: ## Build the platform image locally with its published tags
	@echo "==> building $(IMAGE_NAME) — version=$(IMAGE_VERSION) sha=$(GIT_SHA)"
	$(DOCKER) buildx build \
		--file Dockerfile \
		--target platform \
		--build-arg ACCOUNT_VERSION=$(IMAGE_VERSION) \
		$(IMAGE_PLATFORM_FLAG) $(IMAGE_TAGS) --load .

image-pull: ## Pull the published platform image
	$(DOCKER) pull $(IMAGE_NAME):$(CONSUMED_VERSION)

image-push: ## Push the local image tags (docker login first)
	@for tag in $(IMAGE_TAGS_LIST); do \
		echo "==> pushing $$tag"; \
		$(DOCKER) push "$$tag" || exit 1; \
	done

image-inspect: ## Show the local image, its tags and OCI labels
	$(DOCKER) image inspect \
		--format 'id={{.Id}}{{"\n"}}tags={{.RepoTags}}{{"\n"}}labels={{json .Config.Labels}}' \
		$(firstword $(IMAGE_TAGS_LIST))

# ---------------------------------------------------------------------------
# Operations
# ---------------------------------------------------------------------------
backup: ## Dump the database into ./backups (SQL file, timestamped)
	@mkdir -p backups
	@$(COMPOSE) --profile prod exec -T postgres sh -c 'pg_dump -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"' \
		> backups/account-$(shell date +%Y%m%d_%H%M%S).sql
	@echo "==> backup written to backups/"

restore: ## Restore a dump: make restore FILE=backups/account-<date>.sql
	@test -n "$(FILE)" || { echo "usage: make restore FILE=backups/account-<date>.sql"; exit 1; }
	@test -f "$(FILE)" || { echo "==> $(FILE) not found"; exit 1; }
	@$(COMPOSE) --profile prod exec -T postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"' < $(FILE)
	@echo "==> restored $(FILE)"

doctor: ## Check installation health
	@echo "Account Doctor"
	@echo "==============="
	@echo ""
	@echo "System:"
	@command -v docker >/dev/null 2>&1 && echo "✓ Docker" || echo "✗ Docker missing"
	@docker compose version >/dev/null 2>&1 && echo "✓ Docker Compose" || echo "✗ Docker Compose missing"
	@docker buildx version >/dev/null 2>&1 && echo "✓ Docker Buildx" || echo "✗ Docker Buildx missing"
	@echo ""
	@echo "Configuration:"
	@test -f .env && echo "✓ .env exists" || echo "✗ .env missing"
	@grep -qE '^BETTER_AUTH_SECRET=.{32,}' .env 2>/dev/null && echo "✓ BETTER_AUTH_SECRET looks strong" || echo "✗ BETTER_AUTH_SECRET missing or too short"
	@echo ""
	@echo "Image:"
	@echo "  $(IMAGE_NAME):$(CONSUMED_VERSION)"
	@echo ""
	@echo "Runtime:"
	@$(COMPOSE_PS) 2>&1 | tail -5
	@echo ""
	@echo "Storage:"
	@docker volume ls | grep account && echo "✓ Account volumes present" || echo "✗ No volumes found"

update: ## Pull the latest revision and rebuild the platform
	@git pull
	@$(MAKE) docker-up

clean: ## Remove local build artifacts (.next, dist, tsbuildinfo)
	rm -rf apps/*/.next apps/*/dist packages/*/dist web/*/.next web/*/dist
	find . -name '*.tsbuildinfo' -not -path './node_modules/*' -delete
