import json
import re
from typing import List

import httpx

from app.config import get_settings
from app.schemas import ExtractedMedicine, ExtractedPrescriptionData, ExtractedTest


class GroqExtractionError(Exception):
    """Raised when Groq extraction fails."""


SYSTEM_PROMPT = """You are a medical record structuring assistant for CareBridge.
Extract structured medical fields strictly from the provided OCR prescription text.
Rules:
1. Never invent a medicine name, dosage, or diagnosis that is not present in the text.
2. If any field is ambiguous or abbreviated (e.g., handwritten/unclear dosage or 'As written'), add its field name to "uncertain_fields" and set "verification_required": true.
3. Mark tests as "ordered" unless results are explicitly shown ("completed").
4. Output ONLY valid JSON matching this schema:
{
  "patient_name": string | null,
  "hospital_name": string | null,
  "doctor_name": string | null,
  "prescription_date": "YYYY-MM-DD" | null,
  "diagnosis": string | null,
  "medicines": [
    {
      "name": string,
      "dosage": string | null,
      "frequency": string | null,
      "duration": string | null,
      "instructions": string | null,
      "verification_required": boolean
    }
  ],
  "tests": [
    {
      "name": string,
      "status": "ordered" | "completed" | "cancelled",
      "result": string | null
    }
  ],
  "follow_up": string | null,
  "allergies_mentioned": [string],
  "uncertain_fields": [string]
}"""


def extract_structured_prescription(ocr_text: str) -> ExtractedPrescriptionData:
    """
    Use Groq API when configured, otherwise parse OCR text with deterministic rules.
    """
    settings = get_settings()
    if not ocr_text or not ocr_text.strip():
        raise GroqExtractionError("Cannot extract fields from empty OCR text.")

    if settings.has_groq_key():
        headers = {
            "Authorization": f"Bearer {settings.groq_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": settings.groq_model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"OCR Prescription Text:\n\n{ocr_text}"},
            ],
        }
        try:
            with httpx.Client(timeout=30.0) as client:
                resp = client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers=headers,
                    json=payload,
                )
                resp.raise_for_status()
                content = resp.json()["choices"][0]["message"]["content"]
                raw_json = json.loads(content)
                return ExtractedPrescriptionData.model_validate(raw_json)
        except (httpx.HTTPError, KeyError, json.JSONDecodeError, ValueError) as exc:
            raise GroqExtractionError(f"Groq API extraction failed: {exc}") from exc

    return _rule_based_extract(ocr_text)


def _rule_based_extract(ocr_text: str) -> ExtractedPrescriptionData:
    """Deterministic fallback parser for local demo/testing without Groq API key."""
    lines = [line.strip() for line in ocr_text.splitlines() if line.strip()]
    hospital_name = lines[0].split("-")[0].strip() if lines else None

    patient_name = None
    doctor_name = None
    prescription_date = None
    diagnosis = None
    follow_up = None
    allergies: List[str] = []
    medicines: List[ExtractedMedicine] = []
    tests: List[ExtractedTest] = []
    uncertain_fields: List[str] = []

    for line in lines:
        if "Patient:" in line:
            m = re.search(r"Patient:\s*([^|]+)", line, re.IGNORECASE)
            if m:
                patient_name = m.group(1).strip()
        if "Date:" in line:
            m = re.search(r"Date:\s*(\d{4}-\d{2}-\d{2})", line)
            if m:
                prescription_date = m.group(1)
        if line.startswith("Dr."):
            doctor_name = line.split("(")[0].strip()
        if line.lower().startswith("diagnosis:"):
            diagnosis = line.split(":", 1)[1].strip()
        if line.lower().startswith("follow-up:") or line.lower().startswith("follow up:"):
            follow_up = line.split(":", 1)[1].strip()
        if line.lower().startswith("allergy"):
            val = line.split(":", 1)[1].strip()
            if val:
                allergies.extend([a.strip() for a in val.split(",") if a.strip()])
        if line.lower().startswith("tests ordered:") or line.lower().startswith("tests:"):
            raw_tests = line.split(":", 1)[1].strip()
            for t in raw_tests.split(","):
                name = t.strip()
                if name:
                    tests.append(ExtractedTest(name=name, status="ordered"))
        if re.match(r"^\d+\.\s+", line):
            med_line = re.sub(r"^\d+\.\s+", "", line)
            parts = [p.strip() for p in med_line.split("-")]
            name_dosage = parts[0]
            dosage_match = re.search(r"(\d+\s*(?:mg|mcg|ml|g))", name_dosage, re.IGNORECASE)
            dosage = dosage_match.group(1) if dosage_match else None
            name = (
                name_dosage[: dosage_match.start()].strip()
                if dosage_match
                else name_dosage
            )
            frequency = parts[1] if len(parts) > 1 else None
            duration = parts[2] if len(parts) > 2 else None
            uncertain = False
            if not dosage or (frequency and "as written" in frequency.lower()):
                uncertain = True
                uncertain_fields.append(f"medicine:{name}")
            medicines.append(
                ExtractedMedicine(
                    name=name,
                    dosage=dosage,
                    frequency=frequency,
                    duration=duration,
                    verification_required=True if uncertain or True else True,
                )
            )

    if not diagnosis:
        uncertain_fields.append("diagnosis")
    if not prescription_date:
        uncertain_fields.append("prescription_date")

    return ExtractedPrescriptionData(
        patient_name=patient_name,
        hospital_name=hospital_name,
        doctor_name=doctor_name,
        prescription_date=prescription_date,
        diagnosis=diagnosis,
        medicines=medicines,
        tests=tests,
        follow_up=follow_up,
        allergies_mentioned=allergies,
        uncertain_fields=uncertain_fields,
    )
