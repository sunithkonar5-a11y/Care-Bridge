from datetime import date
import logging
from pathlib import Path
import re
import tempfile
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Allergy, MedicalTest, Medicine, Patient, Visit
from app.schemas import (
    DoctorBriefingOut,
    MedicalTestIn,
    MedicineIn,
    SafetyAlertOut,
    VoiceAssistantRequest,
    VoiceAssistantResponse,
    VoiceConfirmRequest,
    VoiceConfirmResponse,
    VoiceIntentType,
    VoiceLanguage,
    VoiceProposedAction,
    VoiceScreenTarget,
    VoiceTranscribeResponse,
)
from app.services.memory import (
    MemoryServiceError,
    correct_matching_memories,
    recall,
    remember_allergy,
    remember_visit,
    update_visit_memory,
)
from app.services.safety import run_safety_checks
from app.services.summary import generate_doctor_briefing

logger = logging.getLogger(__name__)

_EMERGENCY_PATTERNS = [
    r"\bchest pain\b",
    r"\bcan'?t breathe\b",
    r"\bdifficulty breathing\b",
    r"\bshortness of breath\b",
    r"\bsevere bleeding\b",
    r"\bheavy bleeding\b",
    r"\bunconscious\b",
    r"\bpassed out\b",
    r"\bstroke\b",
    r"\bheart attack\b",
    r"\bseizure\b",
    r"\bsuicid",
    r"বুকে ব্যথা",
    r"শ্বাসকষ্ট",
    r"শ্বাস নিতে পারছি না",
    r"প্রবল রক্তপাত",
    r"অজ্ঞান",
    r"স্ট্রোক",
    r"হার্ট অ্যাটাক",
]

_NAV_TARGETS: List[Tuple[List[str], VoiceScreenTarget, str, str]] = [
    (["briefing", "ডাক্তার ব্রিফিং পেজ"], "briefing", "Opening Doctor Briefing.", "ডাক্তার ব্রিফিং খোলা হচ্ছে।"),
    (["add visit", "new visit", "নতুন ভিজিট", "প্রেসক্রিপশন আপলোড"], "add-visit", "Opening Add Visit.", "নতুন ভিজিট যোগ করার পাতা খোলা হচ্ছে।"),
    (["visit history", "visits page", "ভিজিট ইতিহাস"], "visits", "Opening Visit History.", "ভিজিট ইতিহাস খোলা হচ্ছে।"),
    (["hospital", "হাসপাতাল খুঁজ", "হাসপাতাল তালিকা"], "hospitals", "Opening Hospital Discovery.", "হাসপাতাল তালিকা খোলা হচ্ছে।"),
    (["memory", "মেমোরি"], "memory", "Opening What CareBridge Remembers.", "CareBridge কী মনে রেখেছে তা খোলা হচ্ছে।"),
    (["profile", "প্রোফাইল"], "profile", "Opening Profile.", "প্রোফাইল খোলা হচ্ছে।"),
    (["setting", "সেটিংস"], "settings", "Opening Settings.", "সেটিংস খোলা হচ্ছে।"),
    (["dashboard", "home", "ড্যাশবোর্ড", "হোম"], "dashboard", "Opening Dashboard.", "ড্যাশবোর্ড খোলা হচ্ছে।"),
]

_KNOWN_ALLERGIES = [
    ("penicillin", "Penicillin"),
    ("পেনিসিলিন", "Penicillin"),
    ("amoxicillin", "Amoxicillin"),
    ("অ্যামোক্সিসিলিন", "Amoxicillin"),
    ("sulfa", "Sulfa drugs"),
    ("aspirin", "Aspirin"),
    ("অ্যাসপিরিন", "Aspirin"),
    ("ibuprofen", "Ibuprofen"),
    ("latex", "Latex"),
    ("peanut", "Peanut"),
    ("বাদাম", "Peanut"),
    ("egg", "Egg"),
    ("dust", "Dust"),
    ("ধুলো", "Dust"),
]

_KNOWN_TESTS = [
    ("blood test", "Blood test"),
    ("blood sugar", "Blood Sugar"),
    ("hba1c", "HbA1c"),
    ("cbc", "CBC"),
    ("ecg", "ECG"),
    ("x-ray", "X-Ray"),
    ("xray", "X-Ray"),
    ("mri", "MRI"),
    ("ct scan", "CT Scan"),
    ("lipid profile", "Lipid Profile"),
    ("thyroid", "Thyroid Test"),
    ("urine test", "Urine Test"),
    ("রক্ত পরীক্ষা", "Blood test"),
    ("ব্লাড টেস্ট", "Blood test"),
    ("ইসিজি", "ECG"),
    ("এক্স-রে", "X-Ray"),
]

_KNOWN_DIAGNOSES = [
    ("viral fever", "Viral fever"),
    ("ভাইরাল জ্বর", "Viral fever"),
    ("fever", "Fever"),
    ("জ্বর", "Fever"),
    ("diabetes", "Diabetes"),
    ("ডায়াবেটিস", "Diabetes"),
    ("hypertension", "Hypertension"),
    ("উচ্চ রক্তচাপ", "Hypertension"),
    ("asthma", "Asthma"),
    ("হাঁপানি", "Asthma"),
    ("infection", "Infection"),
    ("সংক্রমণ", "Infection"),
    ("cough", "Cough"),
    ("কাশি", "Cough"),
]


def _disclaimer(lang: VoiceLanguage) -> str:
    if lang == "bn":
        return (
            "CareBridge একটি ব্যক্তিগত চিকিৎসা ইতিহাস সহায়ক — এটি রোগ নির্ণয় বা ওষুধের পরামর্শ দেয় না। "
            "জরুরি অবস্থায় নিকটস্থ হাসপাতাল বা ডাক্তারের সাথে যোগাযোগ করুন।"
        )
    return (
        "CareBridge organizes patient-confirmed medical records only and does not diagnose or prescribe. "
        "Seek immediate medical care in emergencies."
    )


def _contains_any(text_lower: str, phrases: List[str]) -> bool:
    return any(p in text_lower for p in phrases)


