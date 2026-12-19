# CiviTrack Architecture Notes

> All data, identities, shops, purchase limits, and forecasts in this project are **fictional and simulated** for hackathon demonstration purposes.

## Layer Overview

1. **Frontend (`frontend/`)**
   - Built with React, Vite, Tailwind CSS, Motion (single animation library), Recharts, and Leaflet.
   - Editorial landing page uses a lightweight interactive SVG/Canvas hero visual for smooth performance.
   - Communicates exclusively with the FastAPI backend over JSON REST APIs.

2. **Backend API (`backend/app/`)**
   - `routers/` — Role-scoped API endpoints (`auth`, `citizen`, `shopkeeper`, `admin`, `healthcare`).
   - `services/` — Shared policy limit calculations, simulated verification, and immutable audit logging.
   - `security.py` — `bcrypt` password hashing, signed JWT tokens, and server-side RBAC enforcement.
   - `database.py` & `models.py` — SQLite + SQLAlchemy ORM (with foreign keys enabled).

3. **AI / ML & Analytics (`backend/app/ml/`)**
   - **Anomaly Detection (Trained ML):** `IsolationForest` with plain-English feature-deviation explanations.
   - **Proxy / Identity Misuse (Rule-Based):** Velocity, cross-shop timing, and Haversine geo-distance checks.
   - **Behavioural Analysis (Statistical):** Rolling baseline comparison and trend indicators.
   - **Early-Warning Indicators (Transparent Scoring):** Non-diagnostic, voluntary support prompts only.
   - **Demand Forecasting (Trained ML):** Time-series feature regression (`RandomForestRegressor`) with simulated backtest metrics (MAE / RMSE).

## Privacy & Ethical Safeguards Enforced by Design

- **No real Aadhaar or biometric fields** exist anywhere in the schema.
- **No income, BPL/APL, caste, religion, or welfare-eligibility fields** exist anywhere in the schema.
- **Common policy limits** apply uniformly via `policy_settings` (configurable by Admin; clearly labelled as *demo policy settings*). Citizens may only set **voluntary lower** limits.
- **Shopkeeper verification** returns eligibility status and remaining allowance summary — never the citizen's full purchase history at other shops.
- **Healthcare endpoints** return **only** aggregated, anonymised group statistics (enforcing a minimum cohort size threshold).
- **Human-in-the-loop AI:** Every risk alert defaults to `pending_review` and includes contributing factors. No automatic punishment is triggered by an AI score.
