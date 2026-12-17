import re
from datetime import date, timedelta
from typing import List

from sqlalchemy.orm import Session

from app.models import Allergy, MedicalTest, Visit
from app.schemas import SafetyAlertOut, SafetyCheckResponse


# Rule-based drug-class cross-sensitivity synonyms (including common regional/brand spellings)
ALLERGY_CLASS_SYNONYMS = {
    "penicillin": [
        "penicillin",
        "penicillin v",
        "penicillin g",
        "benzylpenicillin",
        "phenoxymethylpenicillin",
        "amoxicillin",
        "amoxycillin",
        "amoxiclav",
        "amoxyclav",
        "co amoxiclav",
        "coamoxiclav",
        "augmentin",
        "ampicillin",
        "piperacillin",
        "tazobactam",
        "cloxacillin",
        "flucloxacillin",
        "dicloxacillin",
        "oxacillin",
        "nafcillin",
    ],
    "sulfa": [
        "sulfa",
        "sulpha",
        "sulfonamide",
        "sulphonamide",
        "sulfamethoxazole",
        "sulphamethoxazole",
        "cotrimoxazole",
        "co trimoxazole",
        "bactrim",
        "septran",
        "sulfasalazine",
        "sulfadiazine",
    ],
    "nsaid": [
        "nsaid",
        "ibuprofen",
        "naproxen",
        "diclofenac",
        "aceclofenac",
        "aspirin",
        "ketorolac",
        "piroxicam",
        "indomethacin",
        "mefenamic",
    ],
    "cephalosporin": [
        "cephalosporin",
        "cephalexin",
        "cefalexin",
        "cefixime",
        "ceftriaxone",
        "cefuroxime",
        "cefpodoxime",
        "cefazolin",
        "ceftazidime",
    ],
}

GENERIC_ALLERGY_STOPWORDS = {
    "allergy",
    "allergic",
    "drug",
    "drugs",
    "group",
    "class",
    "medicine",
    "medicines",
    "medication",
    "medications",
    "reaction",
}


def _normalize(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def _terms_for_allergy(allergy_name: str) -> List[str]:
    norm = _normalize(allergy_name)
    if not norm:
        return []

    terms = {norm}
    for token in norm.split():
        if len(token) >= 3 and token not in GENERIC_ALLERGY_STOPWORDS:
            terms.add(token)

    for class_key, synonyms in ALLERGY_CLASS_SYNONYMS.items():
        if class_key in norm or any(syn in norm for syn in synonyms):
            terms.update(synonyms)

    return list(terms)


def _matches_term(normalized_med: str, term: str) -> bool:
    if not term:
        return False
    # Exact substring match for normalized multi-word or single drug terms
    return term in normalized_med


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
        med_norm = _normalize(med_clean)

        for allergy in active_allergies:
            related_terms = _terms_for_allergy(allergy.allergy_name)
            if any(_matches_term(med_norm, term) for term in related_terms):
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
                break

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