def _extract_allergies(text: str) -> List[str]:
    lower = text.lower()
    found: List[str] = []
    for key, canonical in _KNOWN_ALLERGIES:
        if key in lower and canonical not in found:
            found.append(canonical)

    m_en = re.search(r"(?:allergic to|allergy to)\s+([a-zA-Z0-9\s\-]{2,40})", text, flags=re.IGNORECASE)
    if m_en:
        candidate = re.split(r"[.,;!?]|\band\b|\balso\b", m_en.group(1))[0].strip()
        if candidate and all(candidate.lower() != f.lower() for f in found):
            found.append(candidate.title())

    m_en2 = re.search(r"have\s+(?:a|an)\s+([a-zA-Z0-9\-]{2,35})\s+allergy", text, flags=re.IGNORECASE)
    if m_en2:
        candidate = m_en2.group(1).strip()
        if candidate and all(candidate.lower() != f.lower() for f in found):
            found.append(candidate.title())

    m_bn = re.search(r"([^\s.,;?!]+(?:\s+[^\s.,;?!]+)?)\s+অ্যালার্জি", text)
    if m_bn and not found:
        candidate = m_bn.group(1).replace("আমার", "").strip()
        if candidate:
            found.append(candidate)

    return found


def _extract_tests(text: str) -> List[MedicalTestIn]:
    lower = text.lower()
    tests: List[MedicalTestIn] = []
    seen = set()
    for key, label in _KNOWN_TESTS:
        if key in lower and label.lower() not in seen:
            seen.add(label.lower())
            tests.append(MedicalTestIn(test_name=label, status="ordered"))
    return tests


def _extract_hospital(text: str) -> Optional[str]:
    patterns = [
        r"(?:visited|at|to|went to|from)\s+([A-Za-z0-9\.\'\-\s]{2,50}?(?:Hospital|Medical College|Clinic|SSKM|NRS|CMRI|Apollo|Fortis|AIIMS|Desun|Manipal))",
        r"\b(SSKM|NRS|RG Kar|R\.G\. Kar|AIIMS Kalyani|Apollo|CMRI|Desun)\b",
        r"([^\s.,;?!]+(?:\s+[^\s.,;?!]+){0,3})\s+হাসপাতালে",
    ]
    for pat in patterns:
        match = re.search(pat, text, flags=re.IGNORECASE)
        if match:
            raw = " ".join(match.group(1).strip().split())
            if raw.lower() in {"sskm", "nrs"}:
                return f"{raw.upper()} Hospital"
            if raw:
                return raw
    return None


def _extract_diagnosis(text: str) -> Optional[str]:
    lower = text.lower()
    for key, label in _KNOWN_DIAGNOSES:
        if key in lower:
            return label
    return None


def _extract_medicines(text: str) -> List[MedicineIn]:
    medicines: List[MedicineIn] = []
    seen = set()

    # Match explicit prescription phrases like "prescribed Paracetamol 500mg" or "take Metformin 500 mg"
    pattern = re.compile(
        r"(?:prescribed|taking|medicine(?:\s+is|\s+called)?|tablet|tab\.?|cap\.?)\s+"
        r"([A-Za-z][A-Za-z0-9\-]{2,35})"
        r"(?:\s+(\d+\s*(?:mg|mcg|ml|g)))?",
        flags=re.IGNORECASE,
    )
    skip_words = {"a", "an", "the", "this", "some", "my", "new", "medicine", "medicines", "drug"}
    for match in pattern.finditer(text):
        med_name = match.group(1).strip()
        if med_name.lower() in skip_words:
            continue
        dosage = match.group(2).strip() if match.group(2) else None
        key = med_name.lower()
        if key not in seen:
            seen.add(key)
            medicines.append(MedicineIn(medicine_name=med_name, dosage=dosage))

    return medicines


def classify_voice_intent(
    message: str, context: Optional[Dict[str, Any]] = None
) -> VoiceIntentType:
    lower = message.lower().strip()
    ctx = context or {}

    for pat in _EMERGENCY_PATTERNS:
        if re.search(pat, lower, flags=re.IGNORECASE):
            return "emergency"

    if ctx.get("awaiting") == "briefing_reason":
        return "doctor_briefing"

    if _contains_any(
        lower,
        [
            "what can you do",
            "help me",
            "help",
            "commands",
            "তুমি কী করতে পারো",
            "কি কি করতে পারো",
            "সাহায্য",
        ],
    ):
        return "help"

    if _contains_any(
        lower,
        [
            "open ",
            "go to ",
            "navigate",
            "পেজ খোল",
            "নিয়ে যাও",
            "যাও",
        ],
    ):
        for keywords, _, _, _ in _NAV_TARGETS:
            if any(k in lower for k in keywords):
                return "navigation"

    if _contains_any(
        lower,
        [
            "doctor briefing",
            "prepare my briefing",
            "prepare my doctor briefing",
            "briefing for",
            "ব্রিফিং",
            "ডাক্তারের জন্য সারসংক্ষেপ",
            "ডাক্তারকে দেখানোর সারসংক্ষেপ",
        ],
    ):
        return "doctor_briefing"

    if _contains_any(
        lower,
        [
            "no longer take",
            "stopped taking",
            "stop taking",
            "discontinued",
            "dosage has changed",
            "dose changed",
            "changed my dose",
            "correct my",
            "update my medicine",
            "বন্ধ করেছি",
            "খাওয়া বন্ধ",
            "ডোজ বদলেছে",
            "পরিবর্তন হয়েছে",
            "সংশোধন",
        ],
    ):
        return "correction"

    # Question queries first so "Do I have any recorded allergies?" doesn't look like add_allergy
    is_question = "?" in message or _contains_any(
        lower,
        [
            "what do you remember",
            "show my",
            "list my",
            "do i have",
            "which ",
            "summarize",
            "summary",
            "tell me about",
            "মনে রেখেছ",
            "দেখাও",
            "বলো",
            "কোন ওষুধ",
            "কি কি",
            "কী কী",
            "আছে কি",
        ],
    )

    if is_question:
        if _contains_any(lower, ["allergy", "allergies", "অ্যালার্জি"]):
            return "allergy_query"
        if _contains_any(lower, ["blood test", "test", "tests", "report", "পরীক্ষা", "রিপোর্ট", "রক্ত"]):
            return "tests_query"
        if _contains_any(
            lower,
            [
                "last hospital",
                "last visit",
                "previous visit",
                "আগের হাসপাতাল",
                "গত ভিজিট",
                "শেষ ভিজিট",
            ],
        ):
            return "previous_visit"
        if _contains_any(
            lower,
            [
                "remember",
                "history",
                "medicine",
                "medicines",
                "medications",
                "ওষুধ",
                "ইতিহাস",
                "তথ্য",
            ],
        ):
            return "medical_history"

    # Statements reporting visits, allergies, medicines, tests
    has_allergy_fact = bool(_extract_allergies(message)) or _contains_any(
        lower, ["allergic", "allergy", "অ্যালার্জি"]
    )
    has_visit_fact = (
        bool(_extract_hospital(message))
        or bool(_extract_tests(message))
        or bool(_extract_medicines(message))
        or _contains_any(
            lower,
            [
                "visited ",
                "went to ",
                "prescribed ",
                "had a blood test",
                "took a test",
                "হাসপাতালে গিয়েছিলাম",
                "ভিজিট",
                "ওষুধ দিয়েছে",
                "রক্ত পরীক্ষা করিয়েছি",
            ],
        )
    )

    if has_visit_fact:
        return "record_visit"
    if has_allergy_fact:
        return "record_allergy"

    if _contains_any(lower, ["allergy", "allergies", "অ্যালার্জি"]):
        return "allergy_query"
    if _contains_any(lower, ["test", "tests", "পরীক্ষা", "রক্ত"]):
        return "tests_query"
    if _contains_any(lower, ["visit", "hospital", "ভিজিট", "হাসপাতাল"]):
        return "previous_visit"
    if _contains_any(lower, ["remember", "history", "medicine", "ওষুধ", "ইতিহাস", "মনে"]):
        return "medical_history"

    return "general"


