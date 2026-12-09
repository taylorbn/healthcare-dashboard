import random
import re
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone

from faker import Faker
from sqlalchemy import delete, text
from sqlalchemy.orm import Session

from healthcare_dashboard.core.config import settings
from healthcare_dashboard.models import Allergy, Appointment, Condition, Note, Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.models.patient import BloodType, PatientStatus, patient_mrn_seq
from healthcare_dashboard.scripts.seed_notes import build_notes

_CONDITIONS = [
    "Hypertension",
    "Type 2 Diabetes",
    "Asthma",
    "Hyperlipidemia",
    "Osteoarthritis",
    "Hypothyroidism",
    "GERD",
    "Chronic Migraine",
    "Atrial Fibrillation",
    "Major Depressive Disorder",
    "Anxiety Disorder",
    "Seasonal Allergic Rhinitis",
]

_ALLERGIES = [
    "Penicillin",
    "Peanuts",
    "Shellfish",
    "Latex",
    "Sulfa Drugs",
    "Aspirin",
    "Ibuprofen",
    "Bee Stings",
    "Pollen",
    "Pet Dander",
]

# Visits that recur on the patient's rhythm, versus occasional unscheduled ones.
_ROUTINE_REASONS = [
    "Annual physical",
    "Follow-up visit",
    "Lab review",
    "Medication check",
    "Routine checkup",
]
_EXTRA_REASONS = ["Acute illness", "Specialist referral"]
_INTAKE_REASON = "New patient intake"


@dataclass(frozen=True)
class _Town:
    name: str
    zips: tuple[str, ...]
    weight: int  # rough population share, so larger cities dominate


# One practice's catchment: the NY Capital Region. Real towns and residential
# ZIPs; street names stay fake.
_TOWNS = (
    _Town(
        "Albany",
        ("12202", "12203", "12204", "12205", "12206", "12207", "12208", "12209", "12210", "12211"),
        5,
    ),
    _Town("Schenectady", ("12303", "12304", "12305", "12306", "12307", "12308", "12309"), 4),
    _Town("Troy", ("12180", "12182"), 3),
    _Town("Saratoga Springs", ("12866",), 2),
    _Town("Clifton Park", ("12065",), 2),
    _Town("Latham", ("12110",), 2),
    _Town("Delmar", ("12054",), 1),
    _Town("Cohoes", ("12047",), 1),
    _Town("Ballston Spa", ("12020",), 1),
    _Town("Rensselaer", ("12144",), 1),
    _Town("Watervliet", ("12189",), 1),
    _Town("Guilderland", ("12084",), 1),
    _Town("East Greenbush", ("12061",), 1),
    _Town("Glenmont", ("12077",), 1),
    _Town("Amsterdam", ("12010",), 1),
)
_STATE = "NY"
_AREA_CODE = 518


# Appointments land on weekdays in 15-minute slots during clinic hours
# (08:00–16:45 local), so schedule views show a realistic spread of times.
_FIRST_SLOT = time(8, 0)
_SLOT_MINUTES = 15
_SLOTS_PER_DAY = 36

_MIN_TENURE_DAYS = 30
_MAX_TENURE_DAYS = 5 * 365
_MAX_RHYTHM_VISITS = 20
_UPCOMING_DAYS = 60

# Most active patients keep up with their visit rhythm; the rest have lapsed
# (last seen 13-36 months ago), which keeps "overdue" meaningful.
_ENGAGED_SHARE = 0.8
_LAPSED_DAYS = (395, 1095)
_INTERVAL_JITTER = (0.8, 1.25)

_PAST_STATUS_WEIGHTS = {
    AppointmentStatus.COMPLETED: 80,
    AppointmentStatus.CANCELLED: 12,
    AppointmentStatus.NO_SHOW: 8,
}
_UPCOMING_STATUS_WEIGHTS = {
    AppointmentStatus.SCHEDULED: 90,
    AppointmentStatus.CANCELLED: 10,
}


def _weighted_status(weights: dict[AppointmentStatus, int]) -> AppointmentStatus:
    return random.choices(list(weights), weights=list(weights.values()))[0]


def _clinic_slot(day: date, *, roll_forward: bool) -> datetime:
    """A random clinic-hours slot on `day`, as tz-aware UTC. Weekend days move to
    the nearest weekday in the given direction, so past dates never roll into
    the future (and vice versa)."""
    weekday = day.weekday()
    if weekday >= 5:
        day += timedelta(days=7 - weekday) if roll_forward else -timedelta(days=weekday - 4)
    local = datetime.combine(day, _FIRST_SLOT, tzinfo=settings.clinic_timezone) + timedelta(
        minutes=random.randrange(_SLOTS_PER_DAY) * _SLOT_MINUTES
    )
    return local.astimezone(timezone.utc)


def _visit_interval_days(condition_count: int) -> int:
    """How often a patient is seen: annually when healthy, more often with
    chronic conditions to manage."""
    if condition_count == 0:
        return 365
    if condition_count == 1:
        return 180
    return 105


def _upcoming_chance(*, active: bool, engaged: bool, has_conditions: bool) -> float:
    if not active:
        return 0.0
    if not engaged:
        return 0.1
    return 0.75 if has_conditions else 0.4


def _past_visit(today: date, days_ago: int, reason: str) -> Appointment:
    return Appointment(
        scheduled_at=_clinic_slot(today - timedelta(days=days_ago), roll_forward=False),
        status=_weighted_status(_PAST_STATUS_WEIGHTS),
        reason=reason,
    )


