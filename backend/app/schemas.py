import re
from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _validate_email_str(v: str) -> str:
    cleaned = v.strip().lower()
    if not EMAIL_REGEX.match(cleaned):
        raise ValueError("Please enter a valid email address.")
    return cleaned


# --- Auth & Patient Schemas ---

class LoginRequest(BaseModel):
    identifier: Optional[str] = Field(default=None, min_length=3, max_length=255)
    phone: Optional[str] = Field(default=None, min_length=3, max_length=255)
    email: Optional[str] = Field(default=None, min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=72)

    @model_validator(mode="after")
    def ensure_identifier(self):
        val = (self.identifier or self.email or self.phone or "").strip()
        if len(val) < 3:
            raise ValueError("Email or phone number is required.")
        self.identifier = val
        return self


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    phone: str = Field(..., min_length=6, max_length=32)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=72)
    date_of_birth: Optional[date] = None
    blood_group: Optional[str] = Field(default=None, max_length=16)
    preferred_language: Literal["en", "bn"] = "en"
    consent_accepted: bool

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email_str(v)


class LoginChallengeResponse(BaseModel):
    status: Literal["otp_required", "email_enrollment_required"]
    challenge_id: Optional[str] = None
    enrollment_token: Optional[str] = None
    masked_email: Optional[str] = None
    expires_in: Optional[int] = None
    expires_in_seconds: Optional[int] = None
    resend_cooldown_seconds: Optional[int] = None
    message: str


class VerifyLoginOTPRequest(BaseModel):
    challenge_id: str = Field(..., min_length=8, max_length=128)
    otp: str = Field(..., min_length=6, max_length=12)


class ResendLoginOTPRequest(BaseModel):
    challenge_id: str = Field(..., min_length=8, max_length=128)


class EnrollEmailStartRequest(BaseModel):
    enrollment_token: str = Field(..., min_length=8, max_length=128)
    email: str = Field(..., min_length=5, max_length=255)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email_str(v)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    is_guest: bool = False
    patient: "PatientProfileOut"


class AllergyIn(BaseModel):
    allergy_name: str = Field(..., min_length=1, max_length=120)
    severity: str = Field(default="High", max_length=40)
    status: Literal["active", "inactive"] = "active"


class AllergyOut(AllergyIn):
    allergy_id: int
    model_config = ConfigDict(from_attributes=True)


class PatientProfileOut(BaseModel):
    patient_id: int
    patient_code: str
    name: str
    date_of_birth: Optional[date] = None
    age: Optional[int] = None
    phone: str
    email: Optional[str] = None
    email_verified: bool = False
    blood_group: Optional[str] = None
    preferred_language: str = "en"
    next_follow_up_note: Optional[str] = None
    consent_accepted: bool = False
    consented_at: Optional[datetime] = None
    allergies: List[AllergyOut] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PatientUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    date_of_birth: Optional[date] = None
    phone: Optional[str] = Field(default=None, min_length=3, max_length=32)
    blood_group: Optional[str] = Field(default=None, max_length=16)
    preferred_language: Optional[Literal["en", "bn"]] = None
    next_follow_up_note: Optional[str] = Field(default=None, max_length=120)


# --- Medicines & Tests ---

class MedicineIn(BaseModel):
    medicine_name: str = Field(..., min_length=1, max_length=160)
    dosage: Optional[str] = Field(default=None, max_length=80)
    frequency: Optional[str] = Field(default=None, max_length=80)
    duration: Optional[str] = Field(default=None, max_length=80)
    instructions: Optional[str] = None


class MedicineOut(MedicineIn):
    medicine_id: int
    model_config = ConfigDict(from_attributes=True)


class MedicalTestIn(BaseModel):
    test_name: str = Field(..., min_length=1, max_length=160)
    test_date: Optional[date] = None
    result: Optional[str] = Field(default=None, max_length=255)
    status: Literal["ordered", "completed", "cancelled"] = "ordered"


class MedicalTestOut(MedicalTestIn):
    test_id: int
    model_config = ConfigDict(from_attributes=True)


# --- Hospital Discovery ---

class HospitalCityGroupOut(BaseModel):
    state: str
    cities: List[str]


class HospitalCitiesResponse(BaseModel):
    states: List[HospitalCityGroupOut]


class HospitalItemOut(BaseModel):
    hospital_id: str
    hospital_name: str
    state: str
    city: str
    locality: Optional[str] = None
    hospital_type: Optional[Literal["government", "private", "specialist"]] = None
    provider: str = "carebridge_demo_dataset"
    provider_place_id: str
    name: str
    facility_type: Literal["hospital", "clinic"] = "hospital"
    source_label: str = "CareBridge Demo Hospital Dataset"
    attribution: str = (
        "Demo selection list for hackathon demonstration — verify facility availability before visiting."
    )


class HospitalDiscoveryResponse(BaseModel):
    mode: Literal["city", "search"]
    provider: str
    source_label: str
    attribution: str
    total: int
    hospitals: List[HospitalItemOut]


