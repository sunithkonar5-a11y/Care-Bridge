from collections import defaultdict
from dataclasses import asdict, dataclass
from typing import Dict, List, Optional

from app.services.hospital_dataset import DEMO_HOSPITALS, DemoHospitalEntry, HospitalType

DEMO_PROVIDER_NAME = "carebridge_demo_dataset"
DEMO_SOURCE_LABEL = "CareBridge Demo Hospital Dataset"
DEMO_DISCLAIMER = (
    "Demo selection list for hackathon demonstration — verify facility availability before visiting."
)


class HospitalProviderError(RuntimeError):
    """Raised when hospital dataset lookup fails."""


@dataclass
class NormalizedHospital:
    hospital_id: str
    hospital_name: str
    state: str
    city: str
    locality: Optional[str]
    hospital_type: Optional[HospitalType]
    provider: str
    provider_place_id: str
    name: str
    facility_type: str
    source_label: str
    attribution: str

    def to_dict(self) -> dict:
        return asdict(self)


def _to_normalized(entry: DemoHospitalEntry) -> NormalizedHospital:
    return NormalizedHospital(
        hospital_id=entry.hospital_id,
        hospital_name=entry.hospital_name,
        state=entry.state,
        city=entry.city,
        locality=entry.locality,
        hospital_type=entry.hospital_type,
        provider=DEMO_PROVIDER_NAME,
        provider_place_id=entry.hospital_id,
        name=entry.hospital_name,
        facility_type="hospital",
        source_label=DEMO_SOURCE_LABEL,
        attribution=DEMO_DISCLAIMER,
    )


def list_states_and_cities(state: Optional[str] = None) -> List[dict]:
    grouped: Dict[str, set] = defaultdict(set)
    for item in DEMO_HOSPITALS:
        grouped[item.state].add(item.city)

    if state and state.strip():
        target = " ".join(state.strip().lower().split())
        for s_name, cities in grouped.items():
            if s_name.lower() == target:
                return [{"state": s_name, "cities": sorted(cities)}]
        return []

    def _state_sort_key(name: str):
        # Show West Bengal first since it is the primary CareBridge demo state
        return (0 if name.lower() == "west bengal" else 1, name.lower())

    return [
        {"state": s_name, "cities": sorted(cities)}
        for s_name, cities in sorted(grouped.items(), key=lambda kv: _state_sort_key(kv[0]))
    ]


def get_hospitals_by_city(
    city: str,
    state: str,
    query: Optional[str] = None,
) -> List[NormalizedHospital]:
    clean_state = " ".join(state.strip().lower().split())
    clean_city = " ".join(city.strip().lower().split())
    matches = [
        _to_normalized(entry)
        for entry in DEMO_HOSPITALS
        if entry.state.lower() == clean_state and entry.city.lower() == clean_city
    ]
    matches.sort(key=lambda h: h.hospital_name.lower())
    if query and query.strip():
        return filter_hospitals_by_query(matches, query)
    return matches


def filter_hospitals_by_query(
    hospitals: List[NormalizedHospital],
    query: str,
) -> List[NormalizedHospital]:
    needle = " ".join(query.strip().lower().split())
    if not needle:
        return hospitals
    tokens = needle.split(" ")
    filtered: List[NormalizedHospital] = []
    for item in hospitals:
        haystack = " ".join(
            part
            for part in (
                item.hospital_name,
                item.locality or "",
                item.hospital_type or "",
                item.city,
                item.state,
            )
            if part
        ).lower()
        if all(tok in haystack for tok in tokens):
            filtered.append(item)
    return filtered


def clear_hospital_cache() -> None:
    """No-op compatibility hook for automated tests."""
    return None
