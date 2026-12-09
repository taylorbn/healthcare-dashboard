import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from healthcare_dashboard.models.appointment import AppointmentStatus


class AppointmentRead(BaseModel):
    """One row of GET /patients/{id}/appointments."""

    id: uuid.UUID
    scheduled_at: datetime
    reason: str | None
    status: AppointmentStatus
    linkable: bool = Field(
        description=(
            "Whether a new note may be linked to this appointment: true for any "
            "appointment scheduled before the end of today in the clinic's timezone."
        )
    )
