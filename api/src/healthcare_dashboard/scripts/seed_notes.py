"""Synthetic clinical notes for seeded patients.

Notes are drawn from hand-written templates keyed to the patient's own
conditions, allergies and visits, so a patient with hypothyroidism gets TSH
results and a no-show gets a "left voicemail" note. Templates that would
suggest a drug the patient is allergic to are never used (no ibuprofen for an
NSAID-allergic patient, no amoxicillin for a penicillin allergy).

Generation uses its own `random.Random`, never the global `random` the rest
of the seed draws from, so adding or changing notes leaves the seeded
patients and appointments untouched.
"""

import random
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from typing import Any

from healthcare_dashboard.core.config import settings
from healthcare_dashboard.models import Appointment, Note
from healthcare_dashboard.models.appointment import AppointmentStatus

_MAX_NOTES = 6
_LINKED_SHARE = 0.6
# Notes tend to document recent care, so links come from the latest visits.
_LINKABLE_RECENT_VISITS = 8

_NSAIDS = frozenset({"Ibuprofen", "Aspirin"})


@dataclass(frozen=True)
class _Template:
    text: str
    # Allergies that rule this template out (it names a drug in that class).
    avoid: frozenset[str] = frozenset()


def _t(text: str, avoid: frozenset[str] = frozenset()) -> _Template:
    return _Template(text, avoid)


# Follow-up notes per condition; also used for medication checks.
_CONDITION_FOLLOW_UP: dict[str, list[_Template]] = {
    "Hypertension": [
        _t("BP {sys}/{dia} today. Continue lisinopril 10 mg daily; recheck in 4 weeks with "
           "home BP log."),
        _t("Home BP readings averaging {sys}/{dia}. Increased amlodipine to 10 mg daily; "
           "reviewed low-sodium diet."),
    ],
    "Type 2 Diabetes": [
        _t("Diabetes follow-up. A1c {a1c}%. Continue metformin 1000 mg twice daily; "
           "reinforced diet and activity goals."),
        _t("Reviewed glucose log, fasting readings 110s-140s. Foot exam normal. Referred for "
           "annual retinal exam."),
    ],
    "Asthma": [
        _t("Asthma well controlled; using albuterol about once a week. Continue fluticasone "
           "inhaler daily."),
        _t("Reports increased wheezing with cold weather. Reviewed inhaler technique; "
           "asthma action plan updated."),
    ],
    "Hyperlipidemia": [
        _t("Lipids reviewed: LDL {ldl} mg/dL. Continue atorvastatin 20 mg; recheck panel "
           "in 6 months."),
        _t("Tolerating atorvastatin without muscle aches. Discussed diet and exercise for "
           "LDL goal."),
    ],
    "Osteoarthritis": [
        _t("Bilateral knee pain, worse with stairs. Ibuprofen 400 mg as needed with food; "
           "referred to physical therapy.", avoid=_NSAIDS),
        _t("Knee pain stable. Continue acetaminophen 650 mg as needed and home exercise "
           "program."),
    ],
    "Hypothyroidism": [
        _t("TSH {tsh} mIU/L on levothyroxine {dose} mcg. Within range; continue current dose."),
        _t("Reports fatigue. TSH ordered; continue levothyroxine {dose} mcg pending results."),
    ],
    "GERD": [
        _t("Heartburn controlled on omeprazole 20 mg daily. Discussed trial of step-down "
           "to as-needed use."),
        _t("Breakthrough reflux at night. Advised elevating head of bed and avoiding late "
           "meals; continue omeprazole."),
    ],
    "Chronic Migraine": [
        _t("Migraines {headaches} days per month. Sumatriptan effective for acute attacks; "
           "continue topiramate for prevention."),
        _t("Headache diary reviewed; fewer migraines since starting topiramate. Ibuprofen "
           "at onset as a first-line option.", avoid=_NSAIDS),
    ],
    "Atrial Fibrillation": [
        _t("Rate controlled on metoprolol, HR {hr} today. Continue apixaban 5 mg twice "
           "daily; no bleeding reported."),
        _t("Occasional palpitations, no syncope. ECG shows rate-controlled atrial "
           "fibrillation. Continue current regimen."),
    ],
    "Major Depressive Disorder": [
        _t("PHQ-9 score {phq}. Mood improving on sertraline 50 mg; continue and follow up "
           "in 6 weeks."),
        _t("Reports low energy and poor sleep. Increased sertraline to 100 mg; safety "
           "screen negative."),
    ],
    "Anxiety Disorder": [
        _t("GAD-7 score {gad}. Anxiety improved on escitalopram 10 mg; continue therapy "
           "sessions."),
        _t("Increased work stress. Reviewed coping strategies; continue escitalopram."),
    ],
    "Seasonal Allergic Rhinitis": [
        _t("Seasonal congestion and sneezing. Continue cetirizine 10 mg daily and "
           "fluticasone nasal spray in season."),
    ],
}

