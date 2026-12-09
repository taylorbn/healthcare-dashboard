# Healthcare Dashboard

A patient management dashboard for a clinic, allowing users to:
- Browse and search patients
- Open a patient's record with a generated summary and clinical notes
- Create and edit patient records

Stack: React + TypeScript single-page app served by nginx, backed by FastAPI + PostgreSQL API

## Prerequisites

Running the app requires [Docker](https://docs.docker.com/get-docker/) with Compose v2 (Docker Desktop includes it), and `make` (preinstalled on most Linux distributions, and on macOS with the Xcode Command Line Tools).

On Windows, or if you can't install `make` for whatever reason, see [Running without make](#running-without-make).

Developing without containers requires [uv](https://docs.astral.sh/uv/) and Node.js `^20.19` or `>=22.12`.

## Quick start

```sh
git clone https://github.com/taylorbn/healthcare-dashboard.git
cd healthcare-dashboard
make up
```

`make up` creates `.env` from `.env.example`, builds the images, starts everything, waits until it's healthy and opens the app. The first run may take a few minutes while images build. The database is seeded with 200 demo patients on first start by default.

| | URL |
|---|---|
| App | http://localhost:8080 |
| API | http://localhost:8000 |
| API docs (Swagger) | http://localhost:8000/docs |

### Running without make

On Windows, or anywhere without `make`, run the same steps by hand from the repository root:

```sh
copy .env.example .env               # cp on macOS/Linux
docker compose up --build --wait -d
```

Then open http://localhost:8080. Leave out `--wait -d` to watch the logs in the foreground instead. To stop, run `docker compose down`; to also wipe the database, run `docker compose down -v`.

### Make targets

| Target | What it does |
|---|---|
| `make up` | Build and start everything, wait until healthy, open the app (default) |
| `make down` | Stop everything; the data is kept |
| `make logs` | Follow the logs of all services |
| `make ps` | Show service status |
| `make reset` | Stop everything and wipe the database; the next `up` re-seeds it |
| `make help` | List the targets |

## Configuration

Docker Compose reads the root `.env`, and `.env.example` documents every required variable.

- **Required:** `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`. Credentials have no defaults anywhere. The example values are for local use only.
- **Optional:** host ports (`POSTGRES_PORT`, `API_PORT`, `WEB_PORT`; change them if something else is listening), `AUTO_SEED`, `SEED_PATIENT_COUNT`, `CLINIC_TIMEZONE`, `ENVIRONMENT`. Each has a sensible default. `AUTO_SEED` is off unless set, and the example turns it on.

Postgres keeps the credentials it was first initialized with. After changing them, run `make reset`.

`api/.env` and `web/.env` are separate. They're used only when [running natively](#running-natively).

## Tech stack

| Layer | Technologies |
|---|---|
| API | Python 3.12, FastAPI, SQLAlchemy 2 (async, psycopg 3), Alembic, Pydantic v2, uv |
| Web | React 19, TypeScript, Vite, TanStack Router and Query, Zustand, Tailwind CSS v4, shadcn/ui, react-hook-form with zod, openapi-fetch |
| Infrastructure | PostgreSQL 16, Docker Compose, nginx |
| Testing | pytest; Vitest, Testing Library and MSW |

## Project layout

```
api/                      FastAPI service
  src/healthcare_dashboard/
    routes/               HTTP layer: thin handlers that call services
    services/             business logic and queries (no FastAPI imports)
    schemas/              request/response models and validation
    models/               SQLAlchemy models
    core/                 settings, error handling
    db/                   engine, session and declarative base
    scripts/              demo-data seeding
  alembic/                database migrations
  tests/
web/                      React app
  src/
    routes/               file-based routes (TanStack Router)
    components/           feature components; ui/ holds the shadcn components
    hooks/                shared React hooks
    lib/                  API client and queries, form schemas, utilities
    store/                small client-side state (Zustand)
    test/                 test setup, MSW server, factories
docs/                     API reference and architecture notes
docker-compose.yml        Postgres, API and web
Makefile                  shortcuts for the Compose workflow
```

## Development

### Running natively

For hot reload, run the API and the web app on your machine and only Postgres in Docker. Stop the full stack first (`make down`), because both setups use the same ports.

```sh
# Database
docker compose up -d postgres

# API, on http://localhost:8000
cd api
cp .env.example .env        # if you don't have one yet
uv sync
uv run alembic upgrade head
uv run fastapi dev src/healthcare_dashboard/main.py

# Web, on http://localhost:5173 (in a second terminal)
cd web
cp .env.example .env        # if you don't have one yet
npm ci
npm run dev
```

The native API uses the same Postgres container as the full stack, and so the same data.

### Database migrations

Schema changes go through Alembic. From `api/`:

```sh
# 1. Change the models in src/healthcare_dashboard/models/
# 2. Generate a migration, then review it
uv run alembic revision --autogenerate -m "add visit duration"
# 3. Apply it
uv run alembic upgrade head
```

Always read the generated file before applying it: autogenerate misses some changes, such as renames, and can't write data migrations. Don't edit migrations that have already been applied; add a new one instead. The API container applies pending migrations on startup.

### API types

The web app's API client is typed from the API's OpenAPI schema. After changing an API schema, run `npm run generate:api` in `web/` with the API running on `:8000`, and commit the regenerated `src/lib/api/schema.d.ts`. Option lists in the UI are typed against these types, so a new enum value without a label fails type-checking.

### UI components

shadcn/ui components are copied into the repo instead of installed as a package. Add one with `npx shadcn add <component>` from `web/`. It lands in `src/components/ui/` and can be modified freely.

### Demo data

When `AUTO_SEED=true` and the database has no patients, the API seeds demo patients on startup, with appointment histories and clinical notes. To start over, run `make reset`, then `make up`.

## Testing

```sh
# API: needs the Compose Postgres running (make up, or docker compose up -d postgres)
cd api && uv run pytest

# Web
cd web && npm test
```

The API tests run against a separate `healthcare_dashboard_test` database. It's recreated and migrated once per run, and every test runs in a transaction that is rolled back. The web tests use Vitest and Testing Library, with the API mocked at the network layer by MSW.

Other web checks: `npm run lint`, `npm run format:check`, and `npm run build`, which includes type-checking.

## Further documentation

- [API reference](docs/api.md): endpoints, errors and validation, search, deletion, notes and summaries
- [Architecture](docs/architecture.md): system overview, backend and frontend design, configuration, scaling notes
- Interactive API docs: http://localhost:8000/docs, while the stack is running

## Known limitations

- No authentication or authorization. There's a single implicit user viewing dummy data, so there are no roles and notes have no author.
- Concurrent edits are last-write-wins.
- Creating a patient has no idempotency key. If a response is lost and the user saves again, a duplicate is created. There's also no detection of likely duplicates, such as the same name and date of birth.
- Conditions and allergies are free text, not a coded vocabulary such as SNOMED CT or RxNorm.
- Deleted patients can't be viewed or restored in the app. The records are kept in the database.
- Name search matches word prefixes only.
- A patient's notes aren't paginated.
- The service enforces that a note's visit belongs to the same patient, not a database constraint.
- Text typed into the conditions or allergies field but not yet added is dropped if you leave the form. On Save, it's added.
