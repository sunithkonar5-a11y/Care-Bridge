from fastapi import APIRouter

from app.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check():
    settings = get_settings()
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "demo_mode": settings.demo_mode,
        "integrations": {
            "paddleocr_live": settings.has_paddleocr_key(),
            "groq_live": settings.has_groq_key(),
            "geniffy_live": settings.has_geniffy_key(),
        },
    }