def _build_patient_facts_snapshot(db: Session, patient_id: int) -> Dict[str, Any]:
    visits = (
        db.query(Visit)
        .filter(Visit.patient_id == patient_id)
        .order_by(Visit.visit_date.desc(), Visit.visit_id.desc())
        .all()
    )
    allergies = (
        db.query(Allergy)
        .filter(Allergy.patient_id == patient_id, Allergy.status == "active")
        .all()
    )
    return {
        "visits": visits,
        "allergies": allergies,
        "active_allergy_names": [a.allergy_name for a in allergies],
    }


def _format_facts_for_llm(snapshot: Dict[str, Any], recalled_text: str) -> str:
    lines: List[str] = []
    allergies = snapshot["active_allergy_names"]
    lines.append(f"Active Allergies: {', '.join(allergies) if allergies else 'None recorded'}")

    visits: List[Visit] = snapshot["visits"]
    if not visits:
        lines.append("Recorded Hospital Visits: None")
    else:
        lines.append("Recorded Hospital Visits (most recent first):")
        for v in visits[:5]:
            meds = ", ".join(
                f"{m.medicine_name}{f' ({m.dosage})' if m.dosage else ''}"
                for m in v.medicines
            ) or "none"
            tests = ", ".join(
                f"{t.test_name} [{t.status}{f': {t.result}' if t.result else ''}]"
                for t in v.tests
            ) or "none"
            lines.append(
                f"- {v.visit_date.isoformat()} at {v.hospital_name}: "
                f"Diagnosis={v.diagnosis or 'not specified'}; "
                f"Medicines={meds}; Tests={tests}."
            )

    lines.append("")
    lines.append(
        "Geniffy Contextual Memory Notes (treat strictly as supporting notes, NOT medical authority):"
    )
    lines.append(recalled_text.strip() if recalled_text and recalled_text.strip() else "None")
    return "\n".join(lines)


def _ask_groq_voice_reply(
    *,
    user_message: str,
    language: VoiceLanguage,
    facts_context: str,
    intent: VoiceIntentType,
) -> Optional[str]:
    settings = get_settings()
    if not settings.has_groq_key():
        return None

    lang_label = "Bengali (বাংলা)" if language == "bn" else "English"
    system_prompt = (
        f"You are CareBridge's multilingual patient medical-history voice assistant.\n"
        f"Respond strictly in {lang_label}, concisely (under 90 words), clear enough to be spoken aloud.\n"
        f"Safety rules:\n"
        f"1. Use ONLY the provided Verified Database Records and Supporting Memory Notes.\n"
        f"2. Never invent medicine names, doses, diagnoses, hospital visits, or test results.\n"
        f"3. Treat Geniffy memory notes as supporting notes, never higher authority than verified DB records.\n"
        f"4. Never prescribe medicines, diagnose conditions, or advise stopping medication.\n"
        f"5. Always mention recorded active allergies when summarizing visits or history.\n"
        f"Detected intent: {intent}."
    )
    payload = {
        "model": settings.groq_model,
        "temperature": 0.15,
        "messages": [
            {"role": "system", "content": system_prompt},
            {
                "role": "user",
                "content": f"Patient request: {user_message}\n\n{facts_context}",
            },
        ],
    }
    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.groq_api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            resp.raise_for_status()
            content = str(resp.json()["choices"][0]["message"]["content"] or "").strip()
            return content or None
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        logger.warning("Groq voice assistant call failed (%s); using deterministic template.", exc)
        return None


