"""Patient queries and mutations. Framework-agnostic: takes an AsyncSession,
returns API schemas, raises domain errors."""

import uuid

from sqlalchemy import ColumnElement, Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from healthcare_dashboard.core.errors import NotFoundError
from healthcare_dashboard.models import Appointment, Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.schemas.patient import (
    AllergyRead,
    ConditionRead,
    PatientDetail,
    PatientListItem,
    PatientListParams,
    PatientPage,
    PatientRead,
    PatientSort,
    SortOrder,
)

MAX_SEARCH_TOKENS = 5

_not_deleted = Patient.deleted_at.is_(None)

# Latest completed visit per patient, correlated to the outer `patients` row.
# Served by ix_appointments_patient_status_scheduled.
_last_visit_at = (
    select(func.max(Appointment.scheduled_at))
    .where(
        Appointment.patient_id == Patient.id,
        Appointment.status == AppointmentStatus.COMPLETED,
        Appointment.scheduled_at <= func.now(),
    )
    .correlate(Patient)
    .scalar_subquery()
    .label("last_visit_at")
)


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _name_search(q: str) -> ColumnElement[bool] | None:
    """Every word must prefix-match the first or last name, case-insensitively.

    `lower(col) LIKE 'tok%'` (rather than ILIKE) is index-friendly: a
    `text_pattern_ops` index on `lower(last_name)` could serve it at scale.
    Known limitation: later parts of compound names are not matched
    ("jones" does not find "Smith-Jones").
    """
    tokens = q.lower().split()[:MAX_SEARCH_TOKENS]
    if not tokens:
        return None
    return and_(
        *(
            or_(
                func.lower(Patient.first_name).like(f"{_escape_like(t)}%", escape="\\"),
                func.lower(Patient.last_name).like(f"{_escape_like(t)}%", escape="\\"),
            )
            for t in tokens
        )
    )


def _order_by(sort: PatientSort, order: SortOrder) -> list[ColumnElement]:
    def directed(column: ColumnElement) -> ColumnElement:
        return column.desc() if order is SortOrder.DESC else column.asc()

    match sort:
        case PatientSort.NAME:
            keys = [directed(Patient.last_name), directed(Patient.first_name)]
        case PatientSort.AGE:
            # Older patient = earlier birth date, so age order inverts DOB order.
            dob = Patient.date_of_birth
            keys = [dob.asc() if order is SortOrder.DESC else dob.desc()]
        case PatientSort.LAST_VISIT:
            # Never-seen patients sink to the bottom in both directions.
            keys = [directed(_last_visit_at).nulls_last()]
        case PatientSort.STATUS:
            keys = [directed(Patient.status), Patient.last_name.asc(), Patient.first_name.asc()]
    # Unique tie-breaker: keeps offset pagination stable, so rows never repeat
    # or go missing across pages when sort keys tie.
    return [*keys, Patient.id.asc()]


async def list_patients(db: AsyncSession, params: PatientListParams) -> PatientPage:
    filters: list[ColumnElement[bool]] = [_not_deleted]
    if params.status is not None:
        filters.append(Patient.status == params.status)
    if params.q and (search := _name_search(params.q)) is not None:
        filters.append(search)

    total = await db.scalar(select(func.count()).select_from(Patient).where(*filters)) or 0

    stmt = (
        select(
            Patient.id,
            Patient.first_name,
            Patient.last_name,
            Patient.date_of_birth,
            Patient.status,
            _last_visit_at,
        )
        .where(*filters)
        .order_by(*_order_by(params.sort, params.order))
        .limit(params.page_size)
        .offset((params.page - 1) * params.page_size)
    )
    rows = (await db.execute(stmt)).mappings().all()

    return PatientPage.build(
        [PatientListItem.model_validate(row) for row in rows],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


def _detail_query(patient_id: uuid.UUID) -> Select:
    return (
        select(Patient, _last_visit_at)
        .where(Patient.id == patient_id, _not_deleted)
        .options(selectinload(Patient.conditions), selectinload(Patient.allergies))
        # Refresh an instance already in the identity map (e.g. re-read after
        # a write in the same session) instead of returning stale state.
        .execution_options(populate_existing=True)
    )


async def get_patient(db: AsyncSession, patient_id: uuid.UUID) -> PatientDetail:
    row = (await db.execute(_detail_query(patient_id))).one_or_none()
    if row is None:
        raise NotFoundError("patient", patient_id)
    patient, last_visit_at = row

    return PatientDetail(
        **PatientRead.model_validate(patient).model_dump(),
        last_visit_at=last_visit_at,
        conditions=sorted(map(ConditionRead.model_validate, patient.conditions), key=_label_key),
        allergies=sorted(map(AllergyRead.model_validate, patient.allergies), key=_label_key),
    )


def _label_key(item: ConditionRead | AllergyRead) -> str:
    return item.label.casefold()
