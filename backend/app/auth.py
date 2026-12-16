import hashlib
import secrets
from datetime import date
from typing import Optional

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import AuthSession, Patient


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def verify_password(password: str, password_hash: str) -> bool:
    return secrets.compare_digest(hash_password(password), password_hash)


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


def get_current_patient(
    authorization: Optional[str] = Header(default=None),
    x_patient_token: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Patient:
    """
    Resolve the authenticated patient solely from the session token.
    Never accepts an arbitrary patient_id from the frontend.
    """
    settings = get_settings()
    token: Optional[str] = None

    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    elif x_patient_token:
        token = x_patient_token.strip()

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

    # Support configured local DEMO_PATIENT_TOKEN for synthetic demo flow
    if secrets.compare_digest(token, settings.demo_patient_token):
        demo_patient = db.query(Patient).filter(Patient.patient_code == "CB-001").first()
        if demo_patient:
            return demo_patient

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired session token.",
    )
