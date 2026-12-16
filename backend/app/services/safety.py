from datetime import date, timedelta
from typing import List

from sqlalchemy.orm import Session

from app.models import Allergy, MedicalTest, Visit
from app.schemas import SafetyAlertOut, SafetyCheckResponse


# Common drug-class cross-sensitivity map for allergy clash review flags
ALLERGY_CLASS_SYNONYMS = {
    "penicillin": ["penicillin", "amoxicillin", "ampicillin", "augmentin", "amoxiclav", "piperacillin"],
    "sulfa": ["sulfa", "sulfamethoxazole", "cotrimoxazole", "bactrim", "sulfasalazine"],
    "nsaid": ["ibuprofen", "naproxen", "diclofenac", "aspirin", "ketorolac"],
    "cephalosporin": ["cephalexin", "cefixime", "ceftriaxone", "cefuroxime"],
}


def run_safety_checks(
    db: Session,
    patient_id: int,
    candidate_medicines: List[str],
    candidate_tests: List[str],
    lookback_days: int = 30,
) -> SafetyCheckResponse:
    """
    Identify potential allergy conflicts and recently completed/ordered tests.
    CareBridge flags issues for clinician/patient review and never changes or recommends medicines.
    """
    alerts: List[SafetyAlertOut] = []

    active_allergies = (
        db.query(Allergy)
        .filter(Allergy.patient_id == patient_id, Allergy.status == "active")
        .all()
    )

    for med in candidate_medicines:
        med_clean = (med or "").strip()
        if not med_clean:
            continue
        med_lower = med_clean.lower()

        for allergy in active_allergies:
            allergy_lower = allergy.allergy_name.strip().lower()
            related_terms = ALLERGY_CLASS_SYNONYMS.get(allergy_lower, [allergy_lower])
            if allergy_lower in med_lower or any(term in med_lower for term in related_terms):
                alerts.append(
                    SafetyAlertOut(
                        alert_type="allergy_clash",
                        severity="high",
                        title="Allergy Clash Detected",
                        message=(
                            f"New prescription includes {med_clean}, which may conflict with your "
                            f"recorded {allergy.allergy_name} allergy. Flagged for doctor review."
                        ),
                        item=med_clean,
                    )
                )

    cutoff = date.today() - timedelta(days=lookback_days)
    recent_tests = (
        db.query(MedicalTest)
        .join(Visit, MedicalTest.visit_id == Visit.visit_id)
        .filter(Visit.patient_id == patient_id)
        .order_by(Visit.visit_date.desc())
        .all()
    )

    for cand_test in candidate_tests:
        cand_clean = (cand_test or "").strip()
        if not cand_clean:
            continue
        cand_lower = cand_clean.lower()

        for existing in recent_tests:
            existing_date = existing.test_date or existing.visit.visit_date
            existing_lower = existing.test_name.lower()
            if (cand_lower in existing_lower or existing_lower in cand_lower) and existing_date >= cutoff:
                days_ago = max((date.today() - existing_date).days, 0)
                when_label = f"{days_ago} days ago" if days_ago != 14 else "2 weeks ago"
                alerts.append(
                    SafetyAlertOut(
                        alert_type="repeat_test",
                        severity="info",
                        title="Recent Test Found",
                        message=(
                            f"{existing.test_name} test already recorded ({when_label}, status: "
                            f"{existing.status}) — review to avoid repeat test."
                        ),
                        item=cand_clean,
                    )
                )
                break

    return SafetyCheckResponse(
        alerts=alerts,
        has_allergy_clash=any(a.alert_type == "allergy_clash" for a in alerts),
        has_repeat_test=any(a.alert_type == "repeat_test" for a in alerts),
    )
