import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Tuple

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import EmailEnrollmentSession, LoginOTP, Patient
from app.services.email_service import send_otp_email


_EPHEMERAL_HMAC_SECRET = secrets.token_bytes(32)


class OTPVerificationError(Exception):
    """Raised when OTP verification fails, is expired, locked, or already used."""


class OTPResendCooldownError(Exception):
    """Raised when resend is requested before cooldown expires."""

    def __init__(self, message: str, retry_after_seconds: int):
        super().__init__(message)
        self.retry_after_seconds = retry_after_seconds


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _hmac_key() -> bytes:
    secret = get_settings().otp_hmac_secret.strip()
    if secret:
        return secret.encode("utf-8")
    return _EPHEMERAL_HMAC_SECRET


def generate_six_digit_otp() -> str:
    """Generate a cryptographically secure 6-digit OTP."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp(challenge_id: str, otp_code: str) -> str:
    """Compute keyed HMAC-SHA256 hash of (challenge_id, otp_code)."""
    payload = f"{challenge_id}:{otp_code.strip()}".encode("utf-8")
    return hmac.new(_hmac_key(), payload, hashlib.sha256).hexdigest()


def verify_otp_hash(challenge_id: str, otp_code: str, expected_hash: str) -> bool:
    candidate = hash_otp(challenge_id, otp_code)
    return hmac.compare_digest(candidate, expected_hash)


def mask_email(email: str) -> str:
    local, _, domain = email.partition("@")
    if not domain:
        return "***"
    if len(local) <= 2:
        masked_local = local[0] + "*" * max(1, len(local) - 1)
    else:
        masked_local = local[0] + "*" * (len(local) - 2) + local[-1]
    return f"{masked_local}@{domain}"


def create_enrollment_session(db: Session, patient_id: int) -> str:
    """Create a short-lived pre-auth token solely for existing-patient email enrollment."""
    now = _utcnow()
    # Invalidate older unconsumed enrollment sessions for this patient
    db.execute(
        update(EmailEnrollmentSession)
        .where(
            EmailEnrollmentSession.patient_id == patient_id,
            EmailEnrollmentSession.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    token = secrets.token_urlsafe(32)
    session = EmailEnrollmentSession(
        token=token,
        patient_id=patient_id,
        expires_at=now + timedelta(minutes=10),
    )
    db.add(session)
    db.commit()
    return token


def consume_enrollment_session(db: Session, token: str) -> Patient:
    now = _utcnow()
    row = (
        db.query(EmailEnrollmentSession)
        .filter(EmailEnrollmentSession.token == token.strip())
        .first()
    )
    if not row or row.consumed_at is not None or _ensure_utc(row.expires_at) <= now:
        raise OTPVerificationError("Email enrollment session is invalid or has expired. Please sign in again.")

    res = db.execute(
        update(EmailEnrollmentSession)
        .where(
            EmailEnrollmentSession.token == row.token,
            EmailEnrollmentSession.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    db.commit()
    if res.rowcount != 1:
        raise OTPVerificationError("Email enrollment session has already been used. Please sign in again.")

    patient = db.query(Patient).filter(Patient.patient_id == row.patient_id).first()
    if not patient:
        raise OTPVerificationError("Email enrollment session is invalid.")
    return patient


def create_and_send_otp(
    db: Session,
    patient: Patient,
    target_email: str,
    purpose: str = "login",
) -> Tuple[LoginOTP, str]:
    """
    Invalidate prior active OTPs for this patient+purpose, generate a 6-digit OTP,
    store its keyed HMAC hash, and send it via Gmail SMTP.
    """
    settings = get_settings()
    now = _utcnow()

    # Supersede older active challenges of the same purpose
    db.execute(
        update(LoginOTP)
        .where(
            LoginOTP.patient_id == patient.patient_id,
            LoginOTP.purpose == purpose,
            LoginOTP.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )

    challenge_id = secrets.token_urlsafe(24)
    otp_code = generate_six_digit_otp()
    otp_row = LoginOTP(
        challenge_id=challenge_id,
        patient_id=patient.patient_id,
        purpose=purpose,
        target_email=target_email.strip().lower(),
        otp_hash=hash_otp(challenge_id, otp_code),
        attempts=0,
        max_attempts=settings.otp_max_attempts,
        resend_count=0,
        last_sent_at=now,
        expires_at=now + timedelta(seconds=settings.otp_expiry_seconds),
    )
    db.add(otp_row)
    db.flush()

    try:
        send_otp_email(
            otp_row.target_email,
            otp_code,
            purpose=purpose,
            recipient_name=patient.name,
        )
    except Exception:
        db.rollback()
        raise

    db.commit()
    db.refresh(otp_row)
    return otp_row, mask_email(otp_row.target_email)


def resend_otp_challenge(db: Session, challenge_id: str) -> Tuple[LoginOTP, str]:
    """
    Enforce resend cooldown, rotate OTP hash, reset attempts, extend expiration,
    and send a fresh 6-digit OTP via Gmail SMTP.
    """
    settings = get_settings()
    now = _utcnow()
    otp_row = (
        db.query(LoginOTP)
        .filter(LoginOTP.challenge_id == challenge_id.strip())
        .first()
    )
    if not otp_row or otp_row.consumed_at is not None:
        raise OTPVerificationError("Unable to resend verification code. Please sign in again.")

    if _ensure_utc(otp_row.expires_at) <= now:
        raise OTPVerificationError("Verification challenge has expired. Please sign in again.")

    elapsed = (now - _ensure_utc(otp_row.last_sent_at)).total_seconds()
    cooldown = settings.otp_resend_cooldown_seconds
    if elapsed < cooldown:
        retry_after = max(1, int(cooldown - elapsed + 0.999))
        raise OTPResendCooldownError(
            f"Please wait {retry_after}s before requesting another verification code.",
            retry_after_seconds=retry_after,
        )

    old_hash = otp_row.otp_hash
    old_attempts = otp_row.attempts
    old_resend = otp_row.resend_count
    old_last_sent = otp_row.last_sent_at
    old_expires = otp_row.expires_at

    new_otp = generate_six_digit_otp()
    otp_row.otp_hash = hash_otp(otp_row.challenge_id, new_otp)
    otp_row.attempts = 0
    otp_row.resend_count = old_resend + 1
    otp_row.last_sent_at = now
    otp_row.expires_at = now + timedelta(seconds=settings.otp_expiry_seconds)
    db.flush()

    try:
        recipient_name = otp_row.patient.name if otp_row.patient else None
        send_otp_email(
            otp_row.target_email,
            new_otp,
            purpose=otp_row.purpose,
            recipient_name=recipient_name,
        )
    except Exception:
        # Restore previous state if SMTP fails so user is not locked in cooldown
        otp_row.otp_hash = old_hash
        otp_row.attempts = old_attempts
        otp_row.resend_count = old_resend
        otp_row.last_sent_at = old_last_sent
        otp_row.expires_at = old_expires
        db.rollback()
        raise

    db.commit()
    db.refresh(otp_row)
    return otp_row, mask_email(otp_row.target_email)


def verify_otp_challenge(db: Session, challenge_id: str, otp_code: str) -> LoginOTP:
    """
    Verify a 6-digit OTP atomically and single-use:
    - Rejects invalid, expired, consumed, or attempt-exhausted challenges.
    - Increments attempts atomically on wrong OTP.
    - Consumes challenge atomically (UPDATE ... WHERE consumed_at IS NULL) on success.
    """
    now = _utcnow()
    cleaned_code = otp_code.strip()
    otp_row = (
        db.query(LoginOTP)
        .filter(LoginOTP.challenge_id == challenge_id.strip())
        .first()
    )
    if not otp_row or otp_row.consumed_at is not None:
        raise OTPVerificationError("Invalid or already used verification code.")

    if _ensure_utc(otp_row.expires_at) <= now:
        raise OTPVerificationError("Verification code has expired. Please sign in again.")

    if otp_row.attempts >= otp_row.max_attempts:
        raise OTPVerificationError("Too many failed attempts. Please sign in again.")

    if not verify_otp_hash(otp_row.challenge_id, cleaned_code, otp_row.otp_hash):
        db.execute(
            update(LoginOTP)
            .where(
                LoginOTP.otp_id == otp_row.otp_id,
                LoginOTP.consumed_at.is_(None),
                LoginOTP.attempts < LoginOTP.max_attempts,
            )
            .values(attempts=LoginOTP.attempts + 1)
        )
        db.commit()
        db.refresh(otp_row)
        if otp_row.attempts >= otp_row.max_attempts:
            raise OTPVerificationError("Too many failed attempts. Please sign in again.")
        remaining = max(0, otp_row.max_attempts - otp_row.attempts)
        raise OTPVerificationError(
            f"Invalid verification code. {remaining} attempt(s) remaining."
        )

    # Atomic single-use consumption
    result = db.execute(
        update(LoginOTP)
        .where(
            LoginOTP.otp_id == otp_row.otp_id,
            LoginOTP.consumed_at.is_(None),
            LoginOTP.attempts < LoginOTP.max_attempts,
        )
        .values(consumed_at=now)
    )
    db.commit()
    if result.rowcount != 1:
        raise OTPVerificationError("Verification code has already been used.")

    db.refresh(otp_row)
    return otp_row
