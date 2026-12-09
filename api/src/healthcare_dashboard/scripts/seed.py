import random
import re
from collections import Counter
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from faker import Faker
from sqlalchemy import delete, text
from sqlalchemy.orm import Session

from healthcare_dashboard.models import Allergy, Appointment, Condition, Note, Patient
from healthcare_dashboard.models.appointment import AppointmentStatus
from healthcare_dashboard.models.patient import BloodType, PatientStatus, patient_mrn_seq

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

_APPOINTMENT_REASONS = [
    "Annual physical",
    "Follow-up visit",
    "Lab review",
    "Medication check",
    "Acute illness",
    "Specialist referral",
    "Routine checkup",
]


# Appointments land on weekdays in 15-minute slots during clinic hours
# (08:00–16:45 local), so schedule views show a realistic spread of times.
_CLINIC_TZ = ZoneInfo("America/New_York")
_FIRST_SLOT = time(8, 0)
_SLOT_MINUTES = 15
_SLOTS_PER_DAY = 36

_HISTORY_DAYS = 5 * 365
_UPCOMING_DAYS = 60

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
    local = datetime.combine(day, _FIRST_SLOT, tzinfo=_CLINIC_TZ) + timedelta(
        minutes=random.randrange(_SLOTS_PER_DAY) * _SLOT_MINUTES
    )
    return local.astimezone(timezone.utc)


def _build_appointments(today: date) -> list[Appointment]:
    appointments = []

    # Past dates stop at yesterday so a "completed" visit is never later today.
    for _ in range(random.randint(2, 10)):
        day = today - timedelta(days=random.randint(1, _HISTORY_DAYS))
        appointments.append(
            Appointment(
                scheduled_at=_clinic_slot(day, roll_forward=False),
                status=_weighted_status(_PAST_STATUS_WEIGHTS),
                reason=random.choice(_APPOINTMENT_REASONS),
            )
        )

    if random.random() < 0.6:
        day = today + timedelta(days=random.randint(1, _UPCOMING_DAYS))
        appointments.append(
            Appointment(
                scheduled_at=_clinic_slot(day, roll_forward=True),
                status=_weighted_status(_UPCOMING_STATUS_WEIGHTS),
                reason=random.choice(_APPOINTMENT_REASONS),
            )
        )

    return appointments


def _phone() -> str:
    # 555-0100 through 555-0199 is the NANP range reserved for fictional use.
    return f"({random.randint(201, 989)}) 555-01{random.randint(0, 99):02d}"


def _email(first_name: str, last_name: str, taken: Counter[str]) -> str:
    """First initial + last name at example.com, e.g. `rbrown@example.com`;
    collisions get a numeric suffix (`rbrown2`)."""
    local = re.sub(r"[^a-z]", "", (first_name[0] + last_name).lower())
    taken[local] += 1
    suffix = "" if taken[local] == 1 else str(taken[local])
    return f"{local}{suffix}@example.com"


def seed_patients(db: Session, count: int = 50, seed: int = 42) -> None:
    """Truncate and re-seed `patients` (and related tables via cascade) with
    `count` reproducible synthetic patients. Safe to re-run."""
    fake = Faker()
    Faker.seed(seed)
    random.seed(seed)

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

    today = datetime.now(_CLINIC_TZ).date()
    taken_emails: Counter[str] = Counter()

    for i in range(count):
        first_name = fake.first_name()
        last_name = fake.last_name()
        state = fake.state_abbr(include_territories=False, include_freely_associated_states=False)
        patient = Patient(
            first_name=first_name,
            last_name=last_name,
            date_of_birth=fake.date_of_birth(minimum_age=18, maximum_age=90),
            phone=_phone(),
            email=_email(first_name, last_name, taken_emails),
            address=fake.street_address(),
            city=fake.city(),
            state=state,
            zip_code=fake.zipcode_in_state(state),
            blood_type=random.choice(list(BloodType)),
            status=PatientStatus.ACTIVE if random.random() < 0.9 else PatientStatus.INACTIVE,
        )

        for label in random.sample(_CONDITIONS, k=random.randint(0, 3)):
            patient.conditions.append(Condition(label=label))

        for label in random.sample(_ALLERGIES, k=random.randint(0, 2)):
            patient.allergies.append(Allergy(label=label))

        if i == 0:
            # Deterministic edge case: only a future scheduled appointment, no
            # completed visits yet, so "last visit" should resolve to none.
            patient.appointments.append(
                Appointment(
                    scheduled_at=_clinic_slot(today + timedelta(days=14), roll_forward=True),
                    status=AppointmentStatus.SCHEDULED,
                    reason="New patient intake",
                )
            )
        else:
            patient.appointments.extend(_build_appointments(today))

        db.add(patient)

    db.commit()
