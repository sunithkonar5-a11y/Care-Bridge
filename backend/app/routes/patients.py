import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import (
    compute_age,
    create_session_token,
    get_current_patient,
    hash_password,
    verify_password,
)
from app.config import get_settings
from app.database import get_db
from app.models import (
    Allergy,
    AuthSession,
    Patient,
    PrescriptionDocument,
    Visit,
    utcnow,
)
from app.schemas import (
    AllergyIn,
    AllergyOut,
    AuthResponse,
    LoginRequest,
    PatientProfileOut,
    PatientUpdateRequest,
    RegisterRequest,
)
from app.services.memory import (
    MemoryServiceError,
    delete_allergy_memory,
    forget,
    remember_allergy,
    update_allergy_memory,
)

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
        consent_accepted=bool(patient.consent_accepted),
        consented_at=patient.consented_at,
        allergies=[AllergyOut.model_validate(a) for a in patient.allergies],
        created_at=patient.created_at,
    )


def forget_patient_completely(db: Session, patient: Patient) -> None:
    """
    Execute full "Forget Me":
    delete Geniffy space, uploaded files, prescription documents, allergies,
    visits (and medicines/tests), auth sessions, and the patient record itself.
    """
    patient_id = patient.patient_id
    forget(patient_id)

    docs = (
        db.query(PrescriptionDocument)
        .filter(PrescriptionDocument.patient_id == patient_id)
        .all()
    )
    for doc in docs:
        if doc.file_path:
            Path(doc.file_path).unlink(missing_ok=True)
        db.delete(doc)

    patient_upload_dir = Path(get_settings().upload_dir) / f"patient_{patient_id}"
    if patient_upload_dir.exists():
        shutil.rmtree(patient_upload_dir, ignore_errors=True)

    db.query(Allergy).filter(Allergy.patient_id == patient_id).delete(
        synchronize_session=False
    )
    visits = db.query(Visit).filter(Visit.patient_id == patient_id).all()
    for visit in visits:
        db.delete(visit)

    db.query(AuthSession).filter(AuthSession.patient_id == patient_id).delete(
        synchronize_session=False
    )
    db.delete(patient)
    db.commit()


@router.post("/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register_patient(payload: RegisterRequest, db: Session = Depends(get_db)):
    if not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit patient consent is required to register and store medical records.",
        )

    normalized_phone = payload.phone.strip().replace("+88", "")
    existing = (
        db.query(Patient)
        .filter((Patient.phone == payload.phone.strip()) | (Patient.phone == normalized_phone))
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this phone number already exists.",
        )

    patient_code = f"CB-{uuid.uuid4().hex[:6].upper()}"
    patient = Patient(
        patient_code=patient_code,
        name=payload.name.strip(),
        date_of_birth=payload.date_of_birth,
        phone=normalized_phone,
        password_hash=hash_password(payload.password),
        blood_group=payload.blood_group.strip() if payload.blood_group else None,
        preferred_language=payload.preferred_language,
        consent_accepted=True,
        consented_at=utcnow(),
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)

    token = create_session_token(db, patient.patient_id, is_guest=False)
    return AuthResponse(access_token=token, is_guest=False, patient=_serialize_patient(patient))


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
    if not get_settings().demo_mode:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Guest login is only available when DEMO_MODE=true.",
        )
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
    return _serialize_patient(current_patient)


@router.delete("/patients/me")
def forget_me(
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    try:
        forget_patient_completely(db, current_patient)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    return {"status": "forgotten"}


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
        try:
            update_allergy_memory(current_patient.patient_id, existing)
        except MemoryServiceError as exc:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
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
    try:
        remember_allergy(current_patient.patient_id, allergy)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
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

    allergy_name = allergy.allergy_name
    db.delete(allergy)
    db.commit()
    try:
        delete_allergy_memory(current_patient.patient_id, allergy_id, allergy_name)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    return None
