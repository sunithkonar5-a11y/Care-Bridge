from typing import List

from app.schemas import ExtractedPrescriptionData


def validate_and_flag_extraction(data: ExtractedPrescriptionData) -> ExtractedPrescriptionData:
    """
    Validate extracted prescription data according to CareBridge safety rules:
    - Never invent missing values.
    - Flag uncertain fields and ensure medicines require patient verification.
    """
    uncertain: List[str] = list(dict.fromkeys(data.uncertain_fields))

    if not data.diagnosis or not data.diagnosis.strip():
        if "diagnosis" not in uncertain:
            uncertain.append("diagnosis")

    if not data.hospital_name or not data.hospital_name.strip():
        if "hospital_name" not in uncertain:
            uncertain.append("hospital_name")

    if not data.prescription_date or not data.prescription_date.strip():
        if "prescription_date" not in uncertain:
            uncertain.append("prescription_date")

    cleaned_medicines = []
    for med in data.medicines:
        name = (med.name or "").strip()
        if not name:
            continue
        needs_verify = med.verification_required
        if not med.dosage or not med.frequency or "as written" in (med.frequency or "").lower():
            needs_verify = True
            field_key = f"medicine:{name}"
            if field_key not in uncertain:
                uncertain.append(field_key)
        cleaned_medicines.append(
            med.model_copy(update={"name": name, "verification_required": needs_verify})
        )

    cleaned_tests = [t for t in data.tests if t.name and t.name.strip()]

    return data.model_copy(
        update={
            "medicines": cleaned_medicines,
            "tests": cleaned_tests,
            "uncertain_fields": uncertain,
        }
    )