def _deterministic_history_reply(
    intent: VoiceIntentType,
    language: VoiceLanguage,
    snapshot: Dict[str, Any],
    recalled_text: str,
) -> str:
    visits: List[Visit] = snapshot["visits"]
    allergies: List[str] = snapshot["active_allergy_names"]

    if intent == "allergy_query":
        if not allergies:
            return (
                "আপনার প্রোফাইলে বর্তমানে কোনো সক্রিয় অ্যালার্জি সংরক্ষিত নেই।"
                if language == "bn"
                else "You currently have no active allergies recorded in CareBridge."
            )
        joined = ", ".join(allergies)
        return (
            f"আপনার সংরক্ষিত অ্যালার্জি: {joined}।"
            if language == "bn"
            else f"Your recorded active allergies are: {joined}."
        )

    if intent == "tests_query":
        test_items: List[str] = []
        for v in visits:
            for t in v.tests:
                detail = t.result or t.status
                test_items.append(f"{t.test_name} ({detail}, {v.visit_date.isoformat()})")
        if not test_items:
            if recalled_text.strip():
                return (
                    f"সংরক্ষিত মেমোরি নোট অনুযায়ী: {recalled_text.strip()}"
                    if language == "bn"
                    else f"No verified tests are in SQL records yet. Memory note: {recalled_text.strip()}"
                )
            return (
                "আপনার রেকর্ডে এখনো কোনো রক্ত বা ল্যাব পরীক্ষা সংরক্ষিত নেই।"
                if language == "bn"
                else "No medical tests are currently recorded in your history."
            )
        joined = "; ".join(test_items[:5])
        return (
            f"আপনার সাম্প্রতিক পরীক্ষাগুলো: {joined}।"
            if language == "bn"
            else f"Your recorded medical tests are: {joined}."
        )

    if intent == "previous_visit":
        if not visits:
            return (
                "আপনার এখনো কোনো হাসপাতালের ভিজিট সংরক্ষিত নেই।"
                if language == "bn"
                else "You have no previous hospital visits recorded yet."
            )
        latest = visits[0]
        meds = ", ".join(
            f"{m.medicine_name}{f' {m.dosage}' if m.dosage else ''}" for m in latest.medicines
        ) or ("উল্লেখ নেই" if language == "bn" else "none")
        tests = ", ".join(
            f"{t.test_name} ({t.status})" for t in latest.tests
        ) or ("উল্লেখ নেই" if language == "bn" else "none")
        if language == "bn":
            allergy_note = (
                f" সক্রিয় অ্যালার্জি: {', '.join(allergies)}।"
                if allergies
                else ""
            )
            return (
                f"আপনার শেষ ভিজিট ছিল {latest.visit_date.isoformat()} তারিখে {latest.hospital_name}-এ। "
                f"রোগ নির্ণয়: {latest.diagnosis or 'উল্লেখ নেই'}। ওষুধ: {meds}। পরীক্ষা: {tests}।{allergy_note}"
            )
        allergy_note = f" Recorded allergies: {', '.join(allergies)}." if allergies else ""
        return (
            f"Your last recorded visit was on {latest.visit_date.isoformat()} at {latest.hospital_name}. "
            f"Diagnosis: {latest.diagnosis or 'not specified'}. Medicines: {meds}. Tests: {tests}.{allergy_note}"
        )

    # medical_history or general fallback with data
    parts: List[str] = []
    if language == "bn":
        if allergies:
            parts.append(f"অ্যালার্জি: {', '.join(allergies)}।")
        if visits:
            latest = visits[0]
            meds = ", ".join(m.medicine_name for m in latest.medicines)
            tests = ", ".join(f"{t.test_name} ({t.status})" for t in latest.tests)
            parts.append(
                f"মোট ভিজিট {len(visits)}টি। শেষ ভিজিট: {latest.hospital_name} ({latest.visit_date.isoformat()})"
                + (f", রোগ নির্ণয়: {latest.diagnosis}" if latest.diagnosis else "")
                + (f", ওষুধ: {meds}" if meds else "")
                + (f", পরীক্ষা: {tests}" if tests else "")
                + "।"
            )
        if not parts and recalled_text.strip():
            parts.append(f"সহায়ক মেমোরি নোট: {recalled_text.strip()}")
        return (
            " ".join(parts)
            if parts
            else "আপনার মেডিকেল ইতিহাসে এখনো কোনো তথ্য সংরক্ষিত নেই।"
        )

    if allergies:
        parts.append(f"Active allergies: {', '.join(allergies)}.")
    if visits:
        latest = visits[0]
        meds = ", ".join(m.medicine_name for m in latest.medicines)
        tests = ", ".join(f"{t.test_name} ({t.status})" for t in latest.tests)
        parts.append(
            f"You have {len(visits)} recorded visit(s); latest at {latest.hospital_name} on {latest.visit_date.isoformat()}"
            + (f" for {latest.diagnosis}" if latest.diagnosis else "")
            + (f", medicines: {meds}" if meds else "")
            + (f", tests: {tests}" if tests else "")
            + "."
        )
    if not parts and recalled_text.strip():
        parts.append(f"Contextual memory notes: {recalled_text.strip()}")
    return (
        " ".join(parts)
        if parts
        else "No medical visits or allergies are saved in your CareBridge record yet."
    )


def _find_matching_medicine(
    visits: List[Visit], message: str
) -> Tuple[Optional[Visit], Optional[Medicine]]:
    lower = message.lower()
    for v in visits:
        for m in v.medicines:
            if m.medicine_name.lower() in lower:
                return v, m
    # Fallback to most recent visit's first medicine if user says "this medicine" / "এই ওষুধ"
    for v in visits:
        if v.medicines:
            return v, v.medicines[0]
    return None, None


