# CiviTrack — Civic Regulation & Support Platform

> **Important Demonstration Disclaimer:** CiviTrack is a **fictional, simulated Civic Regulation & Support Platform** built as a single Node.js/Express + React/Vite web application.
> - It uses **no real Aadhaar numbers**, **no real biometric identity or age verification**, and has **no connection to UIDAI, DigiLocker, or any live government system**.
> - All citizens, shops, products, transactions, maps, analytics, event requests, support services, referrals, and forecasts are **illustrative simulated demo data**.
> - Purchase limits are **configurable demo policy settings** — they are **not** medically recommended or legally established limits, and are never based on income, BPL/APL status, caste, or welfare eligibility.
> - Advisory alerts and early-warning indicators are **never** medical diagnoses and **never** trigger automatic punishment.
> - Referral tracking, verification labels (`Demo Verified` / `Unverified (Demo)`), and aggregate counts operate strictly inside this fictional demonstration environment.

---

## Project Overview & Objectives

CiviTrack demonstrates how responsible, privacy-preserving alcohol regulation and voluntary public-health support can be coordinated across four distinct role-based portals on a single backend API:

1. **Transparency for Citizens** — clear visibility into millilitre-based daily, weekly, and monthly allowances, 30-day transaction history, explainable alerts, disputes, Event Vault 1-day event allowance requests, and voluntary personal caps (immediate decreases; 7-day cooldown on weekly increases).
2. **Privacy-Safe Counter Verification** — offline-style counter terminal workflow (`OVSE-App`, `OVSE-PrintQR`, and `Manual-AltID` fallback) with Karnataka 21+ rule checks, real camera capture/brightness validation paired with simulated face matching, zero-storage RAM buffer clearing, and an offline transaction sync queue with duplicate prevention.
3. **Human-in-the-Loop Oversight** — regional monitoring, interactive Karnataka/Bengaluru mapping, advisory alert review, Event Limit Approvals, shop compliance, dispute handling, versioned demo policy settings, and append-only audit logs.
4. **Decoupled Voluntary Support & Privacy-Preserving Public Health** — a shared Support Directory, unified anonymous and confidential referral workflows with capability-token tracking, and minimum-cohort-suppressed aggregate analytics.

---

## Actual Technology Stack

- **Frontend (`frontend/`):** React 18, Vite 6, React Router 7, Tailwind CSS 3, Framer Motion, Recharts, Leaflet (interactive Karnataka/Bengaluru map), Lucide icons, TypeScript utilities (`i18n.ts`, `utils/volumeDisplay.ts`), and a lightweight 2D-Canvas hero globe (`HeroOrbCanvas.jsx`).
- **Backend (`server.js`, `server/*.js`):** Node.js (ESM), Express 4, `bcryptjs` password hashing, `jsonwebtoken` (HS256 JWT), and Node `node:crypto` (`scryptSync` + `timingSafeEqual` + CSPRNG referral codes/passcodes).
- **Analytics & ML Logic (`server/ml.js`):** Pure-JavaScript in-memory modules — **no Python, no FastAPI, no external AI/LLM APIs, and no serialized model artifact files**.
  - Deterministic rule engine for proxy/geo-jump/velocity checks (`rule_based`)
  - Pure-JS Isolation Forest for unusual purchase detection (`ml_isolation_forest`)
  - Statistical rolling baseline for citizen behavioral trends (`statistical_baseline`)
  - Seasonal weekday/weekend + 7-day rolling weighted baseline for 14-day demand forecasts (internal identifier `rf_demand_regressor_v1`; **not** a scikit-learn `RandomForestRegressor`)

### Storage Architecture