# Lab results tied to a condition; patients without one get a general panel.
_CONDITION_LABS: dict[str, _Template] = {
    "Type 2 Diabetes": _t("Lab review: A1c {a1c}%, kidney function normal. Continue "
                          "metformin; repeat A1c in 3 months."),
    "Hyperlipidemia": _t("Lab review: LDL {ldl} mg/dL, HDL {hdl} mg/dL. Continue "
                         "atorvastatin."),
    "Hypothyroidism": _t("Lab review: TSH {tsh} mIU/L, within range on levothyroxine "
                         "{dose} mcg."),
}
_GENERAL_LABS = [
    _t("Lab review: CBC and CMP unremarkable. Results discussed with patient."),
    _t("Lab review: vitamin D {vitd} ng/mL, mildly low. Started vitamin D3 2000 IU daily."),
]

_REFERRALS: dict[str, str] = {
    "Atrial Fibrillation": "cardiology for rhythm management",
    "Chronic Migraine": "neurology for refractory migraines",
    "Osteoarthritis": "orthopedics for knee evaluation",
    "Major Depressive Disorder": "behavioral health for therapy",
    "Anxiety Disorder": "behavioral health for therapy",
    "Asthma": "pulmonology for spirometry",
    "Type 2 Diabetes": "endocrinology for diabetes management",
}

_ACUTE = [
    _t("Cough and congestion for {days} days, afebrile, lungs clear. Likely viral URI; "
       "supportive care, return if worse."),
    _t("Sinus pressure for {days} days with purulent discharge. Bacterial sinusitis; "
       "started amoxicillin 875 mg twice daily.", avoid=frozenset({"Penicillin"})),
    _t("Sinus pressure for {days} days with purulent discharge. Bacterial sinusitis; "
       "started doxycycline 100 mg twice daily."),
    _t("Sore throat and fever, rapid strep negative. Viral pharyngitis; fluids, rest, and "
       "acetaminophen as needed."),
]

_ROUTINE = [
    _t("Annual exam. Vitals stable, BMI {bmi}. Age-appropriate screenings reviewed; "
       "routine labs ordered."),
    _t("Routine visit. No new concerns; vitals within normal limits. Flu vaccine given."),
]

_ALLERGY: dict[str, str] = {
    "Penicillin": "Confirmed penicillin allergy (hives as a child). Avoid beta-lactam "
    "antibiotics; chart updated.",
    "Sulfa Drugs": "Reviewed sulfa allergy (rash). Avoid sulfonamide antibiotics.",
    "Latex": "Latex allergy flagged; non-latex gloves used for exam.",
    "Peanuts": "Peanut allergy reviewed; epinephrine auto-injector prescription renewed.",
    "Shellfish": "Shellfish allergy reviewed; epinephrine auto-injector prescription renewed.",
    "Bee Stings": "Bee sting allergy with prior swelling; epinephrine auto-injector renewed "
    "before summer.",
    "Aspirin": "Aspirin sensitivity reviewed. Avoid NSAIDs; acetaminophen for pain.",
    "Ibuprofen": "Ibuprofen sensitivity reviewed. Avoid NSAIDs; acetaminophen for pain.",
    "Pollen": "Spring pollen symptoms. Cetirizine as needed; discussed keeping windows "
    "closed in season.",
    "Pet Dander": "Congestion around pet dander. Discussed antihistamine use and limiting "
    "exposure.",
}