def process_voice_message(
    db: Session,
    patient: Patient,
    payload: VoiceAssistantRequest,
) -> VoiceAssistantResponse:
    """
    Process transcribed speech or fallback text strictly for the authenticated patient.
    Never saves medical facts without explicit confirmation.
    """
    lang: VoiceLanguage = payload.language
    message = payload.message
    intent = classify_voice_intent(message, payload.context)

    if intent == "emergency":
        reply = (
            "এটি জরুরি চিকিৎসার লক্ষণ হতে পারে। অনুগ্রহ করে এই সহকারীর উপর নির্ভর না করে এখনই নিকটস্থ জরুরি হাসপাতালে যান বা অ্যাম্বুলেন্স/জরুরি নম্বরে কল করুন।"
            if lang == "bn"
            else "These symptoms may require urgent medical attention. Please seek immediate emergency medical care or visit the nearest hospital emergency department right away."
        )
        return VoiceAssistantResponse(
            intent="emergency",
            language=lang,
            reply_text=reply,
            requires_confirmation=False,
            disclaimer=_disclaimer(lang),
        )

    if intent == "help":
        reply = (
            "আমি আপনার পূর্বের ভিজিট, ওষুধ, অ্যালার্জি ও রক্ত পরীক্ষার তথ্য মনে করে বলতে পারি, "
            "নতুন ভিজিট বা অ্যালার্জি নিশ্চিতকরণের পর সংরক্ষণ করতে পারি এবং ডাক্তার ব্রিফিং তৈরি করতে পারি।"
            if lang == "bn"
            else "I can recall your medical history, last visit, allergies, and recent tests, "
            "prepare a concise doctor briefing, propose corrections or new visits for your confirmation, "
            "and open CareBridge screens."
        )
        return VoiceAssistantResponse(
            intent="help",
            language=lang,
            reply_text=reply,
            requires_confirmation=False,
            disclaimer=_disclaimer(lang),
        )

    if intent == "navigation":
        lower = message.lower()
        for keywords, target, msg_en, msg_bn in _NAV_TARGETS:
            if any(k in lower for k in keywords):
                return VoiceAssistantResponse(
                    intent="navigation",
                    language=lang,
                    reply_text=msg_bn if lang == "bn" else msg_en,
                    navigation_target=target,
                    disclaimer=_disclaimer(lang),
                )

    if intent == "doctor_briefing":
        ctx = payload.context or {}
        reason: Optional[str] = None
        if ctx.get("awaiting") == "briefing_reason":
            reason = message
        else:
            m_reason = re.search(
                r"(?:reason|for|because of|symptoms?)\s+(?:is\s+)?(.+)",
                message,
                flags=re.IGNORECASE,
            )
            if m_reason:
                reason = m_reason.group(1).strip()

        if not reason:
            reply = (
                "ডাক্তার ব্রিফিং তৈরি করার আগে অনুগ্রহ করে আজকের হাসপাতালে যাওয়ার কারণ বা উপসর্গ বলুন।"
                if lang == "bn"
                else "Please tell me the reason or symptoms for your hospital visit so I can tailor your doctor briefing."
            )
            return VoiceAssistantResponse(
                intent="doctor_briefing",
                language=lang,
                reply_text=reply,
                next_context={"awaiting": "briefing_reason"},
                disclaimer=_disclaimer(lang),
            )

        # Calls recall() inside generate_doctor_briefing(); let MemoryServiceError propagate
        briefing: DoctorBriefingOut = generate_doctor_briefing(
            db, patient, reason_for_visit=reason
        )
        reply = (
            f"ডাক্তার ব্রিফিং প্রস্তুত হয়েছে: {briefing.summary_text}"
            if lang == "bn"
            else f"Here is your doctor briefing: {briefing.summary_text}"
        )
        return VoiceAssistantResponse(
            intent="doctor_briefing",
            language=lang,
            reply_text=reply,
            briefing=briefing,
            safety_alerts=briefing.safety_alerts,
            recalled_memory_used=True,
            navigation_target="briefing",
            next_context=None,
            disclaimer=_disclaimer(lang),
        )

    snapshot = _build_patient_facts_snapshot(db, patient.patient_id)

    if intent == "correction":
        visits: List[Visit] = snapshot["visits"]
        target_visit, target_med = _find_matching_medicine(visits, message)
        if not target_visit or not target_med:
            reply = (
                "সংশোধনের জন্য আপনার রেকর্ডে কোনো সংরক্ষিত ওষুধ পাওয়া যায়নি।"
                if lang == "bn"
                else "I could not find a recorded medicine in your visits to update or stop."
            )
            return VoiceAssistantResponse(
                intent="correction",
                language=lang,
                reply_text=reply,
                requires_confirmation=False,
                disclaimer=_disclaimer(lang),
            )

        dose_match = re.search(r"(\d+\s*(?:mg|mcg|ml|g))", message, flags=re.IGNORECASE)
        is_stopped = _contains_any(
            message.lower(),
            ["no longer", "stopped", "stop taking", "discontinued", "বন্ধ", "খাওয়া বন্ধ"],
        )
        if dose_match and not is_stopped:
            new_dose = dose_match.group(1).strip()
            summary = (
                f"{target_med.medicine_name}-এর ডোজ পরিবর্তন করে {new_dose} করা হবে ({target_visit.hospital_name})।"
                if lang == "bn"
                else f"Update {target_med.medicine_name} dosage from {target_med.dosage or 'unspecified'} to {new_dose} (visit at {target_visit.hospital_name})."
            )
            reply = (
                f"আমি বুঝতে পেরেছি আপনি {target_med.medicine_name}-এর ডোজ {new_dose} করতে চান। সংরক্ষণ করার আগে দয়া করে নিশ্চিত করুন।"
                if lang == "bn"
                else f"I understood that your dosage for {target_med.medicine_name} changed to {new_dose}. Please confirm before I update your record and Geniffy memory."
            )
            action = VoiceProposedAction(
                action_type="update_visit_medicine",
                summary_text=summary,
                hospital_name=target_visit.hospital_name,
                visit_date=target_visit.visit_date,
                target_visit_id=target_visit.visit_id,
                old_medicine_name=target_med.medicine_name,
                new_medicine_name=target_med.medicine_name,
                new_dosage=new_dose,
            )
        else:
            summary = (
                f"{target_visit.hospital_name}-এর ভিজিট থেকে {target_med.medicine_name} অপসারণ ও মেমোরি সংশোধন করা হবে।"
                if lang == "bn"
                else f"Remove {target_med.medicine_name} from your visit at {target_visit.hospital_name} and correct Geniffy memory."
            )
            reply = (
                f"আমি বুঝতে পেরেছি আপনি আর {target_med.medicine_name} নিচ্ছেন না। এটি রেকর্ড থেকে সংশোধন করার জন্য অনুগ্রহ করে নিশ্চিত করুন।"
                if lang == "bn"
                else f"I understood that you are no longer taking {target_med.medicine_name}. Should I update your medical record and correct this memory?"
            )
            action = VoiceProposedAction(
                action_type="remove_visit_medicine",
                summary_text=summary,
                hospital_name=target_visit.hospital_name,
                visit_date=target_visit.visit_date,
                target_visit_id=target_visit.visit_id,
                old_medicine_name=target_med.medicine_name,
            )

        return VoiceAssistantResponse(
            intent="correction",
            language=lang,
            reply_text=reply,
            requires_confirmation=True,
            proposed_action=action,
            disclaimer=_disclaimer(lang),
        )

    if intent in ("record_allergy", "record_visit"):
        allergies = _extract_allergies(message)
        hospital = _extract_hospital(message)
        diagnosis = _extract_diagnosis(message)
        medicines = _extract_medicines(message)
        tests = _extract_tests(message)

        if intent == "record_allergy" and allergies and not (hospital or diagnosis or medicines or tests):
            joined = ", ".join(allergies)
            summary = (
                f"নতুন অ্যালার্জি সংরক্ষণ: {joined}"
                if lang == "bn"
                else f"Add active allergy: {joined}"
            )
            reply = (
                f"আমি বুঝতে পেরেছি আপনার {joined} অ্যালার্জি আছে। আমি কি এটি আপনার মেডিকেল ইতিহাসে সংরক্ষণ করব?"
                if lang == "bn"
                else f"I understood that you have a {joined} allergy. Should I add this to your medical history?"
            )
            action = VoiceProposedAction(
                action_type="add_allergy",
                summary_text=summary,
                allergies=allergies,
            )
            return VoiceAssistantResponse(
                intent="record_allergy",
                language=lang,
                reply_text=reply,
                requires_confirmation=True,
                proposed_action=action,
                disclaimer=_disclaimer(lang),
            )

        missing_fields: List[str] = []
        if not hospital:
            missing_fields.append("hospital_name")
        if not diagnosis and not medicines and not tests:
            missing_fields.append("diagnosis_or_details")

        # Run safety check against existing patient records before confirmation
        safety_alerts: List[SafetyAlertOut] = []
        if medicines or tests:
            safety_res = run_safety_checks(
                db,
                patient.patient_id,
                candidate_medicines=[m.medicine_name for m in medicines],
                candidate_tests=[t.test_name for t in tests],
            )
            safety_alerts = safety_res.alerts

        parts_en: List[str] = []
        parts_bn: List[str] = []
        if hospital:
            parts_en.append(f"hospital {hospital}")
            parts_bn.append(f"হাসপাতাল: {hospital}")
        if allergies:
            parts_en.append(f"allergy: {', '.join(allergies)}")
            parts_bn.append(f"অ্যালার্জি: {', '.join(allergies)}")
        if diagnosis:
            parts_en.append(f"diagnosis: {diagnosis}")
            parts_bn.append(f"রোগ নির্ণয়: {diagnosis}")
        if medicines:
            parts_en.append(
                f"medicines: {', '.join(m.medicine_name for m in medicines)}"
            )
            parts_bn.append(
                f"ওষুধ: {', '.join(m.medicine_name for m in medicines)}"
            )
        if tests:
            parts_en.append(f"tests: {', '.join(t.test_name for t in tests)}")
            parts_bn.append(f"পরীক্ষা: {', '.join(t.test_name for t in tests)}")

        if not parts_en:
            reply = (
                "ভিজিটটি সংরক্ষণ করতে অনুগ্রহ করে হাসপাতালের নাম এবং ওষুধ বা পরীক্ষার বিবরণ স্পষ্টভাবে বলুন।"
                if lang == "bn"
                else "Please mention the hospital name and any medicines, diagnosis, or tests so I can prepare a confirmation draft."
            )
            return VoiceAssistantResponse(
                intent="record_visit",
                language=lang,
                reply_text=reply,
                requires_confirmation=False,
                disclaimer=_disclaimer(lang),
            )

        summary = (
            "ভিজিট ও তথ্য সংরক্ষণের খসড়া: " + "; ".join(parts_bn)
            if lang == "bn"
            else "Draft record to save: " + "; ".join(parts_en)
        )
        missing_note_en = (
            " Please review or fill any missing hospital/diagnosis details below before confirming."
            if missing_fields
            else " Please confirm before I save this to your CareBridge record."
        )
        missing_note_bn = (
            " সংরক্ষণ করার আগে অনুগ্রহ করে নিচের বিবরণ যাচাই করে নিশ্চিত করুন।"
        )
        reply = (
            f"আমি আপনার বক্তব্য থেকে পেয়েছি — {'; '.join(parts_bn)}।{missing_note_bn}"
            if lang == "bn"
            else f"I understood: {'; '.join(parts_en)}.{missing_note_en}"
        )
        action = VoiceProposedAction(
            action_type="add_visit",
            summary_text=summary,
            hospital_name=hospital,
            visit_date=date.today(),
            diagnosis=diagnosis,
            allergies=allergies,
            medicines=medicines,
            tests=tests,
            missing_fields=missing_fields,
        )
        return VoiceAssistantResponse(
            intent="record_visit",
            language=lang,
            reply_text=reply,
            requires_confirmation=True,
            proposed_action=action,
            safety_alerts=safety_alerts,
            disclaimer=_disclaimer(lang),
        )

    # History / previous visit / allergy / tests / general queries:
    # ALWAYS retrieve contextual memory from Geniffy first (no fake fallback).
    recalled_text = recall(patient.patient_id, reason_for_visit=message)
    facts_context = _format_facts_for_llm(snapshot, recalled_text)
    llm_reply = _ask_groq_voice_reply(
        user_message=message,
        language=lang,
        facts_context=facts_context,
        intent=intent,
    )
    reply_text = llm_reply or _deterministic_history_reply(
        intent=intent,
        language=lang,
        snapshot=snapshot,
        recalled_text=recalled_text,
    )

    return VoiceAssistantResponse(
        intent=intent,
        language=lang,
        reply_text=reply_text,
        requires_confirmation=False,
        recalled_memory_used=True,
        disclaimer=_disclaimer(lang),
    )


