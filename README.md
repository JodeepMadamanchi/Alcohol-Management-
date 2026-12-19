# CiviTrack — Smart Alcohol Regulation & Tracking Platform (Hackathon Prototype)

> **Important Prototype Disclaimer:** CiviTrack is a **fictional, simulated hackathon prototype** built as a single Node.js/Express + React/Vite web application.
> - It uses **no real Aadhaar numbers**, **no biometrics**, and has **no connection to UIDAI or any government system**.
> - All citizens, shops, products, transactions, maps, analytics, support services, referrals, and forecasts are **illustrative simulated demo data**.
> - Purchase limits are **configurable demo policy settings** — they are **not** medically recommended or legally established limits, and are never based on income, BPL/APL status, caste, or welfare eligibility.
> - Advisory alerts and early-warning indicators are **never** medical diagnoses and **never** trigger automatic punishment.
> - Referral tracking, verification labels (`Demo Verified` / `Unverified (Demo)`), and aggregate counts operate strictly inside this fictional demo.

---

## Project Overview & Objectives

CiviTrack demonstrates how responsible, privacy-preserving alcohol regulation and voluntary public-health support could be coordinated across four distinct role-based portals on a single backend API:

1. **Transparency for Citizens** — clear visibility into remaining allowances, 30-day transaction history, explainable alerts, disputes, and voluntary lower caps.
2. **Privacy-Safe Counter Verification** — fast simulated eligibility checks at retail counters without revealing cross-shop personal purchase histories.
3. **Human-in-the-Loop Oversight** — regional monitoring, advisory alert review, shop compliance, dispute handling, versioned demo policy settings, and append-only audit logs.
4. **Decoupled Voluntary Support & Privacy-Preserving Public Health** — a shared Support Directory, unified anonymous and confidential referral workflows with capability-token tracking, and minimum-cohort-suppressed aggregate analytics.

---

## Actual Technology Stack

- **Frontend (`frontend/`):** React 18, Vite 6, React Router 7, Tailwind CSS 3, Framer Motion, Recharts, Leaflet (interactive Karnataka/Bengaluru map), Lucide icons, and a lightweight 2D-Canvas hero globe (`HeroOrbCanvas.jsx`).
- **Backend (`server.js`, `server/*.js`):** Node.js (ESM), Express 4, `bcryptjs` password hashing, `jsonwebtoken` (HS256 JWT), and Node `node:crypto` (`scryptSync` + `timingSafeEqual` + CSPRNG referral codes/passcodes).
- **Analytics & ML Logic (`server/ml.js`):** Pure-JavaScript in-memory modules — **no Python, no FastAPI, no external AI/LLM APIs, and no serialized model artifact files**.
  - Deterministic rule engine for proxy/geo-jump/velocity checks (`rule_based`)
  - Pure-JS Isolation Forest for unusual purchase detection (`ml_isolation_forest`)
  - Statistical rolling baseline for citizen behavioral trends (`statistical_baseline`)
  - Seasonal weekday/weekend + 7-day rolling weighted baseline for 14-day demand forecasts (internal identifier `rf_demand_regressor_v1`; **not** a scikit-learn `RandomForestRegressor`)

### Storage Architecture

- **In-memory JavaScript store (`server/store.js`):** All collections (`users`, `citizenProfiles`, `shops`, `products`, `shopInventory`, `policySettings`, `transactions`, `transactionItems`, `riskAlerts`, `disputes`, `notifications`, `supportResources`, `supportReferrals`, `confidentialReferralContacts`, `referralUpdates`, `referralFeedback`, `demandForecasts`, `auditLogs`, and `mlState`) live in memory inside the running Node.js process.
- There is **no SQLite, PostgreSQL, or external database** connected at runtime. Restarting the server resets the store to its deterministic seeded state.
- **Browser storage (`localStorage`)** is limited to:
  - `civitrack_token` — JWT session token
  - theme preference key (`ThemeContext.jsx`)
  - `civitrack_saved_referrals` — **opt-in only (disabled by default)** referral tracking credential vault

---

## Project Structure

