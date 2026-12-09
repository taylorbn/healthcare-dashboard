# API reference

The API is a JSON-over-HTTP service built with FastAPI. Run the stack (see the [README](../README.md)) and it is reachable at:

- `http://localhost:8000`, directly
- `http://localhost:8080/api`, through the web app's proxy (same paths, with an `/api` prefix)

Interactive docs with every request and response schema are at [`http://localhost:8000/docs`](http://localhost:8000/docs).

## Endpoints

| Method & path | Success | Errors | Notes |
|---|---|---|---|
| `GET /patients` | 200, one page of patients | 422 | See [Listing and search](#listing-and-search) |
| `POST /patients` | **201**, the created patient, with a `Location` header | 422 | |
| `GET /patients/{id}` | 200, the patient with conditions, allergies and last visit | 404, 422 | |
| `PUT /patients/{id}` | 200, the updated patient | 404, 422 | Full replacement, including the condition and allergy lists |
| `DELETE /patients/{id}` | **204** | 404 | Soft delete; see [Deletion](#deletion) |
| `GET /patients/{id}/summary` | 200, a readable overview | 404 | See [Patient summary](#patient-summary) |
| `GET /patients/{id}/appointments` | 200, every appointment, newest first | 404 | Each one carries `linkable` |
| `GET /patients/{id}/notes` | 200, every note, newest first | 404 | |
| `POST /patients/{id}/notes` | **201**, the note, with a `Location` header | 404, 422 | See [Notes](#notes) |
| `GET /patients/{id}/notes/{note_id}` | 200, one note | 404 | |
| `DELETE /patients/{id}/notes/{note_id}` | **204** | 404 | Soft delete |
| `GET /dashboard/summary` | 200, headline counts | | See [Dashboard summary](#dashboard-summary) |
| `GET /health` | 200 | | |

A path ID that isn't a UUID returns 422.

## Errors and validation

Every error body has the same shape:

```json
{ "detail": "Patient not found" }
```

The exception is a 422 from request validation. It keeps FastAPI's field-level list, so a client can put each error next to its field:

```json
{ "detail": [{ "loc": ["body", "phone"], "msg": "Value error, must be a 10-digit US phone number", "type": "value_error" }] }
```

| Status | When |
|---|---|
| 404 | The resource doesn't exist or has been deleted |
| 409 | A write conflicts with existing data. This is a safety net; no current endpoint is expected to return it |
| 422 | Invalid input, or a reference the request may not use (for example, a note linked to another patient's appointment) |
| 500 | `{"detail": "Internal server error"}`. The cause is logged, never returned |

Write bodies are validated strictly:

- Unknown fields are rejected, including server-owned ones such as `mrn` and a note's `created_at`.
- Phone numbers must have 10 US digits, and are stored as `(XXX) XXX-XXXX`.
- Emails are lowercased.
- A date of birth can't be in the future or more than 130 years ago.
- ZIP codes are `12345` or `12345-6789`.
- Text fields reject control characters. Notes allow newlines and tabs.
- Condition and allergy labels are trimmed and de-duplicated case-insensitively. Each list holds at most 50 labels.

## Listing and search

`GET /patients` takes these query parameters:

| Parameter | Values | Default |
|---|---|---|
| `page` | 1 or more | `1` |
| `page_size` | 1–100 | `10` |
| `status` | `active`, `inactive` | both |
| `sort` | `name`, `age`, `last_visit`, `status` | `name` |
| `order` | `asc`, `desc` | `asc` |
| `q` | name search, up to 100 characters | none |

The response is `{ items, total, page, page_size, total_pages }`.

- Sorting always ends with the patient ID, so pages stay stable when sort values tie. Patients with no completed visit sort last in both directions of `last_visit`.
- `q` matches by **word prefix**. Each word must match the start of the patient's first or last name, ignoring case. `st` finds Stella Adams and Ann Stone but not Christopher, and `jo sm` and `sm jo` both find John Smith. Only the first five words are used. Wildcard characters such as `%` and `_` are matched literally.
- Only the start of each name is matched, so `jones` doesn't find `Smith-Jones`.

## Deletion

`DELETE /patients/{id}` sets a deletion timestamp instead of removing the row. The patient's visits and notes are kept, so a deletion can be audited or reversed in the database.

A deleted patient no longer exists as far as the API is concerned. `GET`, `PUT`, the nested routes and a second `DELETE` all return 404, the list omits the patient, and the dashboard doesn't count them. That's a different thing from `status: inactive`, which marks a patient who is no longer seen but is still listed and searchable.

Notes are soft-deleted the same way. They're also append-only.

## Appointments and notes

### Appointments

`GET /patients/{id}/appointments` lists the patient's appointments of every status (`scheduled`, `completed`, `cancelled`, `no_show`). Each one has a `linkable` flag saying whether a new note may be linked to it.

An appointment is **linkable** if it's scheduled before the end of today in the clinic's timezone, whatever its status. That covers past visits and all of today's, but no later day. "Today" is the clinic's local day (`CLINIC_TIMEZONE`, `America/New_York` by default). The server owns this rule.

### Notes

`POST /patients/{id}/notes` takes `{ "content": "...", "appointment_id": "..." }`. `appointment_id` is optional.

- **Content** is 1–5,000 characters after trimming. Line endings are normalized to `\n`.
- **The timestamp** (`created_at`) is recorded by the server when the note is saved. Clients can't send or backdate it, and a `created_at` in the body is rejected with 422.
- **Linking a note to an appointment** records which visit the note documents. The appointment must belong to the same patient and be linkable (see above); otherwise the request gets a 422.
- Each note in a response embeds its appointment (`scheduled_at`, `reason`, `status`), so clients can label it without a second request.

## Patient summary

`GET /patients/{id}/summary` returns:

- the patient's identifiers and clinical lists, copied from the record
- `narrative`: a few paragraphs of prose about the patient's profile, visits and notes
- `recent_notes`: excerpts of up to three of the most recent notes, each labeled with the visit it documents, if any
- `note_count`, `generator` (which summarizer wrote the narrative; currently `template`) and `generated_at`

The narrative is built from recorded facts by a deterministic template, so the same record always produces the same text. It never interprets free-text notes. Why the summary is templated, and how another summarizer would plug in, is covered in [Architecture](architecture.md#patient-summary).

## Dashboard summary

`GET /dashboard/summary` returns headline counts. Deleted patients are excluded.

| Field | Meaning |
|---|---|
| `total_patients` | All patients |
| `active_patients`, `inactive_patients` | By status |
| `upcoming_appointments_7d` | Scheduled appointments in the next 7 days |
| `overdue_patients` | Active patients with no completed visit in the last 365 days |