def apply_confirmed_voice_action(
    db: Session,
    patient: Patient,
    payload: VoiceConfirmRequest,
) -> VoiceConfirmResponse:
    """
    Persist patient-confirmed medical facts or corrections into SQL and Geniffy memory.
    If confirmed is False, nothing is persisted.
    """
    lang: VoiceLanguage = payload.language
    if not payload.confirmed:
        msg = (
            "বাতিল করা হয়েছে — কোনো চিকিৎসা তথ্য সংরক্ষণ করা হয়নি।"
            if lang == "bn"
            else "Cancelled — no unconfirmed medical information was saved."
        )
        return VoiceConfirmResponse(status="cancelled", message=msg)

    if payload.action_type == "add_allergy":
        saved_allergies: List[str] = []
        created_objs: List[Allergy] = []
        for raw_name in payload.allergies:
            clean = " ".join(raw_name.strip().split())
            if not clean:
                continue
            existing = (
                db.query(Allergy)
                .filter(
                    Allergy.patient_id == patient.patient_id,
                    Allergy.allergy_name.ilike(clean),
                )
                .first()
            )
            if not existing:
                allergy = Allergy(
                    patient_id=patient.patient_id,
                    allergy_name=clean,
                    severity="High",
                    status="active",
                )
                db.add(allergy)
                created_objs.append(allergy)
                saved_allergies.append(clean)
            else:
                saved_allergies.append(existing.allergy_name)

        if not saved_allergies:
            msg = (
                "কোনো বৈধ অ্যালার্জির নাম পাওয়া যায়নি।"
                if lang == "bn"
                else "No valid allergy name was provided to save."
            )
            return VoiceConfirmResponse(status="cancelled", message=msg)

        db.flush()
        for allergy_obj in created_objs:
            remember_allergy(patient.patient_id, allergy_obj)
        db.commit()

        joined = ", ".join(saved_allergies)
        msg = (
            f"অ্যালার্জি ({joined}) আপনার রেকর্ড ও Geniffy মেমোরিতে সংরক্ষিত হয়েছে।"
            if lang == "bn"
            else f"Saved confirmed allergy ({joined}) to your medical record and Geniffy memory."
        )
        return VoiceConfirmResponse(
            status="saved",
            message=msg,
            saved_allergies=saved_allergies,
        )

    if payload.action_type == "add_visit":
        hospital_clean = " ".join((payload.hospital_name or "").strip().split())
        resolved_hospital = hospital_clean or "Patient-reported Visit"
        v_date = payload.visit_date or date.today()

        visit = Visit(
            patient_id=patient.patient_id,
            hospital_name=resolved_hospital,
            visit_date=v_date,
            diagnosis=payload.diagnosis.strip() if payload.diagnosis else None,
            notes="Confirmed via CareBridge voice assistant",
        )
        db.add(visit)
        db.flush()

        for med in payload.medicines:
            clean_med = " ".join(med.medicine_name.strip().split())
            if not clean_med:
                continue
            db.add(
                Medicine(
                    visit_id=visit.visit_id,
                    medicine_name=clean_med,
                    dosage=med.dosage,
                    frequency=med.frequency,
                    duration=med.duration,
                    instructions=med.instructions,
                )
            )

        for test in payload.tests:
            clean_test = " ".join(test.test_name.strip().split())
            if not clean_test:
                continue
            db.add(
                MedicalTest(
                    visit_id=visit.visit_id,
                    test_name=clean_test,
                    test_date=test.test_date or v_date,
                    result=test.result,
                    status=test.status,
                )
            )

        saved_allergies: List[str] = []
        created_allergies: List[Allergy] = []
        for raw_name in payload.allergies:
            clean = " ".join(raw_name.strip().split())
            if not clean:
                continue
            existing = (
                db.query(Allergy)
                .filter(
                    Allergy.patient_id == patient.patient_id,
                    Allergy.allergy_name.ilike(clean),
                )
                .first()
            )
            if not existing:
                allergy = Allergy(
                    patient_id=patient.patient_id,
                    allergy_name=clean,
                    severity="High",
                    status="active",
                )
                db.add(allergy)
                created_allergies.append(allergy)
                saved_allergies.append(clean)
            else:
                saved_allergies.append(existing.allergy_name)

        db.flush()
        safety_res = run_safety_checks(
            db,
            patient.patient_id,
            candidate_medicines=[m.medicine_name for m in payload.medicines],
            candidate_tests=[],
        )

        db.refresh(visit)
        for allergy_obj in created_allergies:
            remember_allergy(patient.patient_id, allergy_obj)
        remember_visit(patient.patient_id, visit, allergy_names=saved_allergies)
        db.commit()

        msg = (
            "নিশ্চিতকৃত ভিজিট এবং সংশ্লিষ্ট তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।"
            if lang == "bn"
            else f"Saved confirmed record ({resolved_hospital}) to CareBridge and Geniffy memory."
        )
        return VoiceConfirmResponse(
            status="saved",
            message=msg,
            saved_visit_id=visit.visit_id,
            saved_allergies=saved_allergies,
            safety_alerts=safety_res.alerts,
        )

    # Medicine correction actions
    if not payload.target_visit_id:
        raise ValueError("target_visit_id is required to correct a visit medicine.")

    visit = (
        db.query(Visit)
        .filter(
            Visit.visit_id == payload.target_visit_id,
            Visit.patient_id == patient.patient_id,
        )
        .first()
    )
    if not visit:
        raise LookupError("Target visit record not found.")

    old_name = (payload.old_medicine_name or "").strip()
    target_med = next(
        (m for m in visit.medicines if m.medicine_name.lower() == old_name.lower()),
        None,
    )
    if not target_med:
        raise LookupError("Target medicine not found in visit.")

    if payload.action_type == "remove_visit_medicine":
        removed_name = target_med.medicine_name
        db.delete(target_med)
        db.flush()
        db.refresh(visit)
        update_visit_memory(patient.patient_id, visit, removed_medicines=[removed_name])
        db.commit()

        msg = (
            f"{removed_name} আপনার ভিজিট থেকে অপসারণ ও মেমোরি সংশোধন করা হয়েছে।"
            if lang == "bn"
            else f"Removed {removed_name} from visit and corrected Geniffy memory."
        )
        return VoiceConfirmResponse(
            status="corrected",
            message=msg,
            saved_visit_id=visit.visit_id,
        )

    # update_visit_medicine
    old_label = target_med.medicine_name
    if payload.new_medicine_name and payload.new_medicine_name.strip():
        target_med.medicine_name = payload.new_medicine_name.strip()
    if payload.new_dosage is not None:
        target_med.dosage = payload.new_dosage.strip() or None

    db.flush()
    db.refresh(visit)
    correct_matching_memories(
        patient.patient_id,
        [old_label],
        f"Correction for visit on {visit.visit_date.isoformat()} at {visit.hospital_name}: "
        f"{target_med.medicine_name} dosage updated to {target_med.dosage or 'unspecified'}.",
    )
    remember_visit(patient.patient_id, visit)
    db.commit()

    msg = (
        f"{target_med.medicine_name}-এর তথ্য হালনাগাদ ও মেমোরি সংশোধন করা হয়েছে।"
        if lang == "bn"
        else f"Updated {target_med.medicine_name} ({target_med.dosage or 'updated'}) and corrected Geniffy memory."
    )
    return VoiceConfirmResponse(
        status="corrected",
        message=msg,
        saved_visit_id=visit.visit_id,
    )


