from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.auth import get_current_patient
from app.config import get_settings
from app.database import get_db
from app.models import Patient
from app.schemas import (
    VoiceAssistantRequest,
    VoiceAssistantResponse,
    VoiceConfirmRequest,
    VoiceConfirmResponse,
    VoiceLanguage,
    VoiceTranscribeResponse,
)
from app.services.memory import MemoryServiceError
from app.services.voice_assistant import (
    VoiceTranscriptionError,
    apply_confirmed_voice_action,
    process_voice_message,
    transcribe_voice_bytes,
)

router = APIRouter(prefix="/api/voice", tags=["voice"])


@router.post("/transcribe", response_model=VoiceTranscribeResponse)
async def transcribe_voice_audio(
    file: UploadFile = File(...),
    language: VoiceLanguage = Form("en"),
    current_patient: Patient = Depends(get_current_patient),
):
    del current_patient
    raw_bytes = await file.read()
    try:
        return transcribe_voice_bytes(
            filename=file.filename or "recording.webm",
            content_type=file.content_type or "",
            raw_bytes=raw_bytes,
            language=language,
        )
    except VoiceTranscriptionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/assistant", response_model=VoiceAssistantResponse)
def voice_assistant(
    payload: VoiceAssistantRequest,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    if not get_settings().voice_assistant_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Voice assistant is disabled in server configuration.",
        )
    try:
        return process_voice_message(db, current_patient, payload)
    except MemoryServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Geniffy memory service failed: {exc}",
        ) from exc


@router.post("/confirm", response_model=VoiceConfirmResponse)
def confirm_voice_action(
    payload: VoiceConfirmRequest,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    if not get_settings().voice_assistant_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Voice assistant is disabled in server configuration.",
        )
    try:
        return apply_confirmed_voice_action(db, current_patient, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except MemoryServiceError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Geniffy memory service failed: {exc}",
        ) from exc
