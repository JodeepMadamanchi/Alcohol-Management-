import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export const DEMO_POLICY_LABEL = 'Demo Policy Settings (Illustrative Only)';
export const DEMO_POLICY_DISCLAIMER =
  'These common purchase limits are fictional, illustrative hackathon demo ' +
  'policy defaults. They are NOT medically recommended or legally established ' +
  'limits, and they are never based on income, BPL/APL status, or social background.';

export const DEMO_PASSWORD_PLAIN = 'CiviDemo@123';

export const COUNTABLE_STATUSES = new Set(['completed', 'flagged', 'disputed']);

export const DEMO_ACCOUNTS = [
  {
    email: 'citizen.demo@civitrack.local',
    full_name: 'Aarav Rao (Demo Citizen)',
    role: 'citizen',
    district: 'Bengaluru Urban',
  },
  {
    email: 'shopkeeper.demo@civitrack.local',
    full_name: 'Kiran Shetty (Demo Shopkeeper)',
    role: 'shopkeeper',
    district: 'Bengaluru Urban',
  },
  {
    email: 'admin.demo@civitrack.local',
    full_name: 'Meera Nair (Demo Excise Admin)',
    role: 'government_admin',
    district: 'Bengaluru Urban',
  },
  {
    email: 'healthcare.demo@civitrack.local',
    full_name: 'Dr. Devika Kulkarni (Demo Public Health)',
    role: 'healthcare',
    district: 'Bengaluru Urban',
  },
];

const FICTIONAL_SHOPS = [
  ['SHP-BLR-01', 'Indiranagar Heritage Spirits (Demo)', 'KA-DEMO-EX-1001', 'Bengaluru Urban', 'Indiranagar', 12.9784, 77.6408],
  ['SHP-BLR-02', 'Koramangala Civic Retail (Demo)', 'KA-DEMO-EX-1002', 'Bengaluru Urban', 'Koramangala', 12.9352, 77.6245],
  ['SHP-BLR-03', 'Whitefield Lakeview Beverages (Demo)', 'KA-DEMO-EX-1003', 'Bengaluru Urban', 'Whitefield', 12.9698, 77.75],
  ['SHP-BLR-04', 'Jayanagar South Depot (Demo)', 'KA-DEMO-EX-1004', 'Bengaluru Urban', 'Jayanagar', 12.925, 77.5938],
  ['SHP-BLR-05', 'Malleshwaram North Store (Demo)', 'KA-DEMO-EX-1005', 'Bengaluru Urban', 'Malleshwaram', 13.0031, 77.5643],
  ['SHP-BLR-06', 'HSR Sector 2 Outlet (Demo)', 'KA-DEMO-EX-1006', 'Bengaluru Urban', 'HSR Layout', 12.9121, 77.6446],
  ['SHP-MYS-01', 'Mysuru Royal Circle Mart (Demo)', 'KA-DEMO-EX-2001', 'Mysuru', 'Devaraja Mohalla', 12.3052, 76.6552],
  ['SHP-MNG-01', 'Mangaluru Coast Beverages (Demo)', 'KA-DEMO-EX-3001', 'Dakshina Kannada', 'Hampankatta', 12.8698, 74.843],
  ['SHP-HBL-01', 'Hubballi Central Depot (Demo)', 'KA-DEMO-EX-4001', 'Dharwad', 'Vidyanagar', 15.3647, 75.124],
  ['SHP-BGM-01', 'Belagavi Fort Retail (Demo)', 'KA-DEMO-EX-5001', 'Belagavi', 'Camp Area', 15.8497, 74.4977],
];

