import enum
import uuid
from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Date, DateTime, Enum, Sequence, String, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from healthcare_dashboard.db.base import Base, enum_values


class BloodType(str, enum.Enum):
    A_POSITIVE = "A+"
    A_NEGATIVE = "A-"
    B_POSITIVE = "B+"
    B_NEGATIVE = "B-"
    AB_POSITIVE = "AB+"
    AB_NEGATIVE = "AB-"
    O_POSITIVE = "O+"
    O_NEGATIVE = "O-"
    UNKNOWN = "unknown"


class PatientStatus(str, enum.Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"


# MRNs are assigned by the database (`MRN100000`, `MRN100001`, ...) so every
# insert path gets a unique value without application-side coordination.
patient_mrn_seq = Sequence("patient_mrn_seq", start=100000, metadata=Base.metadata)


class Patient(Base):
    __tablename__ = "patients"
    # Fetch server-generated values (mrn, timestamps) in the INSERT's RETURNING
    # clause so they're readable right after flush without a reload.
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    mrn: Mapped[str] = mapped_column(
        String(32),
        unique=True,
        index=True,
        server_default=text(f"'MRN' || nextval('{patient_mrn_seq.name}')"),
    )
    first_name: Mapped[str] = mapped_column(String(100))
    last_name: Mapped[str] = mapped_column(String(100))
    date_of_birth: Mapped[date] = mapped_column(Date)
    phone: Mapped[str] = mapped_column(String(32))
    email: Mapped[str] = mapped_column(String(255))
    address: Mapped[str] = mapped_column(String(255))
    city: Mapped[str] = mapped_column(String(100))
    state: Mapped[str] = mapped_column(String(2))
    zip_code: Mapped[str] = mapped_column(String(10))
    blood_type: Mapped[BloodType] = mapped_column(
        Enum(BloodType, name="blood_type", values_callable=enum_values)
    )
    status: Mapped[PatientStatus] = mapped_column(
        Enum(PatientStatus, name="patient_status", values_callable=enum_values),
        default=PatientStatus.ACTIVE,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    # Soft delete: patient records are never removed. A non-null value hides the
    # patient (and, transitively, everything reached through it) from the API.
    # Distinct from `status`, which is a clinical/administrative state.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)

    # `lazy="raise"`: under async there is no implicit lazy loading, so every
    # query that touches a collection must eager-load it (`selectinload`). A
    # missed load fails loudly instead of surfacing as a `MissingGreenlet`.
    appointments: Mapped[list["Appointment"]] = relationship(
        back_populates="patient", cascade="all, delete-orphan", lazy="raise"
    )
    conditions: Mapped[list["Condition"]] = relationship(
        back_populates="patient", cascade="all, delete-orphan", lazy="raise"
    )
    allergies: Mapped[list["Allergy"]] = relationship(
        back_populates="patient", cascade="all, delete-orphan", lazy="raise"
    )
    # No delete-orphan cascade: notes are soft-deleted, never removed through
    # the collection.
    notes: Mapped[list["Note"]] = relationship(back_populates="patient", lazy="raise")


if TYPE_CHECKING:
    from healthcare_dashboard.models.allergy import Allergy
    from healthcare_dashboard.models.appointment import Appointment
    from healthcare_dashboard.models.condition import Condition
    from healthcare_dashboard.models.note import Note