- **In-memory JavaScript store (`server/store.js` & `server/ovse.js`):** All backend collections (`users`, `citizenProfiles`, `shops`, `products`, `shopInventory`, `policySettings`, `transactions`, `transactionItems`, `riskAlerts`, `disputes`, `notifications`, `supportResources`, `supportReferrals`, `confidentialReferralContacts`, `referralUpdates`, `referralFeedback`, `demandForecasts`, `auditLogs`, `mlState`, and `ovse`) live in memory inside the running Node.js process.
- There is **no SQLite, PostgreSQL, or external database** connected at runtime. Restarting the Node.js server resets all backend state to its deterministic seeded values.
- **Client-side React state (`EventRequestsContext.jsx`):** Event requests, Event Vault approvals, notifications created by event workflows, and the IST `DemoDateControl` date live strictly in browser memory and reset on page reload (no backend `/api/events` persistence yet).
- **Browser storage (`localStorage`)** is limited to:
  - `civitrack_token` — JWT session token
  - `civitrack_theme` — light/dark theme preference (`ThemeContext.jsx`)
  - `civitrack_lang` — language preference (`en` or `kn`) (`i18n.ts`)
  - `civitrack_offline_queue_v1` — Shopkeeper queued offline sale receipts awaiting sync (each tagged with an `idempotency_key`)
  - `civitrack_saved_referrals` — **opt-in only (disabled by default)** referral tracking credential vault

---

## Project Structure

```text
.
├── server.js                              # Express server (port 3000), mounts /api and Vite middleware (dev) or frontend/dist (prod)
├── server/
│   ├── store.js                           # In-memory store, config loader, deterministic demo seeding & support demo reset
│   ├── policy.js                          # Active policy limits, voluntary caps, 7-day weekly increase cooldown, usage & transactions
│   ├── ovse.js                            # Shopkeeper OVSE terminal state, logs, idempotent offline sync & quota enforcement
│   ├── ml.js                              # Pure-JS proxy rules, Isolation Forest, behavioral baseline & demand forecasting
│   ├── referrals.js                       # Referral enums, CSPRNG/scrypt passcodes, rate limiter, PII validator, suppression
│   └── routes.js                          # All REST API routes, JWT auth, RBAC guards, capability-token endpoints
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── src/
│       ├── i18n.ts                        # Shared English/Kannada LanguageProvider, useLanguage hook & TRANSLATIONS dictionary
│       ├── api/client.js                  # REST API helper & role route mapping
│       ├── utils/volumeDisplay.ts         # Internal units <-> spirits-eq. ml/L conversion, retail packs & EN/KN fit lines
│       ├── context/
│       │   ├── AuthContext.jsx            # Session & login state
│       │   ├── ThemeContext.jsx           # Light/dark theme state
│       │   └── EventRequestsContext.jsx   # Client-side Event Vault requests, Admin approvals & IST demo date state
│       ├── components/
│       │   ├── citizen/
│       │   │   └── EventRequestsView.jsx  # Citizen 1-day event allowance request form & Event Vault tracker
│       │   ├── landing/HeroOrbCanvas.jsx  # Lightweight 2D-canvas hero globe
│       │   ├── layout/PortalShell.jsx     # Shared portal layout, sidebar, language/theme toggles & banners
│       │   ├── maps/KarnatakaMap.jsx      # Interactive Leaflet map
│       │   ├── shopkeeper/
│       │   │   ├── CounterQrSvg.jsx       # Simulated QR rendering
│       │   │   ├── EventApprovalsView.jsx # Govt/Excise Admin review UI for event requests
│       │   │   ├── LiveFaceMatchCard.jsx  # Real webcam/upload capture + canvas brightness check + simulated match timer
│       │   │   ├── ShopkeeperSubViews.jsx # Dashboard, Sales & History, Verification Logs, Privacy & OVSE Status views
│       │   │   └── VerifyCustomerView.jsx # Step-by-step 21+ verification, retail pack picker & offline sync banners
│       │   ├── support/
│       │   │   ├── constants.js
│       │   │   ├── CitizenSupportSection.jsx
│       │   │   ├── HealthcareDirectoryManager.jsx
│       │   │   └── HealthcareReferralManager.jsx
│       │   └── ui/                        # BrandMark, DemoDateControl, LanguageToggle, StateViews, ThemeToggle
│       └── pages/                         # LandingPage, LoginPage, CitizenPortal, ShopkeeperPortal, AdminPortal, HealthcarePortal
├── docs/
│   ├── architecture.md                    # Layer overview, API summary & privacy safeguards
│   └── ml_methodology.md                  # Breakdown of pure-JS rules, Isolation Forest & statistical baselines
├── metadata.json                          # App name, description & camera permission metadata
├── .env.example                           # Optional environment variable keys (see Configuration below)
└── package.json                           # Root scripts (dev, build, start, preview, lint)
```

---