_AUDIO_EXT_TO_MIME: Dict[str, str] = {
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
    ".oga": "audio/ogg",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".mpeg": "audio/mpeg",
    ".mpga": "audio/mpeg",
    ".mp4": "audio/mp4",
    ".m4a": "audio/mp4",
    ".flac": "audio/flac",
}

_ALLOWED_AUDIO_MIMES = {
    "audio/webm": ".webm",
    "video/webm": ".webm",
    "audio/ogg": ".ogg",
    "application/ogg": ".ogg",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/mp4": ".mp4",
    "video/mp4": ".mp4",
    "audio/m4a": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/flac": ".flac",
    "audio/x-flac": ".flac",
}


class VoiceTranscriptionError(Exception):
    """Raised when audio validation or Groq Whisper transcription fails."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


def _normalize_audio_mime_and_ext(
    filename: str, content_type: str
) -> Tuple[str, str]:
    base_mime = (content_type or "").split(";", 1)[0].strip().lower()
    ext = Path(filename or "").suffix.lower()

    if base_mime in _ALLOWED_AUDIO_MIMES:
        resolved_ext = ext if ext in _AUDIO_EXT_TO_MIME else _ALLOWED_AUDIO_MIMES[base_mime]
        return base_mime, resolved_ext

    if (not base_mime or base_mime == "application/octet-stream") and ext in _AUDIO_EXT_TO_MIME:
        return _AUDIO_EXT_TO_MIME[ext], ext

    raise VoiceTranscriptionError(
        "Unsupported audio format. Please record or upload WebM, OGG, WAV, MP3, MP4, M4A, or FLAC audio.",
        status_code=400,
    )


def transcribe_voice_bytes(
    *,
    filename: str,
    content_type: str,
    raw_bytes: bytes,
    language: VoiceLanguage,
) -> VoiceTranscribeResponse:
    """
    Validate uploaded microphone audio, store only in a short-lived temp file,
    transcribe via Groq's official OpenAI-compatible Whisper API, and always delete
    the temporary file immediately afterward.
    """
    settings = get_settings()
    if not settings.voice_assistant_enabled or not settings.voice_transcription_enabled:
        raise VoiceTranscriptionError(
            "Voice transcription is disabled in server configuration.",
            status_code=503,
        )
    if not settings.has_groq_key():
        raise VoiceTranscriptionError(
            "Groq API key is not configured on the backend for voice transcription.",
            status_code=503,
        )

    if not raw_bytes:
        raise VoiceTranscriptionError(
            "Audio recording is empty. Please speak into the microphone before stopping.",
            status_code=400,
        )
    if len(raw_bytes) > settings.voice_max_upload_bytes:
        raise VoiceTranscriptionError(
            f"Audio recording exceeds the {settings.voice_max_upload_mb} MB upload limit.",
            status_code=413,
        )

    mime_type, suffix = _normalize_audio_mime_and_ext(filename, content_type)
    temp_path: Optional[Path] = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(raw_bytes)
            temp_path = Path(tmp.name)

        safe_name = Path(filename or f"voice{suffix}").name or f"voice{suffix}"
        headers = {"Authorization": f"Bearer {settings.groq_api_key}"}

        with open(temp_path, "rb") as audio_fp:
            files = {"file": (safe_name, audio_fp, mime_type)}
            data = {
                "model": settings.groq_transcription_model,
                "language": language,
                "response_format": "verbose_json",
            }
            with httpx.Client(timeout=45.0) as client:
                resp = client.post(
                    "https://api.groq.com/openai/v1/audio/transcriptions",
                    headers=headers,
                    files=files,
                    data=data,
                )

        if resp.status_code >= 400:
            logger.warning("Groq transcription returned status %s", resp.status_code)
            if resp.status_code in (401, 403):
                raise VoiceTranscriptionError(
                    "Speech transcription authentication failed on the backend.",
                    status_code=502,
                )
            if resp.status_code == 429:
                raise VoiceTranscriptionError(
                    "Speech transcription service is rate limited right now. Please try again shortly.",
                    status_code=503,
                )
            raise VoiceTranscriptionError(
                "Speech transcription failed on the audio provider.",
                status_code=502,
            )

        body = resp.json()
        transcript = " ".join(str(body.get("text") or "").split())
        if not transcript:
            raise VoiceTranscriptionError(
                "No clear speech was detected in the recording. Please try speaking again or type your message.",
                status_code=400,
            )

        detected_lang = body.get("language")
        duration = body.get("duration")
        return VoiceTranscribeResponse(
            transcript=transcript,
            language=language,
            detected_language=str(detected_lang) if detected_lang else language,
            model=settings.groq_transcription_model,
            duration_seconds=float(duration) if isinstance(duration, (int, float)) else None,
        )
    except VoiceTranscriptionError:
        raise
    except httpx.TimeoutException as exc:
        logger.warning("Groq Whisper transcription timed out: %s", exc)
        raise VoiceTranscriptionError(
            "Speech transcription timed out. Please try a shorter recording or type your message.",
            status_code=504,
        ) from exc
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        logger.warning("Groq Whisper transcription request failed: %s", exc)
        raise VoiceTranscriptionError(
            "Could not reach the speech transcription service. Please try again or type your message.",
            status_code=502,
        ) from exc
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)
