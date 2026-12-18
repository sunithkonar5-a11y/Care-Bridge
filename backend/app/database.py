from typing import Any, Dict, Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import get_settings


def normalize_database_url(database_url: str) -> str:
    """Rewrite postgres:// and postgresql:// URLs to postgresql+psycopg:// for psycopg 3."""
    url = database_url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def build_engine_kwargs(database_url: str) -> Dict[str, Any]:
    """Return SQLAlchemy create_engine options for SQLite or PostgreSQL."""
    normalized = normalize_database_url(database_url)
    if normalized.startswith("sqlite"):
        return {"connect_args": {"check_same_thread": False}, "future": True}
    return {"connect_args": {}, "pool_pre_ping": True, "future": True}


def create_db_engine(raw_url: str):
    """Create a SQLAlchemy engine from a database URL without opening a connection."""
    normalized_url = normalize_database_url(raw_url)
    return create_engine(normalized_url, **build_engine_kwargs(normalized_url))


settings = get_settings()
engine = create_db_engine(settings.database_url)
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
                text("ALTER TABLE patients ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT FALSE")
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
