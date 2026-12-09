import re
import uuid
from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from healthcare_dashboard.models.appointment import AppointmentStatus

NOTE_MAX_CHARS = 5000

# Control characters other than tab and newline.
_DISALLOWED_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


def _clinical_text(value: str) -> str:
    """Notes are multi-line: keep newlines and tabs, normalize line endings to
    `\\n`, and reject any other control character."""
    value = value.replace("\r\n", "\n").replace("\r", "\n")
    if _DISALLOWED_CONTROL_CHARS.search(value):
        raise ValueError("must not contain control characters other than newlines and tabs")
    return value


NoteContent = Annotated[
    str, Field(min_length=1, max_length=NOTE_MAX_CHARS), AfterValidator(_clinical_text)
]


class NoteCreate(BaseModel):
    """Body of POST /patients/{id}/notes.

    The timestamp is recorded by the server when the note is saved, so
    clients don't send one; unknown fields (including `created_at`) are
    rejected.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    content: NoteContent
    appointment_id: uuid.UUID | None = Field(
        None,
        description=(
            "Optional appointment the note documents. Must belong to the same patient "
            "and be scheduled before the end of today in the clinic's timezone."
        ),
    )


class NoteAppointment(BaseModel):
    """The appointment a note documents, embedded so clients can label the
    note without a second request."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    scheduled_at: datetime
    reason: str | None
    status: AppointmentStatus


class NoteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    content: str
    created_at: datetime
    appointment: NoteAppointment | None
