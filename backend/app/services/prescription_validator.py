from datetime import date
from typing import List, Optional

from app.schemas import ExtractedPrescriptionData

_EMPTY_PLACEHOLDERS = {"", "null", "none", "n/a", "na", "unknown", "not mentioned", "not available"}


def _clean_optional_str(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = " ".join(str(value).strip().split())
    if cleaned.lower() in _EMPTY_PLACEHOLDERS:
        return None
    return cleaned


def _normalize_iso_date(value: Optional[str]) -> Optional[str]:
    cleaned = _clean_optional_str(value)
    if not cleaned:
        return None
    try:
        return date.fromisoformat(cleaned[:10]).isoformat()
    except ValueError:
        return None


def validate_and_flag_extraction(data: ExtractedPrescriptionData) -> ExtractedPrescriptionData:
    """
    Validate extracted prescription data according to CareBridge safety rules:
    - Never invent missing values (normalize blanks/placeholders to None).
    - Flag missing or uncertain hospital, doctor, date, diagnosis, and medicines.
    """
    patient_name = _clean_optional_str(data.patient_name)
    hospital_name = _clean_optional_str(data.hospital_name)
    doctor_name = _clean_optional_str(data.doctor_name)
    prescription_date = _normalize_iso_date(data.prescription_date)
    diagnosis = _clean_optional_str(data.diagnosis)
    follow_up = _clean_optional_str(data.follow_up)

    uncertain: List[str] = []
    for item in data.uncertain_fields:
        cleaned_item = _clean_optional_str(item)
        if cleaned_item and cleaned_item not in uncertain:
            # Map short alias "date" -> "prescription_date" cleanly
            canonical = "prescription_date" if cleaned_item.lower() == "date" else cleaned_item
            if canonical not in uncertain:
                uncertain.append(canonical)

    if not hospital_name and "hospital_name" not in uncertain:
        uncertain.append("hospital_name")

    if not doctor_name and "doctor_name" not in uncertain:
        uncertain.append("doctor_name")

    if not prescription_date and "prescription_date" not in uncertain:
        uncertain.append("prescription_date")

    if not diagnosis and "diagnosis" not in uncertain:
        uncertain.append("diagnosis")

    cleaned_medicines = []
    for med in data.medicines:
        name = _clean_optional_str(med.name)
        if not name:
            continue
        dosage = _clean_optional_str(med.dosage)
        frequency = _clean_optional_str(med.frequency)
        duration = _clean_optional_str(med.duration)
        instructions = _clean_optional_str(med.instructions)
        needs_verify = med.verification_required
        if not dosage or not frequency or "as written" in frequency.lower():
            needs_verify = True
            field_key = f"medicine:{name}"
            if field_key not in uncertain:
                uncertain.append(field_key)
        cleaned_medicines.append(
            med.model_copy(
                update={
                    "name": name,
                    "dosage": dosage,
                    "frequency": frequency,
                    "duration": duration,
                    "instructions": instructions,
                    "verification_required": needs_verify,
                }
            )
        )

    cleaned_tests = []
    for t_item in data.tests:
        t_name = _clean_optional_str(t_item.name)
        if not t_name:
            continue
        cleaned_tests.append(
            t_item.model_copy(
                update={
                    "name": t_name,
                    "result": _clean_optional_str(t_item.result),
                }
            )
        )

    cleaned_allergies = [
        cleaned
        for a in data.allergies_mentioned
        if (cleaned := _clean_optional_str(a)) is not None
    ]

    return data.model_copy(
        update={
            "patient_name": patient_name,
            "hospital_name": hospital_name,
            "doctor_name": doctor_name,
            "prescription_date": prescription_date,
            "diagnosis": diagnosis,
            "follow_up": follow_up,
            "medicines": cleaned_medicines,
            "tests": cleaned_tests,
            "allergies_mentioned": cleaned_allergies,
            "uncertain_fields": uncertain,
        }
    )
