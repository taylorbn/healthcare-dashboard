from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from healthcare_dashboard.core.config import settings

# The same `postgresql+psycopg://` URL serves both this async engine and
# Alembic's sync one: psycopg 3 implements both modes.
engine = create_async_engine(settings.database_url, pool_pre_ping=True)

# `expire_on_commit=False`: in async, reading an expired attribute after
# commit would trigger implicit IO, which raises instead of loading.
SessionLocal = async_sessionmaker(engine, autoflush=False, expire_on_commit=False)


async def get_db() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session
