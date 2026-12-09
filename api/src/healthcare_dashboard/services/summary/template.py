"""A deterministic, template-based summarizer.

Every sentence is built from recorded facts, so the output is auditable and
never states anything the record doesn't. It does not interpret free-text
notes; it reports their count and context, and the summary shows excerpts of
the most recent ones alongside.
"""

import re
from datetime import datetime
from zoneinfo import ZoneInfo

from healthcare_dashboard.models.patient import BloodType, PatientStatus
from healthcare_dashboard.schemas.note import NoteAppointment, NoteRead
from healthcare_dashboard.services.summary.context import SummaryContext, Visit

EXCERPT_MAX_CHARS = 160

_SENTENCE_END = re.compile(r"(?<=[.!?])\s")


class TemplateSummarizer:
    name = "template"

    async def narrate(self, ctx: SummaryContext) -> list[str]:
        return [_profile(ctx), _visits(ctx), _notes(ctx)]


# --- Paragraphs ------------------------------------------------------------


def _profile(ctx: SummaryContext) -> str:
    descriptor = f"{ctx.age}-year-old"
    if ctx.status is PatientStatus.INACTIVE:
        descriptor = f"inactive {descriptor}"
    blood = (
        "blood type not recorded"
        if ctx.blood_type is BloodType.UNKNOWN
        else f"blood type {ctx.blood_type.value}"
    )
    conditions = (
        f"with {join_list(ctx.conditions)}" if ctx.conditions else "with no conditions recorded"
    )
    # An empty list means nothing was recorded, which is not the clinical
    # assertion "no known allergies".
    allergies = (
        f"Recorded allergies: {join_list(ctx.allergies)}."
        if ctx.allergies
        else "No allergies recorded."
    )
    name = f"{ctx.first_name} {ctx.last_name}"
    return f"{name} is {with_article(descriptor)} patient ({blood}) {conditions}. {allergies}"


def _visits(ctx: SummaryContext) -> str:
    last = (
        f"Last seen {_visit_phrase(ctx.last_visit, ctx.tz)}."
        if ctx.last_visit
        else "No completed visits on record."
    )
    upcoming = (
        f"Next visit scheduled for {_visit_phrase(ctx.next_visit, ctx.tz)}."
        if ctx.next_visit
        else "No upcoming visits scheduled."
    )
    return f"{last} {upcoming}"


def _notes(ctx: SummaryContext) -> str:
    notes = ctx.notes
    if not notes:
        return "No clinical notes on file."

    latest = notes[0]
    if len(notes) == 1:
        date = format_date(latest.created_at, ctx.tz)
        return f"One clinical note on file, from {date}: {_kind(latest, ctx.tz)}."

    linked = sum(1 for note in notes if note.appointment is not None)
    if linked == 0:
        tied = "none tied to visits"
    elif linked == len(notes):
        tied = "all tied to visits"
    else:
        tied = f"{linked} of them tied to visits"
    since = format_month(notes[-1].created_at, ctx.tz)
    return (
        f"{len(notes)} clinical notes since {since}, {tied}. "
        f"The most recent, from {format_date(latest.created_at, ctx.tz)}, "
        f"is {_kind(latest, ctx.tz)}."
    )


def _kind(note: NoteRead, tz: ZoneInfo) -> str:
    if note.appointment is None:
        return "a general note"
    visit = Visit(note.appointment.scheduled_at, note.appointment.reason)
    return f"a note on the visit of {_visit_phrase(visit, tz)}"


def _visit_phrase(visit: Visit, tz: ZoneInfo) -> str:
    date = format_date(visit.at, tz)
    return f"{date} ({visit.reason})" if visit.reason else date


# --- Helpers (shared with the summary builder) ------------------------------


def format_date(value: datetime, tz: ZoneInfo) -> str:
    """Date as it falls in the clinic's timezone, e.g. `Nov 2, 2026`."""
    local = value.astimezone(tz)
    return f"{local:%b} {local.day}, {local.year}"


def format_month(value: datetime, tz: ZoneInfo) -> str:
    """Month and year in the clinic's timezone, e.g. `Mar 2024`."""
    return f"{value.astimezone(tz):%b %Y}"


def appointment_label(appointment: NoteAppointment, tz: ZoneInfo) -> str:
    """E.g. `Annual physical, Nov 2, 2026`, or just the date with no reason."""
    date = format_date(appointment.scheduled_at, tz)
    return f"{appointment.reason}, {date}" if appointment.reason else date


def join_list(items: list[str]) -> str:
    """`A`, `A and B`, `A, B, and C`. Labels keep their recorded casing."""
    if len(items) <= 2:
        return " and ".join(items)
    return f"{', '.join(items[:-1])}, and {items[-1]}"


def with_article(phrase: str) -> str:
    """Prefix "a" or "an" by how the phrase is spoken: an 18-year-old, an
    80-year-old, an inactive ..., but a 54-year-old."""
    first = phrase.split("-", 1)[0].split(" ", 1)[0]
    if first.isdigit():
        n = int(first)
        vowel_sound = n in (8, 11, 18) or 80 <= n <= 89
    else:
        vowel_sound = first[:1].lower() in "aeiou"
    return f"{'an' if vowel_sound else 'a'} {phrase}"


def excerpt(content: str, max_chars: int = EXCERPT_MAX_CHARS) -> str:
    """The note's first sentence, or a word-boundary cut with an ellipsis.

    Whitespace (including line breaks) is collapsed first, so multi-line
    notes read as one line.
    """
    text = " ".join(content.split())
    first_sentence = _SENTENCE_END.split(text, maxsplit=1)[0]
    if len(first_sentence) <= max_chars:
        return first_sentence
    cut = text[:max_chars].rsplit(" ", 1)[0].rstrip(",;:")
    return f"{cut}…"
