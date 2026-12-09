from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from healthcare_dashboard.core.config import settings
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


app = FastAPI(title="Healthcare Dashboard API", version=API_VERSION, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "healthcare-dashboard-api", "version": API_VERSION}
