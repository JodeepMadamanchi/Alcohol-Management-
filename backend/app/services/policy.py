"""Common configurable demo policy limits, transaction processing, and privacy-safe aggregates.

Key Ethics & Safety Guarantees:
1. Purchase limits are common, configurable demo policy settings — NEVER based on
   income, BPL/APL status, or social background.
2. Citizens may voluntarily LOWER their personal limits, never raise them above
   the common policy limit.
3. AI/anomaly flags NEVER automatically block or punish a citizen; flagged sales
   proceed with a `pending_review` RiskAlert queued for human review.
4. Healthcare aggregates contain zero citizen identifiers and suppress any bucket
   with fewer distinct citizens than `HEALTHCARE_MIN_COHORT_SIZE`.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import DEMO_POLICY_DISCLAIMER, DEMO_POLICY_LABEL, get_settings
from app.models import (
    AlertSeverity,
    AlertType,
    CitizenProfile,
    PolicySetting,
    Product,
    ReviewStatus,
    RiskAlert,
    Shop,
    ShopInventory,
    ShopStatus,
    Transaction,
    TransactionItem,
    TransactionStatus,
    User,
    UserRole,
)
from app.security import ensure_roles
from app.services.audit import log_audit_event

COUNTABLE_STATUSES = (
    TransactionStatus.COMPLETED,
    TransactionStatus.FLAGGED,
    TransactionStatus.DISPUTED,
)


class PolicyLimitExceededError(ValueError):
    """Raised when a requested purchase exceeds common or voluntary policy limits."""

    def __init__(self, message: str, eligibility: EligibilityResult) -> None:
        super().__init__(message)
        self.eligibility = eligibility


class InsufficientStockError(ValueError):
    """Raised when a shop does not have enough inventory for a requested item."""


@dataclass(frozen=True)
class EffectiveLimits:
    daily_limit_units: float
    weekly_limit_units: float
    monthly_limit_units: float
    policy_version: int
    has_voluntary_override: bool


@dataclass(frozen=True)
class UsageSnapshot:
    daily_used_units: float
    weekly_used_units: float
    monthly_used_units: float
    daily_remaining_units: float
    weekly_remaining_units: float
    monthly_remaining_units: float
    effective_limits: EffectiveLimits


@dataclass(frozen=True)
class EligibilityResult:
    eligible: bool
    reason: str
    requested_units: float
    usage: UsageSnapshot


@dataclass(frozen=True)
class TransactionLineInput:
    product_id: int
    quantity: int


@dataclass(frozen=True)
class AdvisoryRiskFlag:
    """Advisory flag passed by rule/ML detectors — NEVER auto-blocks a citizen."""

    alert_type: AlertType
    severity: AlertSeverity
    score: float
    model_type: str
    explanation_summary: str
    contributing_factors: list[str]


def _as_utc(dt: datetime | None) -> datetime:
    """Normalize SQLite naive timestamps to timezone-aware UTC datetimes."""
    if dt is None:
        return datetime.now(timezone.utc)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _validate_limit_hierarchy(daily: float, weekly: float, monthly: float) -> None:
    if daily <= 0 or weekly <= 0 or monthly <= 0:
        raise ValueError("All policy limits must be greater than zero.")
    if daily > weekly:
        raise ValueError("Daily limit cannot exceed weekly limit.")
    if weekly > monthly:
        raise ValueError("Weekly limit cannot exceed monthly limit.")


def get_active_policy(db: Session) -> PolicySetting:
    """Return the currently active common demo policy, creating default v1 if absent."""
    policy = (
        db.query(PolicySetting)
        .filter(PolicySetting.is_active.is_(True))
        .order_by(PolicySetting.version.desc())
        .first()
    )
    if policy is not None:
        return policy

    settings = get_settings()
    policy = PolicySetting(
        version=1,
        is_active=True,
        daily_limit_units=settings.DEFAULT_DAILY_LIMIT_UNITS,
        weekly_limit_units=settings.DEFAULT_WEEKLY_LIMIT_UNITS,
        monthly_limit_units=settings.DEFAULT_MONTHLY_LIMIT_UNITS,
        label=DEMO_POLICY_LABEL,
        disclaimer=DEMO_POLICY_DISCLAIMER,
        change_reason="Initial fictional illustrative demo policy defaults",
        updated_by_user_id=None,
    )
    db.add(policy)
    db.flush()
    return policy


def update_policy_settings(
    db: Session,
    *,
    actor_user: User,
    daily_limit_units: float,
    weekly_limit_units: float,
    monthly_limit_units: float,
    change_reason: str,
) -> PolicySetting:
    """Version and update common demo policy limits (government_admin only)."""
    ensure_roles(actor_user, UserRole.GOVERNMENT_ADMIN)
    _validate_limit_hierarchy(daily_limit_units, weekly_limit_units, monthly_limit_units)
    cleaned_reason = (change_reason or "").strip()
    if not cleaned_reason:
        raise ValueError("A brief reason is required when changing demo policy settings.")

    current = get_active_policy(db)
    previous_snapshot = {
        "version": current.version,
        "daily_limit_units": current.daily_limit_units,
        "weekly_limit_units": current.weekly_limit_units,
        "monthly_limit_units": current.monthly_limit_units,
    }
    current.is_active = False

    max_version = db.query(func.max(PolicySetting.version)).scalar() or current.version
    new_policy = PolicySetting(
        version=int(max_version) + 1,
        is_active=True,
        daily_limit_units=round(float(daily_limit_units), 2),
        weekly_limit_units=round(float(weekly_limit_units), 2),
        monthly_limit_units=round(float(monthly_limit_units), 2),
        label=DEMO_POLICY_LABEL,
        disclaimer=DEMO_POLICY_DISCLAIMER,
        change_reason=cleaned_reason[:255],
        updated_by_user_id=actor_user.id,
    )
    db.add(new_policy)
    db.flush()

    log_audit_event(
        db,
        action="policy.updated",
        target_type="policy_setting",
        target_id=new_policy.version,
        actor_user=actor_user,
        summary=f"Updated demo policy settings to v{new_policy.version}",
        details={
            "previous": previous_snapshot,
            "new": {
                "version": new_policy.version,
                "daily_limit_units": new_policy.daily_limit_units,
                "weekly_limit_units": new_policy.weekly_limit_units,
                "monthly_limit_units": new_policy.monthly_limit_units,
            },
            "reason": new_policy.change_reason,
            "label": DEMO_POLICY_LABEL,
        },
    )
    db.commit()
    db.refresh(new_policy)
    return new_policy


def get_effective_limits(citizen: CitizenProfile, policy: PolicySetting) -> EffectiveLimits:
    """Combine common demo policy with optional voluntary LOWER personal limits."""
    daily = policy.daily_limit_units
    weekly = policy.weekly_limit_units
    monthly = policy.monthly_limit_units
    voluntary_used = False

    if citizen.voluntary_daily_limit_units is not None:
        daily = min(daily, citizen.voluntary_daily_limit_units)
        voluntary_used = True
    if citizen.voluntary_weekly_limit_units is not None:
        weekly = min(weekly, citizen.voluntary_weekly_limit_units)
        voluntary_used = True
    if citizen.voluntary_monthly_limit_units is not None:
        monthly = min(monthly, citizen.voluntary_monthly_limit_units)
        voluntary_used = True

    return EffectiveLimits(
        daily_limit_units=round(daily, 2),
        weekly_limit_units=round(weekly, 2),
        monthly_limit_units=round(monthly, 2),
        policy_version=policy.version,
        has_voluntary_override=voluntary_used,
    )


def update_voluntary_limits(
    db: Session,
    *,
    actor_user: User,
    citizen: CitizenProfile,
    voluntary_daily: float | None,
    voluntary_weekly: float | None,
    voluntary_monthly: float | None,
) -> EffectiveLimits:
    """Let a citizen voluntarily set LOWER personal limits (never above common policy)."""
    ensure_roles(actor_user, UserRole.CITIZEN)
    if actor_user.id != citizen.user_id:
        raise PermissionError("Citizens may only update their own voluntary purchase limits.")

    policy = get_active_policy(db)

    def _validate_one(value: float | None, common_cap: float, name: str) -> float | None:
        if value is None:
            return None
        if value <= 0:
            raise ValueError(f"Voluntary {name} limit must be greater than zero.")
        if value > common_cap:
            raise ValueError(
                f"Voluntary {name} limit ({value}) cannot exceed the common demo policy limit ({common_cap})."
            )
        return round(float(value), 2)

    daily = _validate_one(voluntary_daily, policy.daily_limit_units, "daily")
    weekly = _validate_one(voluntary_weekly, policy.weekly_limit_units, "weekly")
    monthly = _validate_one(voluntary_monthly, policy.monthly_limit_units, "monthly")

    # Verify the resulting effective limits still follow daily <= weekly <= monthly.
    eff_d = daily if daily is not None else policy.daily_limit_units
    eff_w = weekly if weekly is not None else policy.weekly_limit_units
    eff_m = monthly if monthly is not None else policy.monthly_limit_units
    _validate_limit_hierarchy(eff_d, eff_w, eff_m)

    citizen.voluntary_daily_limit_units = daily
    citizen.voluntary_weekly_limit_units = weekly
    citizen.voluntary_monthly_limit_units = monthly
    db.flush()

    log_audit_event(
        db,
        action="citizen.voluntary_limits_updated",
        target_type="citizen_profile",
        target_id=citizen.civitrack_id,
        actor_user=actor_user,
        summary="Citizen updated voluntary personal limit preferences",
        details={
            "voluntary_daily": daily,
            "voluntary_weekly": weekly,
            "voluntary_monthly": monthly,
            "policy_version": policy.version,
        },
    )
    db.commit()
    db.refresh(citizen)
    return get_effective_limits(citizen, policy)


def _sum_units_since(db: Session, citizen_profile_id: int, since: datetime, until: datetime) -> float:
    total = (
        db.query(func.coalesce(func.sum(Transaction.total_units), 0.0))
        .filter(
            Transaction.citizen_profile_id == citizen_profile_id,
            Transaction.status.in_(COUNTABLE_STATUSES),
            Transaction.occurred_at >= since,
            Transaction.occurred_at <= until,
        )
        .scalar()
    )
    return round(float(total or 0.0), 2)


def calculate_usage(
    db: Session,
    citizen: CitizenProfile,
    *,
    reference_time: datetime | None = None,
) -> UsageSnapshot:
    """Compute rolling 24h, 7-day, and 30-day usage and remaining allowances."""
    now = _as_utc(reference_time)
    policy = get_active_policy(db)
    limits = get_effective_limits(citizen, policy)

    daily_used = _sum_units_since(db, citizen.id, now - timedelta(hours=24), now)
    weekly_used = _sum_units_since(db, citizen.id, now - timedelta(days=7), now)
    monthly_used = _sum_units_since(db, citizen.id, now - timedelta(days=30), now)

    return UsageSnapshot(
        daily_used_units=daily_used,
        weekly_used_units=weekly_used,
        monthly_used_units=monthly_used,
        daily_remaining_units=round(max(0.0, limits.daily_limit_units - daily_used), 2),
        weekly_remaining_units=round(max(0.0, limits.weekly_limit_units - weekly_used), 2),
        monthly_remaining_units=round(max(0.0, limits.monthly_limit_units - monthly_used), 2),
        effective_limits=limits,
    )


def check_purchase_eligibility(
    db: Session,
    citizen: CitizenProfile,
    requested_units: float,
    *,
    reference_time: datetime | None = None,
) -> EligibilityResult:
    """Verify simulated age check and remaining allowance against policy limits."""
    if requested_units <= 0:
        raise ValueError("Requested standard units must be greater than zero.")

    usage = calculate_usage(db, citizen, reference_time=reference_time)

    if not citizen.age_verified:
        return EligibilityResult(
            eligible=False,
            reason="Simulated age verification is incomplete.",
            requested_units=round(requested_units, 2),
            usage=usage,
        )

    if requested_units > usage.daily_remaining_units + 1e-9:
        return EligibilityResult(
            eligible=False,
            reason=(
                f"Exceeds daily demo policy allowance "
                f"({usage.daily_remaining_units:.2f} units remaining)."
            ),
            requested_units=round(requested_units, 2),
            usage=usage,
        )
    if requested_units > usage.weekly_remaining_units + 1e-9:
        return EligibilityResult(
            eligible=False,
            reason=(
                f"Exceeds weekly demo policy allowance "
                f"({usage.weekly_remaining_units:.2f} units remaining)."
            ),
            requested_units=round(requested_units, 2),
            usage=usage,
        )
    if requested_units > usage.monthly_remaining_units + 1e-9:
        return EligibilityResult(
            eligible=False,
            reason=(
                f"Exceeds monthly demo policy allowance "
                f"({usage.monthly_remaining_units:.2f} units remaining)."
            ),
            requested_units=round(requested_units, 2),
            usage=usage,
        )

    return EligibilityResult(
        eligible=True,
        reason="Eligible within active demo policy limits.",
        requested_units=round(requested_units, 2),
        usage=usage,
    )


def record_transaction(
    db: Session,
    *,
    actor_user: User,
    shop: Shop,
    citizen: CitizenProfile,
    items: list[TransactionLineInput],
    occurred_at: datetime | None = None,
    risk_flag: AdvisoryRiskFlag | None = None,
) -> Transaction:
    """Process a simulated purchase atomically on the server.

    - Enforces shopkeeper ownership and active shop status.
    - Computes volume, standard units, and INR totals on the server.
    - Blocks purchases that exceed common/voluntary policy limits WITHOUT deducting stock.
    - Never auto-blocks on `risk_flag` (AI/rule flags are strictly for human review).
    """
    ensure_roles(actor_user, UserRole.SHOPKEEPER)
    if shop.owner_user_id != actor_user.id:
        raise PermissionError("Shopkeeper can only record transactions for their own shop.")
    if shop.status != ShopStatus.ACTIVE:
        raise ValueError(f"Shop '{shop.shop_code}' is not active (status: {shop.status.value}).")
    if not items:
        raise ValueError("Transaction must include at least one item.")

    tx_time = _as_utc(occurred_at)

    # Aggregate requested quantities per product to avoid duplicate-line edge cases.
    qty_by_product: dict[int, int] = {}
    for line in items:
        if line.quantity <= 0:
            raise ValueError("Item quantity must be a positive integer.")
        qty_by_product[line.product_id] = qty_by_product.get(line.product_id, 0) + line.quantity

    resolved_lines: list[tuple[Product, ShopInventory, int]] = []
    total_volume_ml = 0
    total_units = 0.0
    total_amount_inr = 0.0

    for product_id, qty in qty_by_product.items():
        product = db.query(Product).filter(Product.id == product_id).first()
        if product is None:
            raise ValueError(f"Product ID {product_id} not found.")
        inv = (
            db.query(ShopInventory)
            .filter(ShopInventory.shop_id == shop.id, ShopInventory.product_id == product_id)
            .first()
        )
        if inv is None or inv.quantity < qty:
            available = inv.quantity if inv is not None else 0
            raise InsufficientStockError(
                f"Insufficient stock for '{product.name}' (available: {available}, requested: {qty})."
            )
        resolved_lines.append((product, inv, qty))
        total_volume_ml += product.volume_ml * qty
        total_units += product.standard_units * qty
        total_amount_inr += product.unit_price_inr * qty

    total_units = round(total_units, 2)
    total_amount_inr = round(total_amount_inr, 2)

    eligibility = check_purchase_eligibility(db, citizen, total_units, reference_time=tx_time)
    if not eligibility.eligible:
        log_audit_event(
            db,
            action="transaction.blocked_policy_limit",
            target_type="shop",
            target_id=shop.shop_code,
            actor_user=actor_user,
            summary="Purchase declined due to active demo policy limit or verification check",
            details={
                "shop_code": shop.shop_code,
                "requested_units": total_units,
                "reason": eligibility.reason,
                "policy_version": eligibility.usage.effective_limits.policy_version,
            },
            commit=True,
        )
        raise PolicyLimitExceededError(eligibility.reason, eligibility)

    # IMPORTANT: AI/rule risk flags NEVER automatically block or punish a citizen.
    status = TransactionStatus.FLAGGED if risk_flag is not None else TransactionStatus.COMPLETED
    ref_suffix = secrets.token_hex(3).upper()
    ver_suffix = secrets.token_hex(3).upper()

    transaction = Transaction(
        reference_code=f"TXN-{tx_time.strftime('%Y%m%d')}-{ref_suffix}",
        citizen_profile_id=citizen.id,
        shop_id=shop.id,
        total_volume_ml=total_volume_ml,
        total_units=total_units,
        total_amount_inr=total_amount_inr,
        status=status,
        verification_ref=f"SIM-VER-{ver_suffix}",
        latitude=shop.latitude,
        longitude=shop.longitude,
        district=shop.district,
        zone=shop.zone,
        flag_reason=risk_flag.explanation_summary[:255] if risk_flag is not None else None,
        occurred_at=tx_time,
        is_simulated=True,
    )
    db.add(transaction)
    db.flush()

    for product, inv, qty in resolved_lines:
        inv.quantity -= qty
        db.add(
            TransactionItem(
                transaction_id=transaction.id,
                product_id=product.id,
                quantity=qty,
                unit_volume_ml=product.volume_ml,
                unit_standard_units=product.standard_units,
                unit_price_inr=product.unit_price_inr,
            )
        )

    if risk_flag is not None:
        db.add(
            RiskAlert(
                transaction_id=transaction.id,
                citizen_profile_id=citizen.id,
                alert_type=risk_flag.alert_type,
                severity=risk_flag.severity,
                score=round(float(risk_flag.score), 3),
                model_type=risk_flag.model_type,
                explanation_summary=risk_flag.explanation_summary,
                contributing_factors=risk_flag.contributing_factors,
                review_status=ReviewStatus.PENDING_REVIEW,
                is_simulated=True,
            )
        )

    log_audit_event(
        db,
        action="transaction.flagged_for_review" if risk_flag is not None else "transaction.recorded",
        target_type="transaction",
        target_id=transaction.reference_code,
        actor_user=actor_user,
        summary=(
            f"Recorded simulated transaction {transaction.reference_code} "
            f"({status.value}, {total_units:.2f} units)"
        ),
        details={
            "shop_code": shop.shop_code,
            "district": shop.district,
            "zone": shop.zone,
            "total_units": total_units,
            "total_amount_inr": total_amount_inr,
            "status": status.value,
            "has_advisory_flag": risk_flag is not None,
        },
    )

    db.commit()
    db.refresh(transaction)
    return transaction


def get_healthcare_area_aggregates(
    db: Session,
    *,
    actor_user: User,
    min_cohort_size: int | None = None,
) -> list[dict[str, Any]]:
    """Return ONLY anonymised, area-level aggregated statistics for healthcare/admin.

    Privacy guarantees:
    - Rejects `citizen` and `shopkeeper` roles.
    - Respects `CitizenProfile.share_anonymised_trends`.
    - Contains NO names, emails, CiviTrack IDs, masked IDs, or transaction references.
    - Suppresses any `(district, zone, age_band)` cohort with fewer distinct citizens
      than `min_cohort_size` (defaults to `HEALTHCARE_MIN_COHORT_SIZE` = 5).
    """
    ensure_roles(actor_user, UserRole.HEALTHCARE, UserRole.GOVERNMENT_ADMIN)
    threshold = (
        min_cohort_size
        if min_cohort_size is not None
        else get_settings().HEALTHCARE_MIN_COHORT_SIZE
    )

    rows = (
        db.query(
            Transaction.district,
            Transaction.zone,
            CitizenProfile.age_band,
            func.count(func.distinct(Transaction.citizen_profile_id)).label("distinct_citizens"),
            func.count(Transaction.id).label("transaction_count"),
            func.coalesce(func.sum(Transaction.total_units), 0.0).label("total_units"),
            func.coalesce(func.avg(Transaction.total_units), 0.0).label("avg_units_per_txn"),
        )
        .join(CitizenProfile, Transaction.citizen_profile_id == CitizenProfile.id)
        .filter(
            CitizenProfile.share_anonymised_trends.is_(True),
            Transaction.status.in_(COUNTABLE_STATUSES),
        )
        .group_by(Transaction.district, Transaction.zone, CitizenProfile.age_band)
        .all()
    )

    aggregates: list[dict[str, Any]] = []
    for row in rows:
        if int(row.distinct_citizens) < threshold:
            # Suppress small cohorts to reduce re-identification risk.
            continue
        aggregates.append(
            {
                "district": row.district,
                "zone": row.zone,
                "age_band": row.age_band,
                "cohort_size": int(row.distinct_citizens),
                "transaction_count": int(row.transaction_count),
                "total_units": round(float(row.total_units), 2),
                "avg_units_per_transaction": round(float(row.avg_units_per_txn), 2),
                "is_simulated": True,
            }
        )
    return aggregates