```text
.
├── server.js                          # Express server (port 3000), mounts /api and Vite middleware (dev) or frontend/dist (prod)
├── server/
│   ├── store.js                       # In-memory store, config loader, deterministic demo seeding & support demo reset
│   ├── policy.js                      # Active policy limits, voluntary caps, usage calculations, eligibility & transactions
│   ├── ml.js                          # Pure-JS proxy rules, Isolation Forest, behavioral baseline & demand forecasting
│   ├── referrals.js                   # Referral enums, CSPRNG/scrypt passcodes, rate limiter, PII validator, suppression
│   └── routes.js                      # All REST API routes, JWT auth, RBAC guards, capability-token endpoints
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── src/
│       ├── api/client.js              # REST API helper & role route mapping
│       ├── context/                   # AuthContext & ThemeContext
│       ├── components/
│       │   ├── landing/HeroOrbCanvas.jsx
│       │   ├── layout/PortalShell.jsx
│       │   ├── maps/KarnatakaMap.jsx
│       │   ├── support/
│       │   │   ├── constants.js
│       │   │   ├── CitizenSupportSection.jsx
│       │   │   ├── HealthcareDirectoryManager.jsx
│       │   │   └── HealthcareReferralManager.jsx
│       │   └── ui/                    # BrandMark, StateViews, ThemeToggle
│       └── pages/                     # LandingPage, LoginPage, CitizenPortal, ShopkeeperPortal, AdminPortal, HealthcarePortal
├── docs/
│   ├── architecture.md                # Layer overview, API summary & privacy safeguards
│   └── ml_methodology.md              # Honest breakdown of pure-JS rules, Isolation Forest & statistical baselines
├── .env.example                       # Optional environment variable keys (see Configuration below)
└── package.json                       # Root workspace scripts (dev, build, start, preview, lint)
```

---

## Authentication & Role-Based Access Control (RBAC)

- **Login & Session:** `POST /api/auth/login` verifies credentials with `bcryptjs` and issues a signed HS256 JWT (`issuer: 'civitrack-demo-api'`). Protected endpoints validate the Bearer token and cross-check the user's current active status and role via `requireAuth` / `requireRoles(...)` middleware on the server.
- **Role Separation:**
  - `citizen` — personal dashboard, transactions, alerts, disputes, voluntary caps, notifications, privacy settings, active `Demo Verified` directory read, and referral submission.
  - `shopkeeper` — counter verification, transaction recording, own-shop inventory, and shop sales analytics (never cross-shop citizen histories, support referrals, or admin data).
  - `government_admin` — regional overview, alerts, shops, disputes, versioned policy settings, forecasts, audit logs, read-only active directory listings, and **aggregate-only** suppressed referral/feedback summaries (`403` on individual referral queues, details, contacts, writes, and resets).
  - `healthcare` — aggregate public-health trends, suppressed referral/feedback summaries, directory CRUD/verification/activation, actionable referral queue, private replies, audited confidential contact reveal, and confirmation-guarded demo reset.
- **Capability-Token Tracking (Unlinked to Accounts):** `/api/referrals/*` endpoints do not use user JWTs. They require a referral code + one-time passcode verified against a salted `scryptSync` hash using `timingSafeEqual`, protected by an in-memory rate limiter (15 attempts per 5 minutes per IP/code).

---

## Four Portals & Implemented Features

### 1. Citizen Portal (`/citizen`)
- **Overview:** Displays daily, weekly, and monthly remaining allowances against active caps, the effective maximum purchasable now (lowest remaining allowance), a Recharts stacked bar chart of usage vs. remaining balance, policy transparency card, and 30-day purchase count labeled in **transactions** (e.g., `16 transactions`).
- **30-Day History:** Lists recent simulated transactions with transaction count summary, detail panel, and quick dispute action.
- **Alerts & Disputes:** Shows explainable advisory alerts (`pending_review`, contributing factors, model type) and allows submitting disputes for human review.
- **Voluntary Limits:** Citizens can set lower personal daily/weekly/monthly caps than the common policy; attempts above the policy or violating hierarchy (`daily <= weekly <= monthly`) are rejected server-side (`400`).
- **Support & Referrals:** Browse active `Demo Verified` directory listings, submit anonymous or confidential referrals, view one-time code/passcode receipts, optionally save credentials locally (unchecked by default with shared-device warning), track timelines, send follow-ups, confirm support received or request more help, delete confidential contact info, withdraw requests, submit optional post-receipt feedback, and view optional wellness tips.
- **Notifications & Privacy:** Mark notifications read and toggle anonymised trend participation (`share_anonymised_trends`) and optional wellness prompts (`support_prompts_enabled`).

