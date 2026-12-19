"""Authentication, password hashing, JWT tokens, and backend RBAC helpers."""

from __future__ import annotations

import re
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User, UserRole

JWT_ISSUER = "civitrack-demo-api"
MASKED_ID_PATTERN = re.compile(r"^XXXX-XXXX-\d{4}$")
UNMASKED_TWELVE_DIGIT_PATTERN = re.compile(r"^\d{4}[\s-]?\d{4}[\s-]?\d{4}$")

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(plain_password: str) -> str:
    """Hash a password using bcrypt (never store plaintext passwords)."""
    if not plain_password:
        raise ValueError("Password cannot be empty.")
    password_bytes = plain_password.encode("utf-8")
    if len(password_bytes) > 72:
        raise ValueError("Password exceeds bcrypt's 72-byte limit.")
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password_bytes, salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Safely verify a plaintext password against its bcrypt hash."""
    if not plain_password or not password_hash:
        return False
    password_bytes = plain_password.encode("utf-8")
    if len(password_bytes) > 72:
        return False
    try:
        return bcrypt.checkpw(password_bytes, password_hash.encode("utf-8"))
    except ValueError:
        return False


def validate_masked_id_ref(masked_ref: str) -> str:
    """Allow only fictional masked Aadhaar-style references like XXXX-XXXX-4821.

    Explicitly rejects unmasked 12-digit numeric identifiers so real Aadhaar-like
    numbers are never stored.
    """
    cleaned = (masked_ref or "").strip().upper()
    if UNMASKED_TWELVE_DIGIT_PATTERN.match(cleaned):
        raise ValueError("Unmasked 12-digit Aadhaar-like numbers are strictly prohibited.")
    if not MASKED_ID_PATTERN.match(cleaned):
        raise ValueError("masked_id_ref must follow fictional masked format 'XXXX-XXXX-1234'.")
    return cleaned


def create_access_token(
    user_id: int,
    role: UserRole | str,
    expires_delta: timedelta | None = None,
) -> str:
    """Create a signed JWT access token containing user id and role."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    role_value = role.value if isinstance(role, UserRole) else str(role)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role_value,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "iss": JWT_ISSUER,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a signed JWT access token."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            issuer=JWT_ISSUER,
            options={"require": ["sub", "role", "exp", "iat", "iss"]},
        )
    except jwt.PyJWTError as exc:
        raise ValueError("Invalid or expired authentication token.") from exc
    return payload


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    """Return the active User if credentials match, otherwise None."""
    normalized_email = (email or "").strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if user is None or not user.is_active:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


def check_role_permission(user_role: UserRole | str, allowed_roles: tuple[UserRole, ...]) -> bool:
    """Return True if user_role belongs to allowed_roles."""
    normalized = user_role.value if isinstance(user_role, UserRole) else str(user_role)
    return normalized in {role.value for role in allowed_roles}


def ensure_roles(user: User, *allowed_roles: UserRole) -> None:
    """Raise PermissionError if a user lacks one of the required backend roles."""
    if not user.is_active:
        raise PermissionError("Inactive account cannot perform this action.")
    if not check_role_permission(user.role, allowed_roles):
        allowed = ", ".join(role.value for role in allowed_roles)
        raise PermissionError(f"Role '{user.role.value}' is not authorized. Required: {allowed}.")


def can_view_individual_citizen_history(actor: User, target_user_id: int) -> bool:
    """Backend privacy gate controlling access to identifiable purchase history.

    - `citizen`: only their OWN history.
    - `government_admin`: permitted for authorised investigation/oversight.
    - `shopkeeper`: NEVER full cross-shop history (only verification summary).
    - `healthcare`: NEVER identifiable citizen histories (aggregates only).
    """
    if not actor.is_active:
        return False
    if actor.role == UserRole.CITIZEN:
        return actor.id == target_user_id
    if actor.role == UserRole.GOVERNMENT_ADMIN:
        return True
    return False


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """FastAPI dependency: authenticate the caller using a Bearer JWT token."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
    except (ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user = db.query(User).filter(User.id == user_id).first()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account not found or inactive.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    # Double-check role embedded in token matches current database role.
    if payload.get("role") != user.role.value:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session role mismatch. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[..., User]:
    """FastAPI dependency factory enforcing strict backend role-based access."""

    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if not check_role_permission(current_user.role, allowed_roles):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource.",
            )
        return current_user

    return _dependency
