import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.auth import (
    compute_age,
    create_session_token,
    extract_bearer_token,
    get_current_patient,
    hash_password,
    revoke_session_token,
    verify_password,
)
from app.config import get_settings
from app.database import get_db
from app.models import (
    Allergy,
    AuthSession,
    EmailEnrollmentSession,
    LoginOTP,
    Patient,
    PrescriptionDocument,
    Visit,
    utcnow,
)
from app.schemas import (
    AllergyIn,
    AllergyOut,
    AuthResponse,
    EnrollEmailStartRequest,
    LoginChallengeResponse,
    LoginRequest,
    PatientProfileOut,
    PatientUpdateRequest,
    RegisterRequest,
    ResendLoginOTPRequest,
    VerifyLoginOTPRequest,
)
from app.services.email_service import EmailDeliveryError
from app.services.memory import (
    MemoryServiceError,
    delete_allergy_memory,
    forget,
    remember_allergy,
    update_allergy_memory,
)
from app.services.otp_service import (
    OTPResendCooldownError,
    OTPVerificationError,
    consume_enrollment_session,
    create_and_send_otp,
    create_enrollment_session,
    resend_otp_challenge,
    verify_otp_challenge,
)
from app.services.rate_limit import client_ip, enforce_rate_limit

router = APIRouter(tags=["patients"])


