"""Immutable audit logging with automatic redaction of secrets and sensitive data.

Never stores passwords, tokens, secret keys, cookies, biometrics, or unmasked
Aadhaar-like 12-digit numeric identifiers.
"""

from __future__ import annotations

import re
from typing import Any

from sqlalchemy.orm import Session

from app.models import AuditLog, User

REDACTED = "[REDACTED]"

SENSITIVE_KEY_SUBSTRINGS = (
    "password",
    "passwd",
    "token",
    "secret",
    "authorization",
    "cookie",
    "jwt",
    "aadhaar",
    "biometric",
    "otp",
    "api_key",
    "apikey",
    "credential",
    "hash",
    "private_key",
)

UNMASKED_TWELVE_DIGIT_RE = re.compile(r"(?<!\d)\d{4}[\s_-]?\d{4}[\s_-]?\d{4}(?!\d)")


def _is_sensitive_key(key: str) -> bool:
    lowered = key.lower()
    return any(term in lowered for term in SENSITIVE_KEY_SUBSTRINGS)


def _sanitize_value(value: Any) -> Any:
    if isinstance(value, dict):
        return sanitize_details(value)
    if isinstance(value, list):
        return [_sanitize_value(item) for item in value]
    if isinstance(value, tuple):
        return [_sanitize_value(item) for item in value]
    if isinstance(value, str):
        return UNMASKED_TWELVE_DIGIT_RE.sub(REDACTED, value)
    return value


def sanitize_details(details: dict[str, Any] | None) -> dict[str, Any]:
    """Recursively strip secrets, tokens, and 12-digit ID patterns from audit metadata."""
    if not details:
        return {}
    cleaned: dict[str, Any] = {}
    for key, value in details.items():
        if _is_sensitive_key(str(key)):
            cleaned[str(key)] = REDACTED
        else:
            cleaned[str(key)] = _sanitize_value(value)
    return cleaned


def log_audit_event(
    db: Session,
    *,
    action: str,
    target_type: str,
    summary: str,
    actor_user: User | None = None,
    actor_role: str | None = None,
    target_id: str | int | None = None,
    details: dict[str, Any] | None = None,
    commit: bool = False,
) -> AuditLog:
    """Create a sanitised, immutable AuditLog entry."""
    resolved_role = (
        actor_user.role.value
        if actor_user is not None
        else (actor_role or "system")
    )
    safe_summary = UNMASKED_TWELVE_DIGIT_RE.sub(REDACTED, summary)[:255]
    safe_details = sanitize_details(details)

    entry = AuditLog(
        actor_user_id=actor_user.id if actor_user is not None else None,
        actor_role=resolved_role,
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        summary=safe_summary,
        details=safe_details,
    )
    db.add(entry)
    db.flush()
    if commit:
        db.commit()
        db.refresh(entry)
    return entry
