"""POST, GET and DELETE /patients/{id}/notes.

Content validation rules are unit-tested in test_schemas.py; here we only
check that the HTTP layer applies them.
"""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models import Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from tests.factories import make_appointment, make_note, make_patient

pytestmark = pytest.mark.anyio

NOW = datetime.now(UTC)
NOT_LINKABLE = {"detail": "Appointment can't be linked to this note"}


def days(n: int) -> datetime:
    return NOW + timedelta(days=n)


def notes_url(patient: Patient | uuid.UUID) -> str:
    patient_id = patient.id if isinstance(patient, Patient) else patient
    return f"/patients/{patient_id}/notes"


async def _create(client: AsyncClient, patient: Patient, **body: Any) -> dict[str, Any]:
    response = await client.post(notes_url(patient), json={"content": "Note.", **body})
    assert response.status_code == 201, response.text
    return response.json()


async def _list(client: AsyncClient, patient: Patient) -> list[dict[str, Any]]:
    response = await client.get(notes_url(patient))
    assert response.status_code == 200, response.text
    return response.json()


class TestCreate:
    async def test_records_server_timestamp(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)

        note = await _create(client, patient, content="Called about refill.")

        assert note["content"] == "Called about refill."
        assert note["appointment"] is None
        created_at = datetime.fromisoformat(note["created_at"])
        assert abs(created_at - datetime.now(UTC)) < timedelta(minutes=1)

    async def test_location_resolves_to_the_note(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        patient = await make_patient(db)

        response = await client.post(notes_url(patient), json={"content": "Note."})

        location = response.headers["Location"]
        assert location == f"{notes_url(patient)}/{response.json()['id']}"
        fetched = await client.get(location)
        assert fetched.status_code == 200
        assert fetched.json() == response.json()

    async def test_client_timestamp_is_rejected(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        patient = await make_patient(db)

        response = await client.post(
            notes_url(patient), json={"content": "Note.", "created_at": days(-3).isoformat()}
        )

        assert response.status_code == 422

    async def test_blank_content_is_rejected(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)

        response = await client.post(notes_url(patient), json={"content": "   "})

        assert response.status_code == 422

    async def test_embeds_linked_appointment(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)
        visit = await make_appointment(db, patient, scheduled_at=days(-7), reason="Lab review")

        note = await _create(client, patient, appointment_id=str(visit.id))

        assert note["appointment"] == {
            "id": str(visit.id),
            "scheduled_at": visit.scheduled_at.isoformat().replace("+00:00", "Z"),
            "reason": "Lab review",
            "status": "completed",
        }

    async def test_links_to_a_missed_appointment(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        # Any status is linkable, e.g. "left voicemail to reschedule".
        patient = await make_patient(db)
        no_show = await make_appointment(
            db, patient, scheduled_at=days(-1), status=AppointmentStatus.NO_SHOW
        )

        note = await _create(client, patient, appointment_id=str(no_show.id))

        assert note["appointment"]["status"] == "no_show"

    async def test_rejects_appointment_on_a_later_day(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        # Two days out is unambiguous; the day boundary itself is covered by
        # the linkable_cutoff unit tests.
        patient = await make_patient(db)
        upcoming = await make_appointment(
            db, patient, scheduled_at=days(2), status=AppointmentStatus.SCHEDULED
        )

        response = await client.post(
            notes_url(patient), json={"content": "Note.", "appointment_id": str(upcoming.id)}
        )

        assert (response.status_code, response.json()) == (422, NOT_LINKABLE)

    async def test_rejects_another_patients_appointment(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        patient = await make_patient(db)
        other = await make_patient(db)
        others_visit = await make_appointment(db, other, scheduled_at=days(-7))

        response = await client.post(
            notes_url(patient), json={"content": "Note.", "appointment_id": str(others_visit.id)}
        )

        assert (response.status_code, response.json()) == (422, NOT_LINKABLE)

    async def test_rejects_unknown_appointment(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        patient = await make_patient(db)

        response = await client.post(
            notes_url(patient), json={"content": "Note.", "appointment_id": str(uuid.uuid4())}
        )

        assert (response.status_code, response.json()) == (422, NOT_LINKABLE)


class TestList:
    async def test_newest_first(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)
        await make_note(db, patient, content="older", created_at=days(-10))
        await make_note(db, patient, content="newer", created_at=days(-1))

        assert [n["content"] for n in await _list(client, patient)] == ["newer", "older"]

    async def test_omits_deleted_and_other_patients_notes(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        patient = await make_patient(db)
        other = await make_patient(db)
        await make_note(db, patient, content="kept")
        await make_note(db, patient, content="deleted", deleted_at=NOW)
        await make_note(db, other, content="someone else's")

        assert [n["content"] for n in await _list(client, patient)] == ["kept"]

    async def test_empty(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)

        assert await _list(client, patient) == []


class TestGet:
    async def test_deleted_note_is_404(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)
        note = await make_note(db, patient, deleted_at=NOW)

        response = await client.get(f"{notes_url(patient)}/{note.id}")

        assert (response.status_code, response.json()) == (404, {"detail": "Note not found"})

    async def test_note_under_another_patient_is_404(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        patient = await make_patient(db)
        other = await make_patient(db)
        note = await make_note(db, other)

        response = await client.get(f"{notes_url(patient)}/{note.id}")

        assert response.status_code == 404


class TestDelete:
    async def test_removes_note_from_reads(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)
        note = await make_note(db, patient)

        response = await client.delete(f"{notes_url(patient)}/{note.id}")

        assert response.status_code == 204
        assert await _list(client, patient) == []
        assert (await client.get(f"{notes_url(patient)}/{note.id}")).status_code == 404

    async def test_deleting_twice_is_404(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)
        note = await make_note(db, patient)
        await client.delete(f"{notes_url(patient)}/{note.id}")

        response = await client.delete(f"{notes_url(patient)}/{note.id}")

        assert response.status_code == 404

    async def test_note_under_another_patient_is_404_and_kept(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        patient = await make_patient(db)
        other = await make_patient(db)
        note = await make_note(db, other)

        response = await client.delete(f"{notes_url(patient)}/{note.id}")

        assert response.status_code == 404
        assert len(await _list(client, other)) == 1


class TestPatientGuard:
    @pytest.mark.parametrize("deleted", [True, False], ids=["soft-deleted", "unknown"])
    async def test_every_endpoint_404s(
        self, client: AsyncClient, db: AsyncSession, deleted: bool
    ) -> None:
        if deleted:
            patient = await make_patient(db, deleted_at=NOW)
            note_id = (await make_note(db, patient)).id
            url = notes_url(patient)
        else:
            note_id = uuid.uuid4()
            url = notes_url(uuid.uuid4())

        responses = [
            await client.get(url),
            await client.post(url, json={"content": "Note."}),
            await client.get(f"{url}/{note_id}"),
            await client.delete(f"{url}/{note_id}"),
        ]

        assert [r.status_code for r in responses] == [404] * 4
        assert {r.json()["detail"] for r in responses} == {"Patient not found"}