# Medications mentioned in refill calls, per condition.
_MEDS: dict[str, str] = {
    "Hypertension": "lisinopril",
    "Type 2 Diabetes": "metformin",
    "Asthma": "albuterol inhaler",
    "Hyperlipidemia": "atorvastatin",
    "Hypothyroidism": "levothyroxine",
    "GERD": "omeprazole",
    "Chronic Migraine": "sumatriptan",
    "Atrial Fibrillation": "apixaban",
    "Major Depressive Disorder": "sertraline",
    "Anxiety Disorder": "escitalopram",
    "Seasonal Allergic Rhinitis": "cetirizine",
    "Osteoarthritis": "acetaminophen",
}

_GENERAL = [
    _t("Patient called with questions about recent lab results; reviewed by phone."),
    _t("Records request received from outside provider; sent with patient authorization."),
    _t("Patient called to ask about flu vaccine availability; scheduled at next visit."),
    _t("Patient portal message about mild cold symptoms; advised supportive care and to "
       "call if fever develops."),
]


@dataclass
class _Patient:
    conditions: list[str]
    allergies: list[str]

    def allowed(self, templates: list[_Template]) -> list[_Template]:
        return [t for t in templates if not t.avoid & set(self.allergies)]


def _values(rng: random.Random) -> dict[str, Any]:
    """Plausible numbers for template placeholders."""
    return {
        "sys": rng.randint(122, 152),
        "dia": rng.randint(76, 96),
        "a1c": round(rng.uniform(6.1, 8.4), 1),
        "ldl": rng.randint(85, 165),
        "hdl": rng.randint(38, 72),
        "tsh": round(rng.uniform(0.8, 4.2), 1),
        "dose": rng.choice([50, 75, 88, 100, 112]),
        "headaches": rng.randint(3, 10),
        "hr": rng.randint(68, 96),
        "phq": rng.randint(5, 15),
        "gad": rng.randint(4, 13),
        "vitd": rng.randint(18, 28),
        "bmi": round(rng.uniform(21.0, 33.5), 1),
        "days": rng.randint(3, 10),
    }


def _pick(rng: random.Random, patient: _Patient, templates: list[_Template]) -> str:
    return rng.choice(patient.allowed(templates)).text.format(**_values(rng))


def _visit_note(rng: random.Random, patient: _Patient, appointment: Appointment) -> str:
    which = f"appointment ({appointment.reason})" if appointment.reason else "appointment"
    if appointment.status is AppointmentStatus.NO_SHOW:
        return f"Patient did not arrive for {which}. Left voicemail to reschedule."
    if appointment.status is AppointmentStatus.CANCELLED:
        return f"Patient called to cancel {which}; will call back to rebook."

    conditions = patient.conditions
    match appointment.reason:
        case "New patient intake":
            history = ", ".join(conditions) if conditions else "no chronic conditions"
            allergies = ", ".join(patient.allergies) if patient.allergies else "none reported"
            return (
                f"New patient intake. History reviewed: {history}. Allergies: {allergies}. "
                "Records requested from prior provider."
            )
        case "Lab review":
            labs = [_CONDITION_LABS[c] for c in conditions if c in _CONDITION_LABS]
            return _pick(rng, patient, labs or _GENERAL_LABS)
        case "Acute illness":
            return _pick(rng, patient, _ACUTE)
        case "Specialist referral":
            reasons = [_REFERRALS[c] for c in conditions if c in _REFERRALS]
            target = rng.choice(reasons) if reasons else "dermatology for a skin lesion"
            return f"Referred to {target}. Records sent; patient to schedule directly."
        case "Follow-up visit" | "Medication check" if conditions:
            return _pick(rng, patient, _CONDITION_FOLLOW_UP[rng.choice(conditions)])
        case _:
            return _pick(rng, patient, _ROUTINE)


