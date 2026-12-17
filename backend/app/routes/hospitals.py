from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import get_current_patient
from app.database import get_db
from app.models import Hospital, Patient, utcnow
from app.schemas import (
    HospitalCitiesResponse,
    HospitalDiscoveryResponse,
    HospitalItemOut,
    HospitalOut,
    HospitalSelectRequest,
)
from app.services.hospital_provider import (
    DEMO_DISCLAIMER,
    DEMO_PROVIDER_NAME,
    DEMO_SOURCE_LABEL,
    filter_hospitals_by_query,
    get_hospitals_by_city,
    list_states_and_cities,
)

router = APIRouter(prefix="/api/hospitals", tags=["hospitals"])


def upsert_selected_hospital(db: Session, payload: HospitalSelectRequest) -> Hospital:
    """
    Persist or update a single patient-selected hospital catalog record,
    preventing duplicates on (provider, provider_place_id).
    Never stores unselected dataset entries and never creates a Visit on its own.
    """
    provider = payload.provider.strip()
    place_id = payload.provider_place_id.strip()
    name = " ".join(payload.name.strip().split())
    if not name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Hospital name cannot be blank.",
        )

    existing = (
        db.query(Hospital)
        .filter(
            Hospital.provider == provider,
            Hospital.provider_place_id == place_id,
        )
        .first()
    )
    if existing:
        existing.name = name
        existing.facility_type = payload.facility_type
        if payload.address is not None:
            existing.address = payload.address.strip() or None
        if payload.city is not None:
            existing.city = payload.city.strip() or None
        if payload.state is not None:
            existing.state = payload.state.strip() or None
        if payload.phone is not None:
            existing.phone = payload.phone.strip() or None
        if payload.website is not None:
            existing.website = payload.website.strip() or None
        existing.updated_at = utcnow()
        return existing

    hospital = Hospital(
        provider=provider,
        provider_place_id=place_id,
        name=name,
        facility_type=payload.facility_type,
        address=payload.address.strip() if payload.address else None,
        city=payload.city.strip() if payload.city else None,
        state=payload.state.strip() if payload.state else None,
        latitude=payload.latitude,
        longitude=payload.longitude,
        phone=payload.phone.strip() if payload.phone else None,
        website=payload.website.strip() if payload.website else None,
    )
    db.add(hospital)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        existing_after = (
            db.query(Hospital)
            .filter(
                Hospital.provider == provider,
                Hospital.provider_place_id == place_id,
            )
            .first()
        )
        if existing_after:
            return existing_after
        raise
    return hospital


@router.get("/cities", response_model=HospitalCitiesResponse)
def get_hospital_cities(
    state: Optional[str] = Query(default=None, max_length=100),
    current_patient: Patient = Depends(get_current_patient),
):
    del current_patient
    groups = list_states_and_cities(state=state)
    return HospitalCitiesResponse(states=groups)


@router.get("", response_model=HospitalDiscoveryResponse)
def list_hospitals_by_city(
    city: str = Query(..., min_length=2, max_length=100),
    state: str = Query(..., min_length=2, max_length=100),
    query: Optional[str] = Query(default=None, min_length=1, max_length=120),
    current_patient: Patient = Depends(get_current_patient),
):
    del current_patient
    clean_city = " ".join(city.strip().split())
    clean_state = " ".join(state.strip().split())
    if len(clean_city) < 2 or len(clean_state) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Both state and city (at least 2 characters) are required.",
        )

    items = get_hospitals_by_city(city=clean_city, state=clean_state, query=query)

    return HospitalDiscoveryResponse(
        mode="city",
        provider=DEMO_PROVIDER_NAME,
        source_label=DEMO_SOURCE_LABEL,
        attribution=DEMO_DISCLAIMER,
        total=len(items),
        hospitals=[HospitalItemOut(**item.to_dict()) for item in items],
    )


@router.get("/search", response_model=HospitalDiscoveryResponse)
def search_hospitals_by_name(
    query: str = Query(..., min_length=1, max_length=120),
    city: str = Query(..., min_length=2, max_length=100),
    state: str = Query(..., min_length=2, max_length=100),
    current_patient: Patient = Depends(get_current_patient),
):
    del current_patient
    clean_query = " ".join(query.strip().split())
    clean_city = " ".join(city.strip().split())
    clean_state = " ".join(state.strip().split())
    if not clean_query:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Hospital search query cannot be empty.",
        )
    if len(clean_city) < 2 or len(clean_state) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Both state and city (at least 2 characters) are required.",
        )

    items = get_hospitals_by_city(city=clean_city, state=clean_state)
    matched = filter_hospitals_by_query(items, clean_query)

    return HospitalDiscoveryResponse(
        mode="search",
        provider=DEMO_PROVIDER_NAME,
        source_label=DEMO_SOURCE_LABEL,
        attribution=DEMO_DISCLAIMER,
        total=len(matched),
        hospitals=[HospitalItemOut(**item.to_dict()) for item in matched],
    )


@router.post("/select", response_model=HospitalOut)
def select_hospital_record(
    payload: HospitalSelectRequest,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    """
    Save or retrieve a patient-selected hospital catalog record without adding
    anything to verified visit history until the patient confirms a visit.
    """
    del current_patient
    hospital = upsert_selected_hospital(db, payload)
    db.commit()
    db.refresh(hospital)
    return hospital
