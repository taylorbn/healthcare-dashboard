# Architecture

## System overview

```
browser ──► web  (nginx, :8080)
             ├── /        static React build (unknown paths fall back to index.html)
             └── /api/*   proxied to the API, with the /api prefix stripped
                   │
                   ▼
            api  (FastAPI, :8000) ──► postgres (16, :5432)
```

- **The browser only talks to nginx.** The app and the API share an origin, so the containerized setup needs no CORS. The API's CORS settings exist only for native development, where Vite serves the app on `:5173`.
- **The API is also published on `:8000`**, so its interactive docs work directly.
- **The bundle carries no hostnames.** The web image is built with `VITE_API_URL=/api`, so the same build works behind any host.
- **Compose starts the services in order:** Postgres, then the API once Postgres is healthy, then nginx once the API is healthy. That's why `make up` returns only when the app is usable.

## Backend (`api/`)

### Layers

```
routes/    HTTP only: parse input, call a service, shape the response
services/  queries, transactions and business rules; no FastAPI imports
schemas/   Pydantic request/response models and validation
models/    SQLAlchemy ORM models
core/      settings and the domain-error → HTTP mapping
```

Services raise domain exceptions (`NotFoundError`, `InvalidReferenceError`), never `HTTPException`. One set of handlers in `core/errors.py` maps them to responses. This keeps services usable outside a request: from scripts, tests, background jobs or a websocket handler.

ORM relationships are set to `lazy="raise"`. A query that forgets to eager-load a relationship fails loudly in tests, rather than issuing hidden queries (or failing under async) in production.

### Async endpoints, synchronous migrations

Endpoints and the database session are async (SQLAlchemy 2 with psycopg 3).

Migrations are synchronous and handled via Alembic.

The API container runs `alembic upgrade head` before it starts serving. With a single API instance, that's the simplest way to make sure the schema matches the code. With several replicas, migrations would move to a one-off job that runs before the rollout.

## Frontend (`web/`)

- **Routing and URL state.** TanStack Router with file-based routes. The patient list search, filters, sort and page live in typed URL search params, so every view can be bookmarked and shared and back/forward behaves.
- **Server state.** TanStack Query owns everything that comes from the API. The search params feed the query keys directly. Queries retry network and 5xx failures but never 4xx, and they don't refetch on window focus: clinical records are edited deliberately, not continuously.
- **Client state.** Zustand, for the two small pieces of state that aren't server data or URL state: the theme, and the list view to return to from a patient page.
- **API client.** `openapi-fetch` with types generated from the API's OpenAPI schema (`src/lib/api/schema.d.ts`). A change to the API's contract surfaces as a TypeScript error rather than a runtime surprise.
- **UI.** Tailwind v4 and shadcn/ui (Radix primitives). The components are copied into `src/components/ui`, so the repo owns them.

### Forms

The create and edit forms use react-hook-form with zod.

- The zod schema mirrors the API's rules so feedback is instant, but 422 responses are mapped back onto the same fields with readable wording. If the two ever drift apart, the error just shows up after submit instead of on blur.
- Saves are never retried automatically. Creating a patient isn't idempotent: if the request arrives but the response is lost, a retry would create a duplicate. After a failure the input is kept and the user saves again.
- Network errors, server errors and "this patient was deleted" show next to the Save button.
- Leaving a dirty form, whether through a link, back, or closing the tab, asks for confirmation. Saving an edit with nothing changed sends no request.
- The edit page reloads the patient when it opens, which keeps the last-write-wins window small (see Known limitations in the README).

## Patient summary

The summary endpoint splits the work in two. The service gathers the record into a plain, read-only `SummaryContext`: profile, conditions, allergies, last and next visit, notes. A `Summarizer` turns that context into narrative paragraphs:

```python
class Summarizer(Protocol):
    name: str  # reported as the summary's `generator`

    async def narrate(self, ctx: SummaryContext) -> list[str]: ...
```

The service adds the rest itself: identifiers and clinical lists copied verbatim from the record, plus excerpts of the most recent notes (each note's first sentence, or its opening shortened to 160 characters). A summarizer only ever writes the prose.

The shipped implementation, `TemplateSummarizer`, builds every sentence from recorded facts:

- **Auditable:** every statement can be traced to a field.
- **Private:** no patient data leaves the system.
- **Accurate:** it can't state anything the record doesn't.

A language-model summarizer would implement the same protocol; the interface is async so that a network call fits. You'd swap it in at `get_summarizer()` in `routes/deps.py`, and the response's `generator` field tells clients which summarizer produced the text.

## Configuration

Settings fall into three groups:

| Kind | Examples | Rule |
|---|---|---|
| Secrets and credentials | `POSTGRES_*`, `DATABASE_URL` | Come only from the environment. No defaults in code or compose: a missing value stops startup with an error that names it |
| Deployment settings | ports, `AUTO_SEED`, `SEED_PATIENT_COUNT`, `CLINIC_TIMEZONE`, `CORS_ORIGINS` | Environment variables with defaults that are safe in production |
| Internal wiring | the nginx upstream, container ports, the `postgres` hostname | Fixed in the compose and nginx files |

"Safe in production" is why `AUTO_SEED` defaults to off: a deployment that forgets the flag gets an empty database, never fake patients. The example `.env` files turn it on for local use.

## Scaling notes

The patient list scales because the server does the work. Filtering, sorting and paging run in Postgres, and the browser only ever receives one page (at most 100 rows). The web app keeps no full patient list in memory and needs no virtualization. Search input is debounced, stale requests are cancelled, and the previous page stays on screen while the next one loads.

At the seeded size (200 patients, about 1,350 appointments) no extra indexes are needed. As the data grows:

- **Name search:** add indexes on `lower(first_name)` and `lower(last_name)` with `text_pattern_ops`. Search is written as `lower(name) LIKE 'tok%'` rather than `ILIKE` so those indexes can serve it.
- **Soft delete:** every query filters `deleted_at IS NULL`, so partial indexes with that predicate keep deleted rows out of the indexes.
- **Last visit:** it's computed per patient by a subquery over appointments. Past tens of thousands of appointments, store `last_visit_at` on the patient and update it when a visit is completed.
- **Pagination:** offset paging slows down on deep pages and can skip or repeat rows while data changes. Keyset (cursor) pagination on the sort key plus ID fixes both, at the cost of jump-to-page links.
- **Notes:** a patient's notes are returned in full. Cursor pagination on `(created_at, id)` is the next step once note histories get long.
