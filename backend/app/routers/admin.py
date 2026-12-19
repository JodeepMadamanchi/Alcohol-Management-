"""Government Administrator Portal endpoints (`/api/admin`)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import DEMO_POLICY_DISCLAIMER, DEMO_POLICY_LABEL
from app.database import get_db
from app.ml.forecasting import train_and_generate_forecasts
from app.models import (
    AuditLog,
    CitizenProfile,
    DemandForecast,
    Dispute,
    DisputeStatus,
    ReviewStatus,
    RiskAlert,
    Shop,
    ShopStatus,
    Transaction,
    TransactionStatus,
    User,
    UserRole,
)
from app.schemas import (
    AlertReviewRequest,
    DisputeResolutionRequest,
    ForecastRecomputeRequest,
    PolicyUpdateRequest,
    ShopStatusUpdateRequest,
)
from app.security import require_roles
from app.services.audit import log_audit_event
from app.services.policy import get_active_policy, update_policy_settings

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/overview")
def admin_overview(
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Platform-wide monitoring KPIs and active demo policy summary."""
    now = datetime.now(timezone.utc)
    since_30d = now - timedelta(days=30)

    total_txns = db.query(func.count(Transaction.id)).scalar() or 0
    txns_30d = (
        db.query(func.count(Transaction.id))
        .filter(Transaction.occurred_at >= since_30d)
        .scalar()
        or 0
    )
    units_30d = (
        db.query(func.coalesce(func.sum(Transaction.total_units), 0.0))
        .filter(Transaction.occurred_at >= since_30d)
        .scalar()
        or 0.0
    )
    flagged_txns = (
        db.query(func.count(Transaction.id))
        .filter(Transaction.status == TransactionStatus.FLAGGED)
        .scalar()
        or 0
    )
    pending_alerts = (
        db.query(func.count(RiskAlert.id))
        .filter(RiskAlert.review_status == ReviewStatus.PENDING_REVIEW)
        .scalar()
        or 0
    )
    open_disputes = (
        db.query(func.count(Dispute.id))
        .filter(Dispute.status.in_([DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW]))
        .scalar()
        or 0
    )
    active_shops = (
        db.query(func.count(Shop.id)).filter(Shop.status == ShopStatus.ACTIVE).scalar() or 0
    )
    total_shops = db.query(func.count(Shop.id)).scalar() or 0
    total_citizens = db.query(func.count(CitizenProfile.id)).scalar() or 0
    policy = get_active_policy(db)

    return {
        "kpis": {
            "total_transactions": int(total_txns),
            "transactions_30d": int(txns_30d),
            "units_30d": round(float(units_30d), 2),
            "flagged_transactions": int(flagged_txns),
            "pending_alerts": int(pending_alerts),
            "open_disputes": int(open_disputes),
            "active_shops": int(active_shops),
            "total_shops": int(total_shops),
            "simulated_citizens": int(total_citizens),
        },
        "policy": {
            "version": policy.version,
            "daily_limit_units": policy.daily_limit_units,
            "weekly_limit_units": policy.weekly_limit_units,
            "monthly_limit_units": policy.monthly_limit_units,
            "label": DEMO_POLICY_LABEL,
            "disclaimer": DEMO_POLICY_DISCLAIMER,
        },
        "is_simulated": True,
    }


