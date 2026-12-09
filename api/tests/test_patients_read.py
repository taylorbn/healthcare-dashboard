"""GET /patients and GET /patients/{id}."""

import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models import Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.models.patient import PatientStatus
from tests.factories import make_appointment, make_patient

pytestmark = pytest.mark.anyio

NOW = datetime.now(UTC)


async def _list(client: AsyncClient, **params: Any) -> dict[str, Any]:
    response = await client.get("/patients", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def _names(body: dict[str, Any]) -> list[str]:
    return [f"{p['first_name']} {p['last_name']}" for p in body["items"]]


async def _soft_delete(db: AsyncSession, patient: Patient) -> None:
    patient.deleted_at = NOW
    await db.flush()


class TestListEnvelope:
    async def test_paginates_with_totals(self, client: AsyncClient, db: AsyncSession) -> None:
        for _ in range(23):
            await make_patient(db)

        body = await _list(client, page=3, page_size=10)

        assert body["total"] == 23
        assert body["total_pages"] == 3
        assert body["page"] == 3 and body["page_size"] == 10
        assert len(body["items"]) == 3

    async def test_defaults_to_page_size_10(self, client: AsyncClient, db: AsyncSession) -> None:
        for _ in range(12):
            await make_patient(db)

        body = await _list(client)

        assert (body["page"], body["page_size"], len(body["items"])) == (1, 10, 10)

    async def test_pages_are_stable_when_sort_keys_tie(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        # Identical names: only the id tie-breaker orders these.
        created = {
            str((await make_patient(db, first_name="Same", last_name="Name")).id)
            for _ in range(12)
        }

        seen: list[str] = []
        for page in (1, 2, 3):
            seen += [p["id"] for p in (await _list(client, page=page, page_size=5))["items"]]

        assert len(seen) == len(set(seen)) == 12
        assert set(seen) == created

    async def test_page_past_the_end_is_empty_not_an_error(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        await make_patient(db)

        body = await _list(client, page=99)

        assert body["items"] == []
        assert body["total"] == 1 and body["total_pages"] == 1

    async def test_empty_database(self, client: AsyncClient) -> None:
        body = await _list(client)
        assert (body["items"], body["total"], body["total_pages"]) == ([], 0, 0)

    async def test_items_expose_only_list_fields(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        await make_patient(db, date_of_birth=date(1980, 1, 1))

        (item,) = (await _list(client))["items"]

        assert set(item) == {
            "id", "first_name", "last_name", "date_of_birth", "status", "last_visit_at", "age",
        }

    @pytest.mark.parametrize(
        "params",
        [{"page": 0}, {"page_size": 0}, {"page_size": 101}, {"sort": "mrn"},
         {"order": "up"}, {"status": "deceased"}, {"unknown": "x"}, {"q": "x" * 101}],
    )
    async def test_invalid_params_are_422(
        self, client: AsyncClient, params: dict[str, Any]
    ) -> None:
        response = await client.get("/patients", params=params)
        assert response.status_code == 422


class TestSearch:
    @pytest.fixture(autouse=True)
    async def _people(self, db: AsyncSession) -> None:
        for first, last in [
            ("Sarah", "Jones"),
            ("Tom", "Smith"),
            ("Stella", "Adams"),
            ("Ann", "Stone"),
            ("Christopher", "Lee"),
            ("John", "Smith"),
            ("Mary", "Smith-Jones"),
        ]:
            await make_patient(db, first_name=first, last_name=last)

    async def test_single_letter_prefixes_first_or_last_name(self, client: AsyncClient) -> None:
        body = await _list(client, q="s")
        assert sorted(_names(body)) == [
            "Ann Stone", "John Smith", "Mary Smith-Jones", "Sarah Jones", "Stella Adams",
            "Tom Smith",
        ]

    async def test_prefix_not_substring(self, client: AsyncClient) -> None:
        # "st" occurs inside "Christopher" but doesn't start any of its names.
        assert sorted(_names(await _list(client, q="st"))) == ["Ann Stone", "Stella Adams"]

    @pytest.mark.parametrize("q", ["jo sm", "sm jo", "  JO   SM  "])
    async def test_every_word_must_match_in_any_order(self, client: AsyncClient, q: str) -> None:
        assert _names(await _list(client, q=q)) == ["John Smith"]

    async def test_case_insensitive(self, client: AsyncClient) -> None:
        assert _names(await _list(client, q="STEL")) == ["Stella Adams"]

    async def test_compound_surname_tail_is_not_matched(self, client: AsyncClient) -> None:
        # Documented limitation.
        assert "Mary Smith-Jones" not in _names(await _list(client, q="jones"))

    @pytest.mark.parametrize("q", ["%", "_", "\\", "s%", "_a"])
    async def test_like_wildcards_are_literal(self, client: AsyncClient, q: str) -> None:
        assert (await _list(client, q=q))["total"] == 0

    async def test_blank_query_means_no_filter(self, client: AsyncClient) -> None:
        assert (await _list(client, q="   "))["total"] == 7

    async def test_no_match(self, client: AsyncClient) -> None:
        body = await _list(client, q="zzz")
        assert (body["items"], body["total"], body["total_pages"]) == ([], 0, 0)

    async def test_total_reflects_search(self, client: AsyncClient) -> None:
        body = await _list(client, q="smith", page_size=1)
        assert body["total"] == 3 and body["total_pages"] == 3


async def test_mrn_is_not_searchable(client: AsyncClient, db: AsyncSession) -> None:
    patient = await make_patient(db)
    assert (await _list(client, q=patient.mrn))["total"] == 0


async def test_status_filter(client: AsyncClient, db: AsyncSession) -> None:
    await make_patient(db, first_name="Active", status=PatientStatus.ACTIVE)
    await make_patient(db, first_name="Inactive", status=PatientStatus.INACTIVE)

    body = await _list(client, status="inactive")

    assert [p["first_name"] for p in body["items"]] == ["Inactive"]
    assert body["total"] == 1


async def _first_names(client: AsyncClient, **params: Any) -> list[str]:
    return [p["first_name"] for p in (await _list(client, **params))["items"]]


async def test_name_sort_breaks_last_name_ties_by_first_name(
    client: AsyncClient, db: AsyncSession
) -> None:
    await make_patient(db, first_name="Zed", last_name="Smith")
    await make_patient(db, first_name="Amy", last_name="Smith")
    assert await _first_names(client, sort="name") == ["Amy", "Zed"]


@pytest.fixture
async def three_patients(db: AsyncSession) -> None:
    """Distinct names, ages, statuses and last visits; Cara has never visited."""
    alice = await make_patient(
        db, first_name="Alice", last_name="Brown", date_of_birth=date(1950, 1, 1),
        status=PatientStatus.INACTIVE,
    )
    bob = await make_patient(
        db, first_name="Bob", last_name="Adams", date_of_birth=date(2000, 1, 1),
    )
    await make_appointment(db, alice, scheduled_at=NOW - timedelta(days=300))
    await make_appointment(db, bob, scheduled_at=NOW - timedelta(days=10))
    await make_patient(
        db, first_name="Cara", last_name="Clark", date_of_birth=date(1975, 1, 1),
    )


@pytest.mark.usefixtures("three_patients")
class TestSort:
    async def test_default_is_last_name_ascending(self, client: AsyncClient) -> None:
        assert await _first_names(client) == ["Bob", "Alice", "Cara"]

    async def test_name_descending(self, client: AsyncClient) -> None:
        assert await _first_names(client, sort="name", order="desc") == ["Cara", "Alice", "Bob"]

    async def test_age_ascending_is_youngest_first(self, client: AsyncClient) -> None:
        assert await _first_names(client, sort="age", order="asc") == ["Bob", "Cara", "Alice"]

    async def test_age_descending_is_oldest_first(self, client: AsyncClient) -> None:
        assert await _first_names(client, sort="age", order="desc") == ["Alice", "Cara", "Bob"]

    @pytest.mark.parametrize(
        ("order", "expected"),
        [("desc", ["Bob", "Alice", "Cara"]), ("asc", ["Alice", "Bob", "Cara"])],
    )
    async def test_last_visit_puts_never_seen_last_in_both_directions(
        self, client: AsyncClient, order: str, expected: list[str]
    ) -> None:
        assert await _first_names(client, sort="last_visit", order=order) == expected

    async def test_status_then_name(self, client: AsyncClient) -> None:
        assert await _first_names(client, sort="status") == ["Bob", "Cara", "Alice"]
        assert await _first_names(client, sort="status", order="desc") == ["Alice", "Bob", "Cara"]


async def test_last_visit_is_latest_completed_past_appointment(
    client: AsyncClient, db: AsyncSession
) -> None:
    patient = await make_patient(db)
    completed = NOW - timedelta(days=90)
    await make_appointment(db, patient, scheduled_at=completed)
    # None of these count as a visit:
    await make_appointment(db, patient, status=AppointmentStatus.CANCELLED,
                           scheduled_at=NOW - timedelta(days=5))
    await make_appointment(db, patient, status=AppointmentStatus.NO_SHOW,
                           scheduled_at=NOW - timedelta(days=4))
    await make_appointment(db, patient, status=AppointmentStatus.SCHEDULED,
                           scheduled_at=NOW + timedelta(days=3))
    await make_appointment(db, patient, status=AppointmentStatus.COMPLETED,
                           scheduled_at=NOW + timedelta(days=6))  # bad data: future "completed"

    (item,) = (await _list(client))["items"]

    assert datetime.fromisoformat(item["last_visit_at"]) == completed


async def test_patient_without_visits_has_null_last_visit(
    client: AsyncClient, db: AsyncSession
) -> None:
    await make_patient(db)
    (item,) = (await _list(client))["items"]
    assert item["last_visit_at"] is None


async def test_soft_deleted_patients_are_excluded(client: AsyncClient, db: AsyncSession) -> None:
    await make_patient(db, first_name="Kept")
    await _soft_delete(db, await make_patient(db, first_name="Gone"))

    body = await _list(client)

    assert [p["first_name"] for p in body["items"]] == ["Kept"]
    assert body["total"] == 1


class TestGetPatient:
    async def test_returns_detail(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(
            db,
            date_of_birth=date(1980, 1, 1),
            conditions=["hypertension", "Asthma"],
            allergies=["Penicillin"],
        )
        visit = NOW - timedelta(days=20)
        await make_appointment(db, patient, scheduled_at=visit)

        response = await client.get(f"/patients/{patient.id}")

        assert response.status_code == 200
        body = response.json()
        assert body["id"] == str(patient.id)
        assert body["mrn"] == patient.mrn
        assert body["age"] == date.today().year - 1980  # Jan 1 birthday: always passed
        assert datetime.fromisoformat(body["last_visit_at"]) == visit
        assert [c["label"] for c in body["conditions"]] == ["Asthma", "hypertension"]
        assert [a["label"] for a in body["allergies"]] == ["Penicillin"]
        assert "deleted_at" not in body
        assert "appointments" not in body

    async def test_unknown_id_is_404(self, client: AsyncClient) -> None:
        response = await client.get(f"/patients/{uuid.uuid4()}")
        assert response.status_code == 404
        assert response.json() == {"detail": "Patient not found"}

    async def test_soft_deleted_is_404(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)
        await _soft_delete(db, patient)

        response = await client.get(f"/patients/{patient.id}")

        assert response.status_code == 404

    async def test_malformed_id_is_422(self, client: AsyncClient) -> None:
        response = await client.get("/patients/not-a-uuid")
        assert response.status_code == 422
