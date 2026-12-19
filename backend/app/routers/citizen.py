"""Citizen Portal endpoints (`/api/citizen`) — strict own-data access only."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import DEMO_POLICY_DISCLAIMER, DEMO_POLICY_LABEL
from app.database import get_db
from app.ml.pipeline import get_citizen_wellness_insights
from app.models import (
    CitizenProfile,
    Dispute,
    DisputeStatus,
    Notification,
    ReferralStatus,
    RiskAlert,
    Shop,
    SupportReferral,
    SupportResource,
    Transaction,
    TransactionStatus,
    User,
    UserRole,
)
from app.schemas import (
    AnonymousReferralRequest,
    DisputeCreateRequest,
    PrivacySettingsUpdate,
    VoluntaryLimitsUpdate,
)
from app.security import require_roles
from app.services.audit import log_audit_event
from app.services.policy import calculate_usage, get_active_policy, update_voluntary_limits

router = APIRouter(prefix="/api/citizen", tags=["citizen"])


def _get_citizen_profile(db: Session, user: User) -> CitizenProfile:
    profile = db.query(CitizenProfile).filter(CitizenProfile.user_id == user.id).first()
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Citizen profile not found.",
        )
    return profile


def _serialize_usage(usage) -> dict[str, Any]:
    return {
        "daily_used_units": usage.daily_used_units,
        "weekly_used_units": usage.weekly_used_units,
        "monthly_used_units": usage.monthly_used_units,
        "daily_remaining_units": usage.daily_remaining_units,
        "weekly_remaining_units": usage.weekly_remaining_units,
        "monthly_remaining_units": usage.monthly_remaining_units,
        "effective_limits": {
            "daily_limit_units": usage.effective_limits.daily_limit_units,
            "weekly_limit_units": usage.effective_limits.weekly_limit_units,
            "monthly_limit_units": usage.effective_limits.monthly_limit_units,
            "policy_version": usage.effective_limits.policy_version,
            "has_voluntary_override": usage.effective_limits.has_voluntary_override,
        },
    }


@router.get("/dashboard")
def citizen_dashboard(
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Personal dashboard: remaining allowance, 30-day summary, alerts, and wellness tips."""
    profile = _get_citizen_profile(db, current_user)
    policy = get_active_policy(db)
    usage = calculate_usage(db, profile)
    insights = get_citizen_wellness_insights(db, citizen=profile)

    since_30d = datetime.now(timezone.utc) - timedelta(days=30)
    recent_txns = (
        db.query(Transaction)
        .filter(
            Transaction.citizen_profile_id == profile.id,
            Transaction.occurred_at >= since_30d,
        )
        .order_by(Transaction.occurred_at.desc())
        .all()
    )
    open_alerts = (
        db.query(RiskAlert)
        .filter(RiskAlert.citizen_profile_id == profile.id)
        .order_by(RiskAlert.created_at.desc())
        .limit(5)
        .all()
    )
    unread_notifications = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    open_disputes = (
        db.query(Dispute)
        .filter(
            Dispute.citizen_profile_id == profile.id,
            Dispute.status.in_([DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW]),
        )
        .count()
    )

    return {
        "profile": {
            "full_name": current_user.full_name,
            "civitrack_id": profile.civitrack_id,
            "masked_id_ref": profile.masked_id_ref,
            "age_verified": profile.age_verified,
            "district": profile.district,
            "zone": profile.zone,
            "share_anonymised_trends": profile.share_anonymised_trends,
            "support_prompts_enabled": profile.support_prompts_enabled,
        },
        "usage": _serialize_usage(usage),
        "common_policy": {
            "version": policy.version,
            "daily_limit_units": policy.daily_limit_units,
            "weekly_limit_units": policy.weekly_limit_units,
            "monthly_limit_units": policy.monthly_limit_units,
            "label": DEMO_POLICY_LABEL,
            "disclaimer": DEMO_POLICY_DISCLAIMER,
        },
        "counts": {
            "transactions_30d": len(recent_txns),
            "alerts_count": len(open_alerts),
            "unread_notifications": unread_notifications,
            "open_disputes": open_disputes,
        },
        "wellness_insights": {
            "behavior": {
                k: v for k, v in insights["behavior"].items() if k != "early_warning_flag"
            },
            "has_optional_checkin": insights["behavior"]["early_warning_flag"] is not None,
            "pattern_tags": insights["pattern_tags"],
            "recommendations": insights["recommendations"],
            "is_diagnostic": False,
        },
        "is_simulated": True,
    }


