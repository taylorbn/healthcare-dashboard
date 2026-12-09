from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute
from sqlalchemy import select

from healthcare_dashboard.routes import appointments, dashboard, notes, patients
from healthcare_dashboard.core.config import settings
from healthcare_dashboard.core.errors import register_exception_handlers
from healthcare_dashboard.db.session import SessionLocal, engine
from healthcare_dashboard.models import Patient
from healthcare_dashboard.scripts.seed import seed_patients

API_VERSION = "0.1.0"


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    if settings.auto_seed:
        async with SessionLocal() as db:
            has_patients = (await db.scalar(select(Patient.id).limit(1))) is not None
            if not has_patients:
                # The seed is a sync batch script; `run_sync` hands it a sync
                # Session facade over this async session's connection.
                await db.run_sync(
                    lambda session: seed_patients(session, count=settings.seed_patient_count)
                )
    yield
    await engine.dispose()


def _operation_id(route: APIRoute) -> str:
    # Use the handler's name (`list_patients`) as the OpenAPI operationId
    # instead of FastAPI's path-mangled default, so generated clients read well.
    return route.name


app = FastAPI(
    title="Healthcare Dashboard API",
    version=API_VERSION,
    lifespan=lifespan,
    generate_unique_id_function=_operation_id,
)
register_exception_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(patients.router)
app.include_router(appointments.router)
app.include_router(notes.router)
app.include_router(dashboard.router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "healthcare-dashboard-api", "version": API_VERSION}
