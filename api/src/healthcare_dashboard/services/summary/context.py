"""The summarizer interface and the data it works from."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from zoneinfo import ZoneInfo

from healthcare_dashboard.models.patient import BloodType, PatientStatus
from healthcare_dashboard.schemas.note import NoteRead


@dataclass(frozen=True)
class Visit:
    at: datetime
    reason: str | None


@dataclass(frozen=True)
class SummaryContext:
    """Everything a summarizer may use: plain data, no ORM objects, no IO."""

    first_name: str
    last_name: str
    age: int
    blood_type: BloodType
    status: PatientStatus
    conditions: list[str]
    allergies: list[str]
    last_visit: Visit | None  # latest completed visit
    next_visit: Visit | None  # earliest scheduled future visit
    notes: list[NoteRead]  # newest first, deleted notes excluded
    now: datetime
    tz: ZoneInfo  # the clinic's timezone, for dates in the text


class Summarizer(Protocol):
    """Writes the narrative paragraphs of a patient summary.

    Async so that an implementation backed by a model API fits the same
    interface as the deterministic template.
    """

    name: str  # reported as the summary's `generator`

    async def narrate(self, ctx: SummaryContext) -> list[str]: ...
