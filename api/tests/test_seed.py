"""Invariants of the seed script's output. Properties only: the generated
content itself is free to change."""

import random
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models import Appointment, Note, Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.scripts.seed import seed_patients
from healthcare_dashboard.scripts.seed_notes import build_notes

# Drug mentions that a recorded allergy must rule out.
CONTRAINDICATED = {
    "Penicillin": ["amoxicillin"],
    "Ibuprofen": ["ibuprofen 400", "ibuprofen at onset"],
    "Aspirin": ["ibuprofen 400", "ibuprofen at onset"],
}


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await db.run_sync(lambda session: seed_patients(session, count=40))


@pytest.mark.anyio
@pytest.mark.usefixtures("seeded")
async def test_linked_notes_document_a_past_visit_of_the_same_patient(
    db: AsyncSession,
) -> None:
    rows = (
        await db.execute(
            select(
                Note.patient_id, Note.created_at, Appointment.patient_id, Appointment.scheduled_at
            ).join(Appointment, Note.appointment_id == Appointment.id)
        )
    ).all()

    assert rows, "expected some linked notes"
    now = datetime.now(UTC)
    for note_patient, created_at, visit_patient, scheduled_at in rows:
        assert note_patient == visit_patient
        assert scheduled_at < now
        assert created_at < now


def test_no_note_suggests_a_drug_the_patient_is_allergic_to() -> None:
    # Not run through the database seed: whether a sample of seeded patients
    # happens to combine an allergy with a matching visit is luck. Here every
    # visit is one whose notes could name a contraindicated drug.
    now = datetime.now(UTC)
    visits = [
        Appointment(
            scheduled_at=now - timedelta(days=30 * (n + 1)),
            status=AppointmentStatus.COMPLETED,
            reason=reason,
        )
        for n, reason in enumerate(["Acute illness", "Follow-up visit"] * 4)
    ]

    notes = [
        note
        for seed in range(300)
        for note in build_notes(
            random.Random(seed),
            conditions=["Osteoarthritis", "Chronic Migraine"],
            allergies=["Penicillin", "Ibuprofen"],
            appointments=visits,
            now=now,
        )
    ]

    for note in notes:
        text = note.content.lower()
        for drugs in CONTRAINDICATED.values():
            assert not any(drug in text for drug in drugs), note.content


@pytest.mark.anyio
@pytest.mark.usefixtures("seeded")
async def test_notes_never_open_alike_for_a_patient(db: AsyncSession) -> None:
    rows = (await db.execute(select(Note.patient_id, Note.content))).all()
    openings = [(patient_id, content.split(". ", 1)[0]) for patient_id, content in rows]

    assert len(openings) == len(set(openings))


@pytest.mark.anyio
@pytest.mark.usefixtures("seeded")
async def test_every_patient_is_local(db: AsyncSession) -> None:
    rows = (await db.execute(select(Patient.state, Patient.phone))).all()

    assert {state for state, _ in rows} == {"NY"}
    assert all(phone.startswith("(518) 555-01") for _, phone in rows)
