import uuid

from fastapi import APIRouter

from healthcare_dashboard.routes.deps import DbSession
from healthcare_dashboard.schemas.appointment import AppointmentRead
from healthcare_dashboard.schemas.common import ErrorResponse
from healthcare_dashboard.services import appointments as service

router = APIRouter(prefix="/patients/{patient_id}/appointments", tags=["appointments"])


@router.get(
    "",
    summary="List a patient's appointments",
    responses={404: {"model": ErrorResponse, "description": "Patient not found"}},
)
async def list_appointments(db: DbSession, patient_id: uuid.UUID) -> list[AppointmentRead]:
    """Every appointment for the patient, any status, newest first.

    `linkable` marks the appointments a new note may be linked to: those
    scheduled before the end of today in the clinic's timezone. Soft-deleted
    patients return 404.
    """
    return await service.list_appointments(db, patient_id)
