from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.db.session import get_db
from healthcare_dashboard.services.summary.context import Summarizer
from healthcare_dashboard.services.summary.template import TemplateSummarizer

DbSession = Annotated[AsyncSession, Depends(get_db)]


def get_summarizer() -> Summarizer:
    """The summarizer behind GET /patients/{id}/summary. Swap the
    implementation here (or override it in tests)."""
    return TemplateSummarizer()


SummarizerDep = Annotated[Summarizer, Depends(get_summarizer)]
