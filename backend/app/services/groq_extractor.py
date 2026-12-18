import base64
from io import BytesIO
import json
import logging
from pathlib import Path
import re
from typing import Any, Dict, List, Optional

import httpx
from PIL import Image, ImageOps

from app.config import get_settings
from app.schemas import ExtractedMedicine, ExtractedPrescriptionData, ExtractedTest

logger = logging.getLogger(__name__)
_IMAGE_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png"}
_IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png"}


class GroqExtractionError(Exception):
    """Raised when Groq extraction fails."""


SYSTEM_PROMPT = """You are a medical record structuring assistant for CareBridge.
Extract structured medical fields strictly from what is written in the prescription.
Rules:
1. Use only what is written. Never guess a drug name or dose. Use null and list it in unclear if unsure.
2. Never invent a hospital name, doctor name, date, or diagnosis. Return null if unreadable or missing.
3. Mark tests as "ordered" unless results are explicitly shown ("completed").
4. Output ONLY valid JSON matching this schema:
{
  "hospital_name": string | null,
  "doctor_name": string | null,
  "date": "YYYY-MM-DD" | null,
  "diagnosis": string | null,
  "medicines": [
    {
      "name": string,
      "dose": string | null,
      "frequency": string | null,
      "duration": string | null
    }
  ],
  "tests": [string | {"name": string, "status": "ordered" | "completed" | "cancelled", "result": string | null}],
  "allergies": [string],
  "follow_up": string | null,
  "unclear": [string]
}"""

VISION_PROMPT = """You are reading a prescription photo together with noisy OCR text for CareBridge.
Use only what is written. Never guess a drug name or dose. Use null and list it in unclear if unsure.
Inspect the printed clinic/hospital header, doctor signature/stamp, date, diagnosis, medicines, tests, allergies, and follow-up in BOTH the image and the OCR text.
Output ONLY valid JSON matching this exact schema:
{
  "hospital_name": string | null,
  "doctor_name": string | null,
  "date": "YYYY-MM-DD" | null,
  "diagnosis": string | null,
  "medicines": [
    {
      "name": string,
      "dose": string | null,
      "frequency": string | null,
      "duration": string | null
    }
  ],
  "tests": [string | {"name": string, "status": "ordered" | "completed" | "cancelled", "result": string | null}],
  "allergies": [string],
  "follow_up": string | null,
  "unclear": [string]
}"""


def _is_image_document(file_path: Optional[str], mime_type: Optional[str]) -> bool:
    if mime_type and mime_type.lower() in _IMAGE_MIME_TYPES:
        return True
    if file_path and Path(file_path).suffix.lower() in _IMAGE_SUFFIXES:
        return True
    return False


def _encode_image_data_url(file_path: str, max_side: int = 1600) -> str:
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"Prescription image not found: {path.name}")
    with Image.open(path) as img:
        oriented = ImageOps.exif_transpose(img)
        if oriented.mode not in ("RGB", "L"):
            oriented = oriented.convert("RGB")
        elif oriented.mode == "L":
            oriented = oriented.convert("RGB")
        w, h = oriented.size
        if max(w, h) > max_side:
            oriented.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        buf = BytesIO()
        oriented.save(buf, format="JPEG", quality=85, optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


def _normalize_groq_json(raw: Dict[str, Any]) -> ExtractedPrescriptionData:
    """
    Normalize either Vision JSON schema ({date, dose, allergies, unclear})
    or legacy ExtractedPrescriptionData schema ({prescription_date, dosage, allergies_mentioned, uncertain_fields}).
    """
    raw_meds = raw.get("medicines") or []
    normalized_meds = []
    for item in raw_meds:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        if not name or not str(name).strip():
            continue
        dosage = item.get("dosage") if item.get("dosage") is not None else item.get("dose")
        normalized_meds.append(
            {
                "name": str(name).strip(),
                "dosage": dosage,
                "frequency": item.get("frequency"),
                "duration": item.get("duration"),
                "instructions": item.get("instructions"),
                "verification_required": bool(item.get("verification_required", True)),
            }
        )

    raw_tests = raw.get("tests") or []
    normalized_tests = []
    for item in raw_tests:
        if isinstance(item, str) and item.strip():
            normalized_tests.append({"name": item.strip(), "status": "ordered", "result": None})
        elif isinstance(item, dict) and item.get("name"):
            normalized_tests.append(
                {
                    "name": str(item["name"]).strip(),
                    "status": item.get("status") or "ordered",
                    "result": item.get("result"),
                }
            )

    raw_allergies = raw.get("allergies_mentioned")
    if raw_allergies is None:
        raw_allergies = raw.get("allergies") or []

    raw_uncertain = raw.get("uncertain_fields")
    if raw_uncertain is None:
        raw_uncertain = raw.get("unclear") or []

    normalized = {
        "patient_name": raw.get("patient_name"),
        "hospital_name": raw.get("hospital_name"),
        "doctor_name": raw.get("doctor_name"),
        "prescription_date": raw.get("prescription_date")
        if raw.get("prescription_date") is not None
        else raw.get("date"),
        "diagnosis": raw.get("diagnosis"),
        "medicines": normalized_meds,
        "tests": normalized_tests,
        "follow_up": raw.get("follow_up"),
        "allergies_mentioned": [str(a).strip() for a in raw_allergies if str(a).strip()],
        "uncertain_fields": [str(u).strip() for u in raw_uncertain if str(u).strip()],
    }
    return ExtractedPrescriptionData.model_validate(normalized)


def _call_groq_chat(
    *,
    api_key: str,
    model: str,
    messages: List[Dict[str, Any]],
    timeout_seconds: float = 25.0,
) -> ExtractedPrescriptionData:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": messages,
    }
    timeout = httpx.Timeout(timeout_seconds, connect=8.0)
    with httpx.Client(timeout=timeout) as client:
        resp = client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers=headers,
            json=payload,
        )
        resp.raise_for_status()
        content = resp.json()["choices"][0]["message"]["content"]
        raw_json = json.loads(content)
        if not isinstance(raw_json, dict):
            raise ValueError("Groq response JSON is not an object.")
        return _normalize_groq_json(raw_json)


