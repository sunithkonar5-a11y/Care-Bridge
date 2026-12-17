from datetime import date, datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Patient(Base):
    __tablename__ = "patients"

    patient_id = Column(Integer, primary_key=True, index=True)
    patient_code = Column(String(32), unique=True, index=True, nullable=False, default="CB-001")
    name = Column(String(120), nullable=False)
    date_of_birth = Column(Date, nullable=True)
    phone = Column(String(32), unique=True, index=True, nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=True)
    email_verified = Column(Boolean, nullable=False, default=False)
    password_hash = Column(String(128), nullable=False)
    blood_group = Column(String(16), nullable=True)
    preferred_language = Column(String(8), nullable=False, default="en")
    next_follow_up_note = Column(String(120), nullable=True)
    consent_accepted = Column(Boolean, nullable=False, default=False)
    consented_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    visits = relationship("Visit", back_populates="patient", cascade="all, delete-orphan")
    allergies = relationship("Allergy", back_populates="patient", cascade="all, delete-orphan")
    prescription_documents = relationship(
        "PrescriptionDocument", back_populates="patient", cascade="all, delete-orphan"
    )
    sessions = relationship("AuthSession", back_populates="patient", cascade="all, delete-orphan")
    otp_challenges = relationship("LoginOTP", back_populates="patient", cascade="all, delete-orphan")
    enrollment_sessions = relationship(
        "EmailEnrollmentSession", back_populates="patient", cascade="all, delete-orphan"
    )


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    token = Column(String(128), primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.patient_id", ondelete="CASCADE"), nullable=False)
    is_guest = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="sessions")


class LoginOTP(Base):
    __tablename__ = "login_otps"

    otp_id = Column(Integer, primary_key=True, index=True)
    challenge_id = Column(String(64), unique=True, index=True, nullable=False)
    patient_id = Column(
        Integer, ForeignKey("patients.patient_id", ondelete="CASCADE"), nullable=False, index=True
    )
    purpose = Column(String(32), nullable=False, default="login")
    target_email = Column(String(255), nullable=False)
    otp_hash = Column(String(128), nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    max_attempts = Column(Integer, nullable=False, default=5)
    resend_count = Column(Integer, nullable=False, default=0)
    last_sent_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    consumed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="otp_challenges")


class EmailEnrollmentSession(Base):
    __tablename__ = "email_enrollment_sessions"

    token = Column(String(64), primary_key=True, index=True)
    patient_id = Column(
        Integer, ForeignKey("patients.patient_id", ondelete="CASCADE"), nullable=False, index=True
    )
    expires_at = Column(DateTime(timezone=True), nullable=False)
    consumed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="enrollment_sessions")


class Hospital(Base):
    __tablename__ = "hospitals"
    __table_args__ = (
        UniqueConstraint("provider", "provider_place_id", name="uq_hospitals_provider_place_id"),
    )

    id = Column(Integer, primary_key=True, index=True)
    provider = Column(String(64), nullable=False, index=True)
    provider_place_id = Column(String(128), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    facility_type = Column(String(32), nullable=False, default="hospital")
    address = Column(String(500), nullable=True)
    city = Column(String(120), nullable=True)
    state = Column(String(120), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    phone = Column(String(80), nullable=True)
    website = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    visits = relationship("Visit", back_populates="hospital")


class Visit(Base):
    __tablename__ = "visits"

    visit_id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.patient_id", ondelete="CASCADE"), nullable=False, index=True)
    hospital_id = Column(Integer, ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True, index=True)
    hospital_name = Column(String(160), nullable=False)
    doctor_name = Column(String(120), nullable=True)
    visit_date = Column(Date, nullable=False, default=date.today)
    diagnosis = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    follow_up_date = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="visits")
    hospital = relationship("Hospital", back_populates="visits")
    medicines = relationship("Medicine", back_populates="visit", cascade="all, delete-orphan")
    tests = relationship("MedicalTest", back_populates="visit", cascade="all, delete-orphan")
    documents = relationship("PrescriptionDocument", back_populates="visit")


class Medicine(Base):
    __tablename__ = "medicines"

    medicine_id = Column(Integer, primary_key=True, index=True)
    visit_id = Column(Integer, ForeignKey("visits.visit_id", ondelete="CASCADE"), nullable=False, index=True)
    medicine_name = Column(String(160), nullable=False)
    dosage = Column(String(80), nullable=True)
    frequency = Column(String(80), nullable=True)
    duration = Column(String(80), nullable=True)
    instructions = Column(Text, nullable=True)

    visit = relationship("Visit", back_populates="medicines")


class Allergy(Base):
    __tablename__ = "allergies"

    allergy_id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.patient_id", ondelete="CASCADE"), nullable=False, index=True)
    allergy_name = Column(String(120), nullable=False)
    severity = Column(String(40), nullable=False, default="High")
    status = Column(String(32), nullable=False, default="active")

    patient = relationship("Patient", back_populates="allergies")


class MedicalTest(Base):
    __tablename__ = "medical_tests"

    test_id = Column(Integer, primary_key=True, index=True)
    visit_id = Column(Integer, ForeignKey("visits.visit_id", ondelete="CASCADE"), nullable=False, index=True)
    test_name = Column(String(160), nullable=False)
    test_date = Column(Date, nullable=True)
    result = Column(String(255), nullable=True)
    status = Column(String(32), nullable=False, default="ordered")

    visit = relationship("Visit", back_populates="tests")


class PrescriptionDocument(Base):
    __tablename__ = "prescription_documents"

    document_id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.patient_id", ondelete="CASCADE"), nullable=False, index=True)
    visit_id = Column(Integer, ForeignKey("visits.visit_id", ondelete="SET NULL"), nullable=True, index=True)
    file_path = Column(String(512), nullable=False)
    original_filename = Column(String(255), nullable=False)
    mime_type = Column(String(80), nullable=False)
    extracted_text = Column(Text, nullable=True)
    extracted_json = Column(Text, nullable=True)
    ocr_provider = Column(String(64), nullable=True)
    verification_status = Column(String(32), nullable=False, default="pending")
    uploaded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="prescription_documents")
    visit = relationship("Visit", back_populates="documents")
