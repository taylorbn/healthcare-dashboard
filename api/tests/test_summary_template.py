"""TemplateSummarizer and its helpers: pure functions, no database."""

import uuid
from dataclasses import replace
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest

from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.models.patient import BloodType, PatientStatus
from healthcare_dashboard.schemas.note import NoteAppointment, NoteRead
from healthcare_dashboard.services.summary.context import SummaryContext, Visit
from healthcare_dashboard.services.summary.template import (
    TemplateSummarizer,
    excerpt,
    format_date,
    join_list,
    with_article,
)

pytestmark = pytest.mark.anyio

NY = ZoneInfo("America/New_York")
NOW = datetime(2026, 12, 9, 15, 0, tzinfo=UTC)


def note(created_at: datetime, *, visit_at: datetime | None = None) -> NoteRead:
    appointment = (
        NoteAppointment(
            id=uuid.uuid4(),
            scheduled_at=visit_at,
            reason="Annual physical",
            status=AppointmentStatus.COMPLETED,
        )
        if visit_at
        else None
    )
    return NoteRead(
        id=uuid.uuid4(), content="Note.", created_at=created_at, appointment=appointment
    )


BASE = SummaryContext(
    first_name="Jane",
    last_name="Doe",
    age=54,
    blood_type=BloodType.O_POSITIVE,
    status=PatientStatus.ACTIVE,
    conditions=[],
    allergies=[],
    last_visit=None,
    next_visit=None,
    notes=[],
    now=NOW,
    tz=NY,
)


async def narrate(**changes: object) -> list[str]:
    return await TemplateSummarizer().narrate(replace(BASE, **changes))


class TestProfile:
    async def test_full_record(self) -> None:
        profile, *_ = await narrate(
            conditions=["Hypertension", "GERD"], allergies=["Penicillin", "Latex"]
        )

        assert profile == (
            "Jane Doe is a 54-year-old patient (blood type O+) with Hypertension and GERD. "
            "Recorded allergies: Penicillin and Latex."
        )

    async def test_empty_record_says_not_recorded(self) -> None:
        profile, *_ = await narrate(blood_type=BloodType.UNKNOWN)

        assert profile == (
            "Jane Doe is a 54-year-old patient (blood type not recorded) with no conditions "
            "recorded. No allergies recorded."
        )
        # "No known allergies" is a clinical assertion an empty list doesn't make.
        assert "known" not in profile.lower()

    async def test_inactive_patient(self) -> None:
        profile, *_ = await narrate(status=PatientStatus.INACTIVE)

        assert profile.startswith("Jane Doe is an inactive 54-year-old patient")


class TestVisits:
    async def test_last_and_next(self) -> None:
        _, visits, _ = await narrate(
            last_visit=Visit(datetime(2026, 11, 2, 15, tzinfo=UTC), "Annual physical"),
            next_visit=Visit(datetime(2027, 1, 5, 15, tzinfo=UTC), None),
        )

        assert visits == (
            "Last seen Nov 2, 2026 (Annual physical). Next visit scheduled for Jan 5, 2027."
        )

    async def test_none(self) -> None:
        _, visits, _ = await narrate()

        assert visits == "No completed visits on record. No upcoming visits scheduled."


class TestNotes:
    async def test_none(self) -> None:
        *_, notes = await narrate()

        assert notes == "No clinical notes on file."

    async def test_single_general_note(self) -> None:
        *_, notes = await narrate(notes=[note(datetime(2026, 12, 1, 15, tzinfo=UTC))])

        assert notes == "One clinical note on file, from Dec 1, 2026: a general note."

    async def test_counts_linked_notes_and_describes_latest(self) -> None:
        visit_at = datetime(2026, 11, 2, 15, tzinfo=UTC)
        newest_first = [
            note(datetime(2026, 11, 2, 18, tzinfo=UTC), visit_at=visit_at),
            note(datetime(2025, 6, 1, 15, tzinfo=UTC)),
            note(datetime(2024, 3, 4, 15, tzinfo=UTC), visit_at=visit_at),
        ]

        *_, notes = await narrate(notes=newest_first)

        assert notes == (
            "3 clinical notes since Mar 2024, 2 of them tied to visits. The most recent, "
            "from Nov 2, 2026, is a note on the visit of Nov 2, 2026 (Annual physical)."
        )

    @pytest.mark.parametrize(("linked", "phrase"), [(0, "none"), (2, "all")])
    async def test_none_or_all_linked(self, linked: int, phrase: str) -> None:
        visit_at = datetime(2026, 1, 5, 15, tzinfo=UTC)
        notes_ = [
            note(datetime(2026, 1, 5, 18, tzinfo=UTC), visit_at=visit_at if i < linked else None)
            for i in range(2)
        ]

        *_, text = await narrate(notes=notes_)

        assert f"{phrase} tied to visits" in text


@pytest.mark.parametrize(
    ("age", "expected"),
    [(8, "an"), (11, "an"), (18, "an"), (54, "a"), (80, "an"), (89, "an"), (90, "a")],
)
def test_article_follows_spoken_number(age: int, expected: str) -> None:
    assert with_article(f"{age}-year-old") == f"{expected} {age}-year-old"


@pytest.mark.parametrize(
    ("items", "expected"),
    [
        (["A"], "A"),
        (["A", "B"], "A and B"),
        (["A", "B", "C"], "A, B, and C"),
    ],
)
def test_join_list(items: list[str], expected: str) -> None:
    assert join_list(items) == expected


def test_dates_use_the_clinic_timezone() -> None:
    # 03:00 UTC on Nov 3 is still Nov 2 in New York.
    assert format_date(datetime(2026, 11, 3, 3, 0, tzinfo=UTC), NY) == "Nov 2, 2026"


class TestExcerpt:
    def test_short_note_unchanged(self) -> None:
        assert excerpt("BP 128/82.") == "BP 128/82."

    def test_first_sentence(self) -> None:
        assert excerpt("BP 128/82 today. Continue lisinopril.") == "BP 128/82 today."

    def test_collapses_line_breaks(self) -> None:
        assert excerpt("Plan:\n  - recheck BP") == "Plan: - recheck BP"

    def test_long_sentence_cut_on_word_boundary(self) -> None:
        text = "word " * 50

        result = excerpt(text, max_chars=22)

        assert result == "word word word word…"