class HospitalSelectRequest(BaseModel):
    provider: str = Field(..., min_length=2, max_length=64)
    provider_place_id: str = Field(..., min_length=1, max_length=128)
    name: str = Field(..., min_length=1, max_length=200)
    facility_type: Literal["hospital", "clinic"] = "hospital"
    address: Optional[str] = Field(default=None, max_length=500)
    city: Optional[str] = Field(default=None, max_length=120)
    state: Optional[str] = Field(default=None, max_length=120)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    phone: Optional[str] = Field(default=None, max_length=80)
    website: Optional[str] = Field(default=None, max_length=500)


class HospitalOut(BaseModel):
    id: int
    provider: str
    provider_place_id: str
    name: str
    facility_type: str = "hospital"
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Visits ---

class VisitCreateRequest(BaseModel):
    hospital_id: Optional[int] = Field(default=None, ge=1)
    selected_hospital: Optional[HospitalSelectRequest] = None
    hospital_name: str = Field(..., min_length=1, max_length=160)
    doctor_name: Optional[str] = Field(default=None, max_length=120)
    visit_date: date
    diagnosis: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None
    follow_up_date: Optional[str] = Field(default=None, max_length=64)
    medicines: List[MedicineIn] = []
    tests: List[MedicalTestIn] = []
    allergies: List[str] = []

    @field_validator("hospital_name")
    @classmethod
    def check_hospital_name(cls, v: str) -> str:
        cleaned = " ".join(v.strip().split())
        if not cleaned:
            raise ValueError("Hospital name cannot be blank.")
        return cleaned


class VisitUpdateRequest(BaseModel):
    hospital_id: Optional[int] = Field(default=None, ge=1)
    selected_hospital: Optional[HospitalSelectRequest] = None
    hospital_name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    doctor_name: Optional[str] = Field(default=None, max_length=120)
    visit_date: Optional[date] = None
    diagnosis: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None
    follow_up_date: Optional[str] = Field(default=None, max_length=64)
    medicines: Optional[List[MedicineIn]] = None
    tests: Optional[List[MedicalTestIn]] = None


class VisitOut(BaseModel):
    visit_id: int
    patient_id: int
    hospital_id: Optional[int] = None
    hospital_name: str
    hospital: Optional[HospitalOut] = None
    doctor_name: Optional[str] = None
    visit_date: date
    diagnosis: Optional[str] = None
    notes: Optional[str] = None
    follow_up_date: Optional[str] = None
    medicines: List[MedicineOut] = []
    tests: List[MedicalTestOut] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Prescription OCR & Groq Extraction Schemas (PRD Section 7.4) ---

class ExtractedMedicine(BaseModel):
    name: str
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    instructions: Optional[str] = None
    verification_required: bool = True


class ExtractedTest(BaseModel):
    name: str
    status: Literal["ordered", "completed", "cancelled"] = "ordered"
    result: Optional[str] = None


class ExtractedPrescriptionData(BaseModel):
    patient_name: Optional[str] = None
    hospital_name: Optional[str] = None
    doctor_name: Optional[str] = None
    prescription_date: Optional[str] = None
    diagnosis: Optional[str] = None
    medicines: List[ExtractedMedicine] = []
    tests: List[ExtractedTest] = []
    follow_up: Optional[str] = None
    allergies_mentioned: List[str] = []
    uncertain_fields: List[str] = []


class PrescriptionDocumentOut(BaseModel):
    document_id: int
    visit_id: Optional[int] = None
    original_filename: str
    mime_type: str
    extracted_text: Optional[str] = None
    extracted_data: Optional[ExtractedPrescriptionData] = None
    ocr_provider: Optional[str] = None
    verification_status: Literal["pending", "verified", "rejected"]
    uploaded_at: datetime


class PrescriptionReextractRequest(BaseModel):
    extracted_text: str = Field(..., min_length=1, max_length=50000)

    @field_validator("extracted_text")
    @classmethod
    def check_extracted_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Prescription text cannot be empty.")
        return cleaned


class PrescriptionVerifyRequest(BaseModel):
    hospital_name: Optional[str] = Field(default=None, max_length=160)
    doctor_name: Optional[str] = Field(default=None, max_length=120)
    visit_date: Optional[date] = None
    diagnosis: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None
    follow_up_date: Optional[str] = Field(default=None, max_length=64)
    medicines: List[MedicineIn] = []
    tests: List[MedicalTestIn] = []
    allergies: List[str] = []
    confirmed: bool = True
    action: Literal["verify", "reject"] = "verify"

    @model_validator(mode="after")
    def validate_verify_fields(self):
        if self.action == "verify":
            cleaned_hospital = " ".join((self.hospital_name or "").strip().split())
            if not cleaned_hospital:
                raise ValueError("Hospital name is required before saving.")
            self.hospital_name = cleaned_hospital
            if self.visit_date is None:
                raise ValueError("Visit date is required before saving.")
        return self


