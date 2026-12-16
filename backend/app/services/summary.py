from datetime import date, datetime, timezone
from typing import List, Optional

from sqlalchemy.orm import Session

from app.auth import compute_age
from app.models import Allergy, Patient, Visit
from app.schemas import DoctorBriefingOut, SafetyAlertOut
from app.services.memory import retrieve_patient_memory


def _format_relative_date(visit_date: date) -> str:
    days = (date.today() - visit_date).days
    if days <= 0:
        return "today"
    if days == 1:
        return "1 day ago"
    if 10 <= days <= 18:
        return "2 weeks ago"
    if days < 30:
        return f"{days} days ago"
    months = max(1, days // 30)
    return "1 month ago" if months == 1 else f"{months} months ago"


def generate_doctor_briefing(
    db: Session, patient: Patient, reason_for_visit: Optional[str] = None
) -> DoctorBriefingOut:
    """Build a concise 30-second doctor briefing from verified SQLite records & contextual memory."""
    visits = (
        db.query(Visit)
        .filter(Visit.patient_id == patient.patient_id)
        .order_by(Visit.visit_date.desc(), Visit.visit_id.desc())
        .all()
    )
    allergies = (
        db.query(Allergy)
        .filter(Allergy.patient_id == patient.patient_id, Allergy.status == "active")
        .all()
    )

    active_allergies = [a.allergy_name for a in allergies]
    key_history: List[str] = []
    for a in active_allergies:
        key_history.append(f"Allergy: {a}")

    seen_diagnoses = set()
    recent_tests: List[str] = []
    for v in visits:
        if v.diagnosis and v.diagnosis not in seen_diagnoses:
            seen_diagnoses.add(v.diagnosis)
            # Attach notable test result if available on that visit (e.g. HbA1c 7.8%)
            hba1c = next(
                (t for t in v.tests if "hba1c" in t.test_name.lower() and t.result),
                None,
            )
            if hba1c and "diabetes" in v.diagnosis.lower():
                key_history.append(f"Diabetes ({hba1c.test_name} {hba1c.result})")
            elif "viral fever" not in v.diagnosis.lower():
                key_history.append(v.diagnosis)
        for t in v.tests:
            status_text = f"{t.result}" if t.result else t.status
            recent_tests.append(f"{t.test_name} ({status_text}, {v.visit_date.strftime('%b %d, %Y')})")

    recent_visit_label: Optional[str] = None
    recent_visit_details: List[str] = []
    if visits:
        latest = visits[0]
        rel = _format_relative_date(latest.visit_date)
        recent_visit_label = f"Recent Visit ({rel})"
        recent_visit_details.append(latest.hospital_name)
        if latest.diagnosis:
            recent_visit_details.append(latest.diagnosis)
        if latest.medicines:
            meds_text = ", ".join(m.medicine_name for m in latest.medicines)
            recent_visit_details.append(meds_text)

    allergy_banner = (
        f"Avoid {', '.join(active_allergies)} in new prescriptions."
        if active_allergies
        else None
    )

    memory_resp = retrieve_patient_memory(db, patient.patient_id, reason_for_visit)
    memory_highlights = [m.summary for m in memory_resp.items[:5]]

    safety_alerts: List[SafetyAlertOut] = []
    if active_allergies:
        safety_alerts.append(
            SafetyAlertOut(
                alert_type="allergy_clash",
                severity="high",
                title="Allergy Alert",
                message=allergy_banner or "Active allergy on record.",
                item=active_allergies[0],
            )
        )

    age = compute_age(patient.date_of_birth)
    age_part = f", {age} years old" if age is not None else ""
    summary_lines = [
        f"CareBridge Doctor Briefing — {patient.name}{age_part} (ID: {patient.patient_code})",
        f"Reason / Context: {reason_for_visit}" if reason_for_visit else "",
        f"Allergies: {', '.join(active_allergies) if active_allergies else 'None reported'}",
        f"Key History: {'; '.join(key_history) if key_history else 'None recorded'}",
        f"{recent_visit_label or 'Recent Visit'}: {', '.join(recent_visit_details) if recent_visit_details else 'None'}",
        f"Recent Tests: {', '.join(recent_tests[:4]) if recent_tests else 'None'}",
    ]

    return DoctorBriefingOut(
        patient_name=patient.name,
        patient_code=patient.patient_code,
        age=age,
        generated_at=datetime.now(timezone.utc),
        key_medical_history=key_history[:6],
        recent_visit_label=recent_visit_label,
        recent_visit_details=recent_visit_details,
        active_allergies=active_allergies,
        allergy_alert_banner=allergy_banner,
        recent_tests=recent_tests[:6],
        memory_highlights=memory_highlights,
        safety_alerts=safety_alerts,
        summary_text="\n".join(line for line in summary_lines if line),
    )
