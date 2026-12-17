import secrets
from datetime import date
from typing import Optional

import bcrypt
from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import AuthSession, Patient


def hash_password(password: str) -> str:
    pw_bytes = password.encode("utf-8")[:72]
    return bcrypt.hashpw(pw_bytes, bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        pw_bytes = password.encode("utf-8")[:72]
        return bcrypt.checkpw(pw_bytes, password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def compute_age(dob: Optional[date]) -> Optional[int]:
    if not dob:
        return None
    today = date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


def create_session_token(db: Session, patient_id: int, is_guest: bool = False) -> str:
    token = secrets.token_urlsafe(32)
    session = AuthSession(token=token, patient_id=patient_id, is_guest=1 if is_guest else 0)
    db.add(session)
    db.commit()
    return token


def revoke_session_token(db: Session, token: str) -> None:
    if not token:
        return
    db.query(AuthSession).filter(AuthSession.token == token).delete(synchronize_session=False)
    db.commit()


def extract_bearer_token(
    authorization: Optional[str] = Header(default=None),
    x_patient_token: Optional[str] = Header(default=None),
) -> Optional[str]:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1].strip()
    if x_patient_token:
        return x_patient_token.strip()
    return None


def get_current_patient(
    authorization: Optional[str] = Header(default=None),
    x_patient_token: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Patient:
    """
    Resolve the authenticated patient solely from the session token.
    Never accepts an arbitrary patient_id from the frontend.
    Demo token authentication is permitted only when DEMO_MODE=true.
    """
    settings = get_settings()
    token = extract_bearer_token(authorization, x_patient_token)

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide Bearer token.",
        )

    session = db.query(AuthSession).filter(AuthSession.token == token).first()
    if session:
        patient = db.query(Patient).filter(Patient.patient_id == session.patient_id).first()
        if patient:
            return patient

    if settings.demo_mode and secrets.compare_digest(token, settings.demo_patient_token):
        demo_patient = db.query(Patient).filter(Patient.patient_code == "CB-001").first()
        if demo_patient:
            return demo_patient

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired session token.",
    )