@router.get("/analytics/regions")
def admin_regional_analytics(
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """State and district/zone-level simulated transaction & alert analytics."""
    rows = (
        db.query(
            Transaction.district,
            Transaction.zone,
            func.count(Transaction.id).label("transactions"),
            func.coalesce(func.sum(Transaction.total_units), 0.0).label("total_units"),
            func.coalesce(func.sum(Transaction.total_amount_inr), 0.0).label("revenue_inr"),
        )
        .group_by(Transaction.district, Transaction.zone)
        .order_by(func.sum(Transaction.total_units).desc())
        .all()
    )
    flagged_map = dict(
        db.query(Transaction.zone, func.count(Transaction.id))
        .filter(Transaction.status == TransactionStatus.FLAGGED)
        .group_by(Transaction.zone)
        .all()
    )

    return {
        "regions": [
            {
                "district": r.district,
                "zone": r.zone,
                "transactions": int(r.transactions),
                "total_units": round(float(r.total_units), 2),
                "revenue_inr": round(float(r.revenue_inr), 2),
                "flagged_count": int(flagged_map.get(r.zone, 0)),
                "is_simulated": True,
            }
            for r in rows
        ],
        "is_simulated": True,
    }


@router.get("/transactions")
def admin_transactions(
    limit: int = 100,
    status_filter: str | None = None,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    safe_limit = max(1, min(limit, 300))
    query = (
        db.query(Transaction, Shop.name.label("shop_name"), CitizenProfile.civitrack_id)
        .join(Shop, Transaction.shop_id == Shop.id)
        .join(CitizenProfile, Transaction.citizen_profile_id == CitizenProfile.id)
    )
    if status_filter:
        try:
            st = TransactionStatus(status_filter)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid status filter '{status_filter}'.",
            ) from exc
        query = query.filter(Transaction.status == st)

    rows = query.order_by(Transaction.occurred_at.desc()).limit(safe_limit).all()
    return {
        "transactions": [
            {
                "id": txn.id,
                "reference_code": txn.reference_code,
                "civitrack_id": cid,
                "shop_name": shop_name,
                "district": txn.district,
                "zone": txn.zone,
                "total_units": txn.total_units,
                "total_amount_inr": txn.total_amount_inr,
                "status": txn.status.value,
                "flag_reason": txn.flag_reason,
                "occurred_at": txn.occurred_at.isoformat(),
                "is_simulated": txn.is_simulated,
            }
            for txn, shop_name, cid in rows
        ]
    }


@router.get("/alerts")
def admin_list_alerts(
    review_status: str | None = None,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    query = (
        db.query(RiskAlert, CitizenProfile.civitrack_id)
        .join(CitizenProfile, RiskAlert.citizen_profile_id == CitizenProfile.id)
    )
    if review_status:
        try:
            rs = ReviewStatus(review_status)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid review_status '{review_status}'.",
            ) from exc
        query = query.filter(RiskAlert.review_status == rs)

    rows = query.order_by(RiskAlert.created_at.desc()).all()
    return {
        "alerts": [
            {
                "id": a.id,
                "transaction_id": a.transaction_id,
                "civitrack_id": cid,
                "alert_type": a.alert_type.value,
                "severity": a.severity.value,
                "score": a.score,
                "model_type": a.model_type,
                "explanation_summary": a.explanation_summary,
                "contributing_factors": a.contributing_factors,
                "review_status": a.review_status.value,
                "review_note": a.review_note,
                "reviewed_at": a.reviewed_at.isoformat() if a.reviewed_at else None,
                "created_at": a.created_at.isoformat(),
                "is_simulated": a.is_simulated,
            }
            for a, cid in rows
        ]
    }


@router.patch("/alerts/{alert_id}/review")
def admin_review_alert(
    alert_id: int,
    payload: AlertReviewRequest,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Human-in-the-loop review for an AI/rule risk alert."""
    alert = db.query(RiskAlert).filter(RiskAlert.id == alert_id).first()
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="RiskAlert not found.")

    alert.review_status = ReviewStatus(payload.review_status)
    alert.review_note = payload.review_note.strip()
    alert.reviewed_by_user_id = current_user.id
    alert.reviewed_at = datetime.now(timezone.utc)

    log_audit_event(
        db,
        action="alert.reviewed",
        target_type="risk_alert",
        target_id=alert.id,
        actor_user=current_user,
        summary=f"Admin marked alert #{alert.id} as '{alert.review_status.value}'",
        details={"review_status": alert.review_status.value, "model_type": alert.model_type},
    )
    db.commit()
    return {
        "id": alert.id,
        "review_status": alert.review_status.value,
        "review_note": alert.review_note,
        "reviewed_at": alert.reviewed_at.isoformat(),
    }


@router.get("/shops")
def admin_list_shops(
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    shops = db.query(Shop).order_by(Shop.district.asc(), Shop.zone.asc()).all()
    return {
        "shops": [
            {
                "id": s.id,
                "shop_code": s.shop_code,
                "name": s.name,
                "license_ref": s.license_ref,
                "district": s.district,
                "zone": s.zone,
                "latitude": s.latitude,
                "longitude": s.longitude,
                "status": s.status.value,
                "compliance_score": s.compliance_score,
                "is_simulated": s.is_simulated,
            }
            for s in shops
        ]
    }


@router.patch("/shops/{shop_id}")
def admin_update_shop(
    shop_id: int,
    payload: ShopStatusUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if shop is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop not found.")

    old_status = shop.status.value
    shop.status = ShopStatus(payload.status)
    if payload.compliance_score is not None:
        shop.compliance_score = round(payload.compliance_score, 1)

    log_audit_event(
        db,
        action="shop.status_updated",
        target_type="shop",
        target_id=shop.shop_code,
        actor_user=current_user,
        summary=f"Shop {shop.shop_code} status changed {old_status} -> {shop.status.value}",
        details={
            "old_status": old_status,
            "new_status": shop.status.value,
            "compliance_score": shop.compliance_score,
            "note": payload.note or "",
        },
    )
    db.commit()
    return {
        "id": shop.id,
        "shop_code": shop.shop_code,
        "status": shop.status.value,
        "compliance_score": shop.compliance_score,
    }


@router.get("/disputes")
def admin_list_disputes(
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = (
        db.query(Dispute, CitizenProfile.civitrack_id, Transaction.reference_code)
        .join(CitizenProfile, Dispute.citizen_profile_id == CitizenProfile.id)
        .join(Transaction, Dispute.transaction_id == Transaction.id)
        .order_by(Dispute.created_at.desc())
        .all()
    )
    return {
        "disputes": [
            {
                "id": d.id,
                "transaction_id": d.transaction_id,
                "transaction_ref": txn_ref,
                "civitrack_id": cid,
                "reason": d.reason,
                "status": d.status.value,
                "resolution_note": d.resolution_note,
                "created_at": d.created_at.isoformat(),
                "resolved_at": d.resolved_at.isoformat() if d.resolved_at else None,
            }
            for d, cid, txn_ref in rows
        ]
    }


@router.patch("/disputes/{dispute_id}")
def admin_resolve_dispute(
    dispute_id: int,
    payload: DisputeResolutionRequest,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    dispute = db.query(Dispute).filter(Dispute.id == dispute_id).first()
    if dispute is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dispute not found.")

    dispute.status = DisputeStatus(payload.status)
    dispute.resolution_note = payload.resolution_note.strip()
    dispute.resolved_by_user_id = current_user.id
    if dispute.status in (DisputeStatus.RESOLVED, DisputeStatus.REJECTED):
        dispute.resolved_at = datetime.now(timezone.utc)

    log_audit_event(
        db,
        action="dispute.updated",
        target_type="dispute",
        target_id=dispute.id,
        actor_user=current_user,
        summary=f"Dispute #{dispute.id} updated to '{dispute.status.value}'",
        details={"status": dispute.status.value},
    )
    db.commit()
    return {
        "id": dispute.id,
        "status": dispute.status.value,
        "resolution_note": dispute.resolution_note,
        "resolved_at": dispute.resolved_at.isoformat() if dispute.resolved_at else None,
    }


@router.get("/policy")
def admin_get_policy(
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    policy = get_active_policy(db)
    return {
        "version": policy.version,
        "daily_limit_units": policy.daily_limit_units,
        "weekly_limit_units": policy.weekly_limit_units,
        "monthly_limit_units": policy.monthly_limit_units,
        "label": policy.label,
        "disclaimer": policy.disclaimer,
        "change_reason": policy.change_reason,
        "updated_at": policy.updated_at.isoformat(),
    }


@router.put("/policy")
def admin_update_policy(
    payload: PolicyUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        updated = update_policy_settings(
            db,
            actor_user=current_user,
            daily_limit_units=payload.daily_limit_units,
            weekly_limit_units=payload.weekly_limit_units,
            monthly_limit_units=payload.monthly_limit_units,
            change_reason=payload.change_reason,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return {
        "version": updated.version,
        "daily_limit_units": updated.daily_limit_units,
        "weekly_limit_units": updated.weekly_limit_units,
        "monthly_limit_units": updated.monthly_limit_units,
        "label": updated.label,
        "disclaimer": updated.disclaimer,
        "change_reason": updated.change_reason,
        "updated_at": updated.updated_at.isoformat(),
    }


@router.get("/forecasts")
def admin_get_forecasts(
    zone: str | None = None,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    query = db.query(DemandForecast)
    if zone:
        query = query.filter(DemandForecast.zone == zone)
    rows = query.order_by(DemandForecast.forecast_date.asc(), DemandForecast.zone.asc()).all()
    return {
        "forecasts": [
            {
                "district": r.district,
                "zone": r.zone,
                "forecast_date": r.forecast_date.isoformat(),
                "predicted_units": r.predicted_units,
                "lower_bound_units": r.lower_bound_units,
                "upper_bound_units": r.upper_bound_units,
                "model_name": r.model_name,
                "is_simulated": r.is_simulated,
            }
            for r in rows
        ],
        "disclaimer": "Simulated demand forecasts for hackathon demonstration only.",
        "is_simulated": True,
    }


@router.post("/forecasts/recompute")
def admin_recompute_forecasts(
    payload: ForecastRecomputeRequest,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        meta = train_and_generate_forecasts(db, horizon_days=payload.horizon_days)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    log_audit_event(
        db,
        action="forecast.recomputed",
        target_type="demand_forecast",
        target_id=meta["model_name"],
        actor_user=current_user,
        summary=f"Recomputed {meta['horizon_days']}-day simulated demand forecasts",
        details={
            "horizon_days": meta["horizon_days"],
            "forecasts_written": meta["forecasts_written"],
            "mae_simulated": meta["mae_simulated"],
            "rmse_simulated": meta["rmse_simulated"],
        },
        commit=True,
    )
    return meta


@router.get("/audit-logs")
def admin_audit_logs(
    limit: int = 100,
    current_user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    safe_limit = max(1, min(limit, 300))
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(safe_limit).all()
    return {
        "logs": [
            {
                "id": log.id,
                "actor_user_id": log.actor_user_id,
                "actor_role": log.actor_role,
                "action": log.action,
                "target_type": log.target_type,
                "target_id": log.target_id,
                "summary": log.summary,
                "details": log.details,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
    }
