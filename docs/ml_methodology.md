# CiviTrack AI/ML & Analytics Methodology (Simulated Prototype)

> **Honest Disclaimer:** All analytics, scoring logic, rules, metrics, and forecasts in this prototype are implemented in **pure JavaScript (`server/ml.js`)** and run in memory on **fictional, simulated Karnataka/Bengaluru data**. There is **no Python runtime, no scikit-learn, no `RandomForestRegressor`, no `joblib` artifacts, and no external AI/LLM API**. Backtest scores (`MAE`, `RMSE`) measure fit on synthetic demo patterns only — **not** real-world accuracy.

## Method Transparency: In-Memory JS ML vs. Rules vs. Statistics

| Capability | Function (`server/ml.js`) | Actual Method (`model_type` / `model_name`) | Features / Inputs | Output |
|---|---|---|---|---|
| **Proxy & Identity Misuse Detection** | `evaluateProxyRules` | **Deterministic Rule Engine** (`rule_based`) | GPS coordinates (Haversine distance), elapsed minutes, district change, 2-hour transaction velocity | Advisory flag with exact distance, minutes & rule threshold (`>= 8.0 km` in `30 min`, cross-district in `120 min`, or `>= 3` txns in `120 min`) |
| **Unusual Purchase Detection** | `trainAnomalyModel`, `scoreTransactionAnomaly` | **Pure-JS Isolation Forest** (`ml_isolation_forest`) | `total_units`, `total_volume_ml`, `total_amount_inr`, `hour_of_day`, `is_weekend`, `ratio_vs_citizen_avg`, `hours_since_prev_txn` | Normalized score (`0.0–1.0`, flag threshold `>= 0.65`), plain-English deviations & advisory flag (60 trees, max sample `256`, seeded PRNG `42`) |
| **Behavioural Pattern Analysis & Early-Warning** | `analyzeCitizenBehavior` | **Statistical Baseline** (`statistical_baseline`) | 14-day rolling total & frequency vs. prior 60-day baseline, weekend share, weekday spillover | Percent change, pattern tags, optional non-diagnostic wellness notice (`score >= 0.4`) |
| **Support Recommendations** | `recommendSupportResources` | **Deterministic Mapping** | Broad pattern tags + `support_prompts_enabled` + district preference (filtered on `/api/citizen/support` to active `Demo Verified` services) | Optional, dismissible support cards with *"Why shown"* explanation |
| **Area-Level Demand Forecasting** | `trainAndGenerateForecasts` | **Statistical Seasonal Baseline** (internal ID `rf_demand_regressor_v1`; **not** a Random Forest) | Day-of-week training mean (`0.45`), trailing 7-day rolling mean (`0.35`), and 7-day lag (`0.20`) | 14-day daily predictions + `±1.28 * std(residuals)` band (min `0.5`) + holdout MAE/RMSE |

> **Note on `rf_demand_regressor_v1`:** That string is retained as the internal `MODEL_NAME` constant in `server/ml.js` for API response compatibility. The underlying algorithm in `trainAndGenerateForecasts` is a lightweight pure-JavaScript seasonal + rolling/lag weighted average, not a trained tree ensemble.

## Non-Negotiable Ethics & Privacy Guardrails

1. **No sensitive attributes used as inputs:** Zero income, BPL/APL, caste, religion, Aadhaar, or biometric fields exist anywhere in training or scoring.
2. **Human-in-the-loop & non-blocking:** `evaluatePurchaseRisk(...)` returns advisory flags only. When passed to `recordTransaction(...)`, eligible purchases are **still recorded** (`status = 'flagged'`) with a `riskAlert` defaulting to `review_status = 'pending_review'`. No citizen is ever automatically punished or blocked by an anomaly or rule score.
3. **Non-diagnostic framing:** Early-warning notices are informational check-ins offering optional support — never medical diagnoses or labels.
4. **Opt-in support:** `recommendSupportResources(...)` returns `[]` whenever `support_prompts_enabled` is `false`.
5. **Strict decoupling:** Support referrals and directory requests are never fed into purchase risk scoring or anomaly detection.

## Runtime Training & Storage

- All models/baselines are computed **in memory** inside `server.js` at startup via `trainAllModels(store, 14)` and stored in `store.mlState` / `store.demandForecasts`.
- No `.joblib`, `.pkl`, or external artifact files are created or read.
- Government Admin users can recompute forecasts on demand via `POST /api/admin/forecasts/recompute`.

## Known Real-World Limitations

- **Synthetic data:** Real-world purchasing includes festivals, weather, price shocks, and policy changes not captured in simulated demo histories.
- **Offline / unregulated market:** Digital tracking cannot observe unrecorded cash sales or illicit alcohol.
- **Physical handoff:** Cross-shop geo-jump rules detect rapid impossible travel, not a person handing a legally purchased bottle to someone else outside a store.
- **Simplified forecasting:** The weighted day-of-week + rolling/lag baseline is illustrative only and does not model exogenous trends or seasonality shifts.
