"""Reusable Phase 2 AI/ML orchestration helpers for Phase 3 FastAPI routers.

Every risk flag returned here is **strictly advisory and non-blocking**.
Pass it into `app.services.policy.record_transaction(..., risk_flag=...)` so flagged
sales are recorded for human review rather than automatically punished or rejected.
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.ml.anomaly import score_transaction_anomaly, train_anomaly_model
from app.ml.behavior import analyze_citizen_behavior
from app.ml.forecasting import train_and_generate_forecasts
from app.ml.proxy_rules import evaluate_proxy_rules
from app.ml.support_recommender import recommend_support_resources
from app.models import CitizenProfile, Shop
from app.services.policy import AdvisoryRiskFlag, calculate_usage


def evaluate_purchase_risk(
    db: Session,
    *,
    citizen_profile_id: int,
    shop: Shop,
    total_units: float,
    total_volume_ml: int,
    total_amount_inr: float,
    occurred_at: datetime,
    anomaly_model_path: Path | None = None,
    exclude_transaction_id: int | None = None,
) -> dict[str, Any]:
    """Run rule-based proxy checks + trained IsolationForest anomaly scoring.

    Returns both individual results and `primary_flag` (highest-score advisory flag,
    or `None`). Never blocks or rejects a purchase on its own.
    """
    proxy_flag = evaluate_proxy_rules(
        db,
        citizen_profile_id=citizen_profile_id,
        shop=shop,
        occurred_at=occurred_at,
        exclude_transaction_id=exclude_transaction_id,
    )
    anomaly_result = score_transaction_anomaly(
        db,
        citizen_profile_id=citizen_profile_id,
        total_units=total_units,
        total_volume_ml=total_volume_ml,
        total_amount_inr=total_amount_inr,
        occurred_at=occurred_at,
        model_path=anomaly_model_path,
        exclude_transaction_id=exclude_transaction_id,
    )
    anomaly_flag: AdvisoryRiskFlag | None = anomaly_result.get("flag")

    candidates = [flag for flag in (proxy_flag, anomaly_flag) if flag is not None]
    primary_flag = max(candidates, key=lambda f: f.score) if candidates else None

    return {
        "primary_flag": primary_flag,
        "proxy_flag": proxy_flag,
        "anomaly": anomaly_result,
        "non_blocking": True,
        "is_simulated": True,
    }


def get_citizen_wellness_insights(
    db: Session,
    *,
    citizen: CitizenProfile,
    reference_time: datetime | None = None,
) -> dict[str, Any]:
    """Combine behavioural trends, voluntary-cap awareness, and optional support tips."""
    behavior = analyze_citizen_behavior(
        db, citizen_profile_id=citizen.id, reference_time=reference_time
    )
    pattern_tags = list(behavior["pattern_tags"])

    usage = calculate_usage(db, citizen, reference_time=reference_time)
    if usage.effective_limits.has_voluntary_override:
        if usage.weekly_remaining_units <= max(2.0, usage.effective_limits.weekly_limit_units * 0.25):
            if "approaching_voluntary_cap" not in pattern_tags:
                pattern_tags.append("approaching_voluntary_cap")

    recommendations = recommend_support_resources(
        db, citizen=citizen, pattern_tags=pattern_tags
    )
    return {
        "behavior": behavior,
        "pattern_tags": pattern_tags,
        "recommendations": recommendations,
        "is_diagnostic": False,
        "is_simulated": True,
    }


def train_all_models(
    db: Session,
    *,
    horizon_days: int = 14,
    anomaly_model_path: Path | None = None,
    forecast_model_path: Path | None = None,
) -> dict[str, Any]:
    """Train both ML models and refresh simulated `DemandForecast` rows."""
    anomaly_meta = train_anomaly_model(db, model_path=anomaly_model_path)
    forecast_meta = train_and_generate_forecasts(
        db,
        horizon_days=horizon_days,
        model_path=forecast_model_path,
    )
    return {
        "anomaly": anomaly_meta,
        "forecast": forecast_meta,
        "is_simulated": True,
    }
