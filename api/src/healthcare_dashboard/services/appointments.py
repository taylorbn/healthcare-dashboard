"""Appointment queries and the clinic-day rules built on them."""

import uuid
from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.core.config import settings
from healthcare_dashboard.models import Appointment
from healthcare_dashboard.schemas.appointment import AppointmentRead
from healthcare_dashboard.services.patients import require_patient


def linkable_cutoff(now: datetime, tz: ZoneInfo) -> datetime:
    """The first instant a note can no longer be linked to: the start of
    tomorrow in the clinic's timezone, as UTC.

    Appointments scheduled before it (any earlier day, or any time today) are
    linkable. "Today" is the clinic's local day: at 10 PM in New York it is
    already tomorrow in UTC, and a UTC-based day would wrongly admit tomorrow
    morning's appointments. Midnight is built from the local date rather than
    by adding 24 hours, so DST transition days are handled correctly.
    """
    tomorrow = now.astimezone(tz).date() + timedelta(days=1)
    return datetime.combine(tomorrow, time.min, tzinfo=tz).astimezone(UTC)


async def list_appointments(db: AsyncSession, patient_id: uuid.UUID) -> list[AppointmentRead]:
    await require_patient(db, patient_id)
    cutoff = linkable_cutoff(datetime.now(UTC), settings.clinic_timezone)
    rows = await db.scalars(
        select(Appointment)
        .where(Appointment.patient_id == patient_id)
        .order_by(Appointment.scheduled_at.desc(), Appointment.id)
    )
    return [
        AppointmentRead(
            id=row.id,
            scheduled_at=row.scheduled_at,
            reason=row.reason,
            status=row.status,
            linkable=row.scheduled_at < cutoff,
        )
        for row in rows
    ]
