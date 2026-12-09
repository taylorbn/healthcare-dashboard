"""Domain exceptions and their mapping to HTTP responses.

Services raise domain exceptions (never `HTTPException`) so they stay usable
outside a request; the handlers below translate them at the edge. Error
bodies share FastAPI's `{"detail": ...}` shape, including its native 422
validation errors, which are left untouched.
"""

import logging

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

logger = logging.getLogger(__name__)


class NotFoundError(Exception):
    """A requested resource does not exist (or is soft-deleted)."""

    def __init__(self, resource: str, resource_id: object) -> None:
        self.resource = resource
        self.resource_id = resource_id
        super().__init__(f"{resource} {resource_id} not found")


class InvalidReferenceError(Exception):
    """A request refers to a related resource it may not use (for example, a
    note linked to another patient's appointment). The message is safe to
    return to the client."""

    def __init__(self, message: str) -> None:
        self.message = message
        super().__init__(message)


async def _not_found(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, NotFoundError)
    return JSONResponse(
        status_code=status.HTTP_404_NOT_FOUND,
        content={"detail": f"{exc.resource.capitalize()} not found"},
    )


async def _invalid_reference(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, InvalidReferenceError)
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": exc.message},
    )


async def _integrity_error(_: Request, exc: Exception) -> JSONResponse:
    # Safety net: no current write path has user-supplied unique fields.
    logger.warning("Integrity error: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={"detail": "Request conflicts with existing data"},
    )


async def _unhandled(_: Request, exc: Exception) -> JSONResponse:
    # Starlette routes the catch-all handler through ServerErrorMiddleware,
    # which sits outside CORSMiddleware: cross-origin browsers see a CORS
    # failure rather than this body. Acceptable locally; a same-origin proxy
    # in front of the API removes it.
    logger.exception("Unhandled error", exc_info=exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"},
    )


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(NotFoundError, _not_found)
    app.add_exception_handler(InvalidReferenceError, _invalid_reference)
    app.add_exception_handler(IntegrityError, _integrity_error)
    app.add_exception_handler(Exception, _unhandled)