const FICTIONAL_PRODUCTS = [
  ['PRD-BR-01', 'Deccan Crisp Lager (330ml)', 'beer', 330, 4.8, 1.0, 145.0],
  ['PRD-BR-02', 'Nandi Amber Ale (500ml)', 'beer', 500, 5.5, 1.75, 220.0],
  ['PRD-BR-03', 'Cauvery Wheat Beer (330ml)', 'beer', 330, 4.5, 1.0, 165.0],
  ['PRD-WN-01', 'Nandi Hills Red Wine (187ml)', 'wine', 187, 12.5, 1.5, 310.0],
  ['PRD-WN-02', 'Kaveri Reserve White (187ml)', 'wine', 187, 11.5, 1.4, 330.0],
  ['PRD-SP-01', 'Malnad Classic Whisky (90ml)', 'spirits', 90, 42.8, 2.0, 260.0],
  ['PRD-SP-02', 'Western Ghats Gin (90ml)', 'spirits', 90, 40.0, 1.9, 290.0],
  ['PRD-SP-03', 'Coastal Spice Rum (90ml)', 'spirits', 90, 42.8, 2.0, 210.0],
  ['PRD-RT-01', 'Citrus Botanical Spritz (275ml)', 'ready_to_drink', 275, 5.0, 0.9, 180.0],
  ['PRD-RT-02', 'Ginger Lime Cooler (275ml)', 'ready_to_drink', 275, 4.5, 0.8, 170.0],
];

const FICTIONAL_CITIZEN_NAMES = [
  'Rohan Deshmukh', 'Ananya Hegde', 'Vikram Joshi', 'Priya Menon', 'Siddharth Bhat',
  'Kavya Gowda', 'Nikhil Pai', 'Sneha Kamath', 'Arjun Murthy', 'Divya Alva',
  'Rahul Patil', 'Tanvi Rao', 'Karthik Iyer', 'Pooja Kulkarni', 'Manish Verma',
  'Ishita Nair', 'Aditya Shenoy', 'Neha Shetty', 'Varun Prabhu', 'Shruti Naik',
  'Gaurav Jain', 'Aishwarya Reddy', 'Pranav Acharya', 'Ritika Kapoor', 'Suresh Babu',
  'Meghana Hiremath', 'Deepak Kumar', 'Bhavana Rao', 'Harshitha Gowda', 'Omkar Kulkarni',
  'Komal Sharma',
];

const SUPPORT_RESOURCES_SEED = [
  [
    'Bengaluru Wellness Helpline (Illustrative Demo)',
    'helpline',
    'Bengaluru Urban',
    'Confidential, non-judgmental conversation and guidance available 24/7.',
    'Demo Toll-Free: 1800-000-0101 (fictional)',
  ],
  [
    'Indiranagar Mindful Habits Clinic (Demo)',
    'counselling',
    'Bengaluru Urban',
    'Optional short-session wellness counselling for residents exploring healthier routines.',
    'demo.clinic.indiranagar@civitrack.local',
  ],
  [
    'Peer Support Circle — Koramangala (Demo)',
    'peer_support',
    'Bengaluru Urban',
    'Friendly, confidential weekly community check-in groups.',
    'Every Saturday, 10:00 AM (fictional demo venue)',
  ],
  [
    'Mysuru Community Care Desk (Demo)',
    'counselling',
    'Mysuru',
    'Free voluntary wellness information and referral navigation.',
    'Demo Helpline: 1800-000-0202 (fictional)',
  ],
  [
    'Digital Self-Limit & Reflection Guide (Demo)',
    'self_help',
    'All Karnataka',
    'Simple tips for setting voluntary purchase caps and tracking monthly habits.',
    'Available inside the Citizen Portal',
  ],
];

const MASKED_ID_RE = /^XXXX-XXXX-\d{4}$/;
const UNMASKED_TWELVE_DIGIT_RE = /^\d{4}[\s-]?\d{4}[\s-]?\d{4}$/;

export function validateMaskedIdRef(maskedRef) {
  const cleaned = String(maskedRef || '').trim().toUpperCase();
  if (UNMASKED_TWELVE_DIGIT_RE.test(cleaned)) {
    throw new Error('Unmasked 12-digit Aadhaar-like numbers are strictly prohibited.');
  }
  if (!MASKED_ID_RE.test(cleaned)) {
    throw new Error("masked_id_ref must follow fictional masked format 'XXXX-XXXX-1234'.");
  }
  return cleaned;
}

export function createSeededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function randUniform(rng, min, max) {
  return min + rng() * (max - min);
}

