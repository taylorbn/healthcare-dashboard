"""Test data builders. Defaults are valid and deterministic; override only
what a test is about."""

import itertools
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models import Allergy, Appointment, Condition, Note, Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.models.patient import BloodType, PatientStatus

_seq = itertools.count(1)


async def make_patient(
    db: AsyncSession,
    *,
    conditions: list[str] | None = None,
    allergies: list[str] | None = None,
    **overrides: Any,
) -> Patient:
    n = next(_seq)
    fields: dict[str, Any] = {
        "first_name": f"First{n}",
        "last_name": f"Last{n}",
        "date_of_birth": date(1980, 1, 1),
        "phone": "(919) 555-0100",
        "email": f"patient{n}@example.com",
        "address": "1 Main St",
        "city": "Durham",
        "state": "NC",
        "zip_code": "27701",
        "blood_type": BloodType.O_POSITIVE,
        "status": PatientStatus.ACTIVE,
    } | overrides
    patient = Patient(**fields)
    patient.conditions = [Condition(label=label) for label in conditions or []]
    patient.allergies = [Allergy(label=label) for label in allergies or []]
    db.add(patient)
    await db.flush()
    return patient


async def make_appointment(
    db: AsyncSession,
    patient: Patient,
    *,
    status: AppointmentStatus = AppointmentStatus.COMPLETED,
    scheduled_at: datetime | None = None,
    reason: str | None = None,
) -> Appointment:
    appointment = Appointment(
        patient_id=patient.id,
        status=status,
        scheduled_at=scheduled_at or datetime.now(UTC) - timedelta(days=30),
        reason=reason,
    )
    db.add(appointment)
    await db.flush()
    return appointment


async def make_note(
    db: AsyncSession,
    patient: Patient,
    *,
    content: str = "Note.",
    appointment: Appointment | None = None,
    created_at: datetime | None = None,
    deleted_at: datetime | None = None,
) -> Note:
    note = Note(
        patient_id=patient.id,
        content=content,
        appointment_id=appointment.id if appointment else None,
        deleted_at=deleted_at,
    )
    if created_at is not None:
        note.created_at = created_at
    db.add(note)
    await db.flush()
    return note


def valid_payload(**overrides: Any) -> dict[str, Any]:
    """A valid POST/PUT /patients body."""
    return {
        "first_name": "Jane",
        "last_name": "Doe",
        "date_of_birth": "1985-06-15",
        "phone": "(919) 555-0142",
        "email": "jdoe@example.com",
        "address": "100 Oak Ave",
        "city": "Raleigh",
        "state": "NC",
        "zip_code": "27601",
        "blood_type": "A+",
        "status": "active",
        "conditions": ["Hypertension"],
        "allergies": ["Penicillin"],
    } | overrides
