from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from geniffy import GeniffyError
from sqlalchemy.orm import Session

from app.auth import get_current_patient
from app.database import get_db
from app.models import Patient
from app.schemas import MemoryResponse
from app.services.memory import delete_patient_memory, retrieve_patient_memory

router = APIRouter(prefix="/memory", tags=["memory"])


@router.get("", response_model=MemoryResponse)
def get_memory(
    query: Optional[str] = Query(default=None, description="Context query, e.g. 'Fever again'"),
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    return retrieve_patient_memory(db, current_patient.patient_id, query=query)


@router.delete("")
def forget_memory(
    wipe_records: bool = Query(
        default=False,
        description="When true, also deletes stored SQLite visit and allergy records ('Forget Me').",
    ),
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    try:
        removed = delete_patient_memory(db, current_patient.patient_id, wipe_records=wipe_records)
    except GeniffyError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to delete Geniffy memory space: {exc}",
        ) from exc
    return {
        "status": "deleted",
        "memories_removed": removed,
        "records_wiped": wipe_records,
    }
