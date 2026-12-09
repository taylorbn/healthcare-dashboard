import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Request, Response, status

from healthcare_dashboard.routes.deps import DbSession, SummarizerDep
from healthcare_dashboard.schemas.common import ErrorResponse
from healthcare_dashboard.schemas.patient import (
    PatientCreate,
    PatientDetail,
    PatientListParams,
    PatientPage,
    PatientUpdate,
)
from healthcare_dashboard.schemas.summary import PatientSummary
from healthcare_dashboard.services import patients as service
from healthcare_dashboard.services.summary import build_summary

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


@router.get("/{patient_id}/summary", summary="Summarize a patient", responses=_NOT_FOUND)
async def get_patient_summary(
    db: DbSession, summarizer: SummarizerDep, patient_id: uuid.UUID
) -> PatientSummary:
    """A readable overview built from the patient's profile, visits and notes.

    `narrative` is generated from a deterministic template: every sentence
    states a recorded fact, and free-text notes are not interpreted. The
    three most recent notes are excerpted in `recent_notes`. Generated on
    every request (not cached). Soft-deleted patients return 404.
    """
    return await build_summary(db, patient_id, summarizer)


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create a patient")
async def create_patient(
    db: DbSession, body: PatientCreate, request: Request, response: Response
) -> PatientDetail:
    """Create a patient. The MRN is assigned by the server.

    Returns the created patient, with its URL in the `Location` header.
    Phone numbers are normalized to `(XXX) XXX-XXXX`; duplicate conditions
    or allergies (case-insensitive) are collapsed.
    """
    patient = await service.create_patient(db, body)
    response.headers["Location"] = request.app.url_path_for("get_patient", patient_id=patient.id)
    return patient


@router.put("/{patient_id}", summary="Replace a patient", responses=_NOT_FOUND)
async def update_patient(
    db: DbSession, patient_id: uuid.UUID, body: PatientUpdate
) -> PatientDetail:
    """Full replacement: every field is required, as for create.

    Conditions and allergies are replaced as lists. Entries that survive
    (compared case-insensitively) keep their ids; removed entries are
    deleted. Soft-deleted patients return 404.
    """
    return await service.update_patient(db, patient_id, body)


@router.delete(
    "/{patient_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a patient",
    responses=_NOT_FOUND,
)
async def delete_patient(db: DbSession, patient_id: uuid.UUID) -> None:
    """Soft delete: the patient disappears from every endpoint, but the
    record is retained.

    Deleting an already-deleted patient returns 404, consistent with GET:
    from the API's point of view the resource no longer exists.
    """
    await service.soft_delete_patient(db, patient_id)
