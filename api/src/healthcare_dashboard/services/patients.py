"""Patient queries and mutations. Framework-agnostic: takes an AsyncSession,
returns API schemas, raises domain errors."""

import uuid

from sqlalchemy import ColumnElement, Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from healthcare_dashboard.core.errors import NotFoundError
from healthcare_dashboard.models import Allergy, Appointment, Condition, Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.schemas.patient import (
    AllergyRead,
    ConditionRead,
    PatientCreate,
    PatientDetail,
    PatientListItem,
    PatientListParams,
    PatientPage,
    PatientRead,
    PatientSort,
    PatientUpdate,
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


_LIST_FIELDS = {"conditions", "allergies"}


async def create_patient(db: AsyncSession, data: PatientCreate) -> PatientDetail:
    patient = Patient(**data.model_dump(exclude=_LIST_FIELDS))
    patient.conditions = [Condition(label=label) for label in data.conditions]
    patient.allergies = [Allergy(label=label) for label in data.allergies]
    db.add(patient)
    await db.commit()
    return await get_patient(db, patient.id)


async def update_patient(
    db: AsyncSession, patient_id: uuid.UUID, data: PatientUpdate
) -> PatientDetail:
    """Full replacement of the patient's editable fields (PUT semantics)."""
    patient = await _load_for_write(db, patient_id, with_lists=True)
    for field, value in data.model_dump(exclude=_LIST_FIELDS).items():
        setattr(patient, field, value)
    _reconcile_labels(patient.conditions, data.conditions, Condition)
    _reconcile_labels(patient.allergies, data.allergies, Allergy)
    # Bump even when only conditions/allergies changed: those are part of
    # the patient record, but live in child tables the ORM's onupdate on
    # `patients` wouldn't see.
    patient.updated_at = func.now()
    await db.commit()
    return await get_patient(db, patient_id)


async def soft_delete_patient(db: AsyncSession, patient_id: uuid.UUID) -> None:
    """Hide the patient from every read; the row and its children are kept."""
    patient = await _load_for_write(db, patient_id)
    patient.deleted_at = func.now()
    await db.commit()


async def require_patient(db: AsyncSession, patient_id: uuid.UUID) -> None:
    """Raise `NotFoundError` unless the patient exists and isn't soft-deleted.

    The guard for every route nested under a patient, so a deleted patient's
    notes, appointments and summary disappear along with the patient.
    """
    found = await db.scalar(select(Patient.id).where(Patient.id == patient_id, _not_deleted))
    if found is None:
        raise NotFoundError("patient", patient_id)


async def _load_for_write(
    db: AsyncSession, patient_id: uuid.UUID, *, with_lists: bool = False
) -> Patient:
    stmt = select(Patient).where(Patient.id == patient_id, _not_deleted)
    if with_lists:
        stmt = stmt.options(selectinload(Patient.conditions), selectinload(Patient.allergies))
    patient = await db.scalar(stmt)
    if patient is None:
        raise NotFoundError("patient", patient_id)
    return patient


def _reconcile_labels(
    rows: list[Condition] | list[Allergy],
    labels: list[str],
    make: type[Condition] | type[Allergy],
) -> None:
    """Make `rows` match `labels`, compared case-insensitively.

    Rows whose label survives keep their id and created_at (a spelling change
    such as "asthma" -> "Asthma" updates the label in place); removed rows
    are deleted by the relationship's delete-orphan cascade; new labels are
    inserted. Clearing and re-inserting instead would churn ids on every save.
    """
    wanted = {label.casefold(): label for label in labels}
    for row in list(rows):
        label = wanted.pop(row.label.casefold(), None)
        if label is None:
            rows.remove(row)  # type: ignore[arg-type]
        else:
            row.label = label
    rows.extend(make(label=label) for label in wanted.values())  # type: ignore[misc]
