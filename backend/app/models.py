"""SQLAlchemy ORM models for CiviTrack (Simulated Hackathon Prototype).

Privacy & Ethics Invariants Enforced by Schema Design:
- NO real Aadhaar numbers or biometric fields exist anywhere.
- NO income, BPL/APL, caste, religion, or welfare-eligibility fields exist anywhere.
- `SupportReferral` intentionally has NO citizen/user foreign key so healthcare
  referrals remain anonymised.
- `RiskAlert.review_status` always defaults to `pending_review` (human-in-the-loop).
- `PolicySetting` stores common configurable demo policy limits (never identity-based).
"""

from __future__ import annotations

from datetime import date, datetime, timezone
from enum import Enum
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    event,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    """Return a timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class UserRole(str, Enum):
    CITIZEN = "citizen"
    SHOPKEEPER = "shopkeeper"
    GOVERNMENT_ADMIN = "government_admin"
    HEALTHCARE = "healthcare"


class TransactionStatus(str, Enum):
    COMPLETED = "completed"
    FLAGGED = "flagged"  # Allowed through for human review; NEVER auto-punishes.
    BLOCKED_POLICY_LIMIT = "blocked_policy_limit"
    DISPUTED = "disputed"


class AlertType(str, Enum):
    ANOMALY = "anomaly"
    PROXY_SUSPECTED = "proxy_suspected"
    EARLY_WARNING = "early_warning"


class AlertSeverity(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class ReviewStatus(str, Enum):
    PENDING_REVIEW = "pending_review"
    CLEARED = "cleared"
    ESCALATED = "escalated"


class DisputeStatus(str, Enum):
    OPEN = "open"
    UNDER_REVIEW = "under_review"
    RESOLVED = "resolved"
    REJECTED = "rejected"


class ShopStatus(str, Enum):
    ACTIVE = "active"
    UNDER_REVIEW = "under_review"
    SUSPENDED = "suspended"


class ReferralStatus(str, Enum):
    REQUESTED = "requested"
    ACKNOWLEDGED = "acknowledged"
    CONNECTED = "connected"
    CLOSED = "closed"


def _enum_col(enum_cls: type[Enum], length: int = 32) -> SAEnum:
    """Store string enums safely in SQLite without native DB enum constraints."""
    return SAEnum(
        enum_cls,
        native_enum=False,
        length=length,
        values_callable=lambda obj: [member.value for member in obj],
    )


class User(Base):
    """Login account for all four distinct CiviTrack roles (fictional demo users)."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(_enum_col(UserRole), index=True, nullable=False)
    district: Mapped[str] = mapped_column(String(80), nullable=False, default="Bengaluru Urban")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    citizen_profile: Mapped[CitizenProfile | None] = relationship(
        "CitizenProfile", back_populates="user", uselist=False
    )
    owned_shops: Mapped[list[Shop]] = relationship("Shop", back_populates="owner")
    notifications: Mapped[list[Notification]] = relationship("Notification", back_populates="user")


class CitizenProfile(Base):
    """Simulated citizen profile using a fictional CiviTrack ID and masked reference.

    No real Aadhaar numbers, biometrics, income, or BPL/APL fields are stored.
    """

    __tablename__ = "citizen_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    civitrack_id: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    # Fictional masked Aadhaar-style reference ONLY (e.g. "XXXX-XXXX-4821").
    masked_id_ref: Mapped[str] = mapped_column(String(20), nullable=False)
    age_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    age_band: Mapped[str] = mapped_column(String(16), nullable=False, default="25-34")
    district: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    zone: Mapped[str] = mapped_column(String(80), index=True, nullable=False)

    # Optional voluntary LOWER limits chosen by the citizen (cannot exceed common policy).
    voluntary_daily_limit_units: Mapped[float | None] = mapped_column(Float, nullable=True)
    voluntary_weekly_limit_units: Mapped[float | None] = mapped_column(Float, nullable=True)
    voluntary_monthly_limit_units: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Citizen privacy & support preferences.
    share_anonymised_trends: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    support_prompts_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user: Mapped[User] = relationship("User", back_populates="citizen_profile")
    transactions: Mapped[list[Transaction]] = relationship("Transaction", back_populates="citizen_profile")
    risk_alerts: Mapped[list[RiskAlert]] = relationship("RiskAlert", back_populates="citizen_profile")
    disputes: Mapped[list[Dispute]] = relationship("Dispute", back_populates="citizen_profile")


