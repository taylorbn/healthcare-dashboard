"""GET /patients/{id}/summary."""

import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.main import app
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.routes.deps import get_summarizer
from healthcare_dashboard.services.summary.context import SummaryContext
from tests.factories import make_appointment, make_note, make_patient

pytestmark = pytest.mark.anyio

NOW = datetime.now(UTC)


def days(n: int) -> datetime:
    return NOW + timedelta(days=n)


async def test_summary_shape(client: AsyncClient, db: AsyncSession) -> None:
    patient = await make_patient(db, conditions=["Hypertension"], allergies=["Penicillin"])
    visit = await make_appointment(db, patient, scheduled_at=days(-7), reason="Lab review")
    await make_note(db, patient, content="Older note.", created_at=days(-30))
    await make_note(
        db, patient, content="A1c 6.9. Continue metformin.", appointment=visit, created_at=days(-7)
    )

    response = await client.get(f"/patients/{patient.id}/summary")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["patient_id"] == str(patient.id)
    assert body["name"] == f"{patient.first_name} {patient.last_name}"
    assert (body["blood_type"], body["mrn"]) == ("O+", patient.mrn)
    assert (body["conditions"], body["allergies"]) == (["Hypertension"], ["Penicillin"])
    assert body["generator"] == "template"
    assert len(body["narrative"]) == 3
    assert body["note_count"] == 2
    latest = body["recent_notes"][0]
    assert latest["excerpt"] == "A1c 6.9."
    assert latest["appointment_label"].startswith("Lab review, ")
    assert body["recent_notes"][1]["appointment_label"] is None


async def test_keeps_only_three_recent_notes_and_ignores_deleted(
    client: AsyncClient, db: AsyncSession
) -> None:
    patient = await make_patient(db)
    for n in range(4):
        await make_note(db, patient, content=f"Note {n}.", created_at=days(-n))
    await make_note(db, patient, content="Deleted.", deleted_at=NOW)

    body = (await client.get(f"/patients/{patient.id}/summary")).json()

    assert body["note_count"] == 4
    assert [n["excerpt"] for n in body["recent_notes"]] == ["Note 0.", "Note 1.", "Note 2."]


async def test_visit_sentence_uses_completed_and_scheduled_visits(
    client: AsyncClient, db: AsyncSession
) -> None:
    patient = await make_patient(db)
    await make_appointment(db, patient, scheduled_at=days(-3), status=AppointmentStatus.NO_SHOW)
    await make_appointment(db, patient, scheduled_at=days(5), status=AppointmentStatus.CANCELLED)

    body = (await client.get(f"/patients/{patient.id}/summary")).json()

    # Neither a no-show nor a cancelled future visit counts.
    assert body["narrative"][1] == "No completed visits on record. No upcoming visits scheduled."


class _StubSummarizer:
    name = "stub"

    async def narrate(self, ctx: SummaryContext) -> list[str]:
        return [f"Stub narrative for {ctx.first_name}."]


@pytest.fixture
def stub_summarizer() -> Iterator[None]:
    app.dependency_overrides[get_summarizer] = _StubSummarizer
    yield
    app.dependency_overrides.pop(get_summarizer, None)


@pytest.mark.usefixtures("stub_summarizer")
async def test_narrative_comes_from_the_injected_summarizer(
    client: AsyncClient, db: AsyncSession
) -> None:
    patient = await make_patient(db, first_name="Ada")

    body = (await client.get(f"/patients/{patient.id}/summary")).json()

    assert body["narrative"] == ["Stub narrative for Ada."]
    assert body["generator"] == "stub"


async def test_soft_deleted_patient_is_404(client: AsyncClient, db: AsyncSession) -> None:
    patient = await make_patient(db, deleted_at=NOW)

    response = await client.get(f"/patients/{patient.id}/summary")

    assert (response.status_code, response.json()) == (404, {"detail": "Patient not found"})


async def test_unknown_patient_is_404(client: AsyncClient) -> None:
    response = await client.get(f"/patients/{uuid.uuid4()}/summary")

    assert response.status_code == 404
