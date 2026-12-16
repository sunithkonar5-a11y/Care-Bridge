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
    paddleocr_api_url: str = "https://api.aistudio.baidu.com/paddleocr/v1/ocr"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    geniffy_api_key: str = ""
    geniffy_api_url: str = "https://api.geniffy.ai/v1"
    demo_patient_token: str = "carebridge-demo-token-cb001"
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    max_upload_size_mb: int = 10
    upload_dir: str = str(BASE_DIR / "uploads")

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

    def has_paddleocr_key(self) -> bool:
        tok = self.paddleocr_access_token.strip()
        return bool(tok and tok != "your_paddleocr_token")

    def has_groq_key(self) -> bool:
        key = self.groq_api_key.strip()
        return bool(key and key != "your_groq_api_key")

    def has_geniffy_key(self) -> bool:
        key = self.geniffy_api_key.strip()
        return bool(key and key != "your_geniffy_api_key")


@lru_cache()
def get_settings() -> Settings:
    return Settings()
