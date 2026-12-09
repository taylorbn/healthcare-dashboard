from fastapi import APIRouter

from healthcare_dashboard.routes.deps import DbSession
from healthcare_dashboard.schemas.dashboard import DashboardSummary
from healthcare_dashboard.services import dashboard as service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", summary="Dashboard summary")
async def get_dashboard_summary(db: DbSession) -> DashboardSummary:
    """Patient counts by status, scheduled appointments in the next 7 days,
    and active patients overdue for a visit (none completed in 365 days)."""
    return await service.get_summary(db)
