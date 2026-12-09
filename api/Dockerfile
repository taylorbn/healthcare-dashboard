FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /usr/local/bin/uv

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH"

# Dependencies first, so source changes don't invalidate this layer.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY src/ src/
COPY alembic/ alembic/
COPY alembic.ini ./
RUN uv sync --frozen --no-dev

RUN useradd --system --no-create-home app && chown -R app:app /app
USER app

EXPOSE 8000

# Migrate, then hand PID 1 to the server so `docker stop` shuts it down cleanly.
CMD ["sh", "-c", "alembic upgrade head && exec fastapi run src/healthcare_dashboard/main.py --host 0.0.0.0 --port 8000"]
