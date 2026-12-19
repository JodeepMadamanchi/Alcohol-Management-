"""Shopkeeper Portal endpoints (`/api/shopkeeper`).

Privacy rule: Verification returns ONLY eligibility + remaining allowance summary
— NEVER a citizen's full cross-shop purchase history.
Ethics rule: ML/rule risk flags are strictly advisory & non-blocking.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.pipeline import evaluate_purchase_risk
from app.models import (
    CitizenProfile,
    Product,
    Shop,
    ShopInventory,
    Transaction,
    TransactionStatus,
    User,
    UserRole,
)
from app.schemas import (
    InventoryUpdateRequest,
    RecordTransactionRequest,
    VerifyCitizenRequest,
)
from app.security import require_roles
from app.services.audit import log_audit_event
from app.services.policy import (
    InsufficientStockError,
    PolicyLimitExceededError,
    TransactionLineInput,
    check_purchase_eligibility,
    record_transaction,
)

router = APIRouter(prefix="/api/shopkeeper", tags=["shopkeeper"])


def _get_owned_shop(db: Session, user: User) -> Shop:
    shop = db.query(Shop).filter(Shop.owner_user_id == user.id).order_by(Shop.id.asc()).first()
    if shop is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No shop assigned to this shopkeeper account.",
        )
    return shop


@router.post("/verify")
def shopkeeper_verify_citizen(
    payload: VerifyCitizenRequest,
    current_user: User = Depends(require_roles(UserRole.SHOPKEEPER)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Quick simulated identity, age, and allowance check (no full history leaked)."""
    shop = _get_owned_shop(db, current_user)
    cid = payload.civitrack_id.strip().upper()
    citizen = db.query(CitizenProfile).filter(CitizenProfile.civitrack_id == cid).first()
    if citizen is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Simulated CiviTrack ID '{cid}' not found.",
        )

    now = datetime.now(timezone.utc)
    eligibility = check_purchase_eligibility(
        db, citizen, payload.requested_units, reference_time=now
    )
    risk = evaluate_purchase_risk(
        db,
        citizen_profile_id=citizen.id,
        shop=shop,
        total_units=payload.requested_units,
        total_volume_ml=int(round(payload.requested_units * 330)),
        total_amount_inr=round(payload.requested_units * 150.0, 2),
        occurred_at=now,
    )
    flag = risk["primary_flag"]

    return {
        "verified": True,
        "civitrack_id": citizen.civitrack_id,
        "masked_id_ref": citizen.masked_id_ref,
        "age_verified": citizen.age_verified,
        "eligible": eligibility.eligible,
        "reason": eligibility.reason,
        "remaining_allowance": {
            "daily_remaining_units": eligibility.usage.daily_remaining_units,
            "weekly_remaining_units": eligibility.usage.weekly_remaining_units,
            "monthly_remaining_units": eligibility.usage.monthly_remaining_units,
        },
        "advisory_warning": (
            {
                "alert_type": flag.alert_type.value,
                "severity": flag.severity.value,
                "model_type": flag.model_type,
                "summary": flag.explanation_summary,
                "non_blocking": True,
            }
            if flag is not None
            else None
        ),
        "privacy_note": "Individual cross-shop purchase history is intentionally withheld.",
        "is_simulated": True,
    }


