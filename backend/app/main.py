"""CiviTrack FastAPI application entry point (Simulated Hackathon Prototype)."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import SessionLocal, init_db
from app.ml.pipeline import train_all_models
from app.routers import admin, auth, citizen, healthcare, shopkeeper
from app.seed import seed_database

logger = logging.getLogger("civitrack")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize DB, seed demo data (when DEMO_MODE=true), and train ML models gracefully."""
    settings = get_settings()
    init_db()
    with SessionLocal() as db:
        if settings.DEMO_MODE:
            try:
                seed_database(db)
            except Exception as exc:  # pragma: no cover - defensive startup guard
                logger.warning("Demo seed skipped or encountered error: %s", exc)
        try:
            train_all_models(db)
        except Exception as exc:  # pragma: no cover - defensive startup guard
            logger.warning("Initial ML training skipped due to error: %s", exc)
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        description=(
            "Fictional, simulated hackathon prototype demonstrating responsible alcohol "
            "regulation, explainable AI/ML, and anonymised public-health insights. "
            "No real Aadhaar or government integration."
        ),
        version="0.3.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health", tags=["system"])
    def health_check() -> dict[str, Any]:
        return {
            "status": "ok",
            "app": settings.APP_NAME,
            "demo_mode": settings.DEMO_MODE,
            "is_simulated": True,
        }

    app.include_router(auth.router)
    app.include_router(citizen.router)
    app.include_router(shopkeeper.router)
    app.include_router(admin.router)
    app.include_router(healthcare.router)
    return app


app = create_app()