## Authentication & Role-Based Access Control (RBAC)

- **Login & Session:** `POST /api/auth/login` verifies credentials with `bcryptjs` and issues a signed HS256 JWT (`issuer: 'civitrack-demo-api'`). Protected endpoints validate the Bearer token and cross-check the user's active status and role via `requireAuth` / `requireRoles(...)` middleware on the server.
- **Role Separation:**
  - `citizen` — personal dashboard, transactions, alerts, disputes, voluntary caps (with 7-day weekly increase cooldown), notifications, privacy settings, active `Demo Verified` directory read, and referral submission.
  - `shopkeeper` — OVSE terminal endpoints (`/api/shopkeeper/ovse/*`: state, logs, idempotent authorization/offline sync, demo quota reset) plus legacy shop endpoints (`/api/shopkeeper/verify`, `/transactions`, `/inventory`, `/analytics`). Never receives cross-shop citizen histories, event proof documents, support referrals, or admin data.
  - `government_admin` — regional overview, alerts, shops, disputes, versioned policy settings, forecasts, audit logs, read-only active directory listings, **aggregate-only** suppressed referral/feedback summaries (`403` on individual referral queues, details, contacts, writes, and resets), and client-side Event Limit Approvals.
  - `healthcare` — aggregate public-health trends, suppressed referral/feedback summaries, directory CRUD/verification/activation, actionable referral queue, private replies, audited confidential contact reveal, and confirmation-guarded support demo reset.
- **Capability-Token Tracking (Unlinked to Accounts):** `/api/referrals/*` endpoints do not use user JWTs. They require a referral code + one-time passcode verified against a salted `scryptSync` hash using `timingSafeEqual`, protected by an in-memory rate limiter (15 attempts per 5 minutes per IP/code).

---

## Four Portals & Implemented Features

### 1. Citizen Portal (`/citizen`)
Tabs: **Overview**, **30-Day History**, **Alerts & Disputes**, **Voluntary Limits**, **Event Requests**, **Support & Referrals**, **Notifications**, **Privacy**.
- **Overview:** Displays daily, weekly, and monthly remaining allowances in whole spirits-equivalent **`ml`** (with bilingual retail pack fit lines via `getFitLine`), effective max buyable now, Recharts usage vs. remaining bar chart, policy transparency card, **Event Vault** summary of active/approved 1-day limits, and 30-day purchase count in transactions.
- **30-Day History:** Lists recent simulated transactions with readable pack descriptions (`describeTransactionPack`), detail view, and quick dispute action.
- **Alerts & Disputes:** Shows explainable advisory alerts (`pending_review`, contributing factors, model type) and allows submitting disputes with reason categories and optional proof filename.
- **Voluntary Limits:** Citizens can set lower personal daily, weekly, or monthly caps (never above the common policy, maintaining `daily <= weekly <= monthly`). **Decreases apply immediately; increases to the weekly limit enforce a 7-day cooldown** (`HTTP 409` with `next_increase_allowed_at`).
- **Event Requests & Event Vault:** Submit temporary 1-day event allowance requests (`EVT-SIM-*`) with proof metadata (stored in client-side `EventRequestsContext` only) without altering permanent daily/weekly/monthly caps.
- **Support & Referrals:** Browse active `Demo Verified` directory listings, submit anonymous or confidential referrals, view one-time code/passcode receipts, optionally save credentials locally (disabled by default with shared-device warning), track timelines, send follow-ups, confirm support received or request more help, delete confidential contact info, withdraw requests, submit optional post-receipt feedback, and view optional wellness tips.
- **Notifications & Privacy:** Includes event workflow notifications alongside backend notifications, plus toggles for anonymised trend participation (`share_anonymised_trends`) and optional wellness prompts (`support_prompts_enabled`).

