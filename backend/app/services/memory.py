import logging
from typing import Any, Dict, Iterable, List, Optional

from geniffy import Geniffy, GeniffyError, NotFoundError

from app.config import get_settings
from app.models import Allergy, Visit
from app.schemas import MemoryEntryOut, MemoryResponse


logger = logging.getLogger(__name__)


class MemoryServiceError(Exception):
    """Raised when Geniffy memory operations fail or are misconfigured."""


def patient_space_name(patient_id: int) -> str:
    return f"user_patient-{patient_id}"


def _get_client() -> Geniffy:
    settings = get_settings()
    if not settings.has_geniffy_key():
        logger.error("Geniffy API key is not configured in backend/.env")
        raise MemoryServiceError(
            "Geniffy is not configured. Set GENIFFY_API_KEY in backend/.env."
        )
    return Geniffy(api_key=settings.geniffy_api_key)


def _close_client(client: Geniffy) -> None:
    close_fn = getattr(client, "close", None)
    if callable(close_fn):
        close_fn()


def remember(
    patient_id: int,
    note: str,
    *,
    external_id: Optional[str] = None,
    said_at: Optional[str] = None,
) -> None:
    """Store a patient-confirmed note in the patient's Geniffy space."""
    if not note or not note.strip():
        return

    client = _get_client()
    name = patient_space_name(patient_id)
    try:
        space = client.space(name)
        kwargs: Dict[str, Any] = {"messages": [{"role": "user", "content": note.strip()}]}
        if external_id is not None:
            kwargs["external_id"] = external_id
        if said_at is not None:
            kwargs["said_at"] = said_at
        space.memories.add(**kwargs)
    except GeniffyError as exc:
        logger.exception("Geniffy remember() failed for space %s", name)
        raise MemoryServiceError(f"Geniffy memory save failed: {exc}") from exc
    except Exception as exc:
        logger.exception("Unexpected error in remember() for space %s", name)
        raise MemoryServiceError(f"Geniffy memory save failed: {exc}") from exc
    finally:
        _close_client(client)


def recall(patient_id: int, reason_for_visit: str = "") -> str:
    """Retrieve contextual briefing text from the patient's Geniffy space."""
    client = _get_client()
    name = patient_space_name(patient_id)
    try:
        space = client.space(name)
        return space.briefing(cue=reason_for_visit or "")
    except NotFoundError:
        logger.info("No Geniffy space found yet for %s during recall()", name)
        return ""
    except GeniffyError as exc:
        logger.exception("Geniffy recall() failed for space %s", name)
        raise MemoryServiceError(f"Geniffy memory recall failed: {exc}") from exc
    except Exception as exc:
        logger.exception("Unexpected error in recall() for space %s", name)
        raise MemoryServiceError(f"Geniffy memory recall failed: {exc}") from exc
    finally:
        _close_client(client)


def list_memories(patient_id: int, query: Optional[str] = None) -> MemoryResponse:
    """List or search stored memories from the patient's Geniffy space."""
    client = _get_client()
    name = patient_space_name(patient_id)
    try:
        space = client.space(name)
        if query and query.strip():
            raw_memories = space.search(q=query.strip(), limit=20)
        else:
            page = space.memories.list(limit=50)
            raw_memories = page.memories

        items: List[MemoryEntryOut] = []
        for mem in raw_memories:
            src_label = "geniffy"
            if getattr(mem, "source", None) is not None:
                src_label = getattr(mem.source, "title", None) or getattr(mem, "about", None) or "geniffy"
            elif getattr(mem, "about", None):
                src_label = str(mem.about)

            items.append(
                MemoryEntryOut(
                    memory_id=str(mem.id),
                    category=str(getattr(mem, "kind", "detail") or "detail"),
                    summary=str(getattr(mem, "text", "") or ""),
                    source=src_label,
                    recorded_at=str(
                        getattr(mem, "date", None)
                        or getattr(mem, "said_at", None)
                        or getattr(mem, "learned_at", None)
                        or ""
                    ),
                )
            )
        return MemoryResponse(provider="geniffy", items=items, total=len(items))
    except NotFoundError:
        logger.info("No Geniffy space found yet for %s during list_memories()", name)
        return MemoryResponse(provider="geniffy", items=[], total=0)
    except GeniffyError as exc:
        logger.exception("Geniffy list_memories() failed for space %s", name)
        raise MemoryServiceError(f"Geniffy memory list failed: {exc}") from exc
    except Exception as exc:
        logger.exception("Unexpected error in list_memories() for space %s", name)
        raise MemoryServiceError(f"Geniffy memory list failed: {exc}") from exc
    finally:
        _close_client(client)


def delete_source(patient_id: int, external_id: str) -> None:
    """Delete a specific source and memories learned only from it in Geniffy."""
    client = _get_client()
    name = patient_space_name(patient_id)
    try:
        space = client.space(name)
        space.sources.delete(external_id=str(external_id))
    except NotFoundError:
        logger.info("Geniffy source %s not found in space %s", external_id, name)
    except GeniffyError as exc:
        logger.exception("Geniffy delete_source(%s) failed for space %s", external_id, name)
        raise MemoryServiceError(f"Geniffy source deletion failed: {exc}") from exc
    except Exception as exc:
        logger.exception("Unexpected error deleting source %s for space %s", external_id, name)
        raise MemoryServiceError(f"Geniffy source deletion failed: {exc}") from exc
    finally:
        _close_client(client)