function randChoice(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function randWeightedChoice(rng, items, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function randSample(rng, arr, k) {
  const copy = [...arr];
  const n = Math.min(k, copy.length);
  for (let i = 0; i < n; i += 1) {
    const j = i + Math.floor(rng() * (copy.length - i));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

function utcDateKey(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function isWeekendUtc(date) {
  // Python weekday(): Mon=0..Sun=6; >=4 means Fri, Sat, Sun.
  // JS getUTCDay(): Sun=0, Mon=1..Sat=6 -> Fri=5, Sat=6, Sun=0.
  const day = date.getUTCDay();
  return day === 5 || day === 6 || day === 0;
}

export function getConfig() {
  const parseNum = (raw, fallback) => {
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const parseBool = (raw, fallback) => {
    if (raw === undefined || raw === '') return fallback;
    return String(raw).toLowerCase() === 'true' || raw === '1';
  };
  const envSecret = (process.env.SECRET_KEY || '').trim();
  const secretKey =
    envSecret.length >= 16
      ? envSecret
      : crypto.randomBytes(32).toString('hex');

  return {
    appName: process.env.APP_NAME || 'CiviTrack API (Simulated Hackathon Prototype)',
    env: process.env.ENV || 'development',
    demoMode: parseBool(process.env.DEMO_MODE, true),
    secretKey,
    jwtIssuer: 'civitrack-demo-api',
    accessTokenExpireMinutes: parseNum(process.env.ACCESS_TOKEN_EXPIRE_MINUTES, 720),
    healthcareMinCohortSize: Math.max(2, Math.floor(parseNum(process.env.HEALTHCARE_MIN_COHORT_SIZE, 5))),
    defaultDailyLimitUnits: parseNum(process.env.DEFAULT_DAILY_LIMIT_UNITS, 4.0),
    defaultWeeklyLimitUnits: parseNum(process.env.DEFAULT_WEEKLY_LIMIT_UNITS, 14.0),
    defaultMonthlyLimitUnits: parseNum(process.env.DEFAULT_MONTHLY_LIMIT_UNITS, 45.0),
  };
}

export const config = getConfig();

export function createStore() {
  const store = {
    users: [],
    citizenProfiles: [],
    shops: [],
    products: [],
    shopInventory: [],
    policySettings: [],
    transactions: [],
    transactionItems: [],
    riskAlerts: [],
    disputes: [],
    notifications: [],
    supportResources: [],
    supportReferrals: [],
    demandForecasts: [],
    auditLogs: [],
    mlState: {
      anomalyModel: null,
      forecastMeta: null,
    },
    seq: {
      user: 1,
      citizenProfile: 1,
      shop: 1,
      product: 1,
      shopInventory: 1,
      policySetting: 1,
      transaction: 1,
      transactionItem: 1,
      riskAlert: 1,
      dispute: 1,
      notification: 1,
      supportResource: 1,
      supportReferral: 1,
      demandForecast: 1,
      auditLog: 1,
    },
  };

  seedStore(store, 180);
  return store;
}

export function logAuditEvent(
  store,
  { action, targetType, targetId = null, actorUser = null, actorRole = null, summary, details = {} }
) {
  const entry = {
    id: store.seq.auditLog++,
    actor_user_id: actorUser ? actorUser.id : null,
    actor_role: actorRole || (actorUser ? actorUser.role : 'system'),
    action,
    target_type: targetType,
    target_id: targetId !== null && targetId !== undefined ? String(targetId) : null,
    summary: String(summary || '').slice(0, 255),
    details: { ...details },
    created_at: new Date().toISOString(),
  };
  store.auditLogs.push(entry);
  return entry;
}

function seedStore(store, daysOfHistory = 180) {
  const rng = createSeededRng(42);
  const now = new Date();
  const demoHash = bcrypt.hashSync(DEMO_PASSWORD_PLAIN, 8);

  // Active default policy v1
  const policy = {
    id: store.seq.policySetting++,
    version: 1,
    is_active: true,
    daily_limit_units: config.defaultDailyLimitUnits,
    weekly_limit_units: config.defaultWeeklyLimitUnits,
    monthly_limit_units: config.defaultMonthlyLimitUnits,
    label: DEMO_POLICY_LABEL,
    disclaimer: DEMO_POLICY_DISCLAIMER,
    change_reason: 'Initial fictional illustrative demo policy defaults',
    updated_by_user_id: null,
    updated_at: now.toISOString(),
  };
  store.policySettings.push(policy);

  // 1. Primary 4 demo accounts
  const usersByEmail = new Map();
  for (const acct of DEMO_ACCOUNTS) {
    const user = {
      id: store.seq.user++,
      email: acct.email,
      full_name: acct.full_name,
      password_hash: demoHash,
      role: acct.role,
      district: acct.district,
      is_active: true,
      is_demo: true,
      created_at: now.toISOString(),
    };
    store.users.push(user);
    usersByEmail.set(acct.email, user);
  }

  const primaryCitizenUser = usersByEmail.get('citizen.demo@civitrack.local');
  const primaryShopkeeperUser = usersByEmail.get('shopkeeper.demo@civitrack.local');
  const adminUser = usersByEmail.get('admin.demo@civitrack.local');

  const shopkeeperUsers = [primaryShopkeeperUser];
  for (let idx = 2; idx <= 4; idx += 1) {
    const sk = {
      id: store.seq.user++,
      email: `shopkeeper${idx}.demo@civitrack.local`,
      full_name: `Demo Outlet Manager ${idx}`,
      password_hash: demoHash,
      role: 'shopkeeper',
      district: idx <= 2 ? 'Bengaluru Urban' : 'Mysuru',
      is_active: true,
      is_demo: true,
      created_at: now.toISOString(),
    };
    store.users.push(sk);
    shopkeeperUsers.push(sk);
  }

  // 2. Products
  for (const [sku, name, category, volume_ml, abv_percent, standard_units, unit_price_inr] of FICTIONAL_PRODUCTS) {
    store.products.push({
      id: store.seq.product++,
      sku,
      name,
      category,
      volume_ml,
      abv_percent,
      standard_units,
      unit_price_inr,
      is_simulated: true,
    });
  }

  // 3. Shops + Inventory
  const zoneToShop = new Map();
  for (let idx = 0; idx < FICTIONAL_SHOPS.length; idx += 1) {
    const [shop_code, name, license_ref, district, zone, latitude, longitude] = FICTIONAL_SHOPS[idx];
    const owner = idx === 0 ? primaryShopkeeperUser : shopkeeperUsers[idx % shopkeeperUsers.length];
    const shop = {
      id: store.seq.shop++,
      shop_code,
      name,
      license_ref,
      district,
      zone,
      latitude,
      longitude,
      status: idx !== 8 ? 'active' : 'under_review',
      compliance_score: Math.round(randUniform(rng, 82.0, 98.5) * 10) / 10,
      owner_user_id: owner.id,
      is_simulated: true,
      created_at: now.toISOString(),
    };
    store.shops.push(shop);
    zoneToShop.set(zone, shop);

    for (const product of store.products) {
      let quantity = randInt(rng, 18, 95);
      if (idx === 0 && product.sku === 'PRD-WN-01') {
        quantity = 6;
      }
      store.shopInventory.push({
        id: store.seq.shopInventory++,
        shop_id: shop.id,
        product_id: product.id,
        quantity,
        reorder_threshold: 15,
        updated_at: now.toISOString(),
      });
    }
  }

  // 4. Primary citizen + 31 cohort citizens
  const primaryProfile = {
    id: store.seq.citizenProfile++,
    user_id: primaryCitizenUser.id,
    civitrack_id: 'CVT-BLR-1001',
    masked_id_ref: validateMaskedIdRef('XXXX-XXXX-4821'),
    age_verified: true,
    age_band: '25-34',
    district: 'Bengaluru Urban',
    zone: 'Indiranagar',
    voluntary_daily_limit_units: 3.5,
    voluntary_weekly_limit_units: 12.0,
    voluntary_monthly_limit_units: null,
    share_anonymised_trends: true,
    support_prompts_enabled: true,
    is_simulated: true,
    created_at: now.toISOString(),
  };
  store.citizenProfiles.push(primaryProfile);

  const cohortAssignments = [
    ...Array(7).fill(['Bengaluru Urban', 'Indiranagar', '25-34']),
    ...Array(7).fill(['Bengaluru Urban', 'Koramangala', '25-34']),
    ...Array(6).fill(['Bengaluru Urban', 'Whitefield', '35-44']),
    ...Array(5).fill(['Bengaluru Urban', 'Jayanagar', '35-44']),
    ...Array(4).fill(['Bengaluru Urban', 'Malleshwaram', '45-54']),
    ...Array(2).fill(['Mysuru', 'Devaraja Mohalla', '25-34']),
  ];

  for (let i = 0; i < FICTIONAL_CITIZEN_NAMES.length; i += 1) {
    const idx = i + 2;
    const name = FICTIONAL_CITIZEN_NAMES[i];
    const [district, zone, age_band] = cohortAssignments[i];
    const user = {
      id: store.seq.user++,
      email: `citizen${String(idx).padStart(2, '0')}.demo@civitrack.local`,
      full_name: `${name} (Demo)`,
      password_hash: demoHash,
      role: 'citizen',
      district,
      is_active: true,
      is_demo: true,
      created_at: now.toISOString(),
    };
    store.users.push(user);

    const lastFour = String(1000 + ((idx * 73) % 8999)).padStart(4, '0');
    store.citizenProfiles.push({
      id: store.seq.citizenProfile++,
      user_id: user.id,
      civitrack_id: `CVT-${district === 'Bengaluru Urban' ? 'BLR' : 'MYS'}-${1000 + idx}`,
      masked_id_ref: validateMaskedIdRef(`XXXX-XXXX-${lastFour}`),
      age_verified: true,
      age_band,
      district,
      zone,
      voluntary_daily_limit_units: null,
      voluntary_weekly_limit_units: null,
      voluntary_monthly_limit_units: null,
      share_anonymised_trends: true,
      support_prompts_enabled: true,
      is_simulated: true,
      created_at: now.toISOString(),
    });
  }

  // 5. Historical transactions (~180 days)
  let txnCounter = 1;
  const addTxn = (citizen, shop, occurredAt, linePairs, status = 'completed', flagReason = null) => {
    const total_volume_ml = linePairs.reduce((acc, [p, q]) => acc + p.volume_ml * q, 0);
    const total_units = Math.round(linePairs.reduce((acc, [p, q]) => acc + p.standard_units * q, 0) * 100) / 100;
    const total_amount_inr = Math.round(linePairs.reduce((acc, [p, q]) => acc + p.unit_price_inr * q, 0) * 100) / 100;
    const txn = {
      id: store.seq.transaction++,
      reference_code: `TXN-SIM-${utcDateKey(occurredAt)}-${String(txnCounter).padStart(5, '0')}`,
      citizen_profile_id: citizen.id,
      shop_id: shop.id,
      total_volume_ml,
      total_units,
      total_amount_inr,
      status,
      verification_ref: `SIM-VER-${String(txnCounter).padStart(6, '0')}`,
      latitude: shop.latitude,
      longitude: shop.longitude,
      district: shop.district,
      zone: shop.zone,
      flag_reason: flagReason,
      occurred_at: occurredAt.toISOString(),
      created_at: occurredAt.toISOString(),
      is_simulated: true,
    };
    txnCounter += 1;
    store.transactions.push(txn);
    for (const [prod, q] of linePairs) {
      store.transactionItems.push({
        id: store.seq.transactionItem++,
        transaction_id: txn.id,
        product_id: prod.id,
        quantity: q,
        unit_volume_ml: prod.volume_ml,
        unit_standard_units: prod.standard_units,
        unit_price_inr: prod.unit_price_inr,
      });
    }
    return txn;
  };

  const beerProducts = store.products.filter((p) => p.category === 'beer');
  const lightProducts = store.products.filter((p) => p.standard_units <= 1.5);
  const spiritsProducts = store.products.filter((p) => p.category === 'spirits');

  for (let dayOffset = daysOfHistory; dayOffset >= 1; dayOffset -= 1) {
    const dayDate = new Date(now.getTime() - dayOffset * 86400 * 1000);
    const weekend = isWeekendUtc(dayDate);
    const baseBuyers = weekend ? 5 : 3;
    const chosen = randSample(rng, store.citizenProfiles, Math.min(store.citizenProfiles.length, baseBuyers + randInt(rng, 0, 2)));
    for (const c of chosen) {
      let shop = zoneToShop.get(c.zone) || store.shops[0];
      if (c.district === 'Bengaluru Urban' && rng() < 0.25) {
        shop = randChoice(rng, store.shops.slice(0, 6));
      }
      const hour = randWeightedChoice(rng, [13, 17, 18, 19, 20, 21, 22], [1, 2, 4, 6, 7, 5, 2]);
      const minute = randInt(rng, 0, 59);
      const occurred = new Date(Date.UTC(dayDate.getUTCFullYear(), dayDate.getUTCMonth(), dayDate.getUTCDate(), hour, minute, 0));
      const prod = randChoice(rng, rng() < 0.55 ? beerProducts : lightProducts);
      const qty = weekend && rng() < 0.35 && prod.standard_units <= 1.0 ? 2 : 1;
      addTxn(c, shop, occurred, [[prod, qty]]);
    }
  }

  for (const [daysAgo, prodIdx, qty, hour] of [
    [24, 0, 1, 19],
    [16, 3, 1, 20],
    [9, 2, 2, 18],
    [4, 8, 1, 21],
  ]) {
    const d = new Date(now.getTime() - daysAgo * 86400 * 1000);
    const ts = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour, 15, 0));
    addTxn(primaryProfile, store.shops[0], ts, [[store.products[prodIdx], qty]]);
  }

  // Scenario A: Proxy geo-jump (Indiranagar -> Whitefield in 22 min)
  const d2 = new Date(now.getTime() - 2 * 86400 * 1000);
  const proxyTime1 = new Date(Date.UTC(d2.getUTCFullYear(), d2.getUTCMonth(), d2.getUTCDate(), 19, 10, 0));
  const proxyTime2 = new Date(proxyTime1.getTime() + 22 * 60 * 1000);
  addTxn(primaryProfile, store.shops[0], proxyTime1, [[store.products[0], 1]]);
  const proxyFlaggedTxn = addTxn(
    primaryProfile,
    store.shops[2],
    proxyTime2,
    [[store.products[5], 1]],
    'flagged',
    'Two purchases across shops ~11.9 km apart within 22 minutes (queued for review).'
  );

  // Scenario B: Unusual high-unit late-hour anomaly
  const anomalyCitizen = store.citizenProfiles[3];
  const d1 = new Date(now.getTime() - 1 * 86400 * 1000);
  const anomalyTime = new Date(Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth(), d1.getUTCDate(), 23, 18, 0));
  const anomalyTxn = addTxn(
    anomalyCitizen,
    store.shops[1],
    anomalyTime,
    [[spiritsProducts[0], 2]],
    'flagged',
    'Unusually high standard units at a late hour compared to 60-day baseline.'
  );

  // Scenario C: Gradual upward trend
  const trendCitizen = store.citizenProfiles[4];
  for (const daysAgo of [12, 10, 8, 6, 5, 3, 2, 1]) {
    const d = new Date(now.getTime() - daysAgo * 86400 * 1000);
    const ts = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 20, 30, 0));
    addTxn(trendCitizen, zoneToShop.get(trendCitizen.zone) || store.shops[1], ts, [[store.products[1], 1]]);
  }

  // 6. Seed RiskAlerts
  store.riskAlerts.push({
    id: store.seq.riskAlert++,
    transaction_id: proxyFlaggedTxn.id,
    citizen_profile_id: primaryProfile.id,
    alert_type: 'proxy_suspected',
    severity: 'medium',
    score: 0.81,
    model_type: 'rule_based',
    explanation_summary:
      'Flagged for human review: two purchases occurred at outlets ~11.9 km apart within 22 minutes.',
    contributing_factors: [
      'Cross-shop distance: ~11.9 km (Indiranagar to Whitefield)',
      'Elapsed time between purchases: 22 minutes',
      'Rule threshold: >8 km within 30 minutes',
      'No automatic restriction applied; pending human review.',
    ],
    review_status: 'pending_review',
    reviewed_by_user_id: null,
    review_note: null,
    reviewed_at: null,
    created_at: now.toISOString(),
    is_simulated: true,
  });

  store.riskAlerts.push({
    id: store.seq.riskAlert++,
    transaction_id: anomalyTxn.id,
    citizen_profile_id: anomalyCitizen.id,
    alert_type: 'anomaly',
    severity: 'high',
    score: 0.88,
    model_type: 'statistical_baseline',
    explanation_summary:
      "Flagged for human review: 4.00 standard units purchased at 23:18, higher than this account's simulated historical baseline.",
    contributing_factors: [
      'Transaction size: 4.00 standard units (vs. typical 1.0–1.5)',
      'Late purchase hour: 23:18 IST',
      'Note: Illustrative demo baseline alert, not a penalty.',
    ],
    review_status: 'pending_review',
    reviewed_by_user_id: null,
    review_note: null,
    reviewed_at: null,
    created_at: now.toISOString(),
    is_simulated: true,
  });

  // 7. Seed sample dispute + notifications
  store.disputes.push({
    id: store.seq.dispute++,
    transaction_id: proxyFlaggedTxn.id,
    citizen_profile_id: primaryProfile.id,
    reason: 'I was in Indiranagar at that time and did not visit Whitefield. Please review.',
    status: 'open',
    resolution_note: null,
    resolved_by_user_id: null,
    created_at: now.toISOString(),
    resolved_at: null,
  });

  store.notifications.push(
    {
      id: store.seq.notification++,
      user_id: primaryCitizenUser.id,
      category: 'alert',
      title: 'Transaction flagged for review (no action taken)',
      message: `Simulated purchase ${proxyFlaggedTxn.reference_code} was flagged for human review due to an unusual location change. You can dispute it anytime.`,
      is_read: false,
      created_at: now.toISOString(),
    },
    {
      id: store.seq.notification++,
      user_id: primaryCitizenUser.id,
      category: 'support',
      title: 'Optional wellness tips available',
      message: 'Explore confidential, voluntary support resources in your Citizen Portal.',
      is_read: false,
      created_at: now.toISOString(),
    }
  );

  // 8. Support resources & anonymised referrals
  for (const [title, category, district, description, contact_info] of SUPPORT_RESOURCES_SEED) {
    store.supportResources.push({
      id: store.seq.supportResource++,
      title,
      category,
      district,
      description,
      contact_info,
      is_active: true,
      is_simulated: true,
    });
  }

  const referralAreas = [
    ['Bengaluru Urban', 'Indiranagar', '25-34'],
    ['Bengaluru Urban', 'Koramangala', '25-34'],
    ['Bengaluru Urban', 'Whitefield', '35-44'],
    ['Bengaluru Urban', 'Jayanagar', '35-44'],
  ];
  for (let rIdx = 1; rIdx <= 12; rIdx += 1) {
    const [district, zone, age_band] = referralAreas[rIdx % referralAreas.length];
    const daysBack = randInt(rng, 1, 25);
    store.supportReferrals.push({
      id: store.seq.supportReferral++,
      referral_code: `REF-ANON-${String(rIdx).padStart(4, '0')}`,
      district,
      zone,
      age_band,
      resource_id: store.supportResources[rIdx % store.supportResources.length].id,
      status: rIdx % 3 === 0 ? 'acknowledged' : 'requested',
      opted_in_at: new Date(now.getTime() - daysBack * 86400 * 1000).toISOString(),
      is_simulated: true,
    });
  }

  // 9. Initial audit log
  logAuditEvent(store, {
    action: 'system.seeded_demo_data',
    targetType: 'database',
    targetId: 'civitrack-demo',
    actorUser: adminUser,
    summary: 'Initialized fictional Karnataka/Bengaluru simulated dataset',
    details: {
      shops: store.shops.length,
      products: store.products.length,
      citizens: store.citizenProfiles.length,
      transactions: store.transactions.length,
      policy_version: policy.version,
      is_simulated: true,
    },
  });
}
