from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import (
    compute_age,
    create_session_token,
    get_current_patient,
    verify_password,
)
from app.database import get_db
from app.models import Allergy, Patient
from app.schemas import (
    AllergyIn,
    AllergyOut,
    AuthResponse,
    LoginRequest,
    PatientProfileOut,
    PatientUpdateRequest,
)
from app.services.memory import sync_patient_memory

router = APIRouter(tags=["patients"])


def _serialize_patient(patient: Patient) -> PatientProfileOut:
    return PatientProfileOut(
        patient_id=patient.patient_id,
        patient_code=patient.patient_code,
        name=patient.name,
        date_of_birth=patient.date_of_birth,
        age=compute_age(patient.date_of_birth),
        phone=patient.phone,
        blood_group=patient.blood_group,
        preferred_language=patient.preferred_language,
        next_follow_up_note=patient.next_follow_up_note,
        allergies=[AllergyOut.model_validate(a) for a in patient.allergies],
        created_at=patient.created_at,
    )


@router.post("/auth/login", response_model=AuthResponse)
def login_patient(payload: LoginRequest, db: Session = Depends(get_db)):
    normalized_phone = payload.phone.strip().replace("+88", "")
    patient = (
        db.query(Patient)
        .filter((Patient.phone == payload.phone.strip()) | (Patient.phone == normalized_phone))
        .first()
    )
    if not patient or not verify_password(payload.password, patient.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid phone number or password.",
        )
    token = create_session_token(db, patient.patient_id, is_guest=False)
    return AuthResponse(access_token=token, is_guest=False, patient=_serialize_patient(patient))


@router.post("/auth/guest", response_model=AuthResponse)
def guest_demo_login(db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.patient_code == "CB-001").first()
    if not patient:
        raise HTTPException(status_code=404, detail="Demo patient profile not initialized.")
    token = create_session_token(db, patient.patient_id, is_guest=True)
    return AuthResponse(access_token=token, is_guest=True, patient=_serialize_patient(patient))


@router.get("/patients/me", response_model=PatientProfileOut)
def get_my_profile(current_patient: Patient = Depends(get_current_patient)):
    return _serialize_patient(current_patient)


@router.put("/patients/me", response_model=PatientProfileOut)
def update_my_profile(
    payload: PatientUpdateRequest,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(current_patient, field, value)
    db.commit()
    db.refresh(current_patient)
    sync_patient_memory(db, current_patient.patient_id)
    return _serialize_patient(current_patient)


@router.post("/patients/me/allergies", response_model=AllergyOut, status_code=status.HTTP_201_CREATED)
def add_allergy(
    payload: AllergyIn,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(Allergy)
        .filter(
            Allergy.patient_id == current_patient.patient_id,
            Allergy.allergy_name.ilike(payload.allergy_name.strip()),
        )
        .first()
    )
    if existing:
        existing.severity = payload.severity
        existing.status = payload.status
        db.commit()
        db.refresh(existing)
        sync_patient_memory(db, current_patient.patient_id)
        return existing

    allergy = Allergy(
        patient_id=current_patient.patient_id,
        allergy_name=payload.allergy_name.strip(),
        severity=payload.severity,
        status=payload.status,
    )
    db.add(allergy)
    db.commit()
    db.refresh(allergy)
    sync_patient_memory(db, current_patient.patient_id)
    return allergy


@router.delete("/patients/me/allergies/{allergy_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_allergy(
    allergy_id: int,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    allergy = (
        db.query(Allergy)
        .filter(Allergy.allergy_id == allergy_id, Allergy.patient_id == current_patient.patient_id)
        .first()
    )
    if not allergy:
        raise HTTPException(status_code=404, detail="Allergy record not found.")
    db.delete(allergy)
    db.commit()
    sync_patient_memory(db, current_patient.patient_id)
    return None