class Shop(Base):
    """Fictional licensed retail outlet in Karnataka / Bengaluru."""

    __tablename__ = "shops"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shop_code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    license_ref: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    district: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    zone: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[ShopStatus] = mapped_column(
        _enum_col(ShopStatus), default=ShopStatus.ACTIVE, nullable=False
    )
    compliance_score: Mapped[float] = mapped_column(Float, default=92.0, nullable=False)
    owner_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    owner: Mapped[User] = relationship("User", back_populates="owned_shops")
    inventory_items: Mapped[list[ShopInventory]] = relationship("ShopInventory", back_populates="shop")
    transactions: Mapped[list[Transaction]] = relationship("Transaction", back_populates="shop")


class Product(Base):
    """Fictional beverage catalogue used to calculate standard alcohol units & volume."""

    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    sku: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    volume_ml: Mapped[int] = mapped_column(Integer, nullable=False)
    abv_percent: Mapped[float] = mapped_column(Float, nullable=False)
    standard_units: Mapped[float] = mapped_column(Float, nullable=False)
    unit_price_inr: Mapped[float] = mapped_column(Float, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class ShopInventory(Base):
    """Per-shop stock count for each product."""

    __tablename__ = "shop_inventory"
    __table_args__ = (UniqueConstraint("shop_id", "product_id", name="uq_shop_product"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reorder_threshold: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    shop: Mapped[Shop] = relationship("Shop", back_populates="inventory_items")
    product: Mapped[Product] = relationship("Product")


class PolicySetting(Base):
    """Versioned common purchase limits configured by a Government Administrator.

    These are fictional illustrative demo policy settings — NOT medical or legal limits,
    and they apply uniformly regardless of income or social background.
    """

    __tablename__ = "policy_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    version: Mapped[int] = mapped_column(Integer, unique=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    daily_limit_units: Mapped[float] = mapped_column(Float, nullable=False)
    weekly_limit_units: Mapped[float] = mapped_column(Float, nullable=False)
    monthly_limit_units: Mapped[float] = mapped_column(Float, nullable=False)
    label: Mapped[str] = mapped_column(
        String(120), default="Demo Policy Settings (Illustrative Only)", nullable=False
    )
    disclaimer: Mapped[str] = mapped_column(Text, nullable=False)
    change_reason: Mapped[str] = mapped_column(String(255), nullable=False, default="Initial demo policy")
    updated_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class Transaction(Base):
    """Simulated purchase record with timestamps and coordinates for anomaly detection."""

    __tablename__ = "transactions"
    __table_args__ = (
        Index("ix_transactions_citizen_occurred", "citizen_profile_id", "occurred_at"),
        Index("ix_transactions_location_occurred", "district", "zone", "occurred_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    reference_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    citizen_profile_id: Mapped[int] = mapped_column(
        ForeignKey("citizen_profiles.id", ondelete="RESTRICT"), nullable=False
    )
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id", ondelete="RESTRICT"), nullable=False)
    total_volume_ml: Mapped[int] = mapped_column(Integer, nullable=False)
    total_units: Mapped[float] = mapped_column(Float, nullable=False)
    total_amount_inr: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[TransactionStatus] = mapped_column(
        _enum_col(TransactionStatus), default=TransactionStatus.COMPLETED, index=True, nullable=False
    )
    # Simulated verification ticket reference (no real UIDAI or OTP data).
    verification_ref: Mapped[str] = mapped_column(String(40), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    district: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    zone: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    flag_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    citizen_profile: Mapped[CitizenProfile] = relationship("CitizenProfile", back_populates="transactions")
    shop: Mapped[Shop] = relationship("Shop", back_populates="transactions")
    items: Mapped[list[TransactionItem]] = relationship(
        "TransactionItem", back_populates="transaction", cascade="all, delete-orphan"
    )
    risk_alerts: Mapped[list[RiskAlert]] = relationship("RiskAlert", back_populates="transaction")
    disputes: Mapped[list[Dispute]] = relationship("Dispute", back_populates="transaction")


class TransactionItem(Base):
    """Line items within a simulated transaction."""

    __tablename__ = "transaction_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    transaction_id: Mapped[int] = mapped_column(
        ForeignKey("transactions.id", ondelete="CASCADE"), index=True, nullable=False
    )
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_volume_ml: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_standard_units: Mapped[float] = mapped_column(Float, nullable=False)
    unit_price_inr: Mapped[float] = mapped_column(Float, nullable=False)

    transaction: Mapped[Transaction] = relationship("Transaction", back_populates="items")
    product: Mapped[Product] = relationship("Product")


class RiskAlert(Base):
    """Explainable AI/rule alert queued for human review (never auto-punishes)."""

    __tablename__ = "risk_alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    transaction_id: Mapped[int | None] = mapped_column(
        ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True
    )
    citizen_profile_id: Mapped[int] = mapped_column(
        ForeignKey("citizen_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    alert_type: Mapped[AlertType] = mapped_column(_enum_col(AlertType), index=True, nullable=False)
    severity: Mapped[AlertSeverity] = mapped_column(_enum_col(AlertSeverity), nullable=False)
    score: Mapped[float] = mapped_column(Float, nullable=False)
    # Distinguishes clearly between "ml_isolation_forest", "rule_based", "statistical_baseline".
    model_type: Mapped[str] = mapped_column(String(48), nullable=False)
    explanation_summary: Mapped[str] = mapped_column(Text, nullable=False)
    contributing_factors: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    review_status: Mapped[ReviewStatus] = mapped_column(
        _enum_col(ReviewStatus), default=ReviewStatus.PENDING_REVIEW, index=True, nullable=False
    )
    reviewed_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    transaction: Mapped[Transaction | None] = relationship("Transaction", back_populates="risk_alerts")
    citizen_profile: Mapped[CitizenProfile] = relationship("CitizenProfile", back_populates="risk_alerts")


class Dispute(Base):
    """Citizen dispute/appeal challenging a suspicious or incorrect transaction."""

    __tablename__ = "disputes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    transaction_id: Mapped[int] = mapped_column(
        ForeignKey("transactions.id", ondelete="CASCADE"), index=True, nullable=False
    )
    citizen_profile_id: Mapped[int] = mapped_column(
        ForeignKey("citizen_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[DisputeStatus] = mapped_column(
        _enum_col(DisputeStatus), default=DisputeStatus.OPEN, index=True, nullable=False
    )
    resolution_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    transaction: Mapped[Transaction] = relationship("Transaction", back_populates="disputes")
    citizen_profile: Mapped[CitizenProfile] = relationship("CitizenProfile", back_populates="disputes")


class Notification(Base):
    """In-app notification feed for citizens, shopkeepers, and administrators."""

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user: Mapped[User] = relationship("User", back_populates="notifications")


class SupportResource(Base):
    """Optional, non-judgmental counselling & wellness support directory (demo data)."""

    __tablename__ = "support_resources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    category: Mapped[str] = mapped_column(String(48), index=True, nullable=False)
    district: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    contact_info: Mapped[str] = mapped_column(String(160), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class SupportReferral(Base):
    """Anonymised voluntary support referral request.

    Intentionally stores NO citizen_profile_id or user_id so healthcare teams
    only see anonymous area-level support demand.
    """

    __tablename__ = "support_referrals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    referral_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    district: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    zone: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    age_band: Mapped[str] = mapped_column(String(16), nullable=False)
    resource_id: Mapped[int] = mapped_column(ForeignKey("support_resources.id", ondelete="RESTRICT"), nullable=False)
    status: Mapped[ReferralStatus] = mapped_column(
        _enum_col(ReferralStatus), default=ReferralStatus.REQUESTED, nullable=False
    )
    opted_in_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class DemandForecast(Base):
    """Simulated area-level alcohol demand forecast generated by ML models."""

    __tablename__ = "demand_forecasts"
    __table_args__ = (
        UniqueConstraint("district", "zone", "forecast_date", "model_name", name="uq_forecast_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    district: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    zone: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    forecast_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    predicted_units: Mapped[float] = mapped_column(Float, nullable=False)
    lower_bound_units: Mapped[float] = mapped_column(Float, nullable=False)
    upper_bound_units: Mapped[float] = mapped_column(Float, nullable=False)
    model_name: Mapped[str] = mapped_column(String(64), nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class AuditLog(Base):
    """Immutable audit trail of important system, policy, and administrative actions.

    Never stores passwords, tokens, secret keys, or unmasked Aadhaar-like numbers.
    """

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    actor_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_role: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    action: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    target_type: Mapped[str] = mapped_column(String(48), nullable=False)
    target_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    summary: Mapped[str] = mapped_column(String(255), nullable=False)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True, nullable=False)


@event.listens_for(AuditLog, "before_update")
def _prevent_audit_log_update(_mapper, _connection, _target) -> None:
    """Enforce append-only AuditLog records at the SQLAlchemy ORM layer."""
    raise ValueError("AuditLog records are immutable and cannot be modified.")


@event.listens_for(AuditLog, "before_delete")
def _prevent_audit_log_delete(_mapper, _connection, _target) -> None:
    """Enforce append-only AuditLog records at the SQLAlchemy ORM layer."""
    raise ValueError("AuditLog records are immutable and cannot be deleted.")
