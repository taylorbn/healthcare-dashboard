"""GET /patients/{id}/appointments."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models.appointment import AppointmentStatus
from tests.factories import make_appointment, make_patient

pytestmark = pytest.mark.anyio

NOW = datetime.now(UTC)


def days(n: int) -> datetime:
    return NOW + timedelta(days=n)


async def test_lists_every_status_newest_first(client: AsyncClient, db: AsyncSession) -> None:
    patient = await make_patient(db)
    oldest = await make_appointment(db, patient, scheduled_at=days(-60))
    no_show = await make_appointment(
        db, patient, scheduled_at=days(-30), status=AppointmentStatus.NO_SHOW
    )
    upcoming = await make_appointment(
        db, patient, scheduled_at=days(10), status=AppointmentStatus.SCHEDULED
    )

    response = await client.get(f"/patients/{patient.id}/appointments")

    assert response.status_code == 200, response.text
    body = response.json()
    assert [a["id"] for a in body] == [str(upcoming.id), str(no_show.id), str(oldest.id)]
    assert [a["status"] for a in body] == ["scheduled", "no_show", "completed"]


async def test_only_this_patients_appointments(client: AsyncClient, db: AsyncSession) -> None:
    patient = await make_patient(db)
    other = await make_patient(db)
    await make_appointment(db, other)

    response = await client.get(f"/patients/{patient.id}/appointments")

    assert response.json() == []


async def test_marks_past_appointments_linkable_and_later_days_not(
    client: AsyncClient, db: AsyncSession
) -> None:
    # Only clear-cut cases here: whether "later today" is linkable depends on
    # the wall clock, so the day boundary is covered by the cutoff unit tests.
    patient = await make_patient(db)
    await make_appointment(db, patient, scheduled_at=days(-1), status=AppointmentStatus.CANCELLED)
    await make_appointment(db, patient, scheduled_at=days(2), status=AppointmentStatus.SCHEDULED)

    body = (await client.get(f"/patients/{patient.id}/appointments")).json()

    assert [(a["status"], a["linkable"]) for a in body] == [
        ("scheduled", False),
        ("cancelled", True),
    ]


async def test_soft_deleted_patient_is_404(client: AsyncClient, db: AsyncSession) -> None:
    patient = await make_patient(db, deleted_at=NOW)
    await make_appointment(db, patient)

    response = await client.get(f"/patients/{patient.id}/appointments")

    assert response.status_code == 404
    assert response.json() == {"detail": "Patient not found"}


async def test_unknown_patient_is_404(client: AsyncClient) -> None:
    response = await client.get(f"/patients/{uuid.uuid4()}/appointments")

    assert response.status_code == 404
