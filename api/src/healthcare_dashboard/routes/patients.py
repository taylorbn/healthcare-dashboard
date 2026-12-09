import uuid
from typing import Annotated

from fastapi import APIRouter, Query

from healthcare_dashboard.routes.deps import DbSession
from healthcare_dashboard.schemas.common import ErrorResponse
from healthcare_dashboard.schemas.patient import PatientDetail, PatientListParams, PatientPage
from healthcare_dashboard.services import patients as service

router = APIRouter(prefix="/patients", tags=["patients"])

_NOT_FOUND = {404: {"model": ErrorResponse, "description": "Patient not found"}}


@router.get("", summary="List patients")
async def list_patients(
    db: DbSession, params: Annotated[PatientListParams, Query()]
) -> PatientPage:
    """Paginated patient list with name search, status filter and sorting.

    - **Search** (`q`): every word must match the start of the first or last
      name, case-insensitively (`"jo sm"` finds John Smith). Later parts of
      compound names are not matched (`"jones"` does not find Smith-Jones).
    - **Sort**: `last_visit` always places patients without a completed visit
      last; ties are broken deterministically so pages never overlap.
    - A page beyond the last returns an empty `items` list with the real
      `total`, not an error.
    """
    return await service.list_patients(db, params)


@router.get("/{patient_id}", summary="Get a patient", responses=_NOT_FOUND)
async def get_patient(db: DbSession, patient_id: uuid.UUID) -> PatientDetail:
    """A single patient with conditions, allergies and last visit.

    Soft-deleted patients return 404.
    """
    return await service.get_patient(db, patient_id)
