from datetime import date, timedelta
from typing import Any

import pytest
from pydantic import ValidationError

from healthcare_dashboard.schemas.note import NOTE_MAX_CHARS, NoteCreate
from healthcare_dashboard.schemas.patient import (
    PatientListParams,
    PatientWrite,
    age_on,
)
from tests.factories import valid_payload


def _errors_for(payload: dict[str, Any]) -> dict[str, str]:
    """Validate and return {field: error type} for every failing field."""
    with pytest.raises(ValidationError) as exc_info:
        PatientWrite.model_validate(payload)
    return {".".join(str(p) for p in e["loc"]): e["type"] for e in exc_info.value.errors()}


class TestAge:
    @pytest.mark.parametrize(
        ("today", "expected"),
        [
            (date(2026, 6, 14), 40),  # day before birthday
            (date(2026, 6, 15), 41),  # birthday
            (date(2026, 12, 31), 41),
        ],
    )
    def test_counts_whole_years(self, today: date, expected: int) -> None:
        assert age_on(date(1985, 6, 15), today) == expected

    def test_leap_day_birthday(self) -> None:
        assert age_on(date(2000, 2, 29), date(2026, 2, 28)) == 25
        assert age_on(date(2000, 2, 29), date(2026, 3, 1)) == 26


class TestPatientWrite:
    def test_valid_payload(self) -> None:
        patient = PatientWrite.model_validate(valid_payload())
        assert patient.first_name == "Jane"
        assert patient.conditions == ["Hypertension"]

    def test_defaults(self) -> None:
        payload = valid_payload()
        for key in ("blood_type", "status", "conditions", "allergies"):
            del payload[key]
        patient = PatientWrite.model_validate(payload)
        assert patient.blood_type == "unknown"
        assert patient.status == "active"
        assert patient.conditions == [] and patient.allergies == []

    @pytest.mark.parametrize("field", ["first_name", "last_name", "date_of_birth", "phone",
                                       "email", "address", "city", "state", "zip_code"])
    def test_required_fields(self, field: str) -> None:
        payload = valid_payload()
        del payload[field]
        assert _errors_for(payload) == {field: "missing"}

    def test_rejects_unknown_fields_including_mrn(self) -> None:
        assert _errors_for(valid_payload(mrn="MRN1")) == {"mrn": "extra_forbidden"}

    def test_strips_whitespace(self) -> None:
        patient = PatientWrite.model_validate(valid_payload(first_name="  Jane  "))
        assert patient.first_name == "Jane"

    @pytest.mark.parametrize("name", ["", "   "])
    def test_rejects_blank_names(self, name: str) -> None:
        assert _errors_for(valid_payload(first_name=name)) == {"first_name": "string_too_short"}

    def test_rejects_control_characters(self) -> None:
        assert "last_name" in _errors_for(valid_payload(last_name="Doe\x00"))

    @pytest.mark.parametrize("name", ["O'Brien", "Smith-Jones", "José", "de la Cruz", "Nguyễn"])
    def test_accepts_real_world_names(self, name: str) -> None:
        assert PatientWrite.model_validate(valid_payload(last_name=name)).last_name == name

    @pytest.mark.parametrize(
        "raw",
        ["9195550142", "919-555-0142", "(919) 555-0142", "919.555.0142",
         "+1 919 555 0142", "1-919-555-0142"],
    )
    def test_normalizes_phone(self, raw: str) -> None:
        assert PatientWrite.model_validate(valid_payload(phone=raw)).phone == "(919) 555-0142"

    @pytest.mark.parametrize(
        "raw", ["555-0142", "919555014", "29195550142", "919-555-0142 ext 5", "call me"]
    )
    def test_rejects_bad_phone(self, raw: str) -> None:
        assert "phone" in _errors_for(valid_payload(phone=raw))

    def test_rejects_future_birth_date(self) -> None:
        tomorrow = (date.today() + timedelta(days=1)).isoformat()
        assert "date_of_birth" in _errors_for(valid_payload(date_of_birth=tomorrow))

    def test_rejects_implausibly_old_birth_date(self) -> None:
        assert "date_of_birth" in _errors_for(valid_payload(date_of_birth="1850-01-01"))

    def test_accepts_birth_date_today(self) -> None:
        today = date.today()
        assert PatientWrite.model_validate(valid_payload(date_of_birth=today.isoformat()))

    def test_lowercases_email(self) -> None:
        patient = PatientWrite.model_validate(valid_payload(email="JDoe@Example.COM"))
        assert patient.email == "jdoe@example.com"

    def test_rejects_bad_email(self) -> None:
        assert "email" in _errors_for(valid_payload(email="not-an-email"))

    def test_uppercases_state(self) -> None:
        assert PatientWrite.model_validate(valid_payload(state="nc")).state == "NC"

    @pytest.mark.parametrize("state", ["PR", "XX", "North Carolina"])
    def test_rejects_unknown_state(self, state: str) -> None:
        assert "state" in _errors_for(valid_payload(state=state))

    @pytest.mark.parametrize("zip_code", ["27601", "27601-1234"])
    def test_accepts_zip(self, zip_code: str) -> None:
        assert PatientWrite.model_validate(valid_payload(zip_code=zip_code))

    @pytest.mark.parametrize("zip_code", ["2760", "27601-12", "ABCDE", "276011234"])
    def test_rejects_bad_zip(self, zip_code: str) -> None:
        assert "zip_code" in _errors_for(valid_payload(zip_code=zip_code))

    def test_dedupes_labels_case_insensitively_keeping_first_and_order(self) -> None:
        patient = PatientWrite.model_validate(
            valid_payload(conditions=["Asthma", " GERD ", "asthma", "Gerd", "Hypertension"])
        )
        assert patient.conditions == ["Asthma", "GERD", "Hypertension"]

    def test_rejects_blank_label(self) -> None:
        assert "allergies.0" in _errors_for(valid_payload(allergies=["  "]))

    def test_rejects_too_many_labels(self) -> None:
        labels = [f"Condition {i}" for i in range(51)]
        assert "conditions" in _errors_for(valid_payload(conditions=labels))


