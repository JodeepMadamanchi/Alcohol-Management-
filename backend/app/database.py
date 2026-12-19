"""SQLAlchemy database engine, session management, and SQLite pragmas."""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


def _configure_sqlite_connection(dbapi_connection, _connection_record, use_wal: bool) -> None:
    """Enable strict foreign-key checks, busy timeout, and WAL mode for file-based SQLite."""
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON;")
    cursor.execute("PRAGMA busy_timeout=5000;")
    if use_wal:
        cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.close()


def create_db_engine(database_url: str) -> Engine:
    """Create a configured SQLAlchemy engine for SQLite (or future PostgreSQL)."""
    is_sqlite = database_url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    engine = create_engine(database_url, connect_args=connect_args, future=True)

    if is_sqlite:
        is_in_memory = ":memory:" in database_url
        use_wal = not is_in_memory

        @event.listens_for(engine, "connect")
        def _on_connect(dbapi_conn, conn_record) -> None:
            _configure_sqlite_connection(dbapi_conn, conn_record, use_wal=use_wal)

    return engine


_settings = get_settings()
engine = create_db_engine(_settings.resolved_database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and always close it cleanly."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db(target_engine: Engine | None = None) -> None:
    """Create all database tables if they do not already exist."""
    # Import models so SQLAlchemy registers every table on Base.metadata.
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=target_engine or engine)
