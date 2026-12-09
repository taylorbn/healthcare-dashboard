"""Shared fixtures: a dedicated test database, a per-test transactional
session that is rolled back afterwards, and an HTTP client bound to it.

Requires the Compose Postgres to be running (`docker compose up -d`).
"""

import inspect
import os
from collections.abc import AsyncIterator, Iterator
from pathlib import Path

# Point the app at the test database *before* anything imports
# `healthcare_dashboard.core.config`: settings, the app's engine and
# Alembic's env.py all read DATABASE_URL once, at import time.
TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://healthcare:healthcare@localhost:5432/healthcare_dashboard_test",
)
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["AUTO_SEED"] = "false"

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import create_engine, make_url, text  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine  # noqa: E402
from sqlalchemy.pool import NullPool  # noqa: E402

from healthcare_dashboard.db.session import get_db  # noqa: E402
from healthcare_dashboard.main import app  # noqa: E402

API_DIR = Path(__file__).resolve().parent.parent


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    """Run every `async def` test under anyio's pytest plugin."""
    for item in items:
        if inspect.iscoroutinefunction(getattr(item, "function", None)):
            item.add_marker(pytest.mark.anyio)


@pytest.fixture(scope="session")
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture(scope="session", autouse=True)
def _test_database() -> Iterator[None]:
    """Recreate the test database and migrate it to head once per run.

    Recreating (rather than reusing) guarantees the schema matches the
    current migrations, and running Alembic (rather than `create_all`) means
    the migrations themselves are exercised by every test run.
    """
    url = make_url(TEST_DATABASE_URL)
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))
        conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()

    config = Config(str(API_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(API_DIR / "alembic"))
    command.upgrade(config, "head")
    yield


@pytest.fixture
async def db() -> AsyncIterator[AsyncSession]:
    """A session inside an outer transaction that is always rolled back.

    `join_transaction_mode="create_savepoint"` turns the code under test's
    own `commit()` calls into savepoint releases, so services behave as in
    production while every test still starts from an empty database.
    `NullPool` keeps connections from outliving the test's event loop.
    """
    engine = create_async_engine(TEST_DATABASE_URL, poolclass=NullPool)
    async with engine.connect() as conn:
        outer = await conn.begin()
        session = AsyncSession(
            bind=conn,
            join_transaction_mode="create_savepoint",
            autoflush=False,
            expire_on_commit=False,
        )
        try:
            yield session
        finally:
            await session.close()
            await outer.rollback()
    await engine.dispose()


@pytest.fixture
async def client(db: AsyncSession) -> AsyncIterator[AsyncClient]:
    """HTTP client against the app, sharing the test's session.

    `ASGITransport` does not run the lifespan, so nothing is seeded.
    """

    async def _override_get_db() -> AsyncIterator[AsyncSession]:
        yield db

    app.dependency_overrides[get_db] = _override_get_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c
    finally:
        app.dependency_overrides.clear()
