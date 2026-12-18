from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "CareBridge API"
    app_version: str = "2.0.0"
    database_url: str = f"sqlite:///{(BASE_DIR / 'carebridge.db').as_posix()}"
    paddleocr_access_token: str = ""
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    groq_vision_model: str = "qwen/qwen3.8-27b"
    geniffy_api_key: str = ""
    demo_mode: bool = False
    demo_patient_token: str = "carebridge-demo-token-cb001"
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    max_upload_size_mb: int = 10
    upload_dir: str = str(BASE_DIR / "uploads")

    # Brevo Transactional Email API Settings (kept strictly in backend/.env)
    brevo_api_key: str = ""
    brevo_sender_email: str = ""
    brevo_sender_name: str = "CareBridge"
    brevo_api_url: str = "https://api.brevo.com/v3/smtp/email"

    otp_hmac_secret: str = ""
    otp_expiry_seconds: int = 300
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 60

    rate_limit_window_seconds: int = 900
    rate_limit_max_requests: int = 10

    # Hospital Discovery Provider Settings (kept strictly on backend)
    hospital_provider: str = "overpass"
    overpass_api_url: str = "https://overpass-api.de/api/interpreter"
    nominatim_api_url: str = "https://nominatim.openstreetmap.org/search"
    nominatim_min_interval_seconds: float = 1.05
    hospital_provider_timeout_seconds: float = 25.0
    hospital_cache_ttl_seconds: int = 600
    hospital_provider_api_key: str = ""
    hospital_rate_limit_max_requests: int = 30
    hospital_rate_limit_window_seconds: int = 60

    # Voice Assistant & Groq Whisper Speech-to-Text Settings
    voice_assistant_enabled: bool = True
    voice_transcription_enabled: bool = True
    voice_max_upload_mb: int = 15
    groq_transcription_model: str = "whisper-large-v3"

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def voice_max_upload_bytes(self) -> int:
        return self.voice_max_upload_mb * 1024 * 1024

    def has_paddleocr_key(self) -> bool:
        tok = self.paddleocr_access_token.strip()
        return bool(tok and tok != "your_paddleocr_token")

    def has_groq_key(self) -> bool:
        key = self.groq_api_key.strip()
        return bool(key and key != "your_groq_api_key")

    def has_groq_vision_model(self) -> bool:
        return bool(self.groq_vision_model.strip())

    def has_geniffy_key(self) -> bool:
        key = self.geniffy_api_key.strip()
        return bool(key and key != "your_geniffy_api_key")

    def has_brevo_config(self) -> bool:
        key = self.brevo_api_key.strip()
        sender = self.brevo_sender_email.strip()
        return bool(
            key
            and key != "your_brevo_api_key"
            and sender
            and "@" in sender
            and sender != "your_verified_sender@example.com"
        )


@lru_cache()
def get_settings() -> Settings:
    return Settings()
