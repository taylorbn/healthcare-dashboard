import re
import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Annotated, Any

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    computed_field,
)

from healthcare_dashboard.models.patient import BloodType, PatientStatus
from healthcare_dashboard.schemas.common import Page

MAX_AGE_YEARS = 130


def age_on(date_of_birth: date, today: date) -> int:
    """Whole years between `date_of_birth` and `today`."""
    had_birthday = (today.month, today.day) >= (date_of_birth.month, date_of_birth.day)
    return today.year - date_of_birth.year - (0 if had_birthday else 1)


# --- Reads -----------------------------------------------------------------


class ConditionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    label: str


class AllergyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    label: str


class PatientRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    mrn: str
    first_name: str
    last_name: str
    date_of_birth: date
    phone: str
    email: str
    address: str
    city: str
    state: str
    zip_code: str
    blood_type: BloodType
    status: PatientStatus
    created_at: datetime
    updated_at: datetime


class PatientDetail(PatientRead):
    """A single patient, as returned by GET/POST/PUT /patients."""

    last_visit_at: datetime | None
    conditions: list[ConditionRead]
    allergies: list[AllergyRead]

    @computed_field  # type: ignore[prop-decorator]
    @property
    def age(self) -> int:
        return age_on(self.date_of_birth, date.today())


class PatientListItem(BaseModel):
    """One row of GET /patients: only what the patient list displays."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    first_name: str
    last_name: str
    date_of_birth: date
    status: PatientStatus
    last_visit_at: datetime | None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def age(self) -> int:
        return age_on(self.date_of_birth, date.today())


# Named subclass so the OpenAPI component reads `PatientPage` rather than
# `Page_PatientListItem_`.
class PatientPage(Page[PatientListItem]):
    """One page of the patient list."""


# --- Writes ----------------------------------------------------------------


class USState(StrEnum):
    """USPS codes for the 50 states plus DC."""

    AL = "AL"
    AK = "AK"
    AZ = "AZ"
    AR = "AR"
    CA = "CA"
    CO = "CO"
    CT = "CT"
    DE = "DE"
    DC = "DC"
    FL = "FL"
    GA = "GA"
    HI = "HI"
    ID = "ID"
    IL = "IL"
    IN = "IN"
    IA = "IA"
    KS = "KS"
    KY = "KY"
    LA = "LA"
    ME = "ME"
    MD = "MD"
    MA = "MA"
    MI = "MI"
    MN = "MN"
    MS = "MS"
    MO = "MO"
    MT = "MT"
    NE = "NE"
    NV = "NV"
    NH = "NH"
    NJ = "NJ"
    NM = "NM"
    NY = "NY"
    NC = "NC"
    ND = "ND"
    OH = "OH"
    OK = "OK"
    OR = "OR"
    PA = "PA"
    RI = "RI"
    SC = "SC"
    SD = "SD"
    TN = "TN"
    TX = "TX"
    UT = "UT"
    VT = "VT"
    VA = "VA"
    WA = "WA"
    WV = "WV"
    WI = "WI"
    WY = "WY"


_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")
_PHONE_CHARS = re.compile(r"^[\d\s().+-]+$")


def _no_control_chars(value: str) -> str:
    if _CONTROL_CHARS.search(value):
        raise ValueError("must not contain control characters")
    return value


def _plausible_birth_date(value: date) -> date:
    today = date.today()
    if value > today:
        raise ValueError("must not be in the future")
    if age_on(value, today) > MAX_AGE_YEARS:
        raise ValueError(f"must be within the last {MAX_AGE_YEARS} years")
    return value


def _us_phone(value: str) -> str:
    """Accept common US formats; store the display format `(XXX) XXX-XXXX`."""
    digits = re.sub(r"\D", "", value)
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    if not _PHONE_CHARS.match(value) or len(digits) != 10:
        raise ValueError("must be a 10-digit US phone number")
    return f"({digits[:3]}) {digits[3:6]}-{digits[6:]}"


def _email(value: str) -> str:
    if len(value) > 255:
        raise ValueError("must be at most 255 characters")
    return value.lower()


def _upper(value: Any) -> Any:
    return value.upper() if isinstance(value, str) else value


def _dedupe_labels(labels: list[str]) -> list[str]:
    """Drop case-insensitive duplicates, keeping the first spelling and order."""
    seen: set[str] = set()
    unique: list[str] = []
    for label in labels:
        key = label.casefold()
        if key not in seen:
            seen.add(key)
            unique.append(label)
    return unique


PersonName = Annotated[str, Field(min_length=1, max_length=100), AfterValidator(_no_control_chars)]
Label = Annotated[str, Field(min_length=1, max_length=255), AfterValidator(_no_control_chars)]
LabelList = Annotated[list[Label], Field(max_length=50), AfterValidator(_dedupe_labels)]


class PatientWrite(BaseModel):
    """Body of POST /patients and PUT /patients/{id}.

    PUT is a full replacement, so both share this shape. `mrn` is assigned
    by the server; unknown fields (including `mrn`) are rejected.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    first_name: PersonName
    last_name: PersonName
    date_of_birth: Annotated[date, AfterValidator(_plausible_birth_date)]
    phone: Annotated[str, AfterValidator(_us_phone)]
    email: Annotated[EmailStr, AfterValidator(_email)]
    address: Annotated[str, Field(min_length=1, max_length=255), AfterValidator(_no_control_chars)]
    city: Annotated[str, Field(min_length=1, max_length=100), AfterValidator(_no_control_chars)]
    state: Annotated[USState, BeforeValidator(_upper)]
    zip_code: Annotated[str, Field(pattern=r"^\d{5}(-\d{4})?$")]
    blood_type: BloodType = BloodType.UNKNOWN
    status: PatientStatus = PatientStatus.ACTIVE
    conditions: LabelList = Field(default_factory=list)
    allergies: LabelList = Field(default_factory=list)


PatientCreate = PatientWrite
PatientUpdate = PatientWrite


# --- List query ------------------------------------------------------------


class PatientSort(StrEnum):
    NAME = "name"
    AGE = "age"
    LAST_VISIT = "last_visit"
    STATUS = "status"


class SortOrder(StrEnum):
    ASC = "asc"
    DESC = "desc"


class PatientListParams(BaseModel):
    """Query parameters of GET /patients."""

    model_config = ConfigDict(extra="forbid")

    page: int = Field(1, ge=1)
    page_size: int = Field(10, ge=1, le=100)
    q: str | None = Field(
        None,
        max_length=100,
        description=(
            "Name search. Every whitespace-separated word must match the start of the "
            "patient's first or last name (case-insensitive)."
        ),
    )
    status: PatientStatus | None = None
    sort: PatientSort = PatientSort.NAME
    order: SortOrder = SortOrder.ASC
