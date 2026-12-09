import uuid

from fastapi import APIRouter, Request, Response, status

from healthcare_dashboard.routes.deps import DbSession
from healthcare_dashboard.schemas.common import ErrorResponse
from healthcare_dashboard.schemas.note import NoteCreate, NoteRead
from healthcare_dashboard.services import notes as service

router = APIRouter(prefix="/patients/{patient_id}/notes", tags=["notes"])

_PATIENT_NOT_FOUND = {404: {"model": ErrorResponse, "description": "Patient not found"}}
_NOTE_NOT_FOUND = {404: {"model": ErrorResponse, "description": "Patient or note not found"}}


@router.get("", summary="List a patient's notes", responses=_PATIENT_NOT_FOUND)
async def list_notes(db: DbSession, patient_id: uuid.UUID) -> list[NoteRead]:
    """All of the patient's notes, newest first. Deleted notes are omitted.

    Soft-deleted patients return 404.
    """
    return await service.list_notes(db, patient_id)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    summary="Add a note",
    responses={
        **_PATIENT_NOT_FOUND,
        422: {"model": ErrorResponse, "description": "Invalid body or appointment"},
    },
)
async def create_note(
    db: DbSession, patient_id: uuid.UUID, body: NoteCreate, request: Request, response: Response
) -> NoteRead:
    """Add a note. Its timestamp (`created_at`) is recorded by the server when
    the note is saved; clients can't send or backdate one.

    `appointment_id` optionally links the note to the visit it documents. The
    appointment must belong to this patient and be scheduled before the end
    of today in the clinic's timezone (any status); otherwise the request is
    rejected with 422. Returns the note, with its URL in the `Location`
    header.
    """
    note = await service.create_note(db, patient_id, body)
    response.headers["Location"] = request.app.url_path_for(
        "get_note", patient_id=patient_id, note_id=note.id
    )
    return note


@router.get("/{note_id}", summary="Get a note", responses=_NOTE_NOT_FOUND)
async def get_note(db: DbSession, patient_id: uuid.UUID, note_id: uuid.UUID) -> NoteRead:
    """A single note. Deleted notes, and notes requested under another
    patient, return 404."""
    return await service.get_note(db, patient_id, note_id)


@router.delete(
    "/{note_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a note",
    responses=_NOTE_NOT_FOUND,
)
async def delete_note(db: DbSession, patient_id: uuid.UUID, note_id: uuid.UUID) -> None:
    """Soft delete: the note disappears from every read but is retained.

    Deleting an already-deleted note returns 404, consistent with GET.
    """
    await service.delete_note(db, patient_id, note_id)