### 2. Shopkeeper Portal (`/shopkeeper`)
- **Quick Citizen Verification:** Checks fictional CiviTrack ID (`CVT-BLR-1001`, etc.) for simulated age verification, eligibility, remaining daily/weekly/monthly allowance, and non-blocking advisory warnings without exposing cross-shop personal history.
- **Record Transactions & Inventory:** Records purchases with automatic allowance enforcement (`409` if insufficient stock or over allowance), automatic stock deduction, low-stock flags, inventory updates, and daily shop sales analytics.

### 3. Government Administrator Portal (`/admin`)
- **Overview & Regional Analytics:** KPIs, interactive Karnataka/Bengaluru Leaflet map, zone volume charts, and recent transaction logs.
- **Alerts & Disputes:** Human-in-the-loop review and resolution of advisory alerts and citizen disputes.
- **Shops & Policy Settings:** Shop status management and versioned updates to the illustrative common demo policy caps (`daily`, `weekly`, `monthly`) with required change reason and immutable audit logging.
- **Demand Forecasts:** 14-day simulated zone forecasts with holdout MAE/RMSE metrics and on-demand recomputation.
- **Audit Logs & Support Aggregates:** Read-only audit trail plus suppressed referral/feedback aggregate summaries (labeled *not distinct citizens*) and read-only active directory listings via healthcare/admin aggregate endpoints (`GET /api/admin/referrals/summary`).

### 4. Healthcare & Support Portal (`/healthcare`)
- **Aggregated Public-Health Analytics:** District/zone/age-band consumption trends and demand planning enforcing minimum cohort suppression (default `5` distinct citizens).
- **Suppressed Referral & Feedback Summaries:** Clearly distinguishes **referral/request counts** from **distinct citizens**; hides small breakdowns (`< 5` requests or responses) and prevents single-group inference.
- **Actionable Referral Queue (Healthcare Only):** Filterable queue (`Seeded Sample` vs. `New Demo` origin badges, follow-up/feedback cues), allowed status transitions (`requested` → `acknowledged` → `in_progress` → `support_offered` → citizen confirmation → `closed`), private timeline replies, and **audited** confidential contact reveal (`referral.confidential_contact_viewed` logged without contact text).
- **Shared Support Directory Management:** Add, edit, verify (`Demo Verified` / `Unverified (Demo)`), activate, and deactivate support resources, with suppressed per-resource referral/feedback metrics.
- **Safe Demo Reset:** Confirmation-guarded reset (`POST /api/healthcare/demo/reset` requiring `{ confirm: true }`) that restores only Support Directory and referral demo collections while preserving users, shops, transactions, policy, and audit history.

---

## Allowance Management & Voluntary Limits

- **Default illustrative policy (`v1`):** Daily **`4.0`** units · Weekly **`14.0`** units · Monthly **`45.0`** units.
- **Primary demo citizen (`CVT-BLR-1001`) voluntary overrides:** Daily **`3.5`** u · Weekly **`12.0`** u · Monthly policy default (**`45.0`** u).
- **Deterministic 30-day seeded balance (`16 transactions`):**
  - Daily (last 24h): `1.0 u` used → **`2.5 u` remaining** (of `3.5 u`)
  - Weekly (last 7d): `4.9 u` used → **`7.1 u` remaining** (of `12.0 u`)
  - Monthly (last 30d): `17.7 u` used → **`27.3 u` remaining** (of `45.0 u`)
  - Effective max purchase now: **`2.5 u`** (lowest remaining allowance)
- **Enforcement:** `checkPurchaseEligibility` checks age verification and enforces the binding minimum across daily, weekly, and monthly remaining balances in `server/policy.js`.

---

## Unified Referral System, Tracking & Support Directory

