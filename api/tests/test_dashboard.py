"""GET /dashboard/summary."""

from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.models.patient import PatientStatus
from tests.factories import make_appointment, make_patient

pytestmark = pytest.mark.anyio

NOW = datetime.now(UTC)


def days(n: int) -> datetime:
    return NOW + timedelta(days=n)


async def _summary(client: AsyncClient) -> dict[str, Any]:
    response = await client.get("/dashboard/summary")
    assert response.status_code == 200, response.text
    return response.json()


async def test_empty_database_is_all_zeros(client: AsyncClient) -> None:
    assert set((await _summary(client)).values()) == {0}


async def test_patient_counts_by_status_exclude_deleted(
    client: AsyncClient, db: AsyncSession
) -> None:
    await make_patient(db, status=PatientStatus.ACTIVE)
    await make_patient(db, status=PatientStatus.INACTIVE)
    await make_patient(db, status=PatientStatus.ACTIVE, deleted_at=NOW)

    summary = await _summary(client)

    assert (summary["total_patients"], summary["active_patients"],
            summary["inactive_patients"]) == (2, 1, 1)


async def test_upcoming_counts_scheduled_appointments_in_the_next_7_days(
    client: AsyncClient, db: AsyncSession
) -> None:
    patient = await make_patient(db)
    await make_appointment(db, patient, status=AppointmentStatus.SCHEDULED, scheduled_at=days(3))
    # Not counted: too far out, cancelled, or in the past.
    await make_appointment(db, patient, status=AppointmentStatus.SCHEDULED, scheduled_at=days(10))
    await make_appointment(db, patient, status=AppointmentStatus.CANCELLED, scheduled_at=days(2))
    await make_appointment(db, patient, status=AppointmentStatus.SCHEDULED, scheduled_at=days(-1))
    # Not counted: belongs to a deleted patient.
    deleted = await make_patient(db, deleted_at=NOW)
    await make_appointment(db, deleted, status=AppointmentStatus.SCHEDULED, scheduled_at=days(3))

    assert (await _summary(client))["upcoming_appointments_7d"] == 1


async def test_overdue_counts_active_patients_without_a_visit_in_a_year(
    client: AsyncClient, db: AsyncSession
) -> None:
    # Overdue: last visit over a year ago; never visited; only a missed visit recently.
    lapsed = await make_patient(db)
    await make_appointment(db, lapsed, scheduled_at=days(-400))
    await make_patient(db)
    missed = await make_patient(db)
    await make_appointment(db, missed, status=AppointmentStatus.NO_SHOW, scheduled_at=days(-30))

    # Not overdue: seen recently; inactive; deleted.
    recent = await make_patient(db)
    await make_appointment(db, recent, scheduled_at=days(-30))
    await make_patient(db, status=PatientStatus.INACTIVE)
    await make_patient(db, deleted_at=NOW)

    assert (await _summary(client))["overdue_patients"] == 3
