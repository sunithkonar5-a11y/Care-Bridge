from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_patient
from app.database import get_db
from app.models import Allergy, Hospital, MedicalTest, Medicine, Patient, Visit
from app.routes.hospitals import upsert_selected_hospital
from app.schemas import (
    BriefingRequest,
    DoctorBriefingOut,
    SafetyCheckRequest,
    SafetyCheckResponse,
    VisitCreateRequest,
    VisitOut,
    VisitUpdateRequest,
)
from app.services.memory import (
    MemoryServiceError,
    delete_visit_memory,
    remember_allergy,
    remember_visit,
    update_visit_memory,
)
from app.services.safety import run_safety_checks
from app.services.summary import generate_doctor_briefing

router = APIRouter(prefix="/visits", tags=["visits"])


def _get_owned_visit(db: Session, visit_id: int, patient_id: int) -> Visit:
    visit = (
        db.query(Visit)
        .filter(Visit.visit_id == visit_id, Visit.patient_id == patient_id)
        .first()
    )
    if not visit:
        raise HTTPException(status_code=404, detail="Visit record not found.")
    return visit


@router.post("", response_model=VisitOut, status_code=status.HTTP_201_CREATED)
def create_visit(
    payload: VisitCreateRequest,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    resolved_hospital_id = None
    resolved_hospital_name = payload.hospital_name.strip()

    if payload.selected_hospital is not None:
        selected = upsert_selected_hospital(db, payload.selected_hospital)
        resolved_hospital_id = selected.id
        if not resolved_hospital_name:
            resolved_hospital_name = selected.name
    elif payload.hospital_id is not None:
        existing_hospital = (
            db.query(Hospital).filter(Hospital.id == payload.hospital_id).first()
        )
        if not existing_hospital:
            raise HTTPException(status_code=404, detail="Selected hospital record not found.")
        resolved_hospital_id = existing_hospital.id

    visit = Visit(
        patient_id=current_patient.patient_id,
        hospital_id=resolved_hospital_id,
        hospital_name=resolved_hospital_name,
        doctor_name=payload.doctor_name.strip() if payload.doctor_name else None,
        visit_date=payload.visit_date,
        diagnosis=payload.diagnosis.strip() if payload.diagnosis else None,
        notes=payload.notes,
        follow_up_date=payload.follow_up_date,
    )
    db.add(visit)
    db.flush()

    for med in payload.medicines:
        db.add(
            Medicine(
                visit_id=visit.visit_id,
                medicine_name=med.medicine_name.strip(),
                dosage=med.dosage,
                frequency=med.frequency,
                duration=med.duration,
                instructions=med.instructions,
            )
        )

    for test in payload.tests:
        db.add(
            MedicalTest(
                visit_id=visit.visit_id,
                test_name=test.test_name.strip(),
                test_date=test.test_date or payload.visit_date,
                result=test.result,
                status=test.status,
            )
        )

    created_allergies: List[Allergy] = []
    for allergy_name in payload.allergies:
        clean = allergy_name.strip()
        if not clean:
            continue
        exists = (
            db.query(Allergy)
            .filter(
                Allergy.patient_id == current_patient.patient_id,
                Allergy.allergy_name.ilike(clean),
            )
            .first()
        )
        if not exists:
            allergy = Allergy(
                patient_id=current_patient.patient_id,
                allergy_name=clean,
                severity="High",
                status="active",
            )
            db.add(allergy)
            created_allergies.append(allergy)

    db.commit()
    db.refresh(visit)
    for allergy in created_allergies:
        db.refresh(allergy)

    try:
        remember_visit(current_patient.patient_id, visit, payload.allergies)
        for allergy in created_allergies:
            remember_allergy(current_patient.patient_id, allergy)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return visit


@router.get("", response_model=List[VisitOut])
def list_visits(
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    return (
        db.query(Visit)
        .filter(Visit.patient_id == current_patient.patient_id)
        .order_by(Visit.visit_date.desc(), Visit.visit_id.desc())
        .all()
    )


@router.post("/briefing", response_model=DoctorBriefingOut)
def create_doctor_briefing(
    payload: BriefingRequest = BriefingRequest(),
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    try:
        return generate_doctor_briefing(db, current_patient, payload.reason_for_visit)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/safety-check", response_model=SafetyCheckResponse)
def safety_check(
    payload: SafetyCheckRequest,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    return run_safety_checks(
        db,
        current_patient.patient_id,
        payload.medicines,
        payload.tests,
    )


@router.get("/{visit_id}", response_model=VisitOut)
def get_visit(
    visit_id: int,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    return _get_owned_visit(db, visit_id, current_patient.patient_id)


@router.put("/{visit_id}", response_model=VisitOut)
def update_visit(
    visit_id: int,
    payload: VisitUpdateRequest,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    visit = _get_owned_visit(db, visit_id, current_patient.patient_id)
    old_medicines = [m.medicine_name for m in visit.medicines]

    if payload.selected_hospital is not None:
        selected = upsert_selected_hospital(db, payload.selected_hospital)
        visit.hospital_id = selected.id
    elif payload.hospital_id is not None:
        existing_hospital = (
            db.query(Hospital).filter(Hospital.id == payload.hospital_id).first()
        )
        if not existing_hospital:
            raise HTTPException(status_code=404, detail="Selected hospital record not found.")
        visit.hospital_id = existing_hospital.id

    updates = payload.model_dump(
        exclude_unset=True,
        exclude={"medicines", "tests", "hospital_id", "selected_hospital"},
    )
    for field, val in updates.items():
        setattr(visit, field, val)

    if payload.medicines is not None:
        db.query(Medicine).filter(Medicine.visit_id == visit.visit_id).delete()
        for med in payload.medicines:
            db.add(
                Medicine(
                    visit_id=visit.visit_id,
                    medicine_name=med.medicine_name.strip(),
                    dosage=med.dosage,
                    frequency=med.frequency,
                    duration=med.duration,
                    instructions=med.instructions,
                )
            )

    if payload.tests is not None:
        db.query(MedicalTest).filter(MedicalTest.visit_id == visit.visit_id).delete()
        for test in payload.tests:
            db.add(
                MedicalTest(
                    visit_id=visit.visit_id,
                    test_name=test.test_name.strip(),
                    test_date=test.test_date or visit.visit_date,
                    result=test.result,
                    status=test.status,
                )
            )

    db.commit()
    db.refresh(visit)

    new_med_names = {m.medicine_name.strip().lower() for m in visit.medicines}
    removed_medicines = [m for m in old_medicines if m.strip().lower() not in new_med_names]

    try:
        update_visit_memory(current_patient.patient_id, visit, removed_medicines)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return visit


@router.delete("/{visit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_visit(
    visit_id: int,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    visit = _get_owned_visit(db, visit_id, current_patient.patient_id)
    visit_date_str = visit.visit_date.isoformat()
    hospital_name = visit.hospital_name
    old_medicines = [m.medicine_name for m in visit.medicines]

    db.delete(visit)
    db.commit()

    try:
        delete_visit_memory(
            current_patient.patient_id,
            visit_id,
            visit_date_str,
            hospital_name,
            old_medicines,
        )
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return None
