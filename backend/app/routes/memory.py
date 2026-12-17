from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import get_current_patient
from app.database import get_db
from app.models import Patient
from app.routes.patients import forget_patient_completely
from app.schemas import MemoryResponse
from app.services.memory import MemoryServiceError, forget, list_memories

router = APIRouter(prefix="/memory", tags=["memory"])


@router.get("", response_model=MemoryResponse)
def get_memory(
    query: Optional[str] = Query(default=None, description="Context query, e.g. 'Fever again'"),
    current_patient: Patient = Depends(get_current_patient),
):
    try:
        return list_memories(current_patient.patient_id, query=query)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.delete("")
def forget_memory(
    wipe_records: bool = Query(
        default=False,
        description="When true, executes full 'Forget Me' across Geniffy, files, sessions, and patient records.",
    ),
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    try:
        if wipe_records:
            forget_patient_completely(db, current_patient)
        else:
            forget(current_patient.patient_id)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return {
        "status": "deleted",
        "records_wiped": wipe_records,
    }
