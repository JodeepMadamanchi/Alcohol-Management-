# CiviTrack AI/ML & Analytics Methodology (Simulated Prototype)

> **Honest Disclaimer:** All models, rules, metrics, and forecasts in this prototype operate on **fictional, simulated Karnataka/Bengaluru data**. Backtest scores (`MAE`, `RMSE`) measure fit on synthetic demo patterns only — **not** real-world accuracy.

## Method Transparency: Trained ML vs. Rules vs. Statistics

| Capability | Module | Method Type (`model_type`) | Features / Inputs | Output |
|---|---|---|---|---|
| **Proxy & Identity Misuse Detection** | `backend/app/ml/proxy_rules.py` | **Deterministic Rule Engine** (`rule_based`) | GPS coordinates (Haversine distance), elapsed minutes, district change, 2-hour transaction velocity | Advisory `AdvisoryRiskFlag` with exact distance, minutes & rule threshold |
| **Unusual Purchase Detection** | `backend/app/ml/anomaly.py` | **Trained ML Model** (`ml_isolation_forest`) | `total_units`, `total_volume_ml`, `total_amount_inr`, `hour_of_day`, `is_weekend`, `ratio_vs_citizen_avg`, `hours_since_prev_txn` | Normalized score (`0.0–1.0`), plain-English deviations & advisory flag |
| **Behavioural Pattern Analysis & Early-Warning** | `backend/app/ml/behavior.py` | **Statistical Baseline** (`statistical_baseline`) | 14-day rolling total & frequency vs. prior 60-day baseline, weekend share, weekday spillover | Percent change, pattern tags, optional non-diagnostic wellness notice |
| **Support Recommendations** | `backend/app/ml/support_recommender.py` | **Deterministic Mapping** | Broad pattern tags + `CitizenProfile.support_prompts_enabled` + district preference | Optional, dismissible support cards with *"Why am I seeing this?"* |
| **Area-Level Demand Forecasting** | `backend/app/ml/forecasting.py` | **Trained ML Regression** (`rf_demand_regressor_v1`) | `day_of_week`, `is_weekend`, `day_of_month`, `month`, `lag_1`, `lag_7`, `rolling_7d_mean` | 14-day daily predictions + illustrative lower/upper band + holdout MAE/RMSE |

## Non-Negotiable Ethics & Privacy Guardrails

1. **No sensitive attributes used as ML features:** Zero income, BPL/APL, caste, religion, Aadhaar, or biometric inputs exist anywhere in training or scoring.
2. **Human-in-the-loop & non-blocking:** `evaluate_purchase_risk(...)` returns advisory flags only. When passed to `record_transaction(...)`, purchases are **still recorded** (`status = flagged`) with a `RiskAlert(review_status = pending_review)`. No citizen is ever automatically punished or blocked by an ML score.
3. **Non-diagnostic framing:** Early-warning notices are informational check-ins offering optional support — never medical diagnoses or labels.
4. **Opt-in support:** `recommend_support_resources(...)` returns `[]` whenever `support_prompts_enabled` is `False`.

## Model Artifacts

Trained artifacts are saved locally via `joblib` under `backend/app/ml/artifacts/` (excluded from Git via `.gitignore` so they can be regenerated cleanly from simulated seed data):
- `isolation_forest_anomaly.joblib`
- `rf_demand_forecast.joblib`

## Known Real-World Limitations

- **Synthetic data:** Real-world purchasing includes festivals, weather, price shocks, and policy changes not fully captured in simulated demo histories.
- **Offline / unregulated market:** Digital tracking cannot observe unrecorded cash sales or illicit alcohol.
- **Physical handoff:** Cross-shop geo-jump rules detect rapid impossible travel, not a person handing a legally purchased bottle to someone else outside a store.
