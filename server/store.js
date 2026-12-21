import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { DEMO_TRACKING_CREDENTIALS, hashTrackingPasscode } from './referrals.js';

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
    full_name: 'Dr. Devika Kulkarni · Public Health Demo',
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
  ['PRD-BR-01', '330 ml Mild Beer (Can)', 'beer', 330, 5.0, 1.3, 145.0],
  ['PRD-BR-02', '500 ml Strong Beer (Can)', 'beer', 500, 8.0, 3.1, 220.0],
  ['PRD-BR-03', '650 ml Mild Beer (Bottle)', 'beer', 650, 5.0, 2.53, 195.0],
  ['PRD-WN-01', '375 ml Wine (Half)', 'wine', 375, 12.0, 3.5, 420.0],
  ['PRD-WN-02', '750 ml Wine (Bottle)', 'wine', 750, 12.0, 7.0, 790.0],
  ['PRD-SP-01', '90 ml Spirits (Nip)', 'spirits', 90, 42.8, 3.0, 240.0],
  ['PRD-SP-02', '180 ml Spirits (Quarter)', 'spirits', 180, 42.8, 6.0, 450.0],
  ['PRD-SP-03', '375 ml Spirits (Half)', 'spirits', 375, 42.8, 12.5, 880.0],
  ['PRD-RT-01', '330 ml Strong Beer (Can)', 'beer', 330, 8.0, 2.07, 175.0],
  ['PRD-RT-02', '500 ml Mild Beer (Can)', 'beer', 500, 5.0, 1.93, 180.0],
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
  {
    title: 'Bengaluru Wellness Helpline (Illustrative Demo)',
    category: 'helpline',
    district: 'Bengaluru Urban',
    zone: 'Citywide',
    service_mode: 'phone',
    description: 'Confidential, non-judgmental conversation and guidance available 24/7.',
    contact_info: 'Demo Toll-Free: 1800-000-0101 (fictional)',
    availability_hours: '24/7',
    languages: ['English', 'Kannada', 'Hindi'],
    cost_type: 'free',
    eligibility_note: 'Open to all adults; voluntary and confidential.',
    is_active: true,
    verification_status: 'verified',
  },
  {
    title: 'Indiranagar Mindful Habits Clinic (Demo)',
    category: 'counselling',
    district: 'Bengaluru Urban',
    zone: 'Indiranagar',
    service_mode: 'hybrid',
    description: 'Optional short-session wellness counselling for residents exploring healthier routines.',
    contact_info: 'demo.clinic.indiranagar@civitrack.local (fictional)',
    availability_hours: 'Mon–Sat, 10:00 AM – 7:00 PM',
    languages: ['English', 'Kannada'],
    cost_type: 'free_and_paid',
    eligibility_note: 'Voluntary booking; no purchase records required.',
    is_active: true,
    verification_status: 'verified',
  },
  {
    title: 'Peer Support Circle — Koramangala (Demo)',
    category: 'peer_support',
    district: 'Bengaluru Urban',
    zone: 'Koramangala',
    service_mode: 'in_person',
    description: 'Friendly, confidential weekly community check-in groups led by trained peers.',
    contact_info: 'Every Saturday, 10:00 AM (fictional demo venue)',
    availability_hours: 'Saturdays, 10:00 AM – 12:00 PM',
    languages: ['English', 'Kannada', 'Tamil'],
    cost_type: 'free',
    eligibility_note: 'Drop-in friendly; first names or aliases only.',
    is_active: true,
    verification_status: 'verified',
  },
  {
    title: 'Mysuru Community Care Desk (Demo)',
    category: 'counselling',
    district: 'Mysuru',
    zone: 'Devaraja Mohalla',
    service_mode: 'phone',
    description: 'Free voluntary wellness information and referral navigation for Mysuru residents.',
    contact_info: 'Demo Helpline: 1800-000-0202 (fictional)',
    availability_hours: 'Mon–Sat, 9:00 AM – 6:00 PM',
    languages: ['Kannada', 'English'],
    cost_type: 'free',
    eligibility_note: 'Open to adults and family members seeking info.',
    is_active: true,
    verification_status: 'verified',
  },
  {
    title: 'Digital Self-Limit & Reflection Guide (Demo)',
    category: 'self_help',
    district: 'All Karnataka',
    zone: 'Online',
    service_mode: 'online',
    description: 'Simple self-guided tips for setting voluntary purchase caps and tracking monthly habits.',
    contact_info: 'Self-guided digital resource (available directly in Citizen Wellness Tips).',
    availability_hours: 'Always available',
    languages: ['English', 'Kannada', 'Hindi'],
    cost_type: 'free',
    eligibility_note: 'Self-paced; completely private.',
    is_active: true,
    verification_status: 'verified',
  },
  {
    title: 'Whitefield De-Addiction Outreach Unit (Pending Demo Verification)',
    category: 'de_addiction',
    district: 'Bengaluru Urban',
    zone: 'Whitefield',
    service_mode: 'in_person',
    description: 'Newly submitted community support clinic awaiting healthcare directory verification.',
    contact_info: 'demo.outreach.wf@civitrack.local (fictional)',
    availability_hours: 'Mon–Fri, 10:00 AM – 5:00 PM',
    languages: ['English', 'Kannada'],
    cost_type: 'low_cost',
    eligibility_note: 'Pending review by authorised healthcare team.',
    is_active: true,
    verification_status: 'unverified',
  },
  {
    title: 'Legacy Hubballi Pilot Helpline (Inactive Demo)',
    category: 'helpline',
    district: 'Dharwad',
    zone: 'Vidyanagar',
    service_mode: 'phone',
    description: 'Deactivated pilot line retained only for historical directory audit visibility.',
    contact_info: 'Demo Line Archived: 1800-000-0999 (fictional)',
    availability_hours: 'Discontinued',
    languages: ['Kannada'],
    cost_type: 'free',
    eligibility_note: 'Inactive — does not accept new referrals.',
    is_active: false,
    verification_status: 'verified',
  },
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
    defaultDailyLimitUnits: parseNum(process.env.DEFAULT_DAILY_LIMIT_UNITS, 6.0),
    defaultWeeklyLimitUnits: parseNum(process.env.DEFAULT_WEEKLY_LIMIT_UNITS, 18.0),
    defaultMonthlyLimitUnits: parseNum(process.env.DEFAULT_MONTHLY_LIMIT_UNITS, 60.0),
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
    confidentialReferralContacts: [],
    referralUpdates: [],
    referralFeedback: [],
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
      confidentialReferralContact: 1,
      referralUpdate: 1,
      referralFeedback: 1,
      demandForecast: 1,
      auditLog: 1,
    },
  };

  seedStore(store, 180);
  return store;
}