def _build_appointments(
    today: date, *, condition_count: int, active: bool
) -> list[Appointment]:
    """A visit history that follows the patient's rhythm.

    The patient joined the practice `tenure` days ago and is seen roughly
    every `interval` days. Engaged patients were seen within the last
    interval; lapsed ones (and every inactive patient) 13-36 months ago. The
    history steps back from that last visit to the intake visit, plus a few
    unscheduled visits. Past dates stop at yesterday, so a "completed" visit
    is never later today.
    """
    tenure = random.randint(_MIN_TENURE_DAYS, _MAX_TENURE_DAYS)
    interval = _visit_interval_days(condition_count)

    engaged = active and random.random() < _ENGAGED_SHARE
    last_seen = random.randint(*_LAPSED_DAYS)
    if not engaged and last_seen > tenure:
        if active:
            # Too new to the practice to have lapsed.
            engaged = True
        else:
            last_seen = tenure
    if engaged:
        last_seen = random.randint(1, min(interval, tenure))

    rhythm = [last_seen]
    while len(rhythm) < _MAX_RHYTHM_VISITS:
        gap = round(interval * random.uniform(*_INTERVAL_JITTER))
        if rhythm[-1] + gap > tenure:
            break
        rhythm.append(rhythm[-1] + gap)

    appointments = [
        _past_visit(today, days_ago, random.choice(_ROUTINE_REASONS)) for days_ago in rhythm[:-1]
    ]
    appointments.append(_past_visit(today, rhythm[-1], _INTAKE_REASON))
    appointments.extend(
        _past_visit(today, random.randint(1, tenure), random.choice(_EXTRA_REASONS))
        for _ in range(random.randint(0, 2))
    )

    if random.random() < _upcoming_chance(
        active=active, engaged=engaged, has_conditions=condition_count > 0
    ):
        day = today + timedelta(days=random.randint(1, _UPCOMING_DAYS))
        appointments.append(
            Appointment(
                scheduled_at=_clinic_slot(day, roll_forward=True),
                status=_weighted_status(_UPCOMING_STATUS_WEIGHTS),
                reason=random.choice(_ROUTINE_REASONS),
            )
        )

    return appointments


def _phone() -> str:
    # 555-0100 through 555-0199 is the NANP range reserved for fictional use.
    return f"({_AREA_CODE}) 555-01{random.randint(0, 99):02d}"


def _email(first_name: str, last_name: str, taken: Counter[str]) -> str:
    """First initial + last name at example.com, e.g. `rbrown@example.com`;
    collisions get a numeric suffix (`rbrown2`)."""
    local = re.sub(r"[^a-z]", "", (first_name[0] + last_name).lower())
    taken[local] += 1
    suffix = "" if taken[local] == 1 else str(taken[local])
    return f"{local}{suffix}@example.com"


def seed_patients(db: Session, count: int = 200, seed: int = 42) -> None:
    """Truncate and re-seed `patients` (and related tables via cascade) with
    `count` reproducible synthetic patients. Safe to re-run."""
    fake = Faker()
    Faker.seed(seed)
    random.seed(seed)
    # Notes draw from their own generator so they never shift the patient and
    # appointment data generated from the global one.
    note_rng = random.Random(seed)

    # Bulk `delete()` bypasses ORM cascade, so clear children before parents.
    # Notes reference appointments, so they go first.
    db.execute(delete(Note))
    db.execute(delete(Appointment))
    db.execute(delete(Condition))
    db.execute(delete(Allergy))
    db.execute(delete(Patient))
    # MRNs come from a sequence; restart it so seeded MRNs are reproducible
    # (MRN100000...). Only safe because every patient was just removed.
    db.execute(text(f"ALTER SEQUENCE {patient_mrn_seq.name} RESTART WITH {patient_mrn_seq.start}"))
    db.commit()

    now = datetime.now(timezone.utc)
    today = now.astimezone(settings.clinic_timezone).date()
    taken_emails: Counter[str] = Counter()

    for i in range(count):
        first_name = fake.first_name()
        last_name = fake.last_name()
        town = random.choices(_TOWNS, weights=[t.weight for t in _TOWNS])[0]
        status = PatientStatus.ACTIVE if random.random() < 0.9 else PatientStatus.INACTIVE
        patient = Patient(
            first_name=first_name,
            last_name=last_name,
            date_of_birth=fake.date_of_birth(minimum_age=18, maximum_age=90),
            phone=_phone(),
            email=_email(first_name, last_name, taken_emails),
            address=fake.street_address(),
            city=town.name,
            state=_STATE,
            zip_code=random.choice(town.zips),
            blood_type=random.choice(list(BloodType)),
            status=status,
        )

        conditions = random.sample(_CONDITIONS, k=random.randint(0, 3))
        allergies = random.sample(_ALLERGIES, k=random.randint(0, 2))
        patient.conditions = [Condition(label=label) for label in conditions]
        patient.allergies = [Allergy(label=label) for label in allergies]

        if i == 0:
            # Deterministic edge case: only a future scheduled appointment, no
            # completed visits yet, so "last visit" should resolve to none.
            patient.appointments.append(
                Appointment(
                    scheduled_at=_clinic_slot(today + timedelta(days=14), roll_forward=True),
                    status=AppointmentStatus.SCHEDULED,
                    reason=_INTAKE_REASON,
                )
            )
        else:
            patient.appointments.extend(
                _build_appointments(
                    today,
                    condition_count=len(conditions),
                    active=status is PatientStatus.ACTIVE,
                )
            )

        patient.notes = build_notes(
            note_rng,
            conditions=conditions,
            allergies=allergies,
            appointments=patient.appointments,
            now=now,
        )

        db.add(patient)

    db.commit()
