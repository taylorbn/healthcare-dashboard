from pydantic import BaseModel, Field


class DashboardSummary(BaseModel):
    """Headline counts for the dashboard. Soft-deleted patients are excluded."""

    total_patients: int
    active_patients: int
    inactive_patients: int
    upcoming_appointments_7d: int = Field(
        description="Scheduled appointments in the next 7 days."
    )
    overdue_patients: int = Field(
        description="Active patients with no completed visit in the last 365 days."
    )