# --- Safety Check & Doctor Briefing & Memory ---

class SafetyCheckRequest(BaseModel):
    medicines: List[str] = []
    tests: List[str] = []
    diagnosis: Optional[str] = None


class SafetyAlertOut(BaseModel):
    alert_type: Literal["allergy_clash", "repeat_test"]
    severity: Literal["high", "medium", "info"]
    title: str
    message: str
    item: str


class SafetyCheckResponse(BaseModel):
    alerts: List[SafetyAlertOut] = []
    has_allergy_clash: bool = False
    has_repeat_test: bool = False


class BriefingRequest(BaseModel):
    reason_for_visit: Optional[str] = None


class DoctorBriefingOut(BaseModel):
    patient_name: str
    patient_code: str
    age: Optional[int] = None
    generated_at: datetime
    key_medical_history: List[str]
    recent_visit_label: Optional[str] = None
    recent_visit_details: List[str]
    active_allergies: List[str]
    allergy_alert_banner: Optional[str] = None
    recent_tests: List[str]
    memory_highlights: List[str]
    safety_alerts: List[SafetyAlertOut] = []
    summary_text: str


class MemoryEntryOut(BaseModel):
    memory_id: str
    category: str
    summary: str
    source: str
    recorded_at: str


class MemoryResponse(BaseModel):
    provider: str
    items: List[MemoryEntryOut]
    total: int


# --- Multilingual Voice Assistant ---

VoiceLanguage = Literal["en", "bn"]
VoiceIntentType = Literal[
    "medical_history",
    "previous_visit",
    "allergy_query",
    "tests_query",
    "record_allergy",
    "record_visit",
    "correction",
    "doctor_briefing",
    "navigation",
    "emergency",
    "help",
    "general",
]
VoiceActionType = Literal[
    "add_allergy",
    "add_visit",
    "update_visit_medicine",
    "remove_visit_medicine",
]
VoiceScreenTarget = Literal[
    "dashboard",
    "hospitals",
    "add-visit",
    "visits",
    "briefing",
    "memory",
    "profile",
    "settings",
]


class VoiceConversationTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(..., min_length=1, max_length=2000)


class VoiceProposedAction(BaseModel):
    action_type: VoiceActionType
    summary_text: str
    hospital_name: Optional[str] = Field(default=None, max_length=160)
    visit_date: Optional[date] = None
    diagnosis: Optional[str] = Field(default=None, max_length=255)
    allergies: List[str] = []
    medicines: List[MedicineIn] = []
    tests: List[MedicalTestIn] = []
    target_visit_id: Optional[int] = None
    old_medicine_name: Optional[str] = Field(default=None, max_length=160)
    new_medicine_name: Optional[str] = Field(default=None, max_length=160)
    new_dosage: Optional[str] = Field(default=None, max_length=80)
    missing_fields: List[str] = []


class VoiceAssistantRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: VoiceLanguage = "en"
    context: Optional[Dict[str, Any]] = None
    history: List[VoiceConversationTurn] = []

    @field_validator("message")
    @classmethod
    def check_message_not_blank(cls, v: str) -> str:
        cleaned = " ".join((v or "").split())
        if not cleaned:
            raise ValueError("Voice message cannot be empty.")
        return cleaned


class VoiceAssistantResponse(BaseModel):
    intent: VoiceIntentType
    language: VoiceLanguage
    reply_text: str
    requires_confirmation: bool = False
    proposed_action: Optional[VoiceProposedAction] = None
    briefing: Optional[DoctorBriefingOut] = None
    safety_alerts: List[SafetyAlertOut] = []
    recalled_memory_used: bool = False
    navigation_target: Optional[VoiceScreenTarget] = None
    next_context: Optional[Dict[str, Any]] = None
    disclaimer: str


class VoiceConfirmRequest(BaseModel):
    confirmed: bool
    action_type: VoiceActionType
    language: VoiceLanguage = "en"
    hospital_name: Optional[str] = Field(default=None, max_length=160)
    visit_date: Optional[date] = None
    diagnosis: Optional[str] = Field(default=None, max_length=255)
    allergies: List[str] = []
    medicines: List[MedicineIn] = []
    tests: List[MedicalTestIn] = []
    target_visit_id: Optional[int] = None
    old_medicine_name: Optional[str] = Field(default=None, max_length=160)
    new_medicine_name: Optional[str] = Field(default=None, max_length=160)
    new_dosage: Optional[str] = Field(default=None, max_length=80)


class VoiceConfirmResponse(BaseModel):
    status: Literal["saved", "corrected", "cancelled"]
    message: str
    saved_visit_id: Optional[int] = None
    saved_allergies: List[str] = []
    safety_alerts: List[SafetyAlertOut] = []


class VoiceTranscribeResponse(BaseModel):
    transcript: str
    language: VoiceLanguage
    detected_language: Optional[str] = None
    model: str
    duration_seconds: Optional[float] = None
