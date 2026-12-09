"""linkable_cutoff: the end of the clinic's local day, as UTC."""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest

from healthcare_dashboard.services.appointments import linkable_cutoff

NY = ZoneInfo("America/New_York")


def ny(*args: int) -> datetime:
    return datetime(*args, tzinfo=NY)


def is_linkable(appointment: datetime, now: datetime) -> bool:
    return appointment < linkable_cutoff(now, NY)


def test_is_next_local_midnight_in_utc() -> None:
    cutoff = linkable_cutoff(ny(2026, 6, 10, 10, 0), NY)

    assert cutoff.tzinfo == UTC
    assert cutoff == ny(2026, 6, 11, 0, 0)


def test_later_today_is_linkable_tomorrow_is_not() -> None:
    now = ny(2026, 6, 10, 10, 0)

    assert is_linkable(ny(2026, 6, 10, 14, 0), now)
    assert not is_linkable(ny(2026, 6, 11, 9, 0), now)


def test_uses_the_clinic_day_not_the_utc_day() -> None:
    # 10 PM in New York is already the next day in UTC; tomorrow morning's
    # appointment must still be out of reach.
    now = ny(2026, 6, 10, 22, 0)
    assert now.astimezone(UTC).date() == ny(2026, 6, 11, 0, 0).date()

    assert not is_linkable(ny(2026, 6, 11, 9, 0), now)


def test_last_minute_of_the_day_is_linkable() -> None:
    assert is_linkable(ny(2026, 6, 10, 23, 58), ny(2026, 6, 10, 23, 59))


@pytest.mark.parametrize(
    ("day", "hours_in_day"),
    [
        (ny(2026, 3, 8, 0, 30), 23),  # spring forward
        (ny(2026, 11, 1, 0, 30), 25),  # fall back
    ],
)
def test_dst_days_still_end_at_local_midnight(day: datetime, hours_in_day: int) -> None:
    cutoff = linkable_cutoff(day, NY)
    start_of_day = datetime.combine(day.date(), time.min, tzinfo=NY)

    assert cutoff.astimezone(NY).time() == time.min
    assert cutoff.astimezone(NY).date() == day.date() + timedelta(days=1)
    assert cutoff - start_of_day == timedelta(hours=hours_in_day)
