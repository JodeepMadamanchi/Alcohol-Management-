"""Statistical behavioural pattern analysis & non-diagnostic early-warning indicators.

Important Ethics Guardrail:
- Early-warning indicators are **transparent statistical comparisons**, NEVER medical
  diagnoses, labels, or automatic penalties.
- Their sole purpose is to offer optional, confidential, non-judgmental support resources.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.models import AlertSeverity, AlertType, Transaction
from app.services.policy import AdvisoryRiskFlag, COUNTABLE_STATUSES


def _as_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def analyze_citizen_behavior(
    db: Session,
    *,
    citizen_profile_id: int,
    reference_time: datetime | None = None,
) -> dict[str, Any]:
    """Compare recent 14-day purchasing activity against the prior 60-day baseline."""
    now = _as_utc(reference_time)
    recent_start = now - timedelta(days=14)
    baseline_start = recent_start - timedelta(days=60)

    txns = (
        db.query(Transaction)
        .filter(
            Transaction.citizen_profile_id == citizen_profile_id,
            Transaction.status.in_(COUNTABLE_STATUSES),
            Transaction.occurred_at >= baseline_start,
            Transaction.occurred_at <= now,
        )
        .all()
    )

    recent = [t for t in txns if _as_utc(t.occurred_at) >= recent_start]
    baseline = [t for t in txns if _as_utc(t.occurred_at) < recent_start]

    recent_units = round(sum(float(t.total_units) for t in recent), 2)
    baseline_units_total = sum(float(t.total_units) for t in baseline)
    # Normalize baseline to a 14-day equivalent window (60 / 14 = 4.2857).
    baseline_14d_avg = round(baseline_units_total * (14.0 / 60.0), 2) if baseline else 0.0

    recent_freq = len(recent)
    baseline_14d_freq = round(len(baseline) * (14.0 / 60.0), 2) if baseline else 0.0

    if baseline_14d_avg > 0:
        pct_change_units = round(((recent_units - baseline_14d_avg) / baseline_14d_avg) * 100.0, 1)
    else:
        pct_change_units = 100.0 if recent_units > 0 else 0.0

    weekday_recent = sum(1 for t in recent if _as_utc(t.occurred_at).weekday() < 4)
    weekend_recent = len(recent) - weekday_recent
    weekend_share = round((weekend_recent / len(recent)) * 100.0, 1) if recent else 0.0

    pattern_tags: list[str] = []
    if recent_units >= 6.0 and (pct_change_units >= 40.0 or recent_freq >= max(4, int(baseline_14d_freq * 1.8) + 1)):
        pattern_tags.append("upward_trend")
    if recent_freq >= 5 and recent_units >= 6.0:
        pattern_tags.append("frequent_recent_visits")
    if len(recent) >= 3 and weekend_share >= 65.0:
        pattern_tags.append("weekend_concentration")
    if weekday_recent >= 4:
        pattern_tags.append("weekday_spillover")

    # Build optional, non-diagnostic early-warning indicator.
    early_warning_flag: AdvisoryRiskFlag | None = None
    factors: list[str] = []
    score = 0.0

    if "upward_trend" in pattern_tags:
        score += 0.40
        factors.append(
            f"Recent 14-day total ({recent_units:.2f} units) is higher than the prior "
            f"60-day 14-day average ({baseline_14d_avg:.2f} units)."
        )
    if "frequent_recent_visits" in pattern_tags:
        score += 0.30
        factors.append(
            f"{recent_freq} visits recorded in the last 14 days "
            f"(baseline average: {baseline_14d_freq:.1f})."
        )
    if "weekday_spillover" in pattern_tags:
        score += 0.15
        factors.append(f"{weekday_recent} recent visits occurred on weekdays (Mon–Thu).")

    score = min(0.95, round(score, 3))
    if score >= 0.40:
        factors.append(
            "Informational check-in only: not a medical assessment, diagnosis, or penalty."
        )
        severity = AlertSeverity.MEDIUM if score >= 0.65 else AlertSeverity.LOW
        early_warning_flag = AdvisoryRiskFlag(
            alert_type=AlertType.EARLY_WARNING,
            severity=severity,
            score=score,
            model_type="statistical_baseline",
            explanation_summary=(
                "Optional wellness notice: recent simulated purchasing activity is higher than "
                "your prior baseline. Confidential support resources are available if helpful."
            ),
            contributing_factors=factors,
        )

    return {
        "recent_14d_units": recent_units,
        "baseline_14d_avg_units": baseline_14d_avg,
        "percent_change_units": pct_change_units,
        "recent_14d_count": recent_freq,
        "baseline_14d_avg_count": baseline_14d_freq,
        "weekend_share_percent": weekend_share,
        "pattern_tags": pattern_tags,
        "early_warning_flag": early_warning_flag,
        "is_diagnostic": False,
        "is_simulated": True,
    }
