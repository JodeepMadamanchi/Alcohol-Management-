"""Trained ML anomaly detector using scikit-learn `IsolationForest`.

Clearly distinguished from rule-based proxy detection (`model_type="ml_isolation_forest"`).
Trains ONLY on behavioural transaction features — zero income, BPL/APL, caste, religion,
Aadhaar, or biometric attributes. Produces plain-English contributing factors alongside a
normalized 0.0–1.0 anomaly score. Flags are strictly advisory and non-blocking.
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sqlalchemy.orm import Session

from app.models import AlertSeverity, AlertType, Transaction
from app.services.policy import AdvisoryRiskFlag, COUNTABLE_STATUSES

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
ANOMALY_MODEL_PATH = ARTIFACTS_DIR / "isolation_forest_anomaly.joblib"

FEATURE_COLUMNS = [
    "total_units",
    "total_volume_ml",
    "total_amount_inr",
    "hour_of_day",
    "is_weekend",
    "ratio_vs_citizen_avg",
    "hours_since_prev_txn",
]

MIN_TRAINING_SAMPLES = 25
ANOMALY_FLAG_THRESHOLD = 0.65


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def build_feature_frame(transactions: list[Transaction]) -> pd.DataFrame:
    """Convert historical Transaction ORM rows into a clean numeric feature table."""
    if not transactions:
        return pd.DataFrame(columns=FEATURE_COLUMNS)

    ordered = sorted(transactions, key=lambda t: (t.citizen_profile_id, _as_utc(t.occurred_at)))
    citizen_totals: dict[int, list[float]] = {}
    last_time_by_citizen: dict[int, datetime] = {}

    rows: list[dict[str, float]] = []
    for txn in ordered:
        cid = txn.citizen_profile_id
        ts = _as_utc(txn.occurred_at)
        prior_units = citizen_totals.get(cid, [])
        avg_units = float(np.mean(prior_units)) if prior_units else float(txn.total_units)
        ratio = float(txn.total_units) / max(avg_units, 0.5)

        prev_ts = last_time_by_citizen.get(cid)
        hours_since = (
            min(720.0, max(0.0, (ts - prev_ts).total_seconds() / 3600.0))
            if prev_ts is not None
            else 168.0
        )

        rows.append(
            {
                "total_units": float(txn.total_units),
                "total_volume_ml": float(txn.total_volume_ml),
                "total_amount_inr": float(txn.total_amount_inr),
                "hour_of_day": float(ts.hour + ts.minute / 60.0),
                "is_weekend": 1.0 if ts.weekday() >= 4 else 0.0,
                "ratio_vs_citizen_avg": round(ratio, 3),
                "hours_since_prev_txn": round(hours_since, 2),
            }
        )

        citizen_totals.setdefault(cid, []).append(float(txn.total_units))
        last_time_by_citizen[cid] = ts

    return pd.DataFrame(rows, columns=FEATURE_COLUMNS)


def train_anomaly_model(
    db: Session,
    *,
    model_path: Path | None = None,
    contamination: float = 0.06,
    random_state: int = 42,
) -> dict[str, Any]:
    """Train and save the `IsolationForest` model on simulated historical transactions."""
    target_path = model_path or ANOMALY_MODEL_PATH
    transactions = (
        db.query(Transaction)
        .filter(Transaction.status.in_(COUNTABLE_STATUSES))
        .all()
    )
    df = build_feature_frame(transactions)
    if len(df) < MIN_TRAINING_SAMPLES:
        raise ValueError(
            f"Need at least {MIN_TRAINING_SAMPLES} transactions to train IsolationForest "
            f"(found {len(df)})."
        )

    model = IsolationForest(
        n_estimators=150,
        contamination=contamination,
        random_state=random_state,
    )
    model.fit(df[FEATURE_COLUMNS])

    # Compute dataset reference statistics for plain-English explanations & score scaling.
    raw_scores = -model.decision_function(df[FEATURE_COLUMNS])
    score_min = float(np.percentile(raw_scores, 5))
    score_max = float(np.percentile(raw_scores, 99))
    if score_max <= score_min:
        score_max = score_min + 1.0

    baseline_stats = {
        col: {
            "mean": round(float(df[col].mean()), 3),
            "std": round(float(df[col].std(ddof=0) or 1.0), 3),
            "p95": round(float(np.percentile(df[col], 95)), 3),
        }
        for col in FEATURE_COLUMNS
    }

    payload = {
        "model": model,
        "feature_columns": FEATURE_COLUMNS,
        "score_min": score_min,
        "score_max": score_max,
        "baseline_stats": baseline_stats,
        "trained_samples": int(len(df)),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "is_simulated": True,
        "model_type": "ml_isolation_forest",
    }

    target_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(payload, target_path)

    return {
        "model_type": "ml_isolation_forest",
        "artifact_path": str(target_path),
        "trained_samples": int(len(df)),
        "contamination": contamination,
        "is_simulated": True,
    }


def load_anomaly_model(model_path: Path | None = None) -> dict[str, Any] | None:
    """Load the saved IsolationForest artifact if it exists."""
    target_path = model_path or ANOMALY_MODEL_PATH
    if not target_path.exists():
        return None
    return joblib.load(target_path)


def _compute_single_features(
    db: Session,
    *,
    citizen_profile_id: int,
    total_units: float,
    total_volume_ml: int,
    total_amount_inr: float,
    occurred_at: datetime,
    exclude_transaction_id: int | None = None,
) -> dict[str, float]:
    ts = _as_utc(occurred_at)
    query = db.query(Transaction).filter(
        Transaction.citizen_profile_id == citizen_profile_id,
        Transaction.status.in_(COUNTABLE_STATUSES),
        Transaction.occurred_at < ts,
    )
    if exclude_transaction_id is not None:
        query = query.filter(Transaction.id != exclude_transaction_id)

    prior = query.order_by(Transaction.occurred_at.desc()).limit(30).all()
    if prior:
        avg_units = float(np.mean([float(t.total_units) for t in prior]))
        hours_since = min(720.0, max(0.0, (ts - _as_utc(prior[0].occurred_at)).total_seconds() / 3600.0))
    else:
        avg_units = float(total_units)
        hours_since = 168.0

    ratio = float(total_units) / max(avg_units, 0.5)
    return {
        "total_units": float(total_units),
        "total_volume_ml": float(total_volume_ml),
        "total_amount_inr": float(total_amount_inr),
        "hour_of_day": float(ts.hour + ts.minute / 60.0),
        "is_weekend": 1.0 if ts.weekday() >= 4 else 0.0,
        "ratio_vs_citizen_avg": round(ratio, 3),
        "hours_since_prev_txn": round(hours_since, 2),
    }


def _explain_features(
    features: dict[str, float],
    baseline_stats: dict[str, dict[str, float]],
    occurred_at: datetime,
) -> list[str]:
    factors: list[str] = []
    units_mean = baseline_stats["total_units"]["mean"]
    units_p95 = baseline_stats["total_units"]["p95"]
    if features["total_units"] >= max(units_p95, units_mean * 1.6):
        factors.append(
            f"Purchase size ({features['total_units']:.2f} units) is well above "
            f"the simulated average ({units_mean:.2f} units)."
        )

    if features["ratio_vs_citizen_avg"] >= 1.8:
        factors.append(
            f"Purchase is {features['ratio_vs_citizen_avg']:.1f}x higher than "
            "this account's recent typical visit."
        )

    ts = _as_utc(occurred_at)
    if ts.hour >= 22 or ts.hour < 10:
        factors.append(f"Uncommon purchase hour: {ts.strftime('%H:%M')} UTC.")

    amt_p95 = baseline_stats["total_amount_inr"]["p95"]
    if features["total_amount_inr"] >= amt_p95:
        factors.append(
            f"Transaction amount (INR {features['total_amount_inr']:.0f}) exceeds "
            f"the 95th percentile of simulated sales (INR {amt_p95:.0f})."
        )

    if features["hours_since_prev_txn"] <= 6.0:
        factors.append(
            f"Short interval since previous purchase: {features['hours_since_prev_txn']:.1f} hours."
        )

    if not factors:
        factors.append("Combined purchase pattern differs slightly from typical simulated baseline.")
    factors.append("Advisory ML score (IsolationForest on simulated data); pending human review.")
    return factors


def score_transaction_anomaly(
    db: Session,
    *,
    citizen_profile_id: int,
    total_units: float,
    total_volume_ml: int,
    total_amount_inr: float,
    occurred_at: datetime,
    model_path: Path | None = None,
    exclude_transaction_id: int | None = None,
    threshold: float = ANOMALY_FLAG_THRESHOLD,
) -> dict[str, Any]:
    """Score a single transaction with `IsolationForest` and return score + optional flag."""
    bundle = load_anomaly_model(model_path)
    if bundle is None:
        return {
            "available": False,
            "score": 0.0,
            "is_anomalous": False,
            "flag": None,
            "model_type": "ml_isolation_forest",
            "is_simulated": True,
        }

    features = _compute_single_features(
        db,
        citizen_profile_id=citizen_profile_id,
        total_units=total_units,
        total_volume_ml=total_volume_ml,
        total_amount_inr=total_amount_inr,
        occurred_at=occurred_at,
        exclude_transaction_id=exclude_transaction_id,
    )
    row_df = pd.DataFrame([features], columns=bundle["feature_columns"])
    raw_score = float(-bundle["model"].decision_function(row_df)[0])
    normalized = (raw_score - bundle["score_min"]) / (bundle["score_max"] - bundle["score_min"])
    score = round(float(np.clip(normalized, 0.0, 1.0)), 3)

    is_anomalous = score >= threshold
    flag: AdvisoryRiskFlag | None = None
    if is_anomalous:
        factors = _explain_features(features, bundle["baseline_stats"], occurred_at)
        severity = AlertSeverity.HIGH if score >= 0.85 else AlertSeverity.MEDIUM
        summary = (
            f"Unusual purchase pattern flagged for review (IsolationForest score {score:.2f}): "
            f"{factors[0]}"
        )
        flag = AdvisoryRiskFlag(
            alert_type=AlertType.ANOMALY,
            severity=severity,
            score=score,
            model_type="ml_isolation_forest",
            explanation_summary=summary[:500],
            contributing_factors=factors,
        )

    return {
        "available": True,
        "score": score,
        "is_anomalous": is_anomalous,
        "features": features,
        "flag": flag,
        "model_type": "ml_isolation_forest",
        "is_simulated": True,
    }
