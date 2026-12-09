"""POST, PUT and DELETE /patients.

Field-level validation rules are unit-tested in test_schemas.py; here we
only check that the HTTP layer applies them and persists the result.
"""

import re
import uuid
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models import Condition, Patient
from tests.factories import make_patient, valid_payload

pytestmark = pytest.mark.anyio


async def _create(client: AsyncClient, **overrides: Any) -> dict[str, Any]:
    response = await client.post("/patients", json=valid_payload(**overrides))
    assert response.status_code == 201, response.text
    return response.json()


async def _patient_count(db: AsyncSession) -> int:
    return await db.scalar(select(func.count(Patient.id))) or 0


def _labels(items: list[dict[str, Any]]) -> list[str]:
    return [item["label"] for item in items]


def _ids_by_label(items: list[dict[str, Any]]) -> dict[str, str]:
    return {item["label"]: item["id"] for item in items}


class TestCreate:
    async def test_creates_and_returns_patient(self, client: AsyncClient) -> None:
        response = await client.post("/patients", json=valid_payload())

        assert response.status_code == 201
        body = response.json()
        assert re.fullmatch(r"MRN\d+", body["mrn"])
        assert body["first_name"] == "Jane"
        assert _labels(body["conditions"]) == ["Hypertension"]
        assert body["last_visit_at"] is None

    async def test_location_header_points_at_the_new_patient(self, client: AsyncClient) -> None:
        response = await client.post("/patients", json=valid_payload())

        location = response.headers["location"]
        assert location == f"/patients/{response.json()['id']}"
        assert (await client.get(location)).json() == response.json()

    async def test_applies_normalization(self, client: AsyncClient) -> None:
        body = await _create(
            client, phone="919.555.0142", email="JDoe@Example.com", state="nc",
            conditions=["Asthma", "asthma"],
        )

        assert body["phone"] == "(919) 555-0142"
        assert body["email"] == "jdoe@example.com"
        assert body["state"] == "NC"
        assert _labels(body["conditions"]) == ["Asthma"]

    async def test_appears_in_list(self, client: AsyncClient) -> None:
        created = await _create(client)

        listing = (await client.get("/patients")).json()

        assert [p["id"] for p in listing["items"]] == [created["id"]]

    @pytest.mark.parametrize(
        ("overrides", "field"),
        [({"phone": "555"}, "phone"), ({"mrn": "MRN1"}, "mrn"), ({"first_name": ""}, "first_name")],
    )
    async def test_invalid_body_is_422_and_persists_nothing(
        self, client: AsyncClient, db: AsyncSession, overrides: dict[str, Any], field: str
    ) -> None:
        response = await client.post("/patients", json=valid_payload(**overrides))

        assert response.status_code == 422
        assert ["body", field] in [error["loc"] for error in response.json()["detail"]]
        assert await _patient_count(db) == 0


class TestUpdate:
    async def test_replaces_fields(self, client: AsyncClient) -> None:
        created = await _create(client)

        response = await client.put(
            f"/patients/{created['id']}",
            json=valid_payload(last_name="Smith", status="inactive", phone="9195550199"),
        )

        assert response.status_code == 200
        body = response.json()
        assert (body["last_name"], body["status"], body["phone"]) == (
            "Smith", "inactive", "(919) 555-0199",
        )
        assert body["mrn"] == created["mrn"]
        assert (await client.get(f"/patients/{created['id']}")).json() == body

    async def test_requires_the_full_body(self, client: AsyncClient) -> None:
        # PUT replaces; partial updates are not supported.
        created = await _create(client)

        response = await client.put(f"/patients/{created['id']}", json={"last_name": "Smith"})

        assert response.status_code == 422

    async def test_reconciles_list_entries_by_label(
        self, client: AsyncClient, db: AsyncSession
    ) -> None:
        created = await _create(client, conditions=["Asthma", "GERD", "Hypertension"])
        before = _ids_by_label(created["conditions"])

        body = (
            await client.put(
                f"/patients/{created['id']}",
                json=valid_payload(conditions=["asthma", "Hypertension", "Migraine"]),
            )
        ).json()
        after = _ids_by_label(body["conditions"])

        # Kept (including a respelling) -> same row; added -> new row.
        assert after["asthma"] == before["Asthma"]
        assert after["Hypertension"] == before["Hypertension"]
        assert after["Migraine"] not in before.values()
        # Removed -> row deleted, not just detached.
        remaining = await db.scalars(
            select(Condition.id).where(Condition.patient_id == uuid.UUID(created["id"]))
        )
        assert {str(i) for i in remaining} == set(after.values())

    async def test_empty_lists_clear_entries(self, client: AsyncClient) -> None:
        created = await _create(client)

        body = (
            await client.put(
                f"/patients/{created['id']}", json=valid_payload(conditions=[], allergies=[])
            )
        ).json()

        assert (body["conditions"], body["allergies"]) == ([], [])

    async def test_invalid_body_is_422(self, client: AsyncClient) -> None:
        created = await _create(client)

        response = await client.put(f"/patients/{created['id']}", json=valid_payload(zip_code="1"))

        assert response.status_code == 422

    async def test_unknown_patient_is_404(self, client: AsyncClient) -> None:
        response = await client.put(f"/patients/{uuid.uuid4()}", json=valid_payload())
        assert response.status_code == 404

    async def test_deleted_patient_is_404(self, client: AsyncClient) -> None:
        created = await _create(client)
        await client.delete(f"/patients/{created['id']}")

        response = await client.put(f"/patients/{created['id']}", json=valid_payload())

        assert response.status_code == 404


class TestDelete:
    async def test_soft_deletes(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db, conditions=["Asthma"])

        response = await client.delete(f"/patients/{patient.id}")

        assert response.status_code == 204
        assert response.content == b""
        # Gone from the API...
        assert (await client.get(f"/patients/{patient.id}")).status_code == 404
        assert (await client.get("/patients")).json()["total"] == 0
        # ...but the record and its children are retained.
        deleted_at = await db.scalar(select(Patient.deleted_at).where(Patient.id == patient.id))
        assert deleted_at is not None
        assert await db.scalar(
            select(func.count(Condition.id)).where(Condition.patient_id == patient.id)
        ) == 1

    async def test_deleting_twice_is_404(self, client: AsyncClient, db: AsyncSession) -> None:
        patient = await make_patient(db)
        await client.delete(f"/patients/{patient.id}")

        response = await client.delete(f"/patients/{patient.id}")

        assert response.status_code == 404

    async def test_unknown_patient_is_404(self, client: AsyncClient) -> None:
        response = await client.delete(f"/patients/{uuid.uuid4()}")
        assert response.status_code == 404

    async def test_leaves_other_patients_alone(self, client: AsyncClient, db: AsyncSession) -> None:
        kept = await make_patient(db)
        await client.delete(f"/patients/{(await make_patient(db)).id}")

        listing = (await client.get("/patients")).json()

        assert [p["id"] for p in listing["items"]] == [str(kept.id)]
