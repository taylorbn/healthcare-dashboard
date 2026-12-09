import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from healthcare_dashboard.models import Patient
from tests.factories import make_patient

pytestmark = pytest.mark.anyio


async def test_health(client: AsyncClient) -> None:
    response = await client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


async def test_factory_patient_gets_server_generated_mrn(db: AsyncSession) -> None:
    patient = await make_patient(db, conditions=["Asthma"])

    assert patient.mrn.startswith("MRN")
    assert await db.scalar(select(func.count(Patient.id))) == 1


async def test_commit_inside_a_test_is_still_rolled_back(db: AsyncSession) -> None:
    # Services commit for real; the savepoint fixture must still isolate them.
    await make_patient(db)
    await db.commit()


async def test_test_database_starts_empty(db: AsyncSession) -> None:
    # Runs after the committing test above: no seed data, nothing leaked.
    assert await db.scalar(select(func.count(Patient.id))) == 0
