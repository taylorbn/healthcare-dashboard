# One-command startup for the full stack. Without make (e.g. on Windows):
#   copy .env.example .env      (cp on macOS/Linux)
#   docker compose up --build
# then open http://localhost:8080.

-include .env

WEB_PORT ?= 8080
API_PORT ?= 8000
WEB_URL := http://localhost:$(WEB_PORT)
API_URL := http://localhost:$(API_PORT)

.DEFAULT_GOAL := up
.PHONY: help up down logs ps reset

help:
	@echo "make up      Build and start everything, wait until healthy, open the app (default)"
	@echo "make down    Stop everything (data is kept)"
	@echo "make logs    Follow logs from all services"
	@echo "make ps      Show service status"
	@echo "make reset   Stop everything and wipe the database (next up re-seeds)"

# Created once from the example; never overwritten.
.env:
	cp .env.example .env
	@echo "Created .env from .env.example"

up: .env
	@docker info >/dev/null 2>&1 || { echo "Docker is not running. Start Docker and retry."; exit 1; }
	docker compose up --build --detach --wait
	@echo ""
	@echo "App:      $(WEB_URL)"
	@echo "API:      $(API_URL)"
	@echo "API docs: $(API_URL)/docs"
	@if [ "$$(uname)" = "Darwin" ]; then open "$(WEB_URL)"; \
	elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$(WEB_URL)" >/dev/null 2>&1; fi

down:
	docker compose down

logs:
	docker compose logs -f

ps:
	docker compose ps

reset:
	docker compose down -v
	@echo "Database volume wiped; the next 'make up' re-seeds."
