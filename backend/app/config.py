"""Application configuration loaded from environment variables / backend/.env.

All purchase limits defined here are **fictional illustrative demo policy defaults**
for hackathon demonstration only. They are NOT medically recommended or legally
established limits.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_DIR / ".env"

DEFAULT_PLACEHOLDER_SECRET = "change-me-to-a-random-local-demo-secret-key"

DEMO_POLICY_LABEL = "Demo Policy Settings (Illustrative Only)"
DEMO_POLICY_DISCLAIMER = (
    "These common purchase limits are fictional, illustrative hackathon demo "
    "policy defaults. They are NOT medically recommended or legally established "
    "limits, and they are never based on income, BPL/APL status, or social background."
)


class Settings(BaseSettings):
    """Typed runtime settings for CiviTrack backend."""

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "CiviTrack API (Simulated Hackathon Prototype)"
    ENV: str = "development"
    DEMO_MODE: bool = True

    SECRET_KEY: str = DEFAULT_PLACEHOLDER_SECRET
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720

    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'civitrack.db').as_posix()}"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Privacy safeguard: healthcare aggregate buckets with fewer distinct citizens
    # than this threshold are suppressed to prevent individual re-identification.
    HEALTHCARE_MIN_COHORT_SIZE: int = 5

    # Fictional illustrative demo policy defaults (configurable by government_admin).
    DEFAULT_DAILY_LIMIT_UNITS: float = 4.0
    DEFAULT_WEEKLY_LIMIT_UNITS: float = 14.0
    DEFAULT_MONTHLY_LIMIT_UNITS: float = 45.0

    @field_validator("SECRET_KEY")
    @classmethod
    def validate_secret_key(cls, value: str) -> str:
        cleaned = (value or "").strip()
        if not cleaned or len(cleaned) < 16:
            raise ValueError("SECRET_KEY must be at least 16 characters long.")
        return cleaned

    @field_validator("HEALTHCARE_MIN_COHORT_SIZE")
    @classmethod
    def validate_min_cohort_size(cls, value: int) -> int:
        if value < 2:
            raise ValueError("HEALTHCARE_MIN_COHORT_SIZE must be at least 2.")
        return value

    @field_validator(
        "DEFAULT_DAILY_LIMIT_UNITS",
        "DEFAULT_WEEKLY_LIMIT_UNITS",
        "DEFAULT_MONTHLY_LIMIT_UNITS",
    )
    @classmethod
    def validate_positive_limit(cls, value: float) -> float:
        if value <= 0:
            raise ValueError("Demo policy limits must be positive numbers.")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        """Return CORS origins as a clean list."""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def resolved_database_url(self) -> str:
        """Resolve relative SQLite file paths inside backend/ for consistency."""
        prefix = "sqlite:///./"
        if self.DATABASE_URL.startswith(prefix):
            relative_name = self.DATABASE_URL[len(prefix) :]
            return f"sqlite:///{(BACKEND_DIR / relative_name).as_posix()}"
        return self.DATABASE_URL


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
