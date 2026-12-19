"""Pytest fixtures using an isolated in-memory SQLite database.

Tests never read or modify the local development database file (`civitrack.db`).
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from sqlalchemy.orm import Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import create_db_engine, init_db  # noqa: E402
from app.seed import seed_database  # noqa: E402


@pytest.fixture()
def db_session() -> Session:
    """Provide a fresh in-memory SQLite session with foreign keys enabled."""
    engine = create_db_engine("sqlite:///:memory:")
    init_db(engine)
    TestingSessionLocal = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture()
def seeded_db(db_session: Session) -> Session:
    """Provide a seeded in-memory SQLite session with fictional demo data."""
    seed_database(db_session, days_of_history=45)
    return db_session