class TestPatientListParams:
    def test_defaults(self) -> None:
        params = PatientListParams()
        assert (params.page, params.page_size, params.sort, params.order) == (1, 10, "name", "asc")

    @pytest.mark.parametrize(
        "bad", [{"page": 0}, {"page_size": 0}, {"page_size": 101}, {"sort": "mrn"},
                {"order": "up"}, {"status": "deceased"}, {"unknown": "x"}]
    )
    def test_rejects_invalid(self, bad: dict[str, Any]) -> None:
        with pytest.raises(ValidationError):
            PatientListParams.model_validate(bad)


class TestNoteCreate:
    def test_strips_surrounding_whitespace(self) -> None:
        assert NoteCreate.model_validate({"content": "  BP 128/82.  "}).content == "BP 128/82."

    def test_keeps_newlines_and_tabs_and_normalizes_line_endings(self) -> None:
        note = NoteCreate.model_validate({"content": "Plan:\r\n\t- recheck\r- labs"})

        assert note.content == "Plan:\n\t- recheck\n- labs"

    @pytest.mark.parametrize("content", ["", "   ", "\n\t"])
    def test_rejects_blank(self, content: str) -> None:
        with pytest.raises(ValidationError):
            NoteCreate.model_validate({"content": content})

    def test_length_limit(self) -> None:
        NoteCreate.model_validate({"content": "x" * NOTE_MAX_CHARS})
        with pytest.raises(ValidationError):
            NoteCreate.model_validate({"content": "x" * (NOTE_MAX_CHARS + 1)})

    def test_rejects_other_control_characters(self) -> None:
        with pytest.raises(ValidationError):
            NoteCreate.model_validate({"content": "bell\x07"})

    def test_rejects_unknown_fields(self) -> None:
        with pytest.raises(ValidationError):
            NoteCreate.model_validate({"content": "Note.", "created_at": "2026-01-01T00:00:00Z"})
