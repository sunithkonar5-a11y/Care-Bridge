from datetime import datetime, timezone
import logging
from typing import Dict, List, Optional

from geniffy import Geniffy, GeniffyError, NotFoundError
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


logger = logging.getLogger(__name__)


def _space_name(patient_id: int) -> str:
    return f"patient_{patient_id}"


def _client() -> Geniffy:
    return Geniffy(get_settings().geniffy_api_key.strip(), timeout=15.0)


def sync_patient_memory(db: Session, patient_id: int, push: bool = True) -> None:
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

    if push and get_settings().has_geniffy_key():
        _push_to_geniffy(patient_id, entries)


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
        # Reading must not write to Geniffy; only verified saves do.
        sync_patient_memory(db, patient_id, push=False)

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

    if settings.has_geniffy_key():
        recalled = _briefing_from_geniffy(patient_id, query or "")
        if recalled:
            items = recalled + items
        else:
            provider = "carebridge-contextual-memory"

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
        _delete_from_geniffy(patient_id)

    if wipe_records:
        db.query(Allergy).filter(Allergy.patient_id == patient_id).delete(synchronize_session=False)
        visits = db.query(Visit).filter(Visit.patient_id == patient_id).all()
        for v in visits:
            db.delete(v)
        db.commit()

    return removed


def _push_to_geniffy(patient_id: int, entries: List[MemoryEntryOut]) -> None:
    """Save the verified record as one source. Re-adding under the same external_id
    updates it, so stopped medicines and removed entries are taken back."""
    try:
        space = _client().space(_space_name(patient_id))
        if not entries:
            space.sources.delete(external_id="record")
            return
        text = "Verified medical record of this patient:\n" + "\n".join(
            f"- [{e.recorded_at[:10]}] {e.category}: {e.summary} (source: {e.source})"
            if e.category != "allergy"
            else f"- allergy: {e.summary}"
            for e in entries
        )
        space.memories.add(text, external_id="record", title="Patient record")
    except NotFoundError:
        pass
    except GeniffyError:
        logger.exception("Geniffy save failed for patient %s", patient_id)


def _briefing_from_geniffy(patient_id: int, cue: str) -> List[MemoryEntryOut]:
    try:
        text = _client().space(_space_name(patient_id)).briefing(cue=cue, budget_chars=2000)
    except GeniffyError:
        logger.exception("Geniffy briefing failed for patient %s", patient_id)
        return []
    lines = [ln.strip(" -*") for ln in text.splitlines() if ln.strip() and not ln.startswith("#")]
    return [
        MemoryEntryOut(
            memory_id=f"geniffy-{i}",
            category="geniffy",
            summary=line,
            source="Geniffy",
            recorded_at=_now_iso(),
        )
        for i, line in enumerate(lines)
    ]


def _delete_from_geniffy(patient_id: int) -> None:
    try:
        _client().forget_space(_space_name(patient_id))
    except NotFoundError:
        pass
    except GeniffyError:
        logger.exception("Geniffy delete failed for patient %s", patient_id)
        raise
