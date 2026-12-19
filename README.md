# CiviTrack — Smart Alcohol Regulation & Tracking Platform (Hackathon Prototype)

> **Important Prototype Disclaimer:** CiviTrack is a **fictional, simulated hackathon prototype**.
> - It uses **no real Aadhaar numbers**, **no biometrics**, and has **no connection to UIDAI or any government system**.
> - All citizens, shops, transactions, maps, statistics, and purchase limits shown in this project are **illustrative simulated demo data**.
> - Purchase limits are **configurable demo policy settings** — they are **not** medically recommended or legally established limits.
> - Early-warning indicators are **never** medical diagnoses and **never** trigger automatic punishment.

## Project Architecture (Monorepo)

- **`frontend/`** — React + Vite + Tailwind CSS + Motion (animations) + Recharts (analytics) + Leaflet (maps) + lightweight interactive SVG/Canvas hero visual.
- **`backend/`** — Python 3.12 + FastAPI + SQLAlchemy (SQLite) + scikit-learn / pandas / numpy.
- **`docs/`** — Architecture notes, privacy safeguards, and ML methodology documentation.

## Four User Portals

1. **Citizen Portal** — Remaining allowance, 30-day purchase history, explainable alerts, disputes, voluntary lower limits, and optional support resources.
2. **Shopkeeper Portal** — Prominent Quick Purchase Verification, transaction recording, inventory management, daily sales analytics, and suspicious-activity warnings.
3. **Government Administrator Portal** — Karnataka/Bengaluru overview, alert investigation, shop compliance, demand forecasting, dispute resolution, configurable demo policy limits, and audit logs.
4. **Healthcare & Support Portal** — **Aggregated, anonymised** area-level trends and support planning only (no identifiable citizen purchase histories).

## Required Runtime Versions

- **Node.js:** `v22 LTS`
- **Python:** `3.12` (do **not** use Python 3.15.2 for this project due to ML package wheel compatibility)
- **Git:** Active development branch is `feature/civitrack-foundation` (do not commit directly to `main`).

## Setup Status

Currently in **Phase 0 (Foundation Scaffold)**. Setup and run commands will be completed after installing Node.js v22 LTS and Python 3.12.