def correct_matching_memories(
    patient_id: int, match_terms: Iterable[str], correction_text: str
) -> int:
    """
    Find existing memories mentioning any of `match_terms` and call Geniffy's
    `memories.correct(memory_id, correction_text)` so superseded medicine or allergy
    memories are marked wrong and never reused.
    """
    terms = [t.strip().lower() for t in match_terms if t and t.strip()]
    if not terms or not correction_text.strip():
        return 0

    client = _get_client()
    name = patient_space_name(patient_id)
    corrected = 0
    try:
        space = client.space(name)
        page = space.memories.list(limit=50)
        for mem in page.memories:
            text_lower = str(getattr(mem, "text", "") or "").lower()
            if any(term in text_lower for term in terms):
                space.memories.correct(int(mem.id), correction_text.strip())
                corrected += 1
        return corrected
    except NotFoundError:
        return 0
    except GeniffyError as exc:
        logger.exception("Geniffy correct_matching_memories() failed for space %s", name)
        raise MemoryServiceError(f"Geniffy memory correction failed: {exc}") from exc
    except Exception as exc:
        logger.exception("Unexpected error correcting memories in space %s", name)
        raise MemoryServiceError(f"Geniffy memory correction failed: {exc}") from exc
    finally:
        _close_client(client)


def forget(patient_id: int) -> None:
    """Permanently delete the entire Geniffy space for a patient."""
    client = _get_client()
    name = patient_space_name(patient_id)
    try:
        client.forget_space(name)
    except NotFoundError:
        logger.info("Geniffy space %s already absent during forget()", name)
    except GeniffyError as exc:
        logger.exception("Geniffy forget() failed for space %s", name)
        raise MemoryServiceError(f"Geniffy forget space failed: {exc}") from exc
    except Exception as exc:
        logger.exception("Unexpected error in forget() for space %s", name)
        raise MemoryServiceError(f"Geniffy forget space failed: {exc}") from exc
    finally:
        _close_client(client)


def format_visit_note(visit: Visit, allergy_names: Iterable[str] = ()) -> str:
    """Format a confirmed hospital visit into a single structured memory note."""
    meds = ", ".join(
        " ".join(
            part
            for part in [m.medicine_name, m.dosage, m.frequency, f"({m.duration})" if m.duration else None]
            if part
        )
        for m in visit.medicines
    ) or "none"
    tests = ", ".join(
        f"{t.test_name} [{t.status}{f': {t.result}' if t.result else ''}]"
        for t in visit.tests
    ) or "none"
    allergies = ", ".join(a.strip() for a in allergy_names if a and a.strip()) or "none"
    return (
        f"Confirmed hospital visit on {visit.visit_date.isoformat()} at {visit.hospital_name}. "
        f"Diagnosis: {visit.diagnosis or 'not specified'}. "
        f"Medicines: {meds}. "
        f"Tests: {tests}. "
        f"Allergies noted: {allergies}."
    )


def remember_visit(patient_id: int, visit: Visit, allergy_names: Iterable[str] = ()) -> None:
    """Save a confirmed visit once into Geniffy with date, hospital, diagnosis, medicines, allergies, and tests."""
    note = format_visit_note(visit, allergy_names)
    remember(
        patient_id,
        note,
        external_id=f"visit-{visit.visit_id}",
        said_at=visit.visit_date.isoformat(),
    )


def remember_allergy(patient_id: int, allergy: Allergy) -> None:
    """Save a confirmed patient allergy into Geniffy."""
    note = (
        f"Patient has an {allergy.status} allergy to {allergy.allergy_name} "
        f"(severity: {allergy.severity})."
    )
    remember(patient_id, note, external_id=f"allergy-{allergy.allergy_id}")


def update_visit_memory(
    patient_id: int,
    visit: Visit,
    removed_medicines: Iterable[str] = (),
) -> None:
    """Correct superseded medicine memories and update the visit source in Geniffy."""
    removed_list = [m for m in removed_medicines if m and m.strip()]
    new_note = format_visit_note(visit)
    if removed_list:
        correct_matching_memories(
            patient_id,
            removed_list,
            f"Correction for visit on {visit.visit_date.isoformat()} at {visit.hospital_name}: "
            f"removed {', '.join(removed_list)}. {new_note}",
        )
    remember_visit(patient_id, visit)


def delete_visit_memory(
    patient_id: int,
    visit_id: int,
    visit_date: str,
    hospital_name: str,
    medicine_names: Iterable[str] = (),
) -> None:
    """Remove deleted visit source and correct any remaining stale medicine memory."""
    delete_source(patient_id, f"visit-{visit_id}")
    med_list = [m for m in medicine_names if m and m.strip()]
    if med_list:
        correct_matching_memories(
            patient_id,
            med_list,
            f"Correction: visit on {visit_date} at {hospital_name} and medicines "
            f"({', '.join(med_list)}) were deleted by the patient.",
        )


def update_allergy_memory(patient_id: int, allergy: Allergy) -> None:
    """Correct old allergy memory when status/severity changes and update its source."""
    note = (
        f"Patient allergy update: {allergy.allergy_name} is now {allergy.status} "
        f"(severity: {allergy.severity})."
    )
    correct_matching_memories(patient_id, [allergy.allergy_name], note)
    remember(patient_id, note, external_id=f"allergy-{allergy.allergy_id}")


def delete_allergy_memory(patient_id: int, allergy_id: int, allergy_name: str) -> None:
    """Delete an allergy source and correct any remaining allergy memory."""
    delete_source(patient_id, f"allergy-{allergy_id}")
    correct_matching_memories(
        patient_id,
        [allergy_name],
        f"Correction: {allergy_name} allergy record was removed by the patient.",
    )
