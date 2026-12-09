from datetime import timedelta

from sqlalchemy import exists, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models import Appointment, Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.models.patient import PatientStatus
from healthcare_dashboard.schemas.dashboard import DashboardSummary

UPCOMING_WINDOW = timedelta(days=7)
OVERDUE_AFTER = timedelta(days=365)


async def get_summary(db: AsyncSession) -> DashboardSummary:
    not_deleted = Patient.deleted_at.is_(None)
    is_active = Patient.status == PatientStatus.ACTIVE

    seen_recently = exists().where(
        Appointment.patient_id == Patient.id,
        Appointment.status == AppointmentStatus.COMPLETED,
        Appointment.scheduled_at > func.now() - OVERDUE_AFTER,
        Appointment.scheduled_at <= func.now(),
    )

    # One pass over `patients` for all patient counts.
    patient_counts = (
        await db.execute(
            select(
                func.count().label("total_patients"),
                func.count().filter(is_active).label("active_patients"),
                func.count()
                .filter(Patient.status == PatientStatus.INACTIVE)
                .label("inactive_patients"),
                func.count().filter(is_active, ~seen_recently).label("overdue_patients"),
            ).where(not_deleted)
        )
    ).one()

    upcoming = await db.scalar(
        select(func.count(Appointment.id))
        .join(Patient, Appointment.patient_id == Patient.id)
        .where(
            not_deleted,
            Appointment.status == AppointmentStatus.SCHEDULED,
            Appointment.scheduled_at > func.now(),
            Appointment.scheduled_at <= func.now() + UPCOMING_WINDOW,
        )
    )

    return DashboardSummary(**patient_counts._mapping, upcoming_appointments_7d=upcoming or 0)