- **Two strictly separated privacy modes:**
  - **Anonymous (`referral_mode: 'anonymous'`):** Stores zero `user_id`, `citizen_profile_id`, name, phone, or email. `district` defaults to **`Prefer not to say`** (`null` on server — never auto-filled from the resource or account); `zone` and `age_band` are optional. Optional free-text notes are validated by multi-pattern PII detection (`assertNoObviousPII`) rejecting 12-digit IDs, emails, phone numbers, URLs, `@handles`, and self-identifying phrases.
  - **Confidential (`referral_mode: 'confidential'`):** Requires explicit consent and stores voluntary contact details in a separate `confidentialReferralContacts` collection, masked in queues, auditable upon healthcare reveal, and deletable anytime by the requester (`DELETE /api/referrals/:code/contact`).
- **One-time receipts & optional local vault:** On submission, the server returns a unique referral code and a 16-character CSPRNG passcode once (hashed with `scryptSync` + 16-byte salt). Users can copy or download a `.txt` receipt. Saving credentials in browser `localStorage` is **disabled by default**, carries a shared-device warning, and supports individual removal or clearing all saved entries.
- **Lifecycle & feedback:** Secure capability-token tracking supports private timeline replies (blocked on `closed` and `withdrawn` referrals, audited without logging message text), citizen follow-ups, confirmation (`received` or `needs_more_help` loop), withdrawal (allowed prior to `confirmed_received`/`closed`, automatically deleting any retained confidential contact details), explicit contact deletion, and **post-receipt-only** optional feedback (`409` if submitted early or twice).
- **Shared Support Directory:** Citizens see only active `Demo Verified` services; referrals to unverified or inactive services are rejected with `409`. Healthcare personnel see unverified and inactive records for management and verification.

---

## Demo Data & Reset Behaviour

- **Origin tagging:** Seeded fictional records are tagged `data_origin: 'seeded_demo'` (`Seeded Sample` / `Seeded Fictional Sample`); runtime submissions during a session are tagged `data_origin: 'runtime_demo'` (`New Demo` / `New Demo Request`).
- **Seeded dataset on startup:**
  - 10 fictional Karnataka shops (6 Bengaluru Urban + 4 other districts), 10 products, 32 synthetic citizen profiles (`CVT-BLR-1001` primary + 31 cohort citizens), ~180 days of simulated transactions, 2 seeded advisory alerts (Scenario A proxy geo-jump + Scenario B late-hour anomaly), 1 open dispute, and 2 notifications.
  - 7 fictional Support Directory services (5 active `Demo Verified`, 1 active `Unverified (Demo)`, 1 inactive `Demo Verified`), 21 seeded referrals (including 2 walkthrough tracking records below), 6 isolated confidential contacts, and 10 seeded feedback records.
- **Safe reset:** Healthcare users can reset **only** the Support Directory and referral demo collections via the UI or `POST /api/healthcare/demo/reset` with `{ "confirm": true }`. Restarting the Node server resets the entire in-memory store.

---

## Implemented vs. Simulated Functionality

| Area | Genuinely Implemented in Code | Simulated / Fictional Demo Data |
|---|---|---|
| **Auth & RBAC** | `bcryptjs` hashing, HS256 JWT issuance/verification, server-side `requireRoles(...)` enforcement | Fictional demo accounts with shared password |
| **Allowances & Limits** | Rolling 24h/7d/30d calculations, voluntary lower caps, hierarchy checks, `409` blocking | Illustrative policy defaults (`4 / 14 / 45`) and synthetic purchase history |
| **Referrals & Privacy** | Isolated confidential contact table, `scryptSync` + `timingSafeEqual` capability tokens, rate limiting, multi-pattern PII rejection, audited contact reveal, cohort suppression | All referral cases, helplines, clinics, and feedback records are fictional |
| **Analytics & Alerts** | Pure-JS proxy geo-jump/velocity rules, pure-JS Isolation Forest, rolling baseline trends, seasonal forecast with holdout MAE/RMSE | Trained and scored on synthetic demo transactions; metrics do not reflect real-world accuracy |
| **Persistence** | Real REST API mutations during runtime within the running server process | In-memory JS store only — no external database or persistent storage across restarts |

---

## Installation, Configuration & Running Locally

### Prerequisites
- **Node.js:** v22 LTS (no Python runtime required)
- **npm** (bundled with Node.js)

### Install & Run
```bash
# 1. Install dependencies from the repository root
npm install

# 2. Optional: configure environment variables
cp .env.example .env

# 3. Development server (Express API + Vite SPA middleware on port 3000)
npm run dev

# 4. Production build & run
npm run build
npm run preview
```

