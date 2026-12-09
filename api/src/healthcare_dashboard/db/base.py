import enum

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


def enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    """`values_callable` for SQLAlchemy `Enum` columns: persist member values
    (`"A+"`) rather than names (`"A_POSITIVE"`), so the database and API share
    one vocabulary."""
    return [member.value for member in enum_cls]