def _serialize_patient(patient: Patient) -> PatientProfileOut:
    return PatientProfileOut(
        patient_id=patient.patient_id,
        patient_code=patient.patient_code,
        name=patient.name,
        date_of_birth=patient.date_of_birth,
        age=compute_age(patient.date_of_birth),
        phone=patient.phone,
        email=patient.email,
        email_verified=bool(patient.email_verified),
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
    visits (and medicines/tests), OTP challenges, enrollment sessions,
    auth sessions, and the patient record itself.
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

    db.query(LoginOTP).filter(LoginOTP.patient_id == patient_id).delete(
        synchronize_session=False
    )
    db.query(EmailEnrollmentSession).filter(
        EmailEnrollmentSession.patient_id == patient_id
    ).delete(synchronize_session=False)
    db.query(AuthSession).filter(AuthSession.patient_id == patient_id).delete(
        synchronize_session=False
    )
    db.delete(patient)
    db.commit()


def _find_patient_by_identifier(db: Session, identifier: str) -> Patient | None:
    raw = identifier.strip()
    lower = raw.lower()
    if "@" in raw:
        return db.query(Patient).filter(Patient.email == lower).first()
    no_prefix = raw.replace("+88", "")
    return (
        db.query(Patient)
        .filter((Patient.phone == raw) | (Patient.phone == no_prefix))
        .first()
    )


@router.post(
    "/auth/register",
    response_model=LoginChallengeResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_patient(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    enforce_rate_limit(
        f"register:ip:{client_ip(request)}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )

    if not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit patient consent is required to register and store medical records.",
        )

    normalized_phone = payload.phone.strip().replace("+88", "")
    normalized_email = payload.email.strip().lower()

    existing = (
        db.query(Patient)
        .filter(
            (Patient.phone == payload.phone.strip())
            | (Patient.phone == normalized_phone)
            | (Patient.email == normalized_email)
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this phone number or email already exists.",
        )

    patient_code = f"CB-{uuid.uuid4().hex[:6].upper()}"
    patient = Patient(
        patient_code=patient_code,
        name=payload.name.strip(),
        date_of_birth=payload.date_of_birth,
        phone=normalized_phone,
        email=normalized_email,
        email_verified=False,
        password_hash=hash_password(payload.password),
        blood_group=payload.blood_group.strip() if payload.blood_group else None,
        preferred_language=payload.preferred_language,
        consent_accepted=True,
        consented_at=utcnow(),
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)

    try:
        otp_row, masked = create_and_send_otp(
            db, patient, normalized_email, purpose="email_enrollment"
        )
    except EmailDeliveryError as exc:
        # Remove newly created unverified registration if initial OTP email failed
        db.delete(patient)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return LoginChallengeResponse(
        status="otp_required",
        challenge_id=otp_row.challenge_id,
        masked_email=masked,
        expires_in=settings.otp_expiry_seconds,
        expires_in_seconds=settings.otp_expiry_seconds,
        resend_cooldown_seconds=settings.otp_resend_cooldown_seconds,
        message="A 6-digit verification code has been sent to your registered email.",
    )


@router.post("/auth/login", response_model=LoginChallengeResponse)
def login_patient(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    ip = client_ip(request)
    ident = (payload.identifier or "").strip().lower()

    enforce_rate_limit(
        f"login:ip:{ip}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )
    enforce_rate_limit(
        f"login:id:{ident}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )

    patient = _find_patient_by_identifier(db, payload.identifier or "")
    if not patient or not verify_password(payload.password, patient.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials.",
        )

    enforce_rate_limit(
        f"otp_send:patient:{patient.patient_id}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )

    # Existing patients without a verified email must complete safe email enrollment
    if not patient.email or not patient.email_verified:
        enrollment_token = create_enrollment_session(db, patient.patient_id)
        return LoginChallengeResponse(
            status="email_enrollment_required",
            enrollment_token=enrollment_token,
            message="Please enroll and verify your email address to complete two-step sign-in.",
        )

    enforce_rate_limit(
        f"otp_send:email:{patient.email.strip().lower()}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )

    try:
        otp_row, masked = create_and_send_otp(
            db, patient, patient.email, purpose="login"
        )
    except EmailDeliveryError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return LoginChallengeResponse(
        status="otp_required",
        challenge_id=otp_row.challenge_id,
        masked_email=masked,
        expires_in=settings.otp_expiry_seconds,
        expires_in_seconds=settings.otp_expiry_seconds,
        resend_cooldown_seconds=settings.otp_resend_cooldown_seconds,
        message="A 6-digit verification code has been sent to your registered email.",
    )


@router.post("/auth/enroll-email/start", response_model=LoginChallengeResponse)
def start_email_enrollment(
    payload: EnrollEmailStartRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    normalized_email = payload.email.strip().lower()
    enforce_rate_limit(
        f"enroll:ip:{client_ip(request)}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )
    enforce_rate_limit(
        f"otp_send:email:{normalized_email}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )

    try:
        patient = consume_enrollment_session(db, payload.enrollment_token)
    except OTPVerificationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    enforce_rate_limit(
        f"otp_send:patient:{patient.patient_id}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )

    owner = (
        db.query(Patient)
        .filter(Patient.email == normalized_email, Patient.patient_id != patient.patient_id)
        .first()
    )
    if owner:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Unable to use this email address. Please try another email.",
        )

    try:
        otp_row, masked = create_and_send_otp(
            db, patient, normalized_email, purpose="email_enrollment"
        )
    except EmailDeliveryError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return LoginChallengeResponse(
        status="otp_required",
        challenge_id=otp_row.challenge_id,
        masked_email=masked,
        expires_in=settings.otp_expiry_seconds,
        expires_in_seconds=settings.otp_expiry_seconds,
        resend_cooldown_seconds=settings.otp_resend_cooldown_seconds,
        message="A 6-digit verification code has been sent to verify your email.",
    )


@router.post("/auth/verify-login-otp", response_model=AuthResponse)
def verify_login_otp(
    payload: VerifyLoginOTPRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    ip = client_ip(request)
    ch_id = payload.challenge_id.strip()
    enforce_rate_limit(
        f"verify_otp:ip:{ip}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )
    enforce_rate_limit(
        f"verify_otp:ch:{ch_id}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )

    existing_ch = db.query(LoginOTP).filter(LoginOTP.challenge_id == ch_id).first()
    if existing_ch:
        enforce_rate_limit(
            f"verify_otp:patient:{existing_ch.patient_id}",
            max_requests=settings.rate_limit_max_requests,
            window_seconds=settings.rate_limit_window_seconds,
        )
        enforce_rate_limit(
            f"verify_otp:email:{existing_ch.target_email}",
            max_requests=settings.rate_limit_max_requests,
            window_seconds=settings.rate_limit_window_seconds,
        )

    try:
        otp_row = verify_otp_challenge(db, ch_id, payload.otp)
    except OTPVerificationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    patient = db.query(Patient).filter(Patient.patient_id == otp_row.patient_id).first()
    if not patient:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification code.",
        )

    if otp_row.purpose == "email_enrollment":
        patient.email = otp_row.target_email
        patient.email_verified = True
        db.commit()
        db.refresh(patient)

    token = create_session_token(db, patient.patient_id, is_guest=False)
    return AuthResponse(access_token=token, is_guest=False, patient=_serialize_patient(patient))


@router.post("/auth/resend-login-otp", response_model=LoginChallengeResponse)
def resend_login_otp(
    payload: ResendLoginOTPRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    ip = client_ip(request)
    ch_id = payload.challenge_id.strip()
    enforce_rate_limit(
        f"resend_otp:ip:{ip}",
        max_requests=settings.rate_limit_max_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )
    enforce_rate_limit(
        f"resend_otp:ch:{ch_id}",
        max_requests=5,
        window_seconds=settings.rate_limit_window_seconds,
    )

    existing_ch = db.query(LoginOTP).filter(LoginOTP.challenge_id == ch_id).first()
    if existing_ch:
        enforce_rate_limit(
            f"resend_otp:patient:{existing_ch.patient_id}",
            max_requests=5,
            window_seconds=settings.rate_limit_window_seconds,
        )
        enforce_rate_limit(
            f"resend_otp:email:{existing_ch.target_email}",
            max_requests=5,
            window_seconds=settings.rate_limit_window_seconds,
        )

    try:
        otp_row, masked = resend_otp_challenge(db, ch_id)
    except OTPResendCooldownError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from exc
    except OTPVerificationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except EmailDeliveryError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return LoginChallengeResponse(
        status="otp_required",
        challenge_id=otp_row.challenge_id,
        masked_email=masked,
        expires_in=settings.otp_expiry_seconds,
        expires_in_seconds=settings.otp_expiry_seconds,
        resend_cooldown_seconds=settings.otp_resend_cooldown_seconds,
        message="A new 6-digit verification code has been sent to your email.",
    )


@router.post("/auth/logout")
def logout_patient(
    authorization: str | None = Header(default=None),
    x_patient_token: str | None = Header(default=None),
    current_patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    del current_patient
    token = extract_bearer_token(authorization, x_patient_token)
    if token:
        revoke_session_token(db, token)
    return {"status": "logged_out"}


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
