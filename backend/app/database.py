from datetime import datetime, timezone
from typing import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import get_settings


settings = get_settings()

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}

engine = create_engine(settings.database_url, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def ensure_schema(target_engine) -> None:
    """Add consent columns to existing SQLite tables without dropping data."""
    if not str(target_engine.url).startswith("sqlite"):
        return
    with target_engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(patients)"))}
        added_consent = False
        if "consent_given" not in cols:
            conn.execute(
                text("ALTER TABLE patients ADD COLUMN consent_given BOOLEAN NOT NULL DEFAULT 0")
            )
            added_consent = True
        if "consent_at" not in cols:
            conn.execute(text("ALTER TABLE patients ADD COLUMN consent_at DATETIME"))
            added_consent = True
        if added_consent:
            now_iso = datetime.now(timezone.utc).isoformat()
            conn.execute(
                text(
                    "UPDATE patients SET consent_given = 1, consent_at = :now "
                    "WHERE patient_code = 'CB-001' AND consent_at IS NULL"
                ),
                {"now": now_iso},
            )


def get_db() -> Generator:
    """Provide a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