export function logAuditEvent(
  store,
  { action, targetType, targetId = null, actorUser = null, actorRole = null, actorEmail = null, summary, details = {} }
) {
  const entry = {
    id: store.seq.auditLog++,
    actor_user_id: actorUser ? actorUser.id : null,
    actor_role: actorRole || (actorUser ? actorUser.role : 'system'),
    actor_email: actorEmail || (actorUser ? actorUser.email : null),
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

export function getIstTodayIso() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function getIstTodayUtcMs() {
  const [y, m, d] = getIstTodayIso().split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function seedStore(store, daysOfHistory = 180) {
  const rng = createSeededRng(42);
  // Dynamic demo reference date: today's actual calendar date in IST (09:00 UTC = 2:30 PM IST)
  const DEMO_REF_DAY = getIstTodayUtcMs();
  const now = new Date(DEMO_REF_DAY + 9 * 3600 * 1000);
  const demoHash = bcrypt.hashSync(DEMO_PASSWORD_PLAIN, 8);

  // Active default policy v1 (20 days prior to baseDemoDate)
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
    updated_at: new Date(DEMO_REF_DAY - 20 * 86400 * 1000).toISOString(),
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
    civitrack_id: 'CTK-89F2-BLR',
    masked_id_ref: validateMaskedIdRef('XXXX-XXXX-4821'),
    age_verified: true,
    age_band: '25-34',
    district: 'Bengaluru Urban',
    zone: 'Indiranagar',
    voluntary_daily_limit_units: 6.0,
    voluntary_weekly_limit_units: 18.0,
    voluntary_monthly_limit_units: null,
    last_weekly_limit_increase_at: null,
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
    const tokenNum = String(2100 + idx * 37).padStart(4, '0');
    store.citizenProfiles.push({
      id: store.seq.citizenProfile++,
      user_id: user.id,
      civitrack_id: `CTK-${tokenNum}-${district === 'Bengaluru Urban' ? 'BLR' : 'MYS'}`,
      masked_id_ref: validateMaskedIdRef(`XXXX-XXXX-${lastFour}`),
      age_verified: true,
      age_band,
      district,
      zone,
      voluntary_daily_limit_units: null,
      voluntary_weekly_limit_units: null,
      voluntary_monthly_limit_units: null,
      last_weekly_limit_increase_at: null,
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
      // Keep primary demo citizen's last 30 days deterministic for clear allowance math
      if (c.id === primaryProfile.id && dayOffset <= 30) continue;
      let shop = zoneToShop.get(c.zone) || store.shops[0];
      if (c.district === 'Bengaluru Urban' && rng() < 0.25) {
        shop = randChoice(rng, store.shops.slice(0, 6));
      }
      const hour = randWeightedChoice(rng, [7, 9, 11, 12, 13, 14, 15], [1, 2, 4, 6, 7, 5, 2]);
      const minute = randInt(rng, 0, 59);
      const occurred = new Date(Date.UTC(dayDate.getUTCFullYear(), dayDate.getUTCMonth(), dayDate.getUTCDate(), hour, minute, 0));
      const prod = randChoice(rng, rng() < 0.55 ? beerProducts : lightProducts);
      const qty = weekend && rng() < 0.35 && prod.standard_units <= 1.0 ? 2 : 1;
      addTxn(c, shop, occurred, [[prod, qty]]);
    }
  }

  // Deterministic 30-day history for primary demo citizen (1 u = 30 ml spirits eq., 42.8% ABV;
  // all placed in 07:00–15:30 UTC = 12:30 PM–9:00 PM IST inside Karnataka CL-2 retail hours):
  // - Last 24h: 3.0 u (90 ml Nip) used => 90 ml remaining (of 180 ml / 6.0 u daily cap)
  // - Last 7d: 8.13 u (244 ml eq.: 90 + 39 + 76 + 39) => 296 ml remaining (of 540 ml / 18.0 u weekly cap)
  // - Last 30d: deterministic count across 16 rows (~1,039 ml used => 761 ml remaining of 1,800 ml / 60.0 u monthly cap)
  const makeIstEveningDate = (daysAgo, utcHour, utcMinute) => {
    const base = new Date(DEMO_REF_DAY - daysAgo * 86400 * 1000);
    return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), utcHour, utcMinute, 0));
  };
  // Today's 90 ml Spirits (Nip) purchase anchored at baseDemoDate + 0d, 07:45 UTC (1:15 PM IST)
  const todaySeedTime = makeIstEveningDate(0, 7, 45);
  addTxn(primaryProfile, store.shops[0], todaySeedTime, [[store.products[5], 1]]);
  const fourDaysAgoTxn = addTxn(primaryProfile, store.shops[0], makeIstEveningDate(4, 13, 15), [[store.products[0], 1]]);
  for (const [daysAgo, utcHour, utcMinute, prodIdx, qty, shopIdx] of [
    [8, 10, 20, 9, 1, 1],   // 500 ml Mild Beer (58 ml eq.)
    [10, 12, 45, 0, 1, 0],  // 330 ml Mild Beer (39 ml eq.)
    [12, 11, 10, 8, 1, 3],  // 330 ml Strong Beer (62 ml eq.)
    [14, 14, 5, 2, 1, 0],   // 650 ml Mild Beer (76 ml eq.)
    [16, 13, 30, 3, 1, 0],  // 375 ml Wine Half (105 ml eq.)
    [18, 9, 50, 9, 1, 1],   // 500 ml Mild Beer (58 ml eq.)
    [20, 12, 15, 0, 1, 0],  // 330 ml Mild Beer (39 ml eq.)
    [22, 11, 40, 2, 1, 3],  // 650 ml Mild Beer (76 ml eq.)
    [24, 13, 5, 0, 1, 0],   // 330 ml Mild Beer (39 ml eq.)
    [25, 10, 35, 8, 1, 1],  // 330 ml Strong Beer (62 ml eq.)
    [27, 14, 25, 3, 1, 0],  // 375 ml Wine Half (105 ml eq.)
    [29, 12, 55, 2, 1, 0],  // 650 ml Mild Beer (76 ml eq.)
  ]) {
    addTxn(primaryProfile, store.shops[shopIdx], makeIstEveningDate(daysAgo, utcHour, utcMinute), [[store.products[prodIdx], qty]]);
  }

  // Scenario A: Proxy geo-jump (Indiranagar -> Whitefield in 22 min, 7:10 PM & 7:32 PM IST)
  const d2 = new Date(now.getTime() - 2 * 86400 * 1000);
  const proxyTime1 = new Date(Date.UTC(d2.getUTCFullYear(), d2.getUTCMonth(), d2.getUTCDate(), 13, 40, 0));
  const proxyTime2 = new Date(proxyTime1.getTime() + 22 * 60 * 1000);
  addTxn(primaryProfile, store.shops[0], proxyTime1, [[store.products[0], 1]]);
  const proxyFlaggedTxn = addTxn(
    primaryProfile,
    store.shops[2],
    proxyTime2,
    [[store.products[2], 1]],
    'flagged',
    'Two purchases across shops ~11.9 km apart within 22 minutes (queued for review).'
  );

  // Scenario B: Unusual high-volume late-evening anomaly (8:48 PM IST)
  const anomalyCitizen = store.citizenProfiles[3];
  const d1 = new Date(now.getTime() - 1 * 86400 * 1000);
  const anomalyTime = new Date(Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth(), d1.getUTCDate(), 15, 18, 0));
  const anomalyTxn = addTxn(
    anomalyCitizen,
    store.shops[1],
    anomalyTime,
    [[spiritsProducts[0], 2]],
    'flagged',
    'Unusually high volume (180 ml spirits eq.) at a late hour compared to 60-day baseline.'
  );

  // Scenario C: Gradual upward trend (7:00 PM IST)
  const trendCitizen = store.citizenProfiles[4];
  for (const daysAgo of [12, 10, 8, 6, 5, 3, 2, 1]) {
    const d = new Date(now.getTime() - daysAgo * 86400 * 1000);
    const ts = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 13, 30, 0));
    addTxn(trendCitizen, zoneToShop.get(trendCitizen.zone) || store.shops[1], ts, [[store.products[1], 1]]);
  }

  // 6. Seed RiskAlerts (rule-based only — zero ML/AI scores)
  store.riskAlerts.push({
    id: store.seq.riskAlert++,
    transaction_id: proxyFlaggedTxn.id,
    citizen_profile_id: primaryProfile.id,
    alert_type: 'proxy_suspected',
    severity: 'medium',
    score: null,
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
    created_at: new Date(proxyTime2.getTime() + 2 * 60 * 1000).toISOString(),
    is_simulated: true,
  });

  store.riskAlerts.push({
    id: store.seq.riskAlert++,
    transaction_id: anomalyTxn.id,
    citizen_profile_id: anomalyCitizen.id,
    alert_type: 'anomaly',
    severity: 'high',
    score: null,
    model_type: 'unusual_amount_rule',
    explanation_summary:
      "Flagged for human review: 180 ml spirits eq. (2 × 90 ml nip) purchased at 8:48 PM IST, higher than this account's simulated historical baseline.",
    contributing_factors: [
      'Transaction size: 180 ml spirits eq. (vs. typical 39–93 ml baseline)',
      "Within the 180 ml common policy cap, but ~2.5× higher than this account's typical 39–93 ml baseline.",
      'Evening purchase time: 8:48 PM IST',
      'Note: Transparent rule-based review alert only, not an automatic block or penalty.',
    ],
    review_status: 'pending_review',
    reviewed_by_user_id: null,
    review_note: null,
    reviewed_at: null,
    created_at: new Date(anomalyTime.getTime() + 3 * 60 * 1000).toISOString(),
    is_simulated: true,
  });

  // 7. Seed sample disputes + notifications
  store.disputes.push(
    {
      id: store.seq.dispute++,
      dispute_code: 'DSP-SIM-101',
      transaction_id: proxyFlaggedTxn.id,
      citizen_profile_id: primaryProfile.id,
      reason_category: 'Not my purchase',
      reason: 'I was in Indiranagar at that time and did not visit Whitefield. Please review.',
      proof_filename: null,
      units_restored: false,
      status: 'open',
      resolution_note: null,
      resolved_by_user_id: null,
      created_at: makeIstEveningDate(1, 5, 15).toISOString(),
      resolved_at: null,
    },
    {
      id: store.seq.dispute++,
      dispute_code: 'DSP-SIM-102',
      transaction_id: fourDaysAgoTxn.id,
      citizen_profile_id: primaryProfile.id,
      reason_category: "Bill amount, time, or shop details don't match",
      reason: 'Receipt from Indiranagar shows 39 ml eq. (330 ml Mild Beer) billed at 6:45 PM IST; checking ledger entry.',
      proof_filename: 'indiranagar-receipt-demo.jpg',
      units_restored: false,
      status: 'under_review',
      resolution_note: null,
      resolved_by_user_id: null,
      created_at: makeIstEveningDate(2, 6, 30).toISOString(),
      resolved_at: null,
    }
  );

  store.notifications.push(
    {
      id: store.seq.notification++,
      user_id: primaryCitizenUser.id,
      category: 'alert',
      title: 'Transaction flagged for review (no action taken)',
      message: `Simulated purchase ${proxyFlaggedTxn.reference_code} was flagged for human review due to an unusual location change. You can dispute it anytime.`,
      is_read: false,
      created_at: makeIstEveningDate(1, 5, 20).toISOString(),
    },
    {
      id: store.seq.notification++,
      user_id: primaryCitizenUser.id,
      category: 'support',
      title: 'Optional wellness tips available',
      message: 'Explore confidential, voluntary support resources in your Citizen Portal.',
      is_read: false,
      created_at: makeIstEveningDate(0, 4, 30).toISOString(),
    }
  );

  // 8. Support directory & decoupled referrals (reusable deterministic seeder)
  seedSupportDirectoryAndReferrals(store, now);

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
      support_resources: store.supportResources.length,
      support_referrals: store.supportReferrals.length,
      policy_version: policy.version,
      is_simulated: true,
    },
  });
}

