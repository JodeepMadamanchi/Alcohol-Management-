"""Deterministic rule-based proxy & identity-misuse detector (+ Haversine geo-distance).

This module is intentionally **rule-based** (NOT a black-box ML model) so every flag
can be traced to a transparent physical or velocity threshold. All returned flags are
strictly advisory and queued for human review — never used to auto-punish or block.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models import AlertSeverity, AlertType, Shop, Transaction
from app.services.policy import AdvisoryRiskFlag, COUNTABLE_STATUSES

EARTH_RADIUS_KM = 6371.0

# Transparent demo thresholds (configurable constants for hackathon review).
GEO_JUMP_MIN_DISTANCE_KM = 8.0
GEO_JUMP_WINDOW_MINUTES = 30.0
VELOCITY_MAX_TXNS_IN_WINDOW = 3
VELOCITY_WINDOW_MINUTES = 120.0
CROSS_DISTRICT_WINDOW_MINUTES = 120.0


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in kilometers between two GPS coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return round(EARTH_RADIUS_KM * c, 2)


def evaluate_proxy_rules(
    db: Session,
    *,
    citizen_profile_id: int,
    shop: Shop,
    occurred_at: datetime,
    exclude_transaction_id: int | None = None,
) -> AdvisoryRiskFlag | None:
    """Check recent purchase velocity and cross-shop geo-jumps for a candidate sale.

    Returns an advisory `AdvisoryRiskFlag(model_type='rule_based')` or `None`.
    """
    tx_time = _as_utc(occurred_at)
    window_start = tx_time - timedelta(minutes=max(VELOCITY_WINDOW_MINUTES, CROSS_DISTRICT_WINDOW_MINUTES))

    query = db.query(Transaction).filter(
        Transaction.citizen_profile_id == citizen_profile_id,
        Transaction.status.in_(COUNTABLE_STATUSES),
        Transaction.occurred_at >= window_start,
        Transaction.occurred_at <= tx_time,
    )
    if exclude_transaction_id is not None:
        query = query.filter(Transaction.id != exclude_transaction_id)

    recent_txns = query.order_by(Transaction.occurred_at.desc()).all()
    if not recent_txns:
        return None

    factors: list[str] = []
    max_score = 0.0
    summary_parts: list[str] = []

    # Rule 1: Rapid cross-shop geo-jump (> 8 km within 30 minutes).
    for prev in recent_txns:
        prev_time = _as_utc(prev.occurred_at)
        elapsed_min = max(0.0, (tx_time - prev_time).total_seconds() / 60.0)
        distance_km = haversine_km(prev.latitude, prev.longitude, shop.latitude, shop.longitude)

        if elapsed_min <= GEO_JUMP_WINDOW_MINUTES and distance_km >= GEO_JUMP_MIN_DISTANCE_KM:
            score = min(0.95, round(0.72 + (distance_km - GEO_JUMP_MIN_DISTANCE_KM) * 0.02, 3))
            max_score = max(max_score, score)
            summary_parts.append(
                f"two purchases occurred ~{distance_km:.1f} km apart within {int(round(elapsed_min))} minutes"
            )
            factors.append(
                f"Cross-shop distance: ~{distance_km:.1f} km ({prev.zone} to {shop.zone})"
            )
            factors.append(f"Elapsed time between purchases: {int(round(elapsed_min))} minutes")
            factors.append(
                f"Rule threshold: >={GEO_JUMP_MIN_DISTANCE_KM:.0f} km within {GEO_JUMP_WINDOW_MINUTES:.0f} minutes"
            )
            break

        # Rule 2: Rapid cross-district purchase (within 2 hours).
        if (
            prev.district != shop.district
            and elapsed_min <= CROSS_DISTRICT_WINDOW_MINUTES
        ):
            score = 0.78
            max_score = max(max_score, score)
            summary_parts.append(
                f"purchases occurred across different districts ({prev.district} and {shop.district}) "
                f"within {int(round(elapsed_min))} minutes"
            )
            factors.append(f"District change: {prev.district} -> {shop.district}")
            factors.append(f"Elapsed time: {int(round(elapsed_min))} minutes")
            factors.append(
                f"Rule threshold: different districts within {CROSS_DISTRICT_WINDOW_MINUTES:.0f} minutes"
            )
            break

    # Rule 3: High purchase velocity (including the candidate transaction >= 3 in 2 hours).
    txns_in_velocity_window = [
        t for t in recent_txns
        if (tx_time - _as_utc(t.occurred_at)).total_seconds() / 60.0 <= VELOCITY_WINDOW_MINUTES
    ]
    total_recent_count = len(txns_in_velocity_window) + 1
    if total_recent_count >= VELOCITY_MAX_TXNS_IN_WINDOW:
        velocity_score = min(0.90, round(0.66 + (total_recent_count - VELOCITY_MAX_TXNS_IN_WINDOW) * 0.08, 3))
        max_score = max(max_score, velocity_score)
        summary_parts.append(
            f"{total_recent_count} purchases recorded within {int(VELOCITY_WINDOW_MINUTES)} minutes"
        )
        factors.append(
            f"Purchase velocity: {total_recent_count} purchases in {int(VELOCITY_WINDOW_MINUTES)} minutes"
        )
        factors.append(
            f"Rule threshold: >={VELOCITY_MAX_TXNS_IN_WINDOW} purchases in {int(VELOCITY_WINDOW_MINUTES)} minutes"
        )

    if not summary_parts:
        return None

    factors.append("Advisory rule-based flag only; no automatic restriction applied.")
    severity = AlertSeverity.HIGH if max_score >= 0.85 else AlertSeverity.MEDIUM
    explanation = "Flagged for human review (rule-based): " + "; ".join(summary_parts) + "."

    return AdvisoryRiskFlag(
        alert_type=AlertType.PROXY_SUSPECTED,
        severity=severity,
        score=round(max_score, 3),
        model_type="rule_based",
        explanation_summary=explanation[:500],
        contributing_factors=factors,
    )
