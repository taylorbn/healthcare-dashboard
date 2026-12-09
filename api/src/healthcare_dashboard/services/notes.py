"""Clinical notes: append-only, soft-deleted, optionally linked to one of
the patient's appointments."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from healthcare_dashboard.core.config import settings
from healthcare_dashboard.core.errors import InvalidReferenceError, NotFoundError
from healthcare_dashboard.models import Appointment, Note
from healthcare_dashboard.schemas.note import NoteCreate, NoteRead
from healthcare_dashboard.services.appointments import linkable_cutoff
from healthcare_dashboard.services.patients import require_patient

# One message for every rejection reason, so the API doesn't reveal whether
# an id belongs to another patient.
_NOT_LINKABLE = "Appointment can't be linked to this note"


def _notes_query(patient_id: uuid.UUID) -> Select[tuple[Note]]:
    return (
        select(Note)
        .where(Note.patient_id == patient_id, Note.deleted_at.is_(None))
        .options(selectinload(Note.appointment))
    )


async def list_notes(db: AsyncSession, patient_id: uuid.UUID) -> list[NoteRead]:
    """The patient's notes, newest first. Not paginated."""
    await require_patient(db, patient_id)
    rows = await db.scalars(
        _notes_query(patient_id).order_by(Note.created_at.desc(), Note.id.desc())
    )
    return [NoteRead.model_validate(row) for row in rows]


async def get_note(db: AsyncSession, patient_id: uuid.UUID, note_id: uuid.UUID) -> NoteRead:
    await require_patient(db, patient_id)
    note = await db.scalar(_notes_query(patient_id).where(Note.id == note_id))
    if note is None:
        raise NotFoundError("note", note_id)
    return NoteRead.model_validate(note)


async def create_note(db: AsyncSession, patient_id: uuid.UUID, data: NoteCreate) -> NoteRead:
    await require_patient(db, patient_id)
    if data.appointment_id is not None:
        await _check_linkable(db, patient_id, data.appointment_id)

    note = Note(patient_id=patient_id, content=data.content, appointment_id=data.appointment_id)
    db.add(note)
    await db.commit()
    return await get_note(db, patient_id, note.id)


async def delete_note(db: AsyncSession, patient_id: uuid.UUID, note_id: uuid.UUID) -> None:
    """Soft delete: the note disappears from every read but is retained."""
    await require_patient(db, patient_id)
    note = await db.scalar(
        select(Note).where(
            Note.id == note_id, Note.patient_id == patient_id, Note.deleted_at.is_(None)
        )
    )
    if note is None:
        raise NotFoundError("note", note_id)
    note.deleted_at = func.now()
    await db.commit()


async def _check_linkable(
    db: AsyncSession, patient_id: uuid.UUID, appointment_id: uuid.UUID
) -> None:
    """The appointment must exist, belong to this patient, and be scheduled
    before the end of the clinic's local day."""
    scheduled_at = await db.scalar(
        select(Appointment.scheduled_at).where(
            Appointment.id == appointment_id, Appointment.patient_id == patient_id
        )
    )
    cutoff = linkable_cutoff(datetime.now(UTC), settings.clinic_timezone)
    if scheduled_at is None or scheduled_at >= cutoff:
        raise InvalidReferenceError(_NOT_LINKABLE)
