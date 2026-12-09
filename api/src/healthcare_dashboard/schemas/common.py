from pydantic import BaseModel


class Page[T](BaseModel):
    """One page of a paginated, offset-based listing."""

    items: list[T]
    total: int  # rows matching the filters, across all pages
    page: int  # 1-based
    page_size: int
    total_pages: int  # 0 when nothing matches

    @classmethod
    def build(cls, items: list[T], *, total: int, page: int, page_size: int) -> "Page[T]":
        return cls(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=-(-total // page_size),  # ceiling division
        )


class ErrorResponse(BaseModel):
    detail: str
