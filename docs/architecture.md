# CiviTrack Architecture Notes

> All data, identities, shops, purchase limits, support services, referrals, and forecasts in this project are **fictional and simulated** for hackathon demonstration purposes.

## Layer Overview

1. **Frontend (`frontend/`)**
   - React 18, Vite 6, React Router 7, Tailwind CSS 3, Framer Motion, Recharts, Leaflet (`KarnatakaMap.jsx`), and a 2D-Canvas interactive civic trust globe (`HeroOrbCanvas.jsx`).
   - Communicates exclusively with the Express backend over same-origin `/api/*` JSON REST endpoints (`frontend/src/api/client.js`).
   - Built into `frontend/dist/` by `npm run build`.

2. **Server & API (`server.js`, `server/`)**
   - `server.js` — Single Express HTTP server listening on port `3000` (configurable via `PORT`). Mounts `/api` routes and either Vite middleware (`NODE_ENV !== 'production'`) or static files from `frontend/dist/` (`NODE_ENV === 'production'`).
   - `server/store.js` — In-memory JavaScript store with deterministic seeding (`seedStore`, `seedSupportDirectoryAndReferrals`), audit logger (`logAuditEvent`), and safe support demo reset (`resetSupportDemoData`). No external database (no SQLite, PostgreSQL, or ORM) is used.
   - `server/policy.js` — Common demo policy versioning, voluntary lower-limit validation, rolling 24h/7d/30d usage calculation, eligibility checks, transaction recording, wellness insights, and healthcare area cohort aggregation.
   - `server/referrals.js` — Unified referral enums and transition matrix, CSPRNG referral codes/passcodes, `scryptSync` hashing + `timingSafeEqual` verification, in-memory rate limiting, multi-pattern PII detection (`assertNoObviousPII`), confidential contact validation/masking, role-scoped resource serialization, and minimum-threshold aggregate suppression (`buildSuppressedReferralSummary`, `buildSuppressedFeedbackSummary`).
   - `server/routes.js` — All REST API endpoints grouped by auth, citizen, capability-token referrals, shopkeeper, admin, and healthcare, enforcing `requireAuth` / `requireRoles(...)` using `bcryptjs` and HS256 JWT (`jsonwebtoken`).

3. **Pure-JavaScript Analytics & ML Logic (`server/ml.js`)**
   - Runs entirely in memory inside Node.js — **no Python, no scikit-learn, no external AI APIs, and no saved artifact files**.
   - **Proxy / Identity Misuse (`evaluateProxyRules`, `rule_based`):** Haversine geo-distance (`>= 8.0 km` in `30 min`), cross-district purchases (`<= 120 min`), and velocity (`>= 3` purchases in `120 min`).
   - **Unusual Purchase Detection (`trainAnomalyModel` / `scoreTransactionAnomaly`, `ml_isolation_forest`):** Pure-JS Isolation Forest (60 trees, 7 numeric/time features, seeded PRNG) trained on startup from simulated history.
   - **Behavioural Pattern Analysis (`analyzeCitizenBehavior`, `statistical_baseline`):** Rolling 14-day vs. prior 60-day baseline comparison; outputs optional, non-diagnostic wellness notices.
   - **Support Recommendations (`recommendSupportResources`):** Deterministic tag-to-category mapping filtered on `/api/citizen/support` to active `Demo Verified` services.
   - **Demand Forecasting (`trainAndGenerateForecasts`):** Statistical seasonal weekday/weekend + trailing 7-day rolling + lag-7 weighted baseline (`0.45 * dowMean + 0.35 * roll7 + 0.20 * lag7`) with holdout MAE/RMSE and residual band. Retains internal identifier `rf_demand_regressor_v1` for compatibility, though it is **not** a `RandomForestRegressor`.

## Key API Groups (`/api/*`)

- **System & Auth:** `GET /health`, `POST /auth/login`, `GET /auth/me`, `GET /auth/demo-accounts`
- **Citizen (`citizen`):** `GET /citizen/dashboard`, `GET /citizen/transactions`, `GET /citizen/alerts`, `PUT /citizen/limits`, `GET/POST /citizen/disputes`, `GET /citizen/notifications`, `PATCH /citizen/notifications/:id/read`, `GET /citizen/support`, `POST /citizen/support/referral`, `PUT /citizen/privacy`
- **Shared Directory (`citizen`, `healthcare`, `government_admin`):** `GET /support/resources` (citizens see active `Demo Verified` only; admins see active only; healthcare can include inactive and unverified)
- **Capability-Token Referrals (code + passcode, rate-limited):** `POST /referrals/track`, `POST /referrals/:code/follow-up`, `POST /referrals/:code/confirm`, `POST /referrals/:code/feedback`, `POST /referrals/:code/withdraw`, `DELETE /referrals/:code/contact`
- **Shopkeeper (`shopkeeper`):** `POST /shopkeeper/verify`, `GET/POST /shopkeeper/transactions`, `GET /shopkeeper/inventory`, `PATCH /shopkeeper/inventory/:inventoryId`, `GET /shopkeeper/analytics`
- **Government Admin (`government_admin`):** `GET /admin/overview`, `GET /admin/analytics/regions`, `GET /admin/transactions`, `GET /admin/alerts`, `PATCH /admin/alerts/:alertId/review`, `GET /admin/shops`, `PATCH /admin/shops/:shopId`, `GET /admin/disputes`, `PATCH /admin/disputes/:disputeId`, `GET/PUT /admin/policy`, `GET /admin/forecasts`, `POST /admin/forecasts/recompute`, `GET /admin/audit-logs`, `GET /admin/referrals/summary` (aggregate-only)
- **Healthcare & Shared Aggregates:**
  - Read-only (`healthcare`, `government_admin`): `GET /healthcare/areas`, `GET /healthcare/trends`, `GET /healthcare/demand-planning`, `GET /healthcare/resources`, `GET /healthcare/referrals`, `GET /healthcare/referrals/feedback-summary`
  - Healthcare only (`healthcare`): `POST /healthcare/resources`, `PATCH /healthcare/resources/:id`, `PATCH /healthcare/resources/:id/verify`, `PATCH /healthcare/resources/:id/status`, `GET /healthcare/referrals/queue`, `GET /healthcare/referrals/:id`, `GET /healthcare/referrals/:id/contact` (audited), `PATCH /healthcare/referrals/:id/status`, `POST /healthcare/referrals/:id/respond`, `POST /healthcare/demo/reset` (requires `{ confirm: true }`)

## Privacy & Ethical Safeguards Enforced in Code

- **No real Aadhaar or biometric fields** exist anywhere in the store.
- **No income, BPL/APL, caste, religion, or welfare-eligibility fields** exist anywhere in the store.
- **Common policy limits** apply uniformly via `policySettings`; citizens may only set **voluntary lower** limits.
- **Shopkeeper verification** returns eligibility status and remaining allowances only — never cross-shop personal purchase histories.
- **Anonymous referrals** carry zero `user_id`, `citizen_profile_id`, name, phone, or email, default `district` to `null` (`Prefer not to say`), and run multi-pattern PII validation on optional free-text fields.
- **Confidential contacts** are stored separately in `confidentialReferralContacts`, masked in queues, audited upon reveal (`referral.confidential_contact_viewed`, without contact text), and deletable by the requester.
- **Aggregate suppression** enforces minimum cohort size (default `5` distinct citizens for consumption trends, `5` referral requests/responses for referral and feedback breakdowns) and labels referral statistics strictly as request counts — never distinct citizens.
- **Human-in-the-loop advisories:** Every risk alert defaults to `pending_review` with contributing factors and never auto-blocks or punishes a purchase.
