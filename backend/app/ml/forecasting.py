"""Area-level alcohol demand forecasting using scikit-learn `RandomForestRegressor`.

All forecasts and backtest metrics (MAE / RMSE) are computed on **fictional simulated
historical data** and explicitly tagged `is_simulated=True`. They must never be cited
as real-world demand findings.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sqlalchemy.orm import Session

from app.models import DemandForecast, Transaction
from app.services.policy import COUNTABLE_STATUSES

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
FORECAST_MODEL_PATH = ARTIFACTS_DIR / "rf_demand_forecast.joblib"
MODEL_NAME = "rf_demand_regressor_v1"

FORECAST_FEATURES = [
    "day_of_week",
    "is_weekend",
    "day_of_month",
    "month",
    "lag_1",
    "lag_7",
    "rolling_7d_mean",
]


def _as_utc_date(dt: datetime) -> date:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).date()
    return dt.astimezone(timezone.utc).date()


def build_daily_zone_series(db: Session) -> pd.DataFrame:
    """Aggregate simulated historical transactions into a continuous daily zone series."""
    rows = (
        db.query(
            Transaction.district,
            Transaction.zone,
            Transaction.occurred_at,
            Transaction.total_units,
        )
        .filter(Transaction.status.in_(COUNTABLE_STATUSES))
        .all()
    )
    if not rows:
        return pd.DataFrame(columns=["district", "zone", "ds", "units"])

    raw_df = pd.DataFrame(
        [
            {
                "district": r.district,
                "zone": r.zone,
                "ds": _as_utc_date(r.occurred_at),
                "units": float(r.total_units),
            }
            for r in rows
        ]
    )
    grouped = raw_df.groupby(["district", "zone", "ds"], as_index=False)["units"].sum()
    min_date = grouped["ds"].min()
    max_date = grouped["ds"].max()
    all_dates = pd.date_range(min_date, max_date, freq="D").date

    frames: list[pd.DataFrame] = []
    for (district, zone), sub in grouped.groupby(["district", "zone"]):
        idx_df = pd.DataFrame({"ds": all_dates})
        merged = idx_df.merge(sub[["ds", "units"]], on="ds", how="left")
        merged["units"] = merged["units"].fillna(0.0)
        merged["district"] = district
        merged["zone"] = zone
        frames.append(merged[["district", "zone", "ds", "units"]])

    return pd.concat(frames, ignore_index=True)


def _add_time_features(df: pd.DataFrame) -> pd.DataFrame:
    out = df.sort_values(["district", "zone", "ds"]).copy()
    dt_series = pd.to_datetime(out["ds"])
    out["day_of_week"] = dt_series.dt.dayofweek.astype(float)
    out["is_weekend"] = (dt_series.dt.dayofweek >= 4).astype(float)
    out["day_of_month"] = dt_series.dt.day.astype(float)
    out["month"] = dt_series.dt.month.astype(float)

    grp = out.groupby(["district", "zone"])["units"]
    out["lag_1"] = grp.shift(1).fillna(0.0)
    out["lag_7"] = grp.shift(7).fillna(0.0)
    out["rolling_7d_mean"] = (
        grp.transform(lambda s: s.shift(1).rolling(window=7, min_periods=1).mean())
        .fillna(0.0)
    )
    return out


def train_and_generate_forecasts(
    db: Session,
    *,
    horizon_days: int = 14,
    model_path: Path | None = None,
    random_state: int = 42,
) -> dict[str, Any]:
    """Train RandomForestRegressor on simulated history, evaluate holdout, and upsert forecasts."""
    target_path = model_path or FORECAST_MODEL_PATH
    daily_df = build_daily_zone_series(db)
    if daily_df.empty:
        raise ValueError("No transaction history available to train demand forecasting model.")

    feat_df = _add_time_features(daily_df)
    unique_dates = sorted(feat_df["ds"].unique())
    if len(unique_dates) < 15:
        raise ValueError(
            f"Need at least 15 days of history for forecasting (found {len(unique_dates)})."
        )

    # Time-ordered holdout split (last ~20% of dates, minimum 5 days).
    holdout_days = max(5, min(14, len(unique_dates) // 5))
    split_date = unique_dates[-holdout_days]
    train_df = feat_df[feat_df["ds"] < split_date]
    test_df = feat_df[feat_df["ds"] >= split_date]

    model = RandomForestRegressor(
        n_estimators=120,
        max_depth=8,
        min_samples_leaf=2,
        random_state=random_state,
    )
    model.fit(train_df[FORECAST_FEATURES], train_df["units"])
    test_preds = np.clip(model.predict(test_df[FORECAST_FEATURES]), 0.0, None)

    mae = round(float(mean_absolute_error(test_df["units"], test_preds)), 3)
    rmse = round(float(root_mean_squared_error(test_df["units"], test_preds)), 3)
    residual_std = float(np.std(test_df["units"].to_numpy() - test_preds))
    band_half_width = max(0.5, round(1.28 * residual_std, 2))  # ~80% illustrative band

    # Refit on full simulated history before rolling forward.
    final_model = RandomForestRegressor(
        n_estimators=120,
        max_depth=8,
        min_samples_leaf=2,
        random_state=random_state,
    )
    final_model.fit(feat_df[FORECAST_FEATURES], feat_df["units"])

    target_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "model": final_model,
            "model_name": MODEL_NAME,
            "features": FORECAST_FEATURES,
            "mae_simulated": mae,
            "rmse_simulated": rmse,
            "band_half_width": band_half_width,
            "trained_at": datetime.now(timezone.utc).isoformat(),
            "is_simulated": True,
        },
        target_path,
    )

    # Iteratively forecast horizon_days ahead for each (district, zone).
    forecast_count = 0
    now_ts = datetime.now(timezone.utc)
    max_hist_date = unique_dates[-1]

    for (district, zone), sub in daily_df.groupby(["district", "zone"]):
        history = list(sub.sort_values("ds")["units"].astype(float).tolist())
        for step in range(1, horizon_days + 1):
            f_date = max_hist_date + timedelta(days=step)
            lag_1 = history[-1] if history else 0.0
            lag_7 = history[-7] if len(history) >= 7 else lag_1
            rolling_7 = float(np.mean(history[-7:])) if history else 0.0

            row = pd.DataFrame(
                [
                    {
                        "day_of_week": float(f_date.weekday()),
                        "is_weekend": 1.0 if f_date.weekday() >= 4 else 0.0,
                        "day_of_month": float(f_date.day),
                        "month": float(f_date.month),
                        "lag_1": lag_1,
                        "lag_7": lag_7,
                        "rolling_7d_mean": rolling_7,
                    }
                ],
                columns=FORECAST_FEATURES,
            )
            pred = round(max(0.0, float(final_model.predict(row)[0])), 2)
            lower = round(max(0.0, pred - band_half_width), 2)
            upper = round(max(pred, pred + band_half_width), 2)
            history.append(pred)

            existing = (
                db.query(DemandForecast)
                .filter(
                    DemandForecast.district == district,
                    DemandForecast.zone == zone,
                    DemandForecast.forecast_date == f_date,
                    DemandForecast.model_name == MODEL_NAME,
                )
                .first()
            )
            if existing is not None:
                existing.predicted_units = pred
                existing.lower_bound_units = lower
                existing.upper_bound_units = upper
                existing.is_simulated = True
                existing.generated_at = now_ts
            else:
                db.add(
                    DemandForecast(
                        district=district,
                        zone=zone,
                        forecast_date=f_date,
                        predicted_units=pred,
                        lower_bound_units=lower,
                        upper_bound_units=upper,
                        model_name=MODEL_NAME,
                        is_simulated=True,
                        generated_at=now_ts,
                    )
                )
            forecast_count += 1

    db.commit()

    return {
        "model_name": MODEL_NAME,
        "artifact_path": str(target_path),
        "horizon_days": horizon_days,
        "forecasts_written": forecast_count,
        "holdout_days": int(holdout_days),
        "mae_simulated": mae,
        "rmse_simulated": rmse,
        "disclaimer": "Demo model backtest metrics on fictional simulated data only.",
        "is_simulated": True,
    }
