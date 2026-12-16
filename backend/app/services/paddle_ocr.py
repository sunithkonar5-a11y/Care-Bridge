import base64
from io import BytesIO
from pathlib import Path
from typing import Tuple

import httpx
from PIL import Image, UnidentifiedImageError

from app.config import get_settings


ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".pdf"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "application/pdf"}


class OCRServiceError(Exception):
    """Raised when document validation or PaddleOCR processing fails."""


def validate_upload_file(filename: str, content_type: str, data: bytes) -> str:
    """Validate file extension, mime type, size, and image/PDF header."""
    settings = get_settings()
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise OCRServiceError("Unsupported file format. Allowed: JPG, JPEG, PNG, PDF.")

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES:
        raise OCRServiceError("Unsupported MIME type. Allowed: JPG, JPEG, PNG, PDF.")

    if len(data) == 0:
        raise OCRServiceError("Uploaded file is empty.")

    if len(data) > settings.max_upload_bytes:
        raise OCRServiceError(
            f"File exceeds maximum allowed size of {settings.max_upload_size_mb} MB."
        )

    if ext == ".pdf":
        if not data.startswith(b"%PDF"):
            raise OCRServiceError("Invalid PDF document header.")
        return "application/pdf"

    # Validate raster image with Pillow
    try:
        with Image.open(BytesIO(data)) as img:
            img.verify()
    except (UnidentifiedImageError, Exception) as exc:
        raise OCRServiceError("Invalid or corrupted image file.") from exc

    return "image/png" if ext == ".png" else "image/jpeg"


def extract_text_with_paddleocr(file_path: str, mime_type: str) -> Tuple[str, str]:
    """
    Send the uploaded prescription to PaddleOCR Official API if configured,
    or return a realistic demo OCR transcript when running in local demo mode.
    Returns (extracted_text, provider_label).
    """
    settings = get_settings()
    path = Path(file_path)
    if not path.exists():
        raise OCRServiceError("Stored prescription file could not be found.")

    raw_bytes = path.read_bytes()

    if settings.has_paddleocr_key():
        encoded = base64.b64encode(raw_bytes).decode("ascii")
        headers = {
            "Authorization": f"Bearer {settings.paddleocr_access_token}",
            "Content-Type": "application/json",
        }
        payload = {
            "file": encoded,
            "fileType": 0 if mime_type == "application/pdf" else 1,
            "useDocOrientationClassify": False,
            "useDocUnwarping": False,
            "useTextlineOrientation": False,
        }
        try:
            with httpx.Client(timeout=30.0) as client:
                resp = client.post(settings.paddleocr_api_url, json=payload, headers=headers)
                resp.raise_for_status()
                body = resp.json()
        except httpx.HTTPError as exc:
            raise OCRServiceError(f"PaddleOCR API request failed: {exc}") from exc

        text = _parse_paddleocr_response(body)
        if not text.strip():
            raise OCRServiceError("PaddleOCR returned no readable text for this document.")
        return text, "paddleocr-official-api"

    # Deterministic local demo fallback so MVP works cleanly without external keys
    return _demo_ocr_fallback(path.name, raw_bytes), "paddleocr-demo-fallback"


def _parse_paddleocr_response(body: dict) -> str:
    """Extract text lines from PaddleOCR API JSON response shapes."""
    result = body.get("result") or body.get("data") or body
    lines = []

    if isinstance(result, dict):
        ocr_results = result.get("ocrResults") or result.get("results") or []
        for page in ocr_results:
            pruned = page.get("prunedResult") if isinstance(page, dict) else None
            if isinstance(pruned, dict) and isinstance(pruned.get("rec_texts"), list):
                lines.extend(str(t) for t in pruned["rec_texts"] if t)
            elif isinstance(page, dict) and isinstance(page.get("text"), str):
                lines.append(page["text"])
        if not lines and isinstance(result.get("text"), str):
            lines.append(result["text"])
    elif isinstance(result, list):
        for item in result:
            if isinstance(item, dict) and item.get("text"):
                lines.append(str(item["text"]))
            elif isinstance(item, str):
                lines.append(item)

    return "\n".join(lines).strip()


def _demo_ocr_fallback(filename: str, raw_bytes: bytes) -> str:
    lower = filename.lower()
    if "penicillin" in lower or "amox" in lower or "clash" in lower:
        return (
            "SSKM Hospital - Outpatient Department\n"
            "Patient: Mr. Rahman | Date: 2025-05-09\n"
            "Dr. A. Chatterjee (MD Medicine)\n"
            "Diagnosis: Acute Tonsillitis / Fever\n"
            "Rx:\n"
            "1. Amoxicillin (Penicillin group) 500 mg - Twice daily for 5 days\n"
            "2. Paracetamol 500 mg - SOS for fever\n"
            "Tests Ordered: HbA1c, CBC Blood Test\n"
            "Follow-up: After 1 week"
        )
    if "diabetes" in lower or "hba1c" in lower:
        return (
            "Private Hospital - Endocrine Clinic\n"
            "Patient: Mr. Rahman | Date: 2025-04-28\n"
            "Dr. S. Sen\n"
            "Diagnosis: Type 2 Diabetes Follow-up\n"
            "Rx:\n"
            "1. Metformin 500 mg - Twice daily after meals - 30 days\n"
            "2. Atorvastatin 10 mg - Once nightly - 30 days\n"
            "Tests Ordered: HbA1c, Lipid Profile\n"
            "Follow-up: 1 month"
        )
    # Check if text file bytes embedded for testing
    if raw_bytes[:200].isascii() and b"Diagnosis:" in raw_bytes:
        return raw_bytes.decode("utf-8", errors="ignore")

    return (
        "SSKM Hospital - General Medicine\n"
        "Patient: Mr. Rahman | Date: 2025-04-25\n"
        "Dr. R. Mukherjee\n"
        "Diagnosis: Viral fever\n"
        "Rx:\n"
        "1. Paracetamol 500 mg - 1 tab when feverish (As written) - 5 days\n"
        "2. Cetirizine 10 mg - 1 tab at bedtime - 5 days\n"
        "Tests Ordered: Complete Blood Count (Blood test)\n"
        "Allergy Noted: Penicillin\n"
        "Follow-up: In 1 month (as advised by doctor)"
    )
