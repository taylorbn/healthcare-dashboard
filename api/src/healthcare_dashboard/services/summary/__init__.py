"""Patient summary: gathers the record into a `SummaryContext`, has a
`Summarizer` write the narrative, and adds the factual parts itself."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.core.config import settings
from healthcare_dashboard.models import Appointment
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.schemas.summary import PatientSummary, SummaryNoteExcerpt
from healthcare_dashboard.services.notes import list_notes
from healthcare_dashboard.services.patients import get_patient
from healthcare_dashboard.services.summary.context import Summarizer, SummaryContext, Visit
from healthcare_dashboard.services.summary.template import appointment_label, excerpt

RECENT_NOTES = 3


async def build_summary(
    db: AsyncSession, patient_id: uuid.UUID, summarizer: Summarizer
) -> PatientSummary:
    patient = await get_patient(db, patient_id)  # raises NotFoundError
    notes = await list_notes(db, patient_id)
    now = datetime.now(UTC)
    tz = settings.clinic_timezone

    ctx = SummaryContext(
        first_name=patient.first_name,
        last_name=patient.last_name,
        age=patient.age,
        blood_type=patient.blood_type,
        status=patient.status,
        conditions=[c.label for c in patient.conditions],
        allergies=[a.label for a in patient.allergies],
        last_visit=await _last_visit(db, patient_id),
        next_visit=await _next_visit(db, patient_id),
        notes=notes,
        now=now,
        tz=tz,
    )

    return PatientSummary(
        patient_id=patient.id,
        name=f"{patient.first_name} {patient.last_name}",
        age=patient.age,
        blood_type=patient.blood_type,
        mrn=patient.mrn,
        status=patient.status,
        conditions=ctx.conditions,
        allergies=ctx.allergies,
        narrative=await summarizer.narrate(ctx),
        recent_notes=[
            SummaryNoteExcerpt(
                note_id=note.id,
                created_at=note.created_at,
                excerpt=excerpt(note.content),
                appointment_label=(
                    appointment_label(note.appointment, tz) if note.appointment else None
                ),
            )
            for note in notes[:RECENT_NOTES]
        ],
        note_count=len(notes),
        generator=summarizer.name,
        generated_at=now,
    )


async def _last_visit(db: AsyncSession, patient_id: uuid.UUID) -> Visit | None:
    """Same rule as the patient's `last_visit_at`: latest completed visit."""
    row = (
        await db.execute(
            select(Appointment.scheduled_at, Appointment.reason)
            .where(
                Appointment.patient_id == patient_id,
                Appointment.status == AppointmentStatus.COMPLETED,
                Appointment.scheduled_at <= func.now(),
            )
            .order_by(Appointment.scheduled_at.desc())
            .limit(1)
        )
    ).first()
    return Visit(*row) if row else None


async def _next_visit(db: AsyncSession, patient_id: uuid.UUID) -> Visit | None:
    row = (
        await db.execute(
            select(Appointment.scheduled_at, Appointment.reason)
            .where(
                Appointment.patient_id == patient_id,
                Appointment.status == AppointmentStatus.SCHEDULED,
                Appointment.scheduled_at > func.now(),
            )
            .order_by(Appointment.scheduled_at)
            .limit(1)
        )
    ).first()
    return Visit(*row) if row else None
