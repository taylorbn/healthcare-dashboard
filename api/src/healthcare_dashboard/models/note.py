import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Index, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from healthcare_dashboard.db.base import Base

if TYPE_CHECKING:
    from healthcare_dashboard.models.appointment import Appointment
    from healthcare_dashboard.models.patient import Patient


class Note(Base):
    """A clinical note on a patient, optionally documenting one appointment.

    Notes are append-only: there is no `updated_at`, and a correction is a new
    note. Deletion is soft (`deleted_at`) so the record is retained.
    """

    __tablename__ = "notes"
    # Serves the only read pattern: one patient's notes, newest first.
    __table_args__ = (Index("ix_notes_patient_created", "patient_id", "created_at"),)
    # Fetch the server-set `created_at` in the INSERT's RETURNING clause.
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("patients.id"))
    # Must belong to the same patient; enforced by the notes service.
    appointment_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("appointments.id"), default=None, index=True
    )
    # Unbounded in the database; the API schema enforces the length limit.
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)

    patient: Mapped["Patient"] = relationship(back_populates="notes", lazy="raise")
    appointment: Mapped["Appointment | None"] = relationship(lazy="raise")