@router.get("/transactions")
def citizen_transactions(
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return ONLY the citizen's own purchase history from the last 30 days."""
    profile = _get_citizen_profile(db, current_user)
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)

    txns = (
        db.query(Transaction, Shop.name.label("shop_name"))
        .join(Shop, Transaction.shop_id == Shop.id)
        .filter(
            Transaction.citizen_profile_id == profile.id,
            Transaction.occurred_at >= cutoff,
        )
        .order_by(Transaction.occurred_at.desc())
        .all()
    )

    items = [
        {
            "id": txn.id,
            "reference_code": txn.reference_code,
            "shop_name": shop_name,
            "district": txn.district,
            "zone": txn.zone,
            "total_volume_ml": txn.total_volume_ml,
            "total_units": txn.total_units,
            "total_amount_inr": txn.total_amount_inr,
            "status": txn.status.value,
            "flag_reason": txn.flag_reason,
            "occurred_at": txn.occurred_at.isoformat(),
            "is_simulated": txn.is_simulated,
        }
        for txn, shop_name in txns
    ]
    return {"window_days": 30, "transactions": items, "is_simulated": True}


@router.get("/alerts")
def citizen_alerts(
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return explainable alerts belonging strictly to this citizen."""
    profile = _get_citizen_profile(db, current_user)
    alerts = (
        db.query(RiskAlert)
        .filter(RiskAlert.citizen_profile_id == profile.id)
        .order_by(RiskAlert.created_at.desc())
        .all()
    )
    return {
        "alerts": [
            {
                "id": a.id,
                "transaction_id": a.transaction_id,
                "alert_type": a.alert_type.value,
                "severity": a.severity.value,
                "score": a.score,
                "model_type": a.model_type,
                "explanation_summary": a.explanation_summary,
                "contributing_factors": a.contributing_factors,
                "review_status": a.review_status.value,
                "review_note": a.review_note,
                "created_at": a.created_at.isoformat(),
                "is_simulated": a.is_simulated,
            }
            for a in alerts
        ],
        "is_simulated": True,
    }


@router.put("/limits")
def citizen_update_voluntary_limits(
    payload: VoluntaryLimitsUpdate,
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Allow a citizen to set voluntary LOWER personal purchase caps only."""
    profile = _get_citizen_profile(db, current_user)
    try:
        effective = update_voluntary_limits(
            db,
            actor_user=current_user,
            citizen=profile,
            voluntary_daily=payload.voluntary_daily_limit_units,
            voluntary_weekly=payload.voluntary_weekly_limit_units,
            voluntary_monthly=payload.voluntary_monthly_limit_units,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return {
        "effective_limits": {
            "daily_limit_units": effective.daily_limit_units,
            "weekly_limit_units": effective.weekly_limit_units,
            "monthly_limit_units": effective.monthly_limit_units,
            "policy_version": effective.policy_version,
            "has_voluntary_override": effective.has_voluntary_override,
        },
        "disclaimer": DEMO_POLICY_DISCLAIMER,
    }


@router.get("/disputes")
def citizen_list_disputes(
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    profile = _get_citizen_profile(db, current_user)
    disputes = (
        db.query(Dispute)
        .filter(Dispute.citizen_profile_id == profile.id)
        .order_by(Dispute.created_at.desc())
        .all()
    )
    return {
        "disputes": [
            {
                "id": d.id,
                "transaction_id": d.transaction_id,
                "reason": d.reason,
                "status": d.status.value,
                "resolution_note": d.resolution_note,
                "created_at": d.created_at.isoformat(),
                "resolved_at": d.resolved_at.isoformat() if d.resolved_at else None,
            }
            for d in disputes
        ]
    }


@router.post("/disputes", status_code=status.HTTP_201_CREATED)
def citizen_create_dispute(
    payload: DisputeCreateRequest,
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Let a citizen challenge/dispute one of their own transactions."""
    profile = _get_citizen_profile(db, current_user)
    txn = db.query(Transaction).filter(Transaction.id == payload.transaction_id).first()
    if txn is None or txn.citizen_profile_id != profile.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found for this citizen.",
        )

    dispute = Dispute(
        transaction_id=txn.id,
        citizen_profile_id=profile.id,
        reason=payload.reason.strip(),
        status=DisputeStatus.OPEN,
    )
    txn.status = TransactionStatus.DISPUTED
    db.add(dispute)
    db.flush()

    log_audit_event(
        db,
        action="dispute.created",
        target_type="dispute",
        target_id=dispute.id,
        actor_user=current_user,
        summary=f"Citizen disputed transaction {txn.reference_code}",
        details={"transaction_ref": txn.reference_code},
    )
    db.commit()
    db.refresh(dispute)
    return {
        "id": dispute.id,
        "transaction_id": dispute.transaction_id,
        "status": dispute.status.value,
        "reason": dispute.reason,
        "created_at": dispute.created_at.isoformat(),
    }


@router.get("/notifications")
def citizen_notifications(
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    notes = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .all()
    )
    return {
        "notifications": [
            {
                "id": n.id,
                "category": n.category,
                "title": n.title,
                "message": n.message,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat(),
            }
            for n in notes
        ]
    }


@router.patch("/notifications/{notification_id}/read")
def citizen_mark_notification_read(
    notification_id: int,
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    note = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    note.is_read = True
    db.commit()
    return {"id": note.id, "is_read": True}


@router.get("/support")
def citizen_support_insights(
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return voluntary, non-judgmental support tips and wellness trend summary."""
    profile = _get_citizen_profile(db, current_user)
    insights = get_citizen_wellness_insights(db, citizen=profile)
    behavior = {k: v for k, v in insights["behavior"].items() if k != "early_warning_flag"}
    ew = insights["behavior"]["early_warning_flag"]
    return {
        "support_prompts_enabled": profile.support_prompts_enabled,
        "behavior": behavior,
        "early_warning": (
            {
                "summary": ew.explanation_summary,
                "contributing_factors": ew.contributing_factors,
                "is_diagnostic": False,
            }
            if ew is not None
            else None
        ),
        "recommendations": insights["recommendations"],
        "is_simulated": True,
    }


@router.post("/support/referral", status_code=status.HTTP_201_CREATED)
def citizen_opt_in_anonymous_referral(
    payload: AnonymousReferralRequest,
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Create an ANONYMOUS voluntary support referral (NO citizen ID stored)."""
    profile = _get_citizen_profile(db, current_user)
    resource = (
        db.query(SupportResource)
        .filter(SupportResource.id == payload.resource_id, SupportResource.is_active.is_(True))
        .first()
    )
    if resource is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Support resource not found.")

    referral = SupportReferral(
        referral_code=f"REF-ANON-{secrets.token_hex(3).upper()}",
        district=profile.district,
        zone=profile.zone,
        age_band=profile.age_band,
        resource_id=resource.id,
        status=ReferralStatus.REQUESTED,
        is_simulated=True,
    )
    db.add(referral)
    db.commit()
    return {
        "referral_code": referral.referral_code,
        "status": referral.status.value,
        "anonymised": True,
        "note": "Your request was logged anonymously without linking to your purchase history.",
    }


@router.put("/privacy")
def citizen_update_privacy(
    payload: PrivacySettingsUpdate,
    current_user: User = Depends(require_roles(UserRole.CITIZEN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    profile = _get_citizen_profile(db, current_user)
    if payload.share_anonymised_trends is not None:
        profile.share_anonymised_trends = payload.share_anonymised_trends
    if payload.support_prompts_enabled is not None:
        profile.support_prompts_enabled = payload.support_prompts_enabled

    log_audit_event(
        db,
        action="citizen.privacy_updated",
        target_type="citizen_profile",
        target_id=profile.civitrack_id,
        actor_user=current_user,
        summary="Citizen updated privacy and support prompt preferences",
        details={
            "share_anonymised_trends": profile.share_anonymised_trends,
            "support_prompts_enabled": profile.support_prompts_enabled,
        },
    )
    db.commit()
    return {
        "share_anonymised_trends": profile.share_anonymised_trends,
        "support_prompts_enabled": profile.support_prompts_enabled,
    }
