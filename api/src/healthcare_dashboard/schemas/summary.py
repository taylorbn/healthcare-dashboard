import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from healthcare_dashboard.models.patient import BloodType, PatientStatus


class SummaryNoteExcerpt(BaseModel):
    note_id: uuid.UUID
    created_at: datetime
    excerpt: str = Field(description="The note's first sentence, or a shortened version.")
    appointment_label: str | None = Field(
        description="The visit the note documents, e.g. `Annual physical, Nov 2, 2026`."
    )


class PatientSummary(BaseModel):
    """GET /patients/{id}/summary: a readable overview of the patient.

    Identifiers, clinical lists and note excerpts are copied from the record
    as-is; only `narrative` is written by the summarizer named in
    `generator`.
    """

    patient_id: uuid.UUID
    name: str
    age: int
    blood_type: BloodType
    mrn: str
    status: PatientStatus
    conditions: list[str]
    allergies: list[str]
    narrative: list[str] = Field(description="Paragraphs of prose.")
    recent_notes: list[SummaryNoteExcerpt] = Field(
        description="Up to three most recent notes, newest first."
    )
    note_count: int
    generator: str = Field(description="Which summarizer wrote `narrative`, e.g. `template`.")
    generated_at: datetime