### 2. Shopkeeper Portal (`/shopkeeper`)
Tabs: **Dashboard**, **Verify Customer**, **Sales & History**, **Verification Logs**, **Privacy & OVSE Status**.
The active UI connects exclusively to the **`/api/shopkeeper/ovse/*`** routes:
- **Step 1 — Method & Age Eligibility (21+):** Supports three simulated verification tabs: **Aadhaar App QR (`OVSE-App`)**, **Printed Card Secure QR (`OVSE-PrintQR`)**, and **Physical Alt ID (`Manual-AltID`)** (`Driving License`, `Voter ID`, `Passport`; capped at `90 ml` eq. per sale and logged as unlinked quota). Under-21 and no-ID demo scenarios are blocked before quota lookup. *(Note: Karnataka Excise Rule 10(1)(e), Licence Rules 1967, age 21+, and 10:00 AM–10:30 PM IST CL-2 counter-hour checks are illustrative rules hardcoded for this demo.)*
- **Step 2 — Camera Capture & Simulated Face Match (`LiveFaceMatchCard.jsx`):**
  - **Real:** Opens a live webcam stream via `navigator.mediaDevices.getUserMedia` (or accepts a selfie image file upload), captures a frame onto an offscreen 160×120 HTML5 `<canvas>`, calculates real average luminance (`LOW_LUMA_THRESHOLD = 42` triggers `low_light` / `Uncertain Retry`), and wipes canvas buffers/media tracks/object URLs after completion.
  - **Simulated:** The 2.5-second framing, liveness/anti-spoof, and face-matching scan stages are **simulated UI timers**. Match/mismatch outcomes come from the selected demo scenario (`match`, `mismatch`, `simulateLowLight`) combined with the real brightness check — **no real biometric recognition or ML liveness model runs**.
