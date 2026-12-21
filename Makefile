.PHONY: help check-dev-env check-prod-env dev dev-api dev-db-up dev-nats-up dev-db-down dev-migrate dev-status prod-up prod-pull prod-db-up prod-nats-up prod-migrate prod-down prod-status

DEV_COMPOSE := docker compose --env-file .env.dev -f compose.dev.yaml
PROD_COMPOSE := docker compose --env-file .env.prod -f compose.prod.yaml

help:
	@printf 'Dev:  make dev | dev-api | dev-db-up | dev-nats-up | dev-migrate | dev-db-down | dev-status\n'
	@printf 'Prod: make prod-up | prod-pull | prod-db-up | prod-nats-up | prod-migrate | prod-down | prod-status\n'
	@printf 'Production deploy is triggered by GitHub Actions on push to master.\n'

check-dev-env:
	@test -f .env.dev || { echo 'Create .env.dev from .env.dev.example and set the password.'; exit 1; }
	@! grep -q 'replace_with_' .env.dev || { echo 'Replace the placeholder password in .env.dev.'; exit 1; }

check-prod-env:
	@test -f .env.prod || { echo 'Create .env.prod from .env.prod.example and set the password.'; exit 1; }
	@! grep -q 'replace_with_' .env.prod || { echo 'Replace the placeholder password in .env.prod.'; exit 1; }

dev-db-up: check-dev-env
	@$(DEV_COMPOSE) up -d --wait postgres

dev-nats-up: check-dev-env
	@$(DEV_COMPOSE) up -d --wait nats

dev-migrate: check-dev-env
	@set -a; . ./.env.dev; set +a; pnpm --filter api db:migrate

dev-api: check-dev-env
	@set -a; . ./.env.dev; set +a; pnpm dev:api

dev: check-dev-env
	@$(MAKE) dev-db-up
	@$(MAKE) dev-nats-up
	@$(MAKE) dev-migrate
	@set -a; . ./.env.dev; set +a; pnpm dev

dev-status: check-dev-env
	@$(DEV_COMPOSE) ps

dev-db-down: check-dev-env
	@$(DEV_COMPOSE) down

prod-pull: check-prod-env
	@$(PROD_COMPOSE) pull job-collector migrate nats

prod-db-up: check-prod-env
	@$(PROD_COMPOSE) up -d --wait postgres

prod-nats-up: check-prod-env
	@$(PROD_COMPOSE) up -d --wait nats

prod-migrate: check-prod-env
	@$(PROD_COMPOSE) run --rm migrate

prod-up: check-prod-env
	@$(MAKE) prod-pull
	@$(MAKE) prod-db-up
	@$(MAKE) prod-nats-up
	@$(MAKE) prod-migrate
	@$(PROD_COMPOSE) up -d --wait --no-deps job-collector

prod-status: check-prod-env
	@$(PROD_COMPOSE) ps

prod-down: check-prod-env
	@$(PROD_COMPOSE) down
