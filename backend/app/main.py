from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import SessionLocal, engine, migrate_database
from app.routes import health, hospitals, memory, patients, prescriptions, visits, voice
from app.seed import seed_demo_data


@asynccontextmanager
async def lifespan(app: FastAPI):
    migrate_database(engine)
    db = SessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="CareBridge Continuity of Care API with PaddleOCR, Groq & Geniffy memory",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(patients.router)
    app.include_router(prescriptions.router)
    app.include_router(visits.router)
    app.include_router(memory.router)
    app.include_router(hospitals.router)
    app.include_router(voice.router)

    return app


app = create_app()
