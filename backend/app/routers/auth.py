"""Authentication & demo-account discovery endpoints (`/api/auth`)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User
from app.schemas import LoginRequest
from app.security import authenticate_user, create_access_token, get_current_user
from app.seed import DEMO_ACCOUNTS, DEMO_PASSWORD_PLAIN
from app.services.audit import log_audit_event

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _serialize_user(user: User) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role.value,
        "district": user.district,
        "is_active": user.is_active,
        "is_demo": user.is_demo,
    }
    if user.citizen_profile is not None:
        data["civitrack_id"] = user.citizen_profile.civitrack_id
        data["masked_id_ref"] = user.citizen_profile.masked_id_ref
        data["zone"] = user.citizen_profile.zone
    return data


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Authenticate a fictional demo user and return a signed JWT access token."""
    user = authenticate_user(db, payload.email, payload.password)
    if user is None:
        log_audit_event(
            db,
            action="auth.login_failed",
            target_type="user",
            actor_role="anonymous",
            summary="Failed login attempt",
            details={"reason": "invalid_credentials"},
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user_id=user.id, role=user.role)
    log_audit_event(
        db,
        action="auth.login_success",
        target_type="user",
        target_id=user.id,
        actor_user=user,
        summary=f"User signed in with role '{user.role.value}'",
        details={"role": user.role.value},
        commit=True,
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
        "is_simulated": True,
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Return the currently authenticated user profile."""
    return {
        "user": _serialize_user(current_user),
        "is_simulated": True,
    }


@router.get("/demo-accounts")
def list_demo_accounts() -> dict[str, Any]:
    """Expose quick-login hints ONLY when `DEMO_MODE=true`."""
    settings = get_settings()
    if not settings.DEMO_MODE:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Demo accounts endpoint is disabled.",
        )
    return {
        "demo_mode": True,
        "disclaimer": "Fictional local hackathon demo accounts only — no real identities.",
        "accounts": [
            {
                "email": acct["email"],
                "full_name": acct["full_name"],
                "role": acct["role"].value,
                "district": acct["district"],
                "demo_password": DEMO_PASSWORD_PLAIN,
            }
            for acct in DEMO_ACCOUNTS
        ],
    }
