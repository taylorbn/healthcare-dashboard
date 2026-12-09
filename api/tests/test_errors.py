"""Exception handlers, exercised on a throwaway app so the real one stays
free of test-only routes."""

import uuid

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.exc import IntegrityError

from healthcare_dashboard.core.errors import (
    InvalidReferenceError,
    NotFoundError,
    register_exception_handlers,
)

pytestmark = pytest.mark.anyio

app = FastAPI()
register_exception_handlers(app)


@app.get("/not-found")
async def _raise_not_found() -> None:
    raise NotFoundError("patient", uuid.uuid4())


@app.get("/invalid-reference")
async def _raise_invalid_reference() -> None:
    raise InvalidReferenceError("Appointment can't be linked to this note")


@app.get("/conflict")
async def _raise_integrity_error() -> None:
    raise IntegrityError("INSERT ...", {}, Exception("duplicate key"))


@app.get("/boom")
async def _raise_unexpected() -> None:
    raise RuntimeError("secret internal detail")


def _client() -> AsyncClient:
    # The 500 handler responds, then Starlette re-raises for server logging;
    # `raise_app_exceptions=False` lets the test see the response instead.
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    return AsyncClient(transport=transport, base_url="http://test")


async def test_not_found_maps_to_404() -> None:
    async with _client() as client:
        response = await client.get("/not-found")
    assert response.status_code == 404
    assert response.json() == {"detail": "Patient not found"}


async def test_invalid_reference_maps_to_422_with_message() -> None:
    async with _client() as client:
        response = await client.get("/invalid-reference")
    assert response.status_code == 422
    assert response.json() == {"detail": "Appointment can't be linked to this note"}


async def test_integrity_error_maps_to_409() -> None:
    async with _client() as client:
        response = await client.get("/conflict")
    assert response.status_code == 409
    assert response.json() == {"detail": "Request conflicts with existing data"}


async def test_unexpected_error_maps_to_generic_500() -> None:
    async with _client() as client:
        response = await client.get("/boom")
    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    assert "secret" not in response.text