export function seedSupportDirectoryAndReferrals(store, referenceNow = new Date()) {
  const rng = createSeededRng(2026);
  const healthcareUser = store.users.find((u) => u.role === 'healthcare') || null;
  const nowIso = referenceNow.toISOString();

  // Clear only directory & referral collections (never touches users/transactions/policy/ML)
  store.supportResources = [];
  store.supportReferrals = [];
  store.confidentialReferralContacts = [];
  store.referralUpdates = [];
  store.referralFeedback = [];
  store.seq.supportResource = 1;
  store.seq.supportReferral = 1;
  store.seq.confidentialReferralContact = 1;
  store.seq.referralUpdate = 1;
  store.seq.referralFeedback = 1;

  for (const r of SUPPORT_RESOURCES_SEED) {
    store.supportResources.push({
      id: store.seq.supportResource++,
      title: r.title,
      category: r.category,
      district: r.district,
      zone: r.zone,
      service_mode: r.service_mode,
      description: r.description,
      contact_info: r.contact_info,
      availability_hours: r.availability_hours,
      languages: [...r.languages],
      cost_type: r.cost_type,
      eligibility_note: r.eligibility_note,
      is_active: r.is_active,
      verification_status: r.verification_status,
      verified_by_user_id: r.verification_status === 'verified' ? healthcareUser?.id || null : null,
      verified_at: r.verification_status === 'verified' ? nowIso : null,
      created_by_user_id: healthcareUser?.id || null,
      updated_by_user_id: healthcareUser?.id || null,
      created_at: nowIso,
      updated_at: nowIso,
      data_origin: 'seeded_demo',
      is_simulated: true,
    });
  }

  const pushUpdate = (referralId, { actorType, eventType, fromStatus = null, toStatus = null, message = '', createdAt }) => {
    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referralId,
      actor_type: actorType,
      event_type: eventType,
      from_status: fromStatus,
      to_status: toStatus,
      message,
      created_at: createdAt,
    });
  };

  const pushReferral = ({
    code,
    passcode,
    mode,
    resourceIdx,
    district,
    zone = null,
    ageBand = null,
    topic = 'general_wellness_info',
    preferredMode = 'phone',
    preferredTimeWindow = 'evening',
    requestSummary = '',
    status = 'requested',
    daysAgo = 5,
    contact = null,
    feedback = null,
    coordinatorNote = null,
  }) => {
    const resource = store.supportResources[resourceIdx] || store.supportResources[0];
    const { salt, hash } = hashTrackingPasscode(passcode);
    const createdAtMs = referenceNow.getTime() - daysAgo * 86400 * 1000;
    const createdAt = new Date(createdAtMs).toISOString();
    const ackAt = ['acknowledged', 'in_progress', 'support_offered', 'confirmed_received', 'needs_more_help', 'closed'].includes(status)
      ? new Date(createdAtMs + 4 * 3600 * 1000).toISOString()
      : null;
    const offeredAt = ['support_offered', 'confirmed_received', 'needs_more_help', 'closed'].includes(status)
      ? new Date(createdAtMs + 24 * 3600 * 1000).toISOString()
      : null;
    const confirmedAt = ['confirmed_received', 'closed'].includes(status)
      ? new Date(createdAtMs + 36 * 3600 * 1000).toISOString()
      : null;
    const closedAt = status === 'closed' ? new Date(createdAtMs + 48 * 3600 * 1000).toISOString() : null;

    const confirmationStatus =
      status === 'confirmed_received' || status === 'closed'
        ? 'received'
        : status === 'needs_more_help'
          ? 'needs_more_help'
          : 'pending';

    const ref = {
      id: store.seq.supportReferral++,
      referral_code: code,
      referral_mode: mode,
      tracking_token_salt: salt,
      tracking_token_hash: hash,
      resource_id: resource.id,
      district,
      zone,
      age_band: ageBand,
      support_category: resource.category,
      support_topic: topic,
      preferred_mode: preferredMode,
      preferred_time_window: preferredTimeWindow,
      request_summary: requestSummary,
      status,
      citizen_confirmation_status: confirmationStatus,
      has_confidential_contact: Boolean(contact),
      contact_retained: Boolean(contact),
      assigned_healthcare_user_id: ackAt ? healthcareUser?.id || null : null,
      follow_up_count: status === 'needs_more_help' ? 1 : 0,
      feedback_submitted: Boolean(feedback),
      opted_in_at: createdAt,
      acknowledged_at: ackAt,
      support_offered_at: offeredAt,
      confirmed_at: confirmedAt,
      closed_at: closedAt,
      updated_at: closedAt || confirmedAt || offeredAt || ackAt || createdAt,
      data_origin: 'seeded_demo',
      is_simulated: true,
    };
    store.supportReferrals.push(ref);

    if (contact) {
      store.confidentialReferralContacts.push({
        id: store.seq.confidentialReferralContact++,
        referral_id: ref.id,
        preferred_name: contact.preferred_name,
        contact_method: contact.contact_method,
        contact_value: contact.contact_value,
        best_time_to_reach: contact.best_time_to_reach,
        consent_to_contact: true,
        consent_recorded_at: createdAt,
        created_at: createdAt,
      });
    }

    pushUpdate(ref.id, {
      actorType: 'citizen',
      eventType: 'created',
      fromStatus: null,
      toStatus: 'requested',
      message: mode === 'anonymous'
        ? 'Anonymous support request created (zero identifying fields stored).'
        : 'Confidential support request created with explicit callback consent.',
      createdAt,
    });

    if (ackAt) {
      pushUpdate(ref.id, {
        actorType: 'healthcare',
        eventType: 'status_change',
        fromStatus: 'requested',
        toStatus: 'acknowledged',
        message: 'Public health coordinator acknowledged your request.',
        createdAt: ackAt,
      });
    }
    if (coordinatorNote && ackAt) {
      pushUpdate(ref.id, {
        actorType: 'healthcare',
        eventType: 'response',
        message: coordinatorNote,
        createdAt: new Date(createdAtMs + 10 * 3600 * 1000).toISOString(),
      });
    }
    if (['in_progress', 'support_offered', 'confirmed_received', 'needs_more_help', 'closed'].includes(status)) {
      pushUpdate(ref.id, {
        actorType: 'healthcare',
        eventType: 'status_change',
        fromStatus: 'acknowledged',
        toStatus: 'in_progress',
        message: 'Support resources and guidance are being coordinated for this request.',
        createdAt: new Date(createdAtMs + 12 * 3600 * 1000).toISOString(),
      });
    }
    if (offeredAt) {
      pushUpdate(ref.id, {
        actorType: 'healthcare',
        eventType: 'status_change',
        fromStatus: 'in_progress',
        toStatus: 'support_offered',
        message: 'Guidance details shared on this private timeline. Please confirm whether support was received.',
        createdAt: offeredAt,
      });
    }
    if (status === 'needs_more_help') {
      pushUpdate(ref.id, {
        actorType: 'citizen',
        eventType: 'confirmation',
        fromStatus: 'support_offered',
        toStatus: 'needs_more_help',
        message: 'Requested additional follow-up information (fictional seeded note).',
        createdAt: new Date(createdAtMs + 30 * 3600 * 1000).toISOString(),
      });
    }
    if (confirmedAt) {
      pushUpdate(ref.id, {
        actorType: 'citizen',
        eventType: 'confirmation',
        fromStatus: 'support_offered',
        toStatus: 'confirmed_received',
        message: 'Citizen confirmed support was received.',
        createdAt: confirmedAt,
      });
    }
    if (closedAt) {
      pushUpdate(ref.id, {
        actorType: 'healthcare',
        eventType: 'status_change',
        fromStatus: 'confirmed_received',
        toStatus: 'closed',
        message: 'Request closed after confirmation. You may reopen by submitting a new voluntary request anytime.',
        createdAt: closedAt,
      });
    }

    if (feedback) {
      store.referralFeedback.push({
        id: store.seq.referralFeedback++,
        referral_id: ref.id,
        resource_id: resource.id,
        referral_mode: mode,
        rating: feedback.rating,
        helpful: feedback.helpful,
        would_recommend: feedback.would_recommend,
        comment: feedback.comment || '',
        submitted_at: closedAt || confirmedAt || nowIso,
        data_origin: 'seeded_demo',
        is_simulated: true,
      });
      pushUpdate(ref.id, {
        actorType: 'citizen',
        eventType: 'feedback',
        message: 'Optional feedback submitted.',
        createdAt: closedAt || confirmedAt || nowIso,
      });
    }

    return ref;
  };

  // 2 well-known fictional demo tracking credentials for instant walkthrough
  const demoAnon = DEMO_TRACKING_CREDENTIALS[0];
  pushReferral({
    code: demoAnon.referral_code,
    passcode: demoAnon.access_passcode,
    mode: 'anonymous',
    resourceIdx: 0, // Bengaluru Wellness Helpline (verified)
    district: 'Bengaluru Urban',
    zone: null,
    ageBand: 'prefer_not_to_say',
    topic: 'moderation_tips',
    preferredMode: 'phone',
    preferredTimeWindow: 'evening',
    requestSummary: 'Looking for practical moderation tips (fictional demo request).',
    status: 'support_offered',
    daysAgo: 4,
    coordinatorNote:
      'You can reach the fictional demo helpline (1800-000-0101) any evening for a brief confidential chat. Please confirm below once you receive support.',
  });

  const demoConf = DEMO_TRACKING_CREDENTIALS[1];
  pushReferral({
    code: demoConf.referral_code,
    passcode: demoConf.access_passcode,
    mode: 'confidential',
    resourceIdx: 1, // Indiranagar Mindful Habits Clinic (verified)
    district: 'Bengaluru Urban',
    zone: 'Indiranagar',
    ageBand: '25-34',
    topic: 'counselling_inquiry',
    preferredMode: 'online',
    preferredTimeWindow: 'evening',
    requestSummary: 'Interested in a short optional check-in session (fictional demo request).',
    status: 'in_progress',
    daysAgo: 3,
    coordinatorNote: 'We have noted your preferred evening slot and will confirm timing shortly.',
    contact: {
      preferred_name: 'Demo Resident B (Fictional)',
      contact_method: 'phone',
      contact_value: '+91-90000-00102 (fictional)',
      best_time_to_reach: 'Weekdays 6–8 PM',
    },
  });

  // Additional seeded fictional referrals across statuses & cohorts:
  // Ensures several buckets >= 5 (visible in aggregates) and smaller ones < 5 (suppressed)
  const seededConfigs = [
    // Bengaluru Urban / helpline (resource 0) - 6 total including demoAnon => visible >= 5
    { mode: 'anonymous', rIdx: 0, dist: 'Bengaluru Urban', zone: 'Indiranagar', age: '25-34', topic: 'general_wellness_info', status: 'closed', fb: { rating: 5, helpful: true, would_recommend: true, comment: 'Clear and respectful demo guidance.' } },
    { mode: 'anonymous', rIdx: 0, dist: 'Bengaluru Urban', zone: 'Indiranagar', age: '25-34', topic: 'moderation_tips', status: 'closed', fb: { rating: 4, helpful: true, would_recommend: true, comment: 'Practical steps for weekend pacing.' } },
    { mode: 'anonymous', rIdx: 0, dist: 'Bengaluru Urban', zone: 'Indiranagar', age: '25-34', topic: 'urgent_helpline_guidance', status: 'confirmed_received', fb: { rating: 5, helpful: true, would_recommend: true, comment: 'Quick fictional acknowledgement.' } },
    { mode: 'confidential', rIdx: 0, dist: 'Bengaluru Urban', zone: 'Indiranagar', age: '25-34', topic: 'general_wellness_info', status: 'closed', fb: { rating: 4, helpful: true, would_recommend: false, comment: 'Helpful overall.' } },
    { mode: 'anonymous', rIdx: 0, dist: 'Bengaluru Urban', zone: 'Indiranagar', age: '25-34', topic: 'self_limit_coaching', status: 'closed', fb: { rating: 5, helpful: true, would_recommend: true, comment: 'Supportive and non-judgmental.' } },
    // Bengaluru Urban / counselling (resource 1) - 6 total including demoConf => visible >= 5
    { mode: 'confidential', rIdx: 1, dist: 'Bengaluru Urban', zone: 'Koramangala', age: '25-34', topic: 'counselling_inquiry', status: 'requested' },
    { mode: 'anonymous', rIdx: 1, dist: 'Bengaluru Urban', zone: 'Koramangala', age: '25-34', topic: 'counselling_inquiry', status: 'acknowledged' },
    { mode: 'confidential', rIdx: 1, dist: 'Bengaluru Urban', zone: 'Koramangala', age: '25-34', topic: 'moderation_tips', status: 'needs_more_help' },
    { mode: 'anonymous', rIdx: 1, dist: 'Bengaluru Urban', zone: 'Koramangala', age: '25-34', topic: 'counselling_inquiry', status: 'closed', fb: { rating: 4, helpful: true, would_recommend: true } },
    { mode: 'anonymous', rIdx: 1, dist: 'Bengaluru Urban', zone: 'Koramangala', age: '25-34', topic: 'general_wellness_info', status: 'closed', fb: { rating: 5, helpful: true, would_recommend: true } },
    // Bengaluru Urban / peer_support (resource 2) - 5 total => visible >= 5
    { mode: 'anonymous', rIdx: 2, dist: 'Bengaluru Urban', zone: null, age: null, topic: 'peer_group_info', status: 'requested' },
    { mode: 'anonymous', rIdx: 2, dist: 'Bengaluru Urban', zone: null, age: '35-44', topic: 'peer_group_info', status: 'acknowledged' },
    { mode: 'anonymous', rIdx: 2, dist: 'Bengaluru Urban', zone: 'Whitefield', age: '35-44', topic: 'peer_group_info', status: 'in_progress' },
    { mode: 'confidential', rIdx: 2, dist: 'Bengaluru Urban', zone: 'Whitefield', age: '35-44', topic: 'peer_group_info', status: 'support_offered' },
    { mode: 'anonymous', rIdx: 2, dist: 'Bengaluru Urban', zone: 'Whitefield', age: '35-44', topic: 'peer_group_info', status: 'closed', fb: { rating: 4, helpful: true, would_recommend: true } },
    // Smaller groups (< 5) to demonstrate privacy suppression
    { mode: 'anonymous', rIdx: 3, dist: 'Mysuru', zone: 'Devaraja Mohalla', age: '25-34', topic: 'counselling_inquiry', status: 'requested' },
    { mode: 'confidential', rIdx: 3, dist: 'Mysuru', zone: 'Devaraja Mohalla', age: '35-44', topic: 'general_wellness_info', status: 'acknowledged' },
    { mode: 'anonymous', rIdx: 3, dist: 'Mysuru', zone: 'Devaraja Mohalla', age: '45-54', topic: 'counselling_inquiry', status: 'confirmed_received', fb: { rating: 5, helpful: true, would_recommend: true } },
    { mode: 'anonymous', rIdx: 3, dist: 'Dakshina Kannada', zone: null, age: 'prefer_not_to_say', topic: 'general_wellness_info', status: 'closed', fb: { rating: 4, helpful: false, would_recommend: false } },
  ];

  for (let i = 0; i < seededConfigs.length; i += 1) {
    const c = seededConfigs[i];
    const code = `${c.mode === 'confidential' ? 'REF-CONF' : 'REF-ANON'}-S${String(i + 10).padStart(3, '0')}`;
    const contact =
      c.mode === 'confidential'
        ? {
            preferred_name: `Demo Sample Resident ${i + 10} (Fictional)`,
            contact_method: i % 2 === 0 ? 'phone' : 'email',
            contact_value:
              i % 2 === 0
                ? `+91-90000-${String(10000 + i).slice(-5)} (fictional)`
                : `demo.ref${i + 10}@civitrack.local (fictional)`,
            best_time_to_reach: 'Afternoons (fictional)',
          }
        : null;
    pushReferral({
      code,
      passcode: `SEED-ONLY-${String(1000 + i).slice(-4)}-9999`,
      mode: c.mode,
      resourceIdx: c.rIdx,
      district: c.dist,
      zone: c.zone,
      ageBand: c.age,
      topic: c.topic,
      preferredMode: c.mode === 'confidential' ? 'phone' : 'self_guided',
      preferredTimeWindow: randChoice(rng, ['morning', 'afternoon', 'evening', 'anytime']),
      requestSummary: '',
      status: c.status,
      daysAgo: randInt(rng, 2, 24),
      contact,
      feedback: c.fb || null,
    });
  }
}

export function resetSupportDemoData(store, actorUser = null) {
  seedSupportDirectoryAndReferrals(store, new Date(getIstTodayUtcMs() + 9 * 3600 * 1000));
  logAuditEvent(store, {
    action: 'support_demo.reset',
    targetType: 'support_system',
    targetId: 'directory_and_referrals',
    actorUser,
    summary: 'Reset simulated Support Directory and referral demo collections to initial seed state',
    details: {
      support_resources: store.supportResources.length,
      support_referrals: store.supportReferrals.length,
      confidential_contacts: store.confidentialReferralContacts.length,
      feedback_records: store.referralFeedback.length,
    },
  });
  return {
    support_resources: store.supportResources.length,
    support_referrals: store.supportReferrals.length,
    confidential_contacts: store.confidentialReferralContacts.length,
    feedback_records: store.referralFeedback.length,
    reset_at: new Date().toISOString(),
  };
}