@router.post("/transactions", status_code=status.HTTP_201_CREATED)
def shopkeeper_record_transaction(
    payload: RecordTransactionRequest,
    current_user: User = Depends(require_roles(UserRole.SHOPKEEPER)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Process a simulated sale with live advisory (non-blocking) risk evaluation."""
    shop = _get_owned_shop(db, current_user)
    cid = payload.civitrack_id.strip().upper()
    citizen = db.query(CitizenProfile).filter(CitizenProfile.civitrack_id == cid).first()
    if citizen is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Simulated CiviTrack ID '{cid}' not found.",
        )

    # Always use server UTC clock so clients cannot backdate purchases to bypass limits.
    tx_time = datetime.now(timezone.utc)

    est_units = 0.0
    est_volume = 0
    est_amount = 0.0
    for item in payload.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        if product is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Product ID {item.product_id} not found.",
            )
        est_units += product.standard_units * item.quantity
        est_volume += product.volume_ml * item.quantity
        est_amount += product.unit_price_inr * item.quantity

    risk = evaluate_purchase_risk(
        db,
        citizen_profile_id=citizen.id,
        shop=shop,
        total_units=round(est_units, 2),
        total_volume_ml=est_volume,
        total_amount_inr=round(est_amount, 2),
        occurred_at=tx_time,
    )
    advisory_flag = risk["primary_flag"]

    try:
        txn = record_transaction(
            db,
            actor_user=current_user,
            shop=shop,
            citizen=citizen,
            items=[
                TransactionLineInput(product_id=i.product_id, quantity=i.quantity)
                for i in payload.items
            ],
            occurred_at=tx_time,
            risk_flag=advisory_flag,
        )
    except PolicyLimitExceededError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except InsufficientStockError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except (ValueError, PermissionError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    return {
        "id": txn.id,
        "reference_code": txn.reference_code,
        "status": txn.status.value,
        "verification_ref": txn.verification_ref,
        "total_volume_ml": txn.total_volume_ml,
        "total_units": txn.total_units,
        "total_amount_inr": txn.total_amount_inr,
        "occurred_at": txn.occurred_at.isoformat(),
        "advisory_flag": (
            {
                "alert_type": advisory_flag.alert_type.value,
                "severity": advisory_flag.severity.value,
                "score": advisory_flag.score,
                "model_type": advisory_flag.model_type,
                "explanation_summary": advisory_flag.explanation_summary,
                "contributing_factors": advisory_flag.contributing_factors,
                "non_blocking": True,
            }
            if advisory_flag is not None
            else None
        ),
        "is_simulated": True,
    }


@router.get("/transactions")
def shopkeeper_list_transactions(
    limit: int = 50,
    current_user: User = Depends(require_roles(UserRole.SHOPKEEPER)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return recent transactions recorded at the shopkeeper's own shop."""
    shop = _get_owned_shop(db, current_user)
    safe_limit = max(1, min(limit, 200))

    rows = (
        db.query(Transaction, CitizenProfile.masked_id_ref)
        .join(CitizenProfile, Transaction.citizen_profile_id == CitizenProfile.id)
        .filter(Transaction.shop_id == shop.id)
        .order_by(Transaction.occurred_at.desc())
        .limit(safe_limit)
        .all()
    )
    return {
        "shop_code": shop.shop_code,
        "shop_name": shop.name,
        "transactions": [
            {
                "id": txn.id,
                "reference_code": txn.reference_code,
                "masked_id_ref": masked_ref,
                "total_volume_ml": txn.total_volume_ml,
                "total_units": txn.total_units,
                "total_amount_inr": txn.total_amount_inr,
                "status": txn.status.value,
                "flag_reason": txn.flag_reason,
                "occurred_at": txn.occurred_at.isoformat(),
                "is_simulated": txn.is_simulated,
            }
            for txn, masked_ref in rows
        ],
    }


@router.get("/inventory")
def shopkeeper_inventory(
    current_user: User = Depends(require_roles(UserRole.SHOPKEEPER)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    shop = _get_owned_shop(db, current_user)
    rows = (
        db.query(ShopInventory, Product)
        .join(Product, ShopInventory.product_id == Product.id)
        .filter(ShopInventory.shop_id == shop.id)
        .order_by(Product.category.asc(), Product.name.asc())
        .all()
    )
    return {
        "shop_code": shop.shop_code,
        "shop_name": shop.name,
        "items": [
            {
                "inventory_id": inv.id,
                "product_id": prod.id,
                "sku": prod.sku,
                "name": prod.name,
                "category": prod.category,
                "volume_ml": prod.volume_ml,
                "standard_units": prod.standard_units,
                "unit_price_inr": prod.unit_price_inr,
                "quantity": inv.quantity,
                "reorder_threshold": inv.reorder_threshold,
                "low_stock": inv.quantity <= inv.reorder_threshold,
            }
            for inv, prod in rows
        ],
    }


@router.patch("/inventory/{inventory_id}")
def shopkeeper_update_inventory(
    inventory_id: int,
    payload: InventoryUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.SHOPKEEPER)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    shop = _get_owned_shop(db, current_user)
    inv = (
        db.query(ShopInventory)
        .filter(ShopInventory.id == inventory_id, ShopInventory.shop_id == shop.id)
        .first()
    )
    if inv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Inventory item not found for this shop.",
        )
    old_qty = inv.quantity
    inv.quantity = payload.quantity
    if payload.reorder_threshold is not None:
        inv.reorder_threshold = payload.reorder_threshold

    log_audit_event(
        db,
        action="inventory.updated",
        target_type="shop_inventory",
        target_id=inv.id,
        actor_user=current_user,
        summary=f"Updated stock count for inventory #{inv.id}",
        details={"shop_code": shop.shop_code, "old_qty": old_qty, "new_qty": inv.quantity},
    )
    db.commit()
    return {
        "inventory_id": inv.id,
        "quantity": inv.quantity,
        "reorder_threshold": inv.reorder_threshold,
        "low_stock": inv.quantity <= inv.reorder_threshold,
    }


@router.get("/analytics")
def shopkeeper_analytics(
    current_user: User = Depends(require_roles(UserRole.SHOPKEEPER)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Daily sales summary and warning counts for the shopkeeper's own shop."""
    shop = _get_owned_shop(db, current_user)
    now = datetime.now(timezone.utc)
    last_24h = now - timedelta(hours=24)
    last_14d = now - timedelta(days=14)

    txns_14d = (
        db.query(Transaction)
        .filter(Transaction.shop_id == shop.id, Transaction.occurred_at >= last_14d)
        .all()
    )
    txns_24h = [t for t in txns_14d if t.occurred_at.replace(tzinfo=timezone.utc) >= last_24h] if txns_14d else []

    by_day: dict[str, dict[str, Any]] = {}
    for t in txns_14d:
        day_key = t.occurred_at.date().isoformat()
        bucket = by_day.setdefault(day_key, {"date": day_key, "transactions": 0, "units": 0.0, "revenue_inr": 0.0})
        bucket["transactions"] += 1
        bucket["units"] = round(bucket["units"] + float(t.total_units), 2)
        bucket["revenue_inr"] = round(bucket["revenue_inr"] + float(t.total_amount_inr), 2)

    low_stock_count = (
        db.query(func.count(ShopInventory.id))
        .filter(
            ShopInventory.shop_id == shop.id,
            ShopInventory.quantity <= ShopInventory.reorder_threshold,
        )
        .scalar()
        or 0
    )

    return {
        "shop": {
            "shop_code": shop.shop_code,
            "name": shop.name,
            "district": shop.district,
            "zone": shop.zone,
            "status": shop.status.value,
            "compliance_score": shop.compliance_score,
        },
        "summary_24h": {
            "transactions": len(txns_24h),
            "total_units": round(sum(float(t.total_units) for t in txns_24h), 2),
            "revenue_inr": round(sum(float(t.total_amount_inr) for t in txns_24h), 2),
            "flagged_warnings": sum(1 for t in txns_24h if t.status == TransactionStatus.FLAGGED),
        },
        "low_stock_items": int(low_stock_count),
        "daily_series": [by_day[k] for k in sorted(by_day.keys())],
        "is_simulated": True,
    }
