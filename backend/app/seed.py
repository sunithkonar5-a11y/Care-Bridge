import logging
from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.auth import hash_password
from app.config import get_settings
from app.models import Allergy, MedicalTest, Medicine, Patient, Visit, utcnow
from app.services.memory import MemoryServiceError, remember_allergy, remember_visit


logger = logging.getLogger(__name__)


def seed_demo_data(db: Session) -> None:
    """
    Populate synthetic demo patient Mr. Rahman (CB-001) only when DEMO_MODE=true
    and the database has no patients yet. Never re-adds data on server restart.
    """
    if not get_settings().demo_mode:
        return
    if db.query(Patient).first() is not None:
        return

    today = date.today()
    two_weeks_ago = today - timedelta(days=14)

    patient = Patient(
        patient_code="CB-001",
        name="Mr. Rahman",
        date_of_birth=date(today.year - 62, 4, 15),
        phone="01711000001",
        password_hash=hash_password("carebridge"),
        blood_group="B+",
        preferred_language="en",
        next_follow_up_note="in 1 month",
        consent_accepted=True,
        consented_at=utcnow(),
    )
    db.add(patient)
    db.flush()

    allergy = Allergy(
        patient_id=patient.patient_id,
        allergy_name="Penicillin",
        severity="High",
        status="active",
    )
    db.add(allergy)

    v1 = Visit(
        patient_id=patient.patient_id,
        hospital_name="SSKM Hospital",
        doctor_name="Dr. R. Mukherjee",
        visit_date=two_weeks_ago,
        diagnosis="Viral Fever",
        notes="Advised hydration, temperature monitoring, and follow-up in 1 month.",
        follow_up_date="1 month",
    )
    db.add(v1)
    db.flush()
    db.add(
        Medicine(
            visit_id=v1.visit_id,
            medicine_name="Paracetamol",
            dosage="500 mg",
            frequency="SOS / As written",
            duration="5 days",
            instructions="Take after food if fever > 100°F",
        )
    )
    db.add(
        MedicalTest(
            visit_id=v1.visit_id,
            test_name="HbA1c",
            test_date=two_weeks_ago,
            result="7.8%",
            status="completed",
        )
    )
    db.add(
        MedicalTest(
            visit_id=v1.visit_id,
            test_name="Blood test",
            test_date=two_weeks_ago,
            result=None,
            status="ordered",
        )
    )

    v2 = Visit(
        patient_id=patient.patient_id,
        hospital_name="NRS Medical College",
        doctor_name="Dr. A. Sen",
        visit_date=date(2025, 3, 10),
        diagnosis="Hypertension",
        notes="Blood pressure 146/92 mmHg. Continue daily antihypertensive.",
    )
    db.add(v2)
    db.flush()
    db.add(
        Medicine(
            visit_id=v2.visit_id,
            medicine_name="Amlodipine",
            dosage="5 mg",
            frequency="Once daily",
            duration="Ongoing",
            instructions="Morning after breakfast",
        )
    )

    v3 = Visit(
        patient_id=patient.patient_id,
        hospital_name="Private Hospital",
        doctor_name="Dr. S. Dasgupta",
        visit_date=date(2025, 2, 1),
        diagnosis="Diabetes Checkup",
        notes="Routine glycemic and lipid monitoring.",
    )
    db.add(v3)
    db.flush()
    db.add(
        Medicine(
            visit_id=v3.visit_id,
            medicine_name="Metformin",
            dosage="500 mg",
            frequency="Twice daily",
            duration="Ongoing",
            instructions="After meals",
        )
    )
    db.add(
        Medicine(
            visit_id=v3.visit_id,
            medicine_name="Atorvastatin",
            dosage="10 mg",
            frequency="Once nightly",
            duration="Ongoing",
            instructions="At bedtime",
        )
    )
    db.add(
        MedicalTest(
            visit_id=v3.visit_id,
            test_name="HbA1c",
            test_date=date(2025, 2, 1),
            result="7.8%",
            status="completed",
        )
    )
    db.add(
        MedicalTest(
            visit_id=v3.visit_id,
            test_name="Lipid Profile",
            test_date=date(2025, 2, 1),
            result="LDL 118 mg/dL",
            status="completed",
        )
    )

    v4 = Visit(
        patient_id=patient.patient_id,
        hospital_name="Medical College Kolkata",
        doctor_name="Dr. K. Basu",
        visit_date=date(2024, 11, 18),
        diagnosis="Annual Health Review",
        notes="Baseline cardiac & metabolic check.",
    )
    db.add(v4)
    db.flush()
    db.add(
        MedicalTest(
            visit_id=v4.visit_id,
            test_name="ECG",
            test_date=date(2024, 11, 18),
            result="Normal sinus rhythm",
            status="completed",
        )
    )

    db.commit()
    db.refresh(allergy)
    for visit in (v1, v2, v3, v4):
        db.refresh(visit)

    if get_settings().has_geniffy_key():
        try:
            remember_allergy(patient.patient_id, allergy)
            for visit in (v1, v2, v3, v4):
                remember_visit(patient.patient_id, visit)
        except MemoryServiceError as exc:
            logger.warning("Initial seed Geniffy sync skipped: %s", exc)
