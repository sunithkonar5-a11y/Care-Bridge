import logging
from io import BytesIO
from pathlib import Path
from typing import List, Tuple

from paddleocr import PaddleOCRAPIError, PaddleOCRClient
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import get_settings


logger = logging.getLogger(__name__)

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".pdf"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "application/pdf"}
MAX_IMAGE_LONGEST_SIDE = 1600
OCR_REQUEST_TIMEOUT_SECONDS = 45.0
OCR_POLL_TIMEOUT_SECONDS = 60.0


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


def resize_prescription_image(
    data: bytes,
    mime_type: str,
    max_side: int = MAX_IMAGE_LONGEST_SIDE,
) -> Tuple[bytes, bool]:
    """
    Auto-orient and downscale large raster prescription photos so the longest side
    is at most `max_side` px (default ~1600 px) before OCR and vision extraction.
    """
    if mime_type == "application/pdf":
        return data, False

    try:
        with Image.open(BytesIO(data)) as img:
            oriented = ImageOps.exif_transpose(img)
            width, height = oriented.size
            if max(width, height) <= max_side and img is oriented:
                return data, False

            resized = max(width, height) > max_side
            if resized:
                oriented.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)

            out = BytesIO()
            if mime_type == "image/png":
                if oriented.mode not in ("RGB", "RGBA", "L"):
                    oriented = oriented.convert("RGB")
                oriented.save(out, format="PNG", optimize=True)
            else:
                if oriented.mode != "RGB":
                    oriented = oriented.convert("RGB")
                oriented.save(out, format="JPEG", quality=88, optimize=True)
            return out.getvalue(), resized or (oriented is not img)
    except Exception:
        return data, False


def extract_text_with_paddleocr(file_path: str, mime_type: str) -> Tuple[str, str]:
    """
    Extract prescription text using the official PaddleOCRClient SDK.
    Raises OCRServiceError on missing credentials, API errors, timeouts, or empty text.
    """
    del mime_type  # PaddleOCRClient detects PDF vs image from file_path
    settings = get_settings()
    path = Path(file_path)
    if not path.exists():
        raise OCRServiceError("Stored prescription file could not be found.")

    if not settings.has_paddleocr_key():
        raise OCRServiceError(
            "PaddleOCR is not configured. Set PADDLEOCR_ACCESS_TOKEN in backend/.env."
        )

    try:
        client = PaddleOCRClient(
            token=settings.paddleocr_access_token,
            request_timeout=OCR_REQUEST_TIMEOUT_SECONDS,
            poll_timeout=OCR_POLL_TIMEOUT_SECONDS,
        )
    except TypeError:
        client = PaddleOCRClient(token=settings.paddleocr_access_token)
    try:
        result = client.ocr(file_path=str(path))
    except TimeoutError as exc:
        logger.warning("PaddleOCR request timed out for %s", path.name)
        raise OCRServiceError("PaddleOCR timed out while reading this prescription. Please try again.") from exc
    except PaddleOCRAPIError as exc:
        logger.exception("PaddleOCR API error while processing %s", path.name)
        raise OCRServiceError(f"PaddleOCR API error: {exc}") from exc
    except Exception as exc:
        logger.exception("Unexpected PaddleOCR error while processing %s", path.name)
        raise OCRServiceError(f"PaddleOCR processing failed: {exc}") from exc
    finally:
        close_fn = getattr(client, "close", None)
        if callable(close_fn):
            close_fn()

    lines: List[str] = []
    for page in getattr(result, "pages", []) or []:
        pruned = getattr(page, "pruned_result", None)
        if isinstance(pruned, dict):
            rec_texts = pruned.get("rec_texts") or []
        else:
            rec_texts = getattr(pruned, "rec_texts", None) or []
        for text in rec_texts:
            cleaned = str(text).strip()
            if cleaned:
                lines.append(cleaned)

    extracted_text = "\n".join(lines).strip()
    if not extracted_text:
        raise OCRServiceError("PaddleOCR returned no readable text for this document.")

    return extracted_text, "paddleocr-sdk"