def extract_structured_prescription(
    ocr_text: str,
    file_path: Optional[str] = None,
    mime_type: Optional[str] = None,
) -> ExtractedPrescriptionData:
    """
    Use Groq Vision (image + OCR text) when an image document and GROQ_VISION_MODEL are available,
    falling back cleanly to the OCR-text-only Groq path if vision fails (or for PDFs).
    """
    settings = get_settings()
    if not ocr_text or not ocr_text.strip():
        raise GroqExtractionError("Cannot extract fields from empty OCR text.")

    if settings.has_groq_key():
        if file_path and _is_image_document(file_path, mime_type) and settings.has_groq_vision_model():
            try:
                data_url = _encode_image_data_url(file_path)
                vision_messages = [
                    {"role": "system", "content": VISION_PROMPT},
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": (
                                    "Extract structured fields from this prescription image and OCR text.\n\n"
                                    f"OCR Prescription Text:\n{ocr_text}"
                                ),
                            },
                            {
                                "type": "image_url",
                                "image_url": {"url": data_url},
                            },
                        ],
                    },
                ]
                return _call_groq_chat(
                    api_key=settings.groq_api_key,
                    model=settings.groq_vision_model,
                    messages=vision_messages,
                )
            except (httpx.HTTPError, OSError, KeyError, json.JSONDecodeError, ValueError) as exc:
                logger.warning(
                    "Groq vision extraction failed (%s); falling back to OCR text extraction.",
                    type(exc).__name__,
                )

        text_messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"OCR Prescription Text:\n\n{ocr_text}"},
        ]
        try:
            return _call_groq_chat(
                api_key=settings.groq_api_key,
                model=settings.groq_model,
                messages=text_messages,
            )
        except httpx.TimeoutException as exc:
            raise GroqExtractionError("Groq extraction timed out. Please try again.") from exc
        except (httpx.HTTPError, KeyError, json.JSONDecodeError, ValueError) as exc:
            raise GroqExtractionError(f"Groq API extraction failed: {exc}") from exc

    return _rule_based_extract(ocr_text)


def _rule_based_extract(ocr_text: str) -> ExtractedPrescriptionData:
    """Deterministic fallback parser for local demo/testing without Groq API key."""
    lines = [line.strip() for line in ocr_text.splitlines() if line.strip()]
    hospital_name = None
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
        if line.lower().startswith("hospital:") or line.lower().startswith("clinic:"):
            val = line.split(":", 1)[1].strip()
            if val:
                hospital_name = val
        elif " - " in line and "date:" in line.lower() and not hospital_name:
            candidate = line.split("-", 1)[0].strip()
            if candidate:
                hospital_name = candidate
        if "Patient:" in line:
            m = re.search(r"Patient:\s*([^|]+)", line, re.IGNORECASE)
            if m:
                patient_name = m.group(1).strip()
        if "Date:" in line:
            m = re.search(r"Date:\s*(\d{4}-\d{2}-\d{2})", line)
            if m:
                prescription_date = m.group(1)
        if line.startswith("Dr.") or line.lower().startswith("doctor:"):
            doctor_name = (
                line.split(":", 1)[1].strip()
                if line.lower().startswith("doctor:")
                else line.split("(")[0].strip()
            )
        if line.lower().startswith("diagnosis:"):
            diagnosis = line.split(":", 1)[1].strip() or None
        if line.lower().startswith("follow-up:") or line.lower().startswith("follow up:"):
            follow_up = line.split(":", 1)[1].strip() or None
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
            frequency = parts[1] if len(parts) > 1 and parts[1] else None
            duration = parts[2] if len(parts) > 2 and parts[2] else None
            uncertain = False
            if not dosage or not frequency or (frequency and "as written" in frequency.lower()):
                uncertain = True
                uncertain_fields.append(f"medicine:{name}")
            medicines.append(
                ExtractedMedicine(
                    name=name,
                    dosage=dosage,
                    frequency=frequency,
                    duration=duration,
                    verification_required=uncertain or True,
                )
            )

    if not hospital_name:
        uncertain_fields.append("hospital_name")
    if not doctor_name:
        uncertain_fields.append("doctor_name")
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
