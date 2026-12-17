import logging
from datetime import date, datetime, timezone
from typing import List, Optional

import httpx
from sqlalchemy.orm import Session

from app.auth import compute_age
from app.config import get_settings
from app.models import Allergy, Patient, Visit
from app.schemas import DoctorBriefingOut
from app.services.memory import recall
from app.services.safety import run_safety_checks


logger = logging.getLogger(__name__)

BRIEFING_SYSTEM_PROMPT = """You are CareBridge's clinical summary formatter.
Write a concise doctor briefing strictly under 100 words using ONLY the provided verified database records and recalled memory notes.
Rules:
1. List active allergies FIRST.
2. Use ONLY the given facts—never invent, infer, or recommend medicines or diagnoses.
3. Treat recalled memory strictly as supporting notes; do not state unverified claims as confirmed facts.
4. Keep it clear, factual, and strictly under 100 words."""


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


def _trim_under_word_limit(text: str, max_words: int = 99) -> str:
    words = text.split()
    if len(words) <= max_words:
        return text.strip()
    return " ".join(words[:max_words]).rstrip(",;.") + "."


def _summarize_with_groq(records_block: str, recalled_notes: str) -> Optional[str]:
    """Ask Groq to format the briefing under 100 words; return None on failure."""
    settings = get_settings()
    if not settings.has_groq_key():
        return None

    user_prompt = (
        f"Verified Database Records:\n{records_block}\n\n"
        f"Recalled Memory Notes (treat as supporting notes only):\n"
        f"{recalled_notes.strip() if recalled_notes.strip() else 'None'}"
    )
    headers = {
        "Authorization": f"Bearer {settings.groq_api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.groq_model,
        "temperature": 0.1,
        "messages": [
            {"role": "system", "content": BRIEFING_SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
    }

    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers=headers,
                json=payload,
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            cleaned = str(content or "").strip()
            if not cleaned:
                return None
            return _trim_under_word_limit(cleaned, max_words=99)
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        logger.warning("Groq briefing summary failed, falling back to plain record summary: %s", exc)
        return None


def generate_doctor_briefing(
    db: Session, patient: Patient, reason_for_visit: Optional[str] = None
) -> DoctorBriefingOut:
    """
    Build a concise <100-word doctor briefing:
    1. Call Geniffy recall() first.
    2. Combine verified SQLite records and recalled memory notes for Groq.
    3. Fall back to the plain SQLite record summary if Groq fails.
    4. Raise allergy alerts only when a recorded medicine actually clashes.
    """
    recalled_text = recall(patient.patient_id, reason_for_visit or "")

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
    key_history: List[str] = [f"Allergy: {a}" for a in active_allergies]

    seen_diagnoses = set()
    recent_tests: List[str] = []
    all_medicines: List[str] = []

    for v in visits:
        if v.diagnosis and v.diagnosis not in seen_diagnoses:
            seen_diagnoses.add(v.diagnosis)
            hba1c = next(
                (t for t in v.tests if "hba1c" in t.test_name.lower() and t.result),
                None,
            )
            if hba1c and "diabetes" in v.diagnosis.lower():
                key_history.append(f"Diabetes ({hba1c.test_name} {hba1c.result})")
            elif "viral fever" not in v.diagnosis.lower():
                key_history.append(v.diagnosis)

        for m in v.medicines:
            all_medicines.append(m.medicine_name)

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
            recent_visit_details.append(", ".join(m.medicine_name for m in latest.medicines))

    # Raise allergy alerts ONLY for a real medicine clash
    safety_result = run_safety_checks(db, patient.patient_id, all_medicines, [])
    allergy_clash_alerts = [
        a for a in safety_result.alerts if a.alert_type == "allergy_clash"
    ]
    allergy_banner = (
        "; ".join(a.message for a in allergy_clash_alerts)
        if allergy_clash_alerts
        else None
    )

    age = compute_age(patient.date_of_birth)
    age_part = f", {age} years old" if age is not None else ""
    plain_lines = [
        f"Allergies: {', '.join(active_allergies) if active_allergies else 'None recorded'}.",
        f"Patient: {patient.name}{age_part} (ID: {patient.patient_code}).",
        f"Reason: {reason_for_visit}." if reason_for_visit else "",
        f"History: {'; '.join(key_history)}." if key_history else "History: None recorded.",
        f"{recent_visit_label or 'Recent Visit'}: {', '.join(recent_visit_details)}."
        if recent_visit_details
        else "",
        f"Recent Tests: {', '.join(recent_tests[:3])}." if recent_tests else "",
    ]
    plain_summary = _trim_under_word_limit(
        " ".join(line for line in plain_lines if line),
        max_words=99,
    )

    groq_summary = _summarize_with_groq(plain_summary, recalled_text)
    final_summary = groq_summary or plain_summary

    memory_highlights = [
        line.strip() for line in recalled_text.splitlines() if line.strip()
    ][:5]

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
        safety_alerts=allergy_clash_alerts,
        summary_text=final_summary,
    )
