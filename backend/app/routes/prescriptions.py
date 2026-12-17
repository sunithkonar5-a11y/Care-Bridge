import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.auth import get_current_patient
from app.config import get_settings
from app.database import get_db
from app.models import (
    Allergy,
    MedicalTest,
    Medicine,
    Patient,
    PrescriptionDocument,
    Visit,
)
from app.schemas import (
    ExtractedPrescriptionData,
    PrescriptionDocumentOut,
    PrescriptionVerifyRequest,
)
from app.services.groq_extractor import GroqExtractionError, extract_structured_prescription
from app.services.memory import MemoryServiceError, remember_allergy, remember_visit
from app.services.paddle_ocr import (
    OCRServiceError,
    extract_text_with_paddleocr,
    validate_upload_file,
)
from app.services.prescription_validator import validate_and_flag_extraction

router = APIRouter(prefix="/prescriptions", tags=["prescriptions"])


def _serialize_document(doc: PrescriptionDocument) -> PrescriptionDocumentOut:
    extracted_data = None
    if doc.extracted_json:
        try:
            extracted_data = ExtractedPrescriptionData.model_validate_json(doc.extracted_json)
        except Exception:
            extracted_data = None

    return PrescriptionDocumentOut(
        document_id=doc.document_id,
        visit_id=doc.visit_id,
        original_filename=doc.original_filename,
        mime_type=doc.mime_type,
        extracted_text=doc.extracted_text,
        extracted_data=extracted_data,
        ocr_provider=doc.ocr_provider,
        verification_status=doc.verification_status,
        uploaded_at=doc.uploaded_at,
    )


def _get_owned_document(
    db: Session, document_id: int, patient_id: int
) -> PrescriptionDocument:
    doc = (
        db.query(PrescriptionDocument)
        .filter(
            PrescriptionDocument.document_id == document_id,
            PrescriptionDocument.patient_id == patient_id,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Prescription document not found.")
    return doc


@router.post("/upload", response_model=PrescriptionDocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_prescription(
    file: UploadFile = File(...),
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    raw_bytes = await file.read()
    filename = file.filename or "prescription.jpg"
    try:
        mime_type = validate_upload_file(filename, file.content_type or "", raw_bytes)
    except OCRServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    settings = get_settings()
    patient_dir = Path(settings.upload_dir) / f"patient_{current_patient.patient_id}"
    patient_dir.mkdir(parents=True, exist_ok=True)
    safe_ext = Path(filename).suffix.lower() or ".jpg"
    stored_path = patient_dir / f"{uuid.uuid4().hex}{safe_ext}"
    stored_path.write_bytes(raw_bytes)

    doc = PrescriptionDocument(
        patient_id=current_patient.patient_id,
        file_path=str(stored_path),
        original_filename=filename,
        mime_type=mime_type,
        verification_status="pending",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _serialize_document(doc)


@router.post("/{document_id}/process", response_model=PrescriptionDocumentOut)
def process_prescription(
    document_id: int,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    doc = _get_owned_document(db, document_id, current_patient.patient_id)
    try:
        ocr_text, provider = extract_text_with_paddleocr(doc.file_path, doc.mime_type)
        raw_extracted = extract_structured_prescription(ocr_text)
        validated = validate_and_flag_extraction(raw_extracted)
    except (OCRServiceError, GroqExtractionError) as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    doc.extracted_text = ocr_text
    doc.ocr_provider = provider
    doc.extracted_json = validated.model_dump_json()
    doc.verification_status = "pending"
    db.commit()
    db.refresh(doc)
    return _serialize_document(doc)


@router.get("/{document_id}", response_model=PrescriptionDocumentOut)
def get_prescription(
    document_id: int,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    doc = _get_owned_document(db, document_id, current_patient.patient_id)
    return _serialize_document(doc)


@router.get("/{document_id}/file")
def get_prescription_file(
    document_id: int,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    doc = _get_owned_document(db, document_id, current_patient.patient_id)
    path = Path(doc.file_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Original prescription file not found.")
    return FileResponse(path, media_type=doc.mime_type, filename=doc.original_filename)


@router.put("/{document_id}/verify", response_model=PrescriptionDocumentOut)
def verify_prescription(
    document_id: int,
    payload: PrescriptionVerifyRequest,
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    doc = _get_owned_document(db, document_id, current_patient.patient_id)

    if payload.action == "reject":
        doc.verification_status = "rejected"
        db.commit()
        db.refresh(doc)
        return _serialize_document(doc)

    if not payload.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Patient confirmation is required before saving verified records.",
        )

    if doc.verification_status == "verified" and doc.visit_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Prescription has already been verified and saved.",
        )

    visit = Visit(
        patient_id=current_patient.patient_id,
        hospital_name=payload.hospital_name.strip(),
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

    doc.visit_id = visit.visit_id
    doc.verification_status = "verified"
    db.commit()
    db.refresh(doc)
    db.refresh(visit)
    for allergy in created_allergies:
        db.refresh(allergy)

    # Save each confirmed visit once to Geniffy
    try:
        remember_visit(current_patient.patient_id, visit, payload.allergies)
        for allergy in created_allergies:
            remember_allergy(current_patient.patient_id, allergy)
    except MemoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return _serialize_document(doc)