def _general_note(rng: random.Random, patient: _Patient) -> str:
    options: list[str] = [_pick(rng, patient, _GENERAL)]
    if patient.conditions:
        med = _MEDS[rng.choice(patient.conditions)]
        options.append(f"Patient called requesting {med} refill; sent to pharmacy.")
    if patient.allergies:
        options.append(_ALLERGY[rng.choice(patient.allergies)])
    return rng.choice(options)


def _clinic_time(rng: random.Random, day_offset: int, now: datetime) -> datetime:
    """A weekday time during clinic hours, `day_offset` days before today
    (clinic-local), as UTC."""
    tz = settings.clinic_timezone
    day = now.astimezone(tz).date() - timedelta(days=day_offset)
    if day.weekday() >= 5:
        day -= timedelta(days=day.weekday() - 4)
    local = datetime.combine(day, time(8), tzinfo=tz) + timedelta(minutes=rng.randint(0, 540))
    return local.astimezone(now.tzinfo)


def build_notes(
    rng: random.Random,
    *,
    conditions: list[str],
    allergies: list[str],
    appointments: list[Appointment],
    now: datetime,
) -> list[Note]:
    """0-6 notes for one patient; about 60% document one of their past
    visits, the rest are general notes (calls, portal messages, refills)."""
    patient = _Patient(conditions, allergies)
    past = sorted(
        (a for a in appointments if a.scheduled_at < now),
        key=lambda a: a.scheduled_at,
        reverse=True,
    )

    if not past:
        # New patient who hasn't been seen yet.
        if rng.random() < 0.5:
            return []
        return [
            Note(
                content="New patient paperwork received; intake visit scheduled.",
                created_at=_clinic_time(rng, rng.randint(1, 14), now),
            )
        ]

    count = rng.randint(0, _MAX_NOTES)
    linked_count = sum(rng.random() < _LINKED_SHARE for _ in range(count))
    recent = past[:_LINKABLE_RECENT_VISITS]
    linked = rng.sample(recent, k=min(linked_count, len(recent)))
    # General notes fall between the first visit and yesterday.
    span = max(1, (now - past[-1].scheduled_at).days)

    # A patient's notes never open with the same sentence (templated charting
    # reads as copy-paste otherwise, and summary excerpts show only the first
    # sentence); a slot that can't find fresh text is dropped.
    seen: set[str] = set()

    def fresh(write: Callable[[], str]) -> str | None:
        for _ in range(5):
            content = write()
            opening = content.split(". ", 1)[0]
            if opening not in seen:
                seen.add(opening)
                return content
        return None

    notes: list[Note] = []
    for appointment in linked:
        content = fresh(lambda: _visit_note(rng, patient, appointment))
        if content is not None:
            notes.append(
                Note(
                    appointment=appointment,
                    content=content,
                    created_at=_documented_at(rng, appointment, now),
                )
            )
    for _ in range(count - len(linked)):
        content = fresh(lambda: _general_note(rng, patient))
        if content is not None:
            notes.append(
                Note(content=content, created_at=_clinic_time(rng, rng.randint(1, span), now))
            )
    return notes


def _documented_at(rng: random.Random, appointment: Appointment, now: datetime) -> datetime:
    """When the note about a visit was written: shortly after the visit, or,
    for a cancellation, when the patient called beforehand."""
    if appointment.status is AppointmentStatus.CANCELLED:
        written = appointment.scheduled_at - timedelta(hours=rng.randint(2, 72))
    else:
        written = appointment.scheduled_at + timedelta(minutes=rng.randint(15, 180))
    return min(written, now - timedelta(minutes=1))