- **Step 3 — Millilitre Quota & Retail Pack Selection:** Displays anonymous remaining daily/weekly/monthly allowances (and any active **1-day Event Vault** boost matched to `DemoDateControl`'s `activeDemoDate` — exposing only ref ID, date, and approved cap, never proofs/venue/guest info). Clerks select Indian retail packs across **Spirits (42.8% ABV)**, **Mild Beer (5% ABV)**, **Strong Beer (8% ABV)**, and **Wine (12% ABV)** or custom spirits-equivalent `ml`.
- **Offline Mode, Pending Sync & Duplicate Prevention:** Clerks can toggle **Simulate Offline Mode**. New customer verification pauses offline, while already-verified sales queue in `localStorage` (`civitrack_offline_queue_v1`) with an `OFF-SIM-*` `idempotency_key`. On reconnect / **Sync Now**, queued items replay to `POST /api/shopkeeper/ovse/authorize` (`offline_sync: true`). The server skips duplicate keys via `processedIdempotencyKeys`, flags concurrent offline overages for Govt Admin review (`offline_sync_overage` alert) instead of dropping receipts, and logs `sale.offline_synced` audit events.
- **Privacy & OVSE Status / Demo Quota Reset:** Displays live zero-storage counters (`photos_stored: 0`, `id_numbers_stored: 0`, `raw_dobs_stored: 0`) and supports resetting demo terminal quota via `POST /api/shopkeeper/ovse/reset-quota`.
- *Legacy backend routes:* `/api/shopkeeper/verify`, `/api/shopkeeper/transactions`, `/api/shopkeeper/inventory`, `/api/shopkeeper/inventory/:inventoryId`, and `/api/shopkeeper/analytics` remain registered in `server/routes.js` but are not wired into the current OVSE-based `ShopkeeperPortal.jsx` UI.

### 3. Government / Excise Admin Portal (`/admin`)
Tabs: **Overview & Map**, **Event Limit Approvals**, **Risk Alerts**, **Shops & Compliance**, **Transactions**, **Demand Forecast**, **Referrals Summary**, **Disputes**, **Demo Policy**, **Audit Logs**.
- **Overview & Regional Analytics:** KPIs (with ml/L aggregate formatting via `volumeDisplay.ts`), interactive Karnataka/Bengaluru Leaflet map, zone volume charts, and `DemoDateControl`.
- **Event Limit Approvals (`EventApprovalsView.jsx`):** Human-in-the-loop review of client-side citizen event requests (`Approved`, `More Proof Requested`, `Rejected`) and ability to revoke approvals.
- **Risk Alerts & Disputes:** Human review and resolution of advisory alerts (including `offline_sync_overage` alerts) and citizen disputes.
- **Shops & Policy Settings:** Shop status management and versioned updates to the illustrative common demo policy caps (`daily`, `weekly`, `monthly`) with required change reason and immutable audit logging.
- **Demand Forecasts:** 14-day simulated zone forecasts with holdout MAE/RMSE metrics and on-demand recomputation.
- **Audit Logs & Support Aggregates:** Read-only audit trail plus suppressed referral/feedback aggregate summaries (`GET /api/admin/referrals/summary`) and read-only active directory listings.

### 4. Healthcare & Support Portal (`/healthcare`)
Tabs: **Aggregated Trends**, **Area Cohorts**, **Demand Planning**, **Referral Management**, **Support Directory**, **Access Audit Log**.
- **Aggregated Public-Health Analytics:** District/zone/age-band consumption trends formatted in `ml` / `L` (`volumeDisplay.ts`) and demand planning enforcing minimum cohort suppression (default `5` distinct citizens).
- **Suppressed Referral & Feedback Summaries:** Distinguishes **referral/request counts** from **distinct citizens** and hides small breakdowns (`< 5` requests or responses).
- **Actionable Referral Queue (Healthcare Only):** Filterable queue (`Seeded Sample` vs. `New Demo`), status transitions (`requested` → `acknowledged` → `in_progress` → `support_offered` → citizen confirmation → `closed`), private timeline replies, and **audited** confidential contact reveal (`referral.confidential_contact_viewed` logged without contact text).
- **Shared Support Directory Management:** Add, edit, verify (`Demo Verified` / `Unverified (Demo)`), activate, and deactivate support resources, with suppressed per-resource referral/feedback metrics.
- **Safe Demo Reset:** Confirmation-guarded reset (`POST /api/healthcare/demo/reset` requiring `{ confirm: true }`) that restores only Support Directory and referral demo collections while preserving users, shops, transactions, policy, and audit history.

---

## Language Support (English & Kannada)

- Shared context in `frontend/src/i18n.ts` (`LanguageProvider`, `useLanguage`, `LanguageToggle`) persists selection under `localStorage` key `civitrack_lang` (`en` / `kn`).
- **Fully translated:** Home / Landing Page (`LandingPage.jsx`), navigation chrome (`PortalShell.jsx`), `DemoDateControl`, and retail pack labels/tooltips/fit lines (`utils/volumeDisplay.ts`).
- **Partially translated across portals:** All four portals and `LoginPage` share the global language toggle and translate top-level banners, portal titles, sidebar navigation tabs, and key headings/buttons (`cit.*`, `sk.*`, `adm.*`, `hc.*`). Many secondary body paragraphs, table cells, sub-views, and dialogs inside the four portals remain English-only.

---

## Allowance Management, Units & Voluntary Limits

All backend quota records store internal `units` where **`1.0 unit = 30 ml` of spirits equivalent at `42.8% ABV`**. The frontend (`frontend/src/utils/volumeDisplay.ts`) converts units to whole **`ml`** (and **`L`** for aggregate totals `>= 1,000 ml`).

- **Default illustrative policy (`v1` in `server/store.js` & `server/ovse.js`):**
  - Daily: **`6.0 u`** (**`180 ml`** spirits eq. — e.g., `1 × 180 ml` Quarter)
  - Weekly: **`18.0 u`** (**`540 ml`** spirits eq. — e.g., `3 × 180 ml` Quarters)
  - Monthly: **`60.0 u`** (**`1,800 ml`** spirits eq. — e.g., `10 × 180 ml` Quarters)
- **Retail pack ABV adjustments (`volumeDisplay.ts`):**
  - **Spirits (`42.8% ABV`, 1:1):** Nip `90 ml` (`3.0 u`), Quarter `180 ml` (`6.0 u`), Half `375 ml` (`12.5 u`), Full `750 ml` (`25.0 u`), Bottle `1 L` (`33.33 u`)
  - **Mild Beer (`5% ABV`):** `330 ml` (`39 ml eq.`), `500 ml` (`58 ml eq.`), `650 ml` (`76 ml eq.`)
  - **Strong Beer (`8% ABV`):** `330 ml` (`62 ml eq.`), `500 ml` (`93 ml eq.`), `650 ml` (`121 ml eq.`)
  - **Wine (`12% ABV`):** `375 ml` (`105 ml eq.`), `750 ml` (`210 ml eq.`)
- **Primary demo citizen (`CTK-89F2-BLR`) voluntary overrides & seeded 30-day balance (`16 transactions`):**
  - Configured overrides: Daily `6.0 u` (`180 ml`), Weekly `18.0 u` (`540 ml`), Monthly `null` (policy default `60.0 u` / `1,800 ml`)
  - Daily (last 24h): `3.0 u` (`90 ml`) used → **`3.0 u` (`90 ml`) remaining**
  - Weekly (last 7d): `8.13 u` (`244 ml`) used → **`9.87 u` (`296 ml`) remaining**
  - Monthly (last 30d): `34.62 u` (`1,039 ml`) used → **`25.38 u` (`761 ml`) remaining**
  - Effective max purchase now: **`3.0 u` (`90 ml` eq.)**
- **Voluntary limit rules & 7-day cooldown (`server/policy.js`):**
  - Voluntary caps cannot exceed active common policy limits and must satisfy `daily <= weekly <= monthly`.
  - **Decreases** apply immediately.
  - **Weekly limit increases** enforce a **7-day cooldown** (`WEEKLY_LIMIT_INCREASE_COOLDOWN_DAYS = 7`): if `last_weekly_limit_increase_at` is within 7 days, the server returns `HTTP 409` with `next_increase_allowed_at`. *(Cooldown enforcement is implemented specifically for weekly limit increases, not daily or monthly increases.)*
- **Enforcement:** `checkPurchaseEligibility` (`server/policy.js`) and `POST /api/shopkeeper/ovse/authorize` (`server/ovse.js`) enforce the binding minimum across daily, weekly, and monthly remaining balances (or an active 1-day Event Vault cap when provided for the OVSE demo flow).

---

## Unified Referral System, Tracking & Support Directory

- **Two strictly separated privacy modes:**
  - **Anonymous (`referral_mode: 'anonymous'`):** Stores zero `user_id`, `citizen_profile_id`, name, phone, or email. `district` defaults to **`Prefer not to say`** (`null` on server); `zone` and `age_band` are optional. Free-text notes are checked by multi-pattern PII detection (`assertNoObviousPII`) rejecting 12-digit IDs, emails, phone numbers, URLs, `@handles`, and self-identifying phrases.
  - **Confidential (`referral_mode: 'confidential'`):** Requires explicit consent and stores voluntary contact details in a separate `confidentialReferralContacts` collection, masked in queues, auditable upon healthcare reveal, and deletable anytime by the requester (`DELETE /api/referrals/:code/contact`).
- **One-time receipts & optional local vault:** On submission, the server returns a unique referral code and a 16-character CSPRNG passcode once (hashed with `scryptSync` + per-record salt). Users can copy or download a `.txt` receipt. Saving credentials in `localStorage` (`civitrack_saved_referrals`) is **disabled by default**, carries a shared-device warning, and supports individual removal or clearing all entries.
- **Lifecycle & feedback:** Capability-token tracking supports private timeline replies (blocked on `closed` and `withdrawn`), citizen follow-ups, confirmation (`received` or `needs_more_help` loop), withdrawal (auto-deletes retained confidential contact info), explicit contact deletion, and **post-receipt-only** optional feedback (`409` if submitted early or twice).
- **Shared Support Directory:** Citizens see only active `Demo Verified` services; referrals to unverified or inactive services are rejected with `409`. Healthcare personnel see unverified and inactive records for management and verification.

---

## Demo Data & Reset Behaviour

- **Origin tagging:** Seeded fictional records are tagged `data_origin: 'seeded_demo'` (`Seeded Sample`); runtime submissions during a session are tagged `data_origin: 'runtime_demo'` (`New Demo`).
- **Seeded backend dataset on startup (verified against `server/store.js`):**
  - `38` user accounts (`4` primary demo accounts, `3` additional shopkeeper accounts `shopkeeper2–4`, `31` cohort citizens `citizen02–32`)
  - `32` citizen profiles (`CTK-89F2-BLR` primary + `31` cohort citizens)
  - `10` fictional Karnataka shops (6 Bengaluru Urban + 4 across Mysuru, Dakshina Kannada, Dharwad, and Belagavi), `10` products
  - `907` simulated transactions (~180 days of history), `2` seeded risk alerts, `2` seeded disputes (`DSP-SIM-101` `open`, `DSP-SIM-102` `under_review`), and `2` notifications
  - `7` fictional Support Directory services (`5` active `Demo Verified`, `1` active `Unverified (Demo)`, `1` inactive `Demo Verified`), `21` seeded referrals, `6` isolated confidential contacts, and `10` seeded feedback records
- **Seeded client-side Event Vault data (`EventRequestsContext.jsx`):**
  - `EVT-SIM-204` (`Pending Review`, Day +5, `50.0 u` / `1,500 ml`, Family Function)
  - `EVT-SIM-201` (`Approved`, Day 0, `25.0 u` / `750 ml`, Housewarming)
- **Reset options:**
  - **Support & Referrals only:** `POST /api/healthcare/demo/reset` with `{ "confirm": true }` restores only Support Directory and referral demo collections.
  - **Shopkeeper OVSE quota only:** `POST /api/shopkeeper/ovse/reset-quota` resets the terminal's demo quota counters.
  - **Full backend reset:** Restarting the Node.js server resets the entire in-memory store.
  - **Event Vault reset:** Reloading the browser resets client-side event requests and `DemoDateControl`.

---

## Implemented vs. Simulated vs. Not Yet Implemented

| Area | Genuinely Implemented in Code | Simulated / Fictional Demo Data | Not Implemented Yet |
|---|---|---|---|
| **Auth & RBAC** | `bcryptjs` hashing, HS256 JWT issuance/verification, server-side `requireRoles(...)` enforcement | Fictional demo accounts with shared password | External SSO / OAuth / MFA |
| **Camera & Face Match** | Live webcam capture (`getUserMedia`), selfie upload fallback, canvas luminance check (`< 42` low light), zero-storage buffer clearing | 2.5s scan timers & match/mismatch verdict driven by demo scenario selection | Real biometric face matching, ML liveness/anti-spoof inference |
| **Age & ID Verification** | Blocking under-21/no-ID scenarios before quota lookup; zero-storage counters | Mock Aadhaar App QR (`OVSE-App`), Printed Card Secure QR (`OVSE-PrintQR`), Alt-ID rules | Live UIDAI, Aadhaar, DigiLocker, or cryptographic VC signature checks |
| **Allowances & Limits** | Rolling 24h/7d/30d tracking, ml/L conversions, retail pack ABV adjustments, voluntary lower caps, 7-day **weekly** increase cooldown (`409`) | Illustrative defaults (`6 / 18 / 60 u` = `180 / 540 / 1,800 ml`) & synthetic history | 7-day cooldown on daily/monthly increases; statutory limits |
| **Event Vault & Approvals** | Request form, Admin approve/reject/more-proof/revoke UI, privacy-safe summary to Shopkeeper terminal, `DemoDateControl` | Pre-seeded `EVT-SIM-201` / `EVT-SIM-204`, demo proof metadata | Backend API persistence for event requests, real file upload/storage |
| **Offline Sync** | Offline mode toggle, `localStorage` queue (`civitrack_offline_queue_v1`), `idempotency_key` deduplication, `offline_sync_overage` alerts & audit logs | Simulated offline toggle & terminal demo quota | Cross-device offline conflict resolution, persistent DB queue |
| **State Policy Config** | Versioned admin updates to global `daily`/`weekly`/`monthly` limits with audit log | Single Karnataka-labeled policy (`21+`, CL-2 hours) | Multi-state/per-state adaptable rule engine (`state_code`, dynamic age/hours per state) |
| **Language Support (EN/KN)** | Shared `LanguageProvider`/`LanguageToggle` (`civitrack_lang`), full Landing Page translation, portal chrome/tabs & pack fit lines | — | Complete Kannada translation of all portal body copy, tables, and secondary modals |
| **Referrals & Privacy** | Isolated confidential contact table, `scryptSync` + `timingSafeEqual` capability tokens, rate limiting, PII rejection, audited reveal, cohort suppression | All referral cases, helplines, clinics, and feedback records are fictional | External SMS/email delivery |
| **Analytics & Alerts** | Pure-JS proxy geo-jump/velocity rules, pure-JS Isolation Forest, rolling baseline trends, seasonal forecast with holdout MAE/RMSE | Trained/scored on synthetic demo transactions | External ML pipelines, production accuracy validation |
| **Persistence** | Real in-process REST API mutations during server uptime | In-memory JS store only (resets on restart) | SQLite, PostgreSQL, Firestore, or any persistent database |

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
| `npm run dev` | `node server.js` | Starts Express + Vite middleware in development mode on port `3000` (`0.0.0.0`) |
| `npm run build` | `vite build --config frontend/vite.config.js` | Builds the React SPA to `frontend/dist/` |
| `npm start` | `node server.js` | Starts the Node/Express server |
| `npm run preview` | `NODE_ENV=production node server.js` | Serves the built `frontend/dist/` bundle and `/api` in production mode |
| `npm run lint` | `node --check server.js && node --check server/store.js && node --check server/ml.js && node --check server/policy.js && node --check server/referrals.js && node --check server/routes.js` | Runs Node syntax checks on listed server modules *(note: `server/ovse.js` is not currently included in this script)* |

### Environment Variables (`.env.example`)
All variables are optional; safe defaults are used in `server.js` and `server/store.js`:

| Variable | Used By | Default | Notes |
|---|---|---|---|
| `PORT` | `server.js` | `3000` | HTTP server port |
| `NODE_ENV` | `server.js` | `development` | Set `production` to serve `frontend/dist/` |
| `APP_NAME` | `server/store.js` | Default label in `server/store.js` | Returned by `/api/health`; override to customize API title |
| `ENV` | `server/store.js` | `development` | Environment label |
| `DEMO_MODE` | `server/store.js` | `true` | Enables `/api/auth/demo-accounts` and demo tracking helper credentials |
| `SECRET_KEY` | `server/store.js` | Random 32-byte hex | Set (>=16 chars) to keep JWTs valid across restarts |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `server/store.js` | `720` | JWT expiration window |
| `HEALTHCARE_MIN_COHORT_SIZE` | `server/store.js` | `5` | Minimum threshold (`>= 2`) for aggregate suppression |
| `DEFAULT_DAILY_LIMIT_UNITS` | `server/store.js` | `6.0` | Initial demo policy daily cap (`180 ml` spirits eq.) |
| `DEFAULT_WEEKLY_LIMIT_UNITS` | `server/store.js` | `18.0` | Initial demo policy weekly cap (`540 ml` spirits eq.) |
| `DEFAULT_MONTHLY_LIMIT_UNITS` | `server/store.js` | `60.0` | Initial demo policy monthly cap (`1,800 ml` spirits eq.) |
| `TRUST_PROXY` | `server.js` | `false` | Optional reverse-proxy setting for accurate rate-limit client IPs: integer hop count (e.g., `1`), named preset (`loopback`, `linklocal`, `uniquelocal`), or comma-separated proxy IP/CIDR list. Values of `true` are ignored so spoofed `X-Forwarded-For` headers are never trusted blindly. |
| `CORS_ORIGINS`, `DATABASE_URL` | *Unused legacy keys* | — | Present in `.env.example` from initial scaffold; not read by the Express runtime |

---

## Demo Accounts & Walkthrough Credentials

### Portal Login Accounts (`DEMO_MODE=true`)
All demo accounts share the fictional password **`CiviDemo@123`**:

| Portal | Email | Role |
|---|---|---|
| Citizen Portal | `citizen.demo@civitrack.local` | `citizen` (`CTK-89F2-BLR`) |
| Shopkeeper Portal | `shopkeeper.demo@civitrack.local` | `shopkeeper` (`SHP-BLR-01`) |
| Government Admin Portal | `admin.demo@civitrack.local` | `government_admin` |
| Healthcare & Support Portal | `healthcare.demo@civitrack.local` | `healthcare` |

*(Additional fictional accounts `shopkeeper2–4.demo@civitrack.local` and `citizen02–32.demo@civitrack.local` are seeded internally to populate multi-shop and cohort data.)*

### Seeded Fictional Referral Tracking Credentials
Use in **Citizen Portal → Support & Referrals → Track My Requests**:

| Mode | Referral Code | Access Passcode | Seeded State |
|---|---|---|---|
| Anonymous | `REF-ANON-DM01` | `DEMO-ANON-7K2M-9Q4P` | `support_offered` (test confirmation & optional feedback) |
| Confidential | `REF-CONF-DM02` | `DEMO-CONF-4R8T-2W6N` | `in_progress` (test follow-up & contact deletion) |
