"""Pydantic request and response schemas for CiviTrack Phase 3 REST API."""

from __future__ import annotations

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=72)


class VoluntaryLimitsUpdate(BaseModel):
    voluntary_daily_limit_units: float | None = Field(default=None, gt=0)
    voluntary_weekly_limit_units: float | None = Field(default=None, gt=0)
    voluntary_monthly_limit_units: float | None = Field(default=None, gt=0)


class PrivacySettingsUpdate(BaseModel):
    share_anonymised_trends: bool | None = None
    support_prompts_enabled: bool | None = None


class DisputeCreateRequest(BaseModel):
    transaction_id: int = Field(..., gt=0)
    reason: str = Field(..., min_length=5, max_length=1000)


class VerifyCitizenRequest(BaseModel):
    civitrack_id: str = Field(..., min_length=3, max_length=32)
    requested_units: float = Field(default=1.0, gt=0, le=50.0)


class CartItemRequest(BaseModel):
    product_id: int = Field(..., gt=0)
    quantity: int = Field(..., gt=0, le=100)


class RecordTransactionRequest(BaseModel):
    civitrack_id: str = Field(..., min_length=3, max_length=32)
    items: list[CartItemRequest] = Field(..., min_length=1, max_length=50)
    # Note: occurred_at is intentionally NOT accepted from clients (server UTC clock only).


class InventoryUpdateRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=100000)
    reorder_threshold: int | None = Field(default=None, ge=0, le=10000)


class AlertReviewRequest(BaseModel):
    review_status: str = Field(..., pattern="^(cleared|escalated|pending_review)$")
    review_note: str = Field(..., min_length=3, max_length=1000)


class DisputeResolutionRequest(BaseModel):
    status: str = Field(..., pattern="^(under_review|resolved|rejected)$")
    resolution_note: str = Field(..., min_length=3, max_length=1000)


class ShopStatusUpdateRequest(BaseModel):
    status: str = Field(..., pattern="^(active|under_review|suspended)$")
    compliance_score: float | None = Field(default=None, ge=0.0, le=100.0)
    note: str | None = Field(default=None, max_length=500)


class PolicyUpdateRequest(BaseModel):
    daily_limit_units: float = Field(..., gt=0, le=50.0)
    weekly_limit_units: float = Field(..., gt=0, le=200.0)
    monthly_limit_units: float = Field(..., gt=0, le=600.0)
    change_reason: str = Field(..., min_length=3, max_length=255)


class ForecastRecomputeRequest(BaseModel):
    horizon_days: int = Field(default=14, ge=7, le=30)


class AnonymousReferralRequest(BaseModel):
    resource_id: int = Field(..., gt=0)