Open `http://localhost:3000` in your browser.

### Available Root `package.json` Scripts
| Script | Command | Purpose |
|---|---|---|
| `npm run dev` | `node server.js` | Starts Express + Vite middleware in development mode on port `3000` |
| `npm run build` | `vite build --config frontend/vite.config.js` | Builds the React SPA to `frontend/dist/` |
| `npm start` | `node server.js` | Starts the Node/Express server |
| `npm run preview` | `NODE_ENV=production node server.js` | Serves the built `frontend/dist/` bundle and `/api` in production mode |
| `npm run lint` | `node --check server.js && node --check server/store.js && node --check server/ml.js && node --check server/policy.js && node --check server/referrals.js && node --check server/routes.js` | Runs Node syntax checks on all server modules |

### Environment Variables (`.env.example`)
All variables are optional; safe defaults are used in `server.js` and `server/store.js`:

| Variable | Used By | Default | Notes |
|---|---|---|---|
| `PORT` | `server.js` | `3000` | HTTP server port |
| `NODE_ENV` | `server.js` | `development` | Set `production` to serve `frontend/dist/` |
| `APP_NAME` | `server/store.js` | `CiviTrack API (Simulated Hackathon Prototype)` | Returned by `/api/health` |
| `ENV` | `server/store.js` | `development` | Environment label |
| `DEMO_MODE` | `server/store.js` | `true` | Enables `/api/auth/demo-accounts` and demo tracking helper credentials |
| `SECRET_KEY` | `server/store.js` | Random 32-byte hex | Set (>=16 chars) to keep JWTs valid across restarts |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `server/store.js` | `720` | JWT expiration window |
| `HEALTHCARE_MIN_COHORT_SIZE` | `server/store.js` | `5` | Minimum threshold (`>= 2`) for aggregate suppression |
| `DEFAULT_DAILY_LIMIT_UNITS` | `server/store.js` | `4.0` | Initial demo policy daily cap |
| `DEFAULT_WEEKLY_LIMIT_UNITS` | `server/store.js` | `14.0` | Initial demo policy weekly cap |
| `DEFAULT_MONTHLY_LIMIT_UNITS` | `server/store.js` | `45.0` | Initial demo policy monthly cap |
| `TRUST_PROXY` | `server.js` | `false` | Optional reverse-proxy setting for accurate rate-limit client IPs: integer hop count (e.g., `1`), named preset (`loopback`, `linklocal`, `uniquelocal`), or comma-separated proxy IP/CIDR list. Values of `true` are ignored so spoofed `X-Forwarded-For` headers are never trusted blindly. |
| `CORS_ORIGINS`, `DATABASE_URL` | *Unused legacy keys* | — | Present in `.env.example` from initial scaffold; not read by the Express runtime |

---

## Demo Accounts & Walkthrough Credentials

### Portal Login Accounts (`DEMO_MODE=true`)
All demo accounts share the fictional password **`CiviDemo@123`**:

| Portal | Email | Role |
|---|---|---|
| Citizen Portal | `citizen.demo@civitrack.local` | `citizen` (`CVT-BLR-1001`) |
| Shopkeeper Portal | `shopkeeper.demo@civitrack.local` | `shopkeeper` (`SHP-BLR-01`) |
| Government Admin Portal | `admin.demo@civitrack.local` | `government_admin` |
| Healthcare & Support Portal | `healthcare.demo@civitrack.local` | `healthcare` |

*(Additional fictional accounts `shopkeeper2–4.demo@civitrack.local` and `citizen02–32.demo@civitrack.local` are seeded internally to populate multi-shop and cohort data.)*

### Seeded Fictional Referral Tracking Credentials
Use in **Citizen Portal → Support & Referrals → Track My Requests**:

| Mode | Referral Code | Access Passcode | Seeded State |
|---|---|---|---|
| Anonymous | `REF-ANON-DEMO01` | `DEMO-ANON-7K2M-9Q4P` | `support_offered` (test confirmation & optional feedback) |
| Confidential | `REF-CONF-DEMO02` | `DEMO-CONF-4R8T-2W6N` | `in_progress` (test follow-up & contact deletion) |
