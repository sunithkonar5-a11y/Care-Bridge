from typing import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import get_settings


settings = get_settings()

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}

engine = create_engine(settings.database_url, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def migrate_database(target_engine=None) -> None:
    """
    Safely apply idempotent schema additions without deleting or resetting
    existing patient, visit, allergy, prescription, or session records.
    """
    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)

    inspector = inspect(eng)
    if not inspector.has_table("patients"):
        return

    existing_cols = {col["name"] for col in inspector.get_columns("patients")}
    with eng.begin() as conn:
        if "email" not in existing_cols:
            conn.execute(text("ALTER TABLE patients ADD COLUMN email VARCHAR(255)"))
            conn.execute(
                text("CREATE UNIQUE INDEX IF NOT EXISTS ix_patients_email ON patients (email)")
            )
        if "email_verified" not in existing_cols:
            conn.execute(
                text("ALTER TABLE patients ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT 0")
            )

    if inspector.has_table("visits"):
        visit_cols = {col["name"] for col in inspector.get_columns("visits")}
        with eng.begin() as conn:
            if "hospital_id" not in visit_cols:
                conn.execute(
                    text(
                        "ALTER TABLE visits ADD COLUMN hospital_id INTEGER REFERENCES hospitals(id) ON DELETE SET NULL"
                    )
                )
                conn.execute(
                    text("CREATE INDEX IF NOT EXISTS ix_visits_hospital_id ON visits (hospital_id)")
                )


def get_db() -> Generator:
    """Provide a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
