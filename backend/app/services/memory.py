from datetime import datetime, timezone
from typing import Dict, List, Optional

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Allergy, MedicalTest, Medicine, Patient, Visit
from app.schemas import MemoryEntryOut, MemoryResponse


# In-process memory sync store keyed by patient_id (acts as local cache / fallback
# when GENIFFY_API_KEY is not configured, and stays strictly synced with SQLite).
_LOCAL_MEMORY_STORE: Dict[int, List[MemoryEntryOut]] = {}
_DELETED_MEMORY_PATIENTS: set[int] = set()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def sync_patient_memory(db: Session, patient_id: int) -> None:
    """
    Rebuild contextual memory entries for a patient from verified SQLite records
    and push to Geniffy when configured.
    """
    _DELETED_MEMORY_PATIENTS.discard(patient_id)
    patient = db.query(Patient).filter(Patient.patient_id == patient_id).first()
    if not patient:
        _LOCAL_MEMORY_STORE.pop(patient_id, None)
        return

    entries: List[MemoryEntryOut] = []

    active_allergies = (
        db.query(Allergy)
        .filter(Allergy.patient_id == patient_id, Allergy.status == "active")
        .all()
    )
    for a in active_allergies:
        entries.append(
            MemoryEntryOut(
                memory_id=f"allergy-{a.allergy_id}",
                category="allergy",
                summary=f"{a.allergy_name} allergy",
                source="patient_allergy_record",
                recorded_at=_now_iso(),
            )
        )

    visits = (
        db.query(Visit)
        .filter(Visit.patient_id == patient_id)
        .order_by(Visit.visit_date.desc(), Visit.visit_id.desc())
        .all()
    )

    for v in visits:
        if v.diagnosis:
            entries.append(
                MemoryEntryOut(
                    memory_id=f"visit-{v.visit_id}",
                    category="visit",
                    summary=f"{v.diagnosis} at {v.hospital_name} ({v.visit_date.isoformat()})",
                    source=v.hospital_name,
                    recorded_at=v.visit_date.isoformat(),
                )
            )
        for m in v.medicines:
            dosage_part = f" {m.dosage}" if m.dosage else ""
            entries.append(
                MemoryEntryOut(
                    memory_id=f"med-{m.medicine_id}",
                    category="medicine",
                    summary=f"Medicine: {m.medicine_name}{dosage_part}",
                    source=v.hospital_name,
                    recorded_at=v.visit_date.isoformat(),
                )
            )
        for t in v.tests:
            result_part = f" ({t.result})" if t.result else f" [{t.status}]"
            entries.append(
                MemoryEntryOut(
                    memory_id=f"test-{t.test_id}",
                    category="test",
                    summary=f"Test: {t.test_name}{result_part}",
                    source=v.hospital_name,
                    recorded_at=(t.test_date or v.visit_date).isoformat(),
                )
            )

    _LOCAL_MEMORY_STORE[patient_id] = entries

    settings = get_settings()
    if settings.has_geniffy_key():
        _push_to_geniffy(settings.geniffy_api_key, settings.geniffy_api_url, patient_id, entries)


def retrieve_patient_memory(
    db: Session, patient_id: int, query: Optional[str] = None
) -> MemoryResponse:
    """
    Retrieve relevant contextual memory for a patient.
    If the patient explicitly forgot/deleted memory, returns empty unless re-synced by a new verified save.
    """
    settings = get_settings()
    provider = "geniffy" if settings.has_geniffy_key() else "carebridge-contextual-memory"

    if patient_id in _DELETED_MEMORY_PATIENTS:
        return MemoryResponse(provider=provider, items=[], total=0)

    if patient_id not in _LOCAL_MEMORY_STORE:
        sync_patient_memory(db, patient_id)

    items = _LOCAL_MEMORY_STORE.get(patient_id, [])
    if query and query.strip():
        q = query.strip().lower()
        terms = [t for t in q.split() if len(t) > 2]
        filtered = [
            item
            for item in items
            if item.category == "allergy"
            or any(term in item.summary.lower() for term in terms)
        ]
        # Always include recent visit/test context if query is broad (e.g., "Fever again")
        if not filtered:
            filtered = items[:6]
        items = filtered

    return MemoryResponse(provider=provider, items=items, total=len(items))


def delete_patient_memory(db: Session, patient_id: int, wipe_records: bool = False) -> int:
    """
    Delete contextual memory for a patient (and optionally wipe verified visits/allergies/docs for 'Forget Me').
    """
    removed = len(_LOCAL_MEMORY_STORE.get(patient_id, []))
    _LOCAL_MEMORY_STORE[patient_id] = []
    _DELETED_MEMORY_PATIENTS.add(patient_id)

    settings = get_settings()
    if settings.has_geniffy_key():
        _delete_from_geniffy(settings.geniffy_api_key, settings.geniffy_api_url, patient_id)

    if wipe_records:
        db.query(Allergy).filter(Allergy.patient_id == patient_id).delete(synchronize_session=False)
        visits = db.query(Visit).filter(Visit.patient_id == patient_id).all()
        for v in visits:
            db.delete(v)
        db.commit()

    return removed


def _push_to_geniffy(
    api_key: str, api_url: str, patient_id: int, entries: List[MemoryEntryOut]
) -> None:
    try:
        with httpx.Client(timeout=10.0) as client:
            client.post(
                f"{api_url.rstrip('/')}/memories/sync",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "user_id": f"patient-{patient_id}",
                    "memories": [e.model_dump() for e in entries],
                },
            )
    except httpx.HTTPError:
        # Keep SQLite and local cache operational even if remote Geniffy endpoint is unreachable
        pass


def _delete_from_geniffy(api_key: str, api_url: str, patient_id: int) -> None:
    try:
        with httpx.Client(timeout=10.0) as client:
            client.delete(
                f"{api_url.rstrip('/')}/memories/patient-{patient_id}",
                headers={"Authorization": f"Bearer {api_key}"},
            )
    except httpx.HTTPError:
        pass
