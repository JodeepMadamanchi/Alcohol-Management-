import crypto from 'node:crypto';

export const SUPPORT_CATEGORIES = [
  'helpline',
  'counselling',
  'peer_support',
  'self_help',
  'de_addiction',
];

export const SERVICE_MODES = ['phone', 'in_person', 'online', 'hybrid'];
export const COST_TYPES = ['free', 'low_cost', 'free_and_paid'];

export const SUPPORT_TOPICS = [
  'general_wellness_info',
  'moderation_tips',
  'counselling_inquiry',
  'peer_group_info',
  'urgent_helpline_guidance',
  'self_limit_coaching',
  'other_support',
];

export const FOLLOW_UP_TOPICS = [
  'status_check',
  'schedule_change',
  'need_different_service',
  'additional_guidance',
  'other',
];

export const PREFERRED_MODES = ['phone', 'in_person', 'online', 'self_guided'];
export const PREFERRED_TIME_WINDOWS = ['morning', 'afternoon', 'evening', 'anytime'];
export const AGE_BANDS = ['18-24', '25-34', '35-44', '45-54', '55+', 'prefer_not_to_say'];

export const REFERRAL_STATUSES = [
  'requested',
  'acknowledged',
  'in_progress',
  'support_offered',
  'confirmed_received',
  'needs_more_help',
  'closed',
  'withdrawn',
];

export const ACTIVE_REFERRAL_STATUSES = new Set([
  'requested',
  'acknowledged',
  'in_progress',
  'support_offered',
  'needs_more_help',
]);

// Valid transitions by actor
export const HEALTHCARE_ALLOWED_TRANSITIONS = {
  requested: ['acknowledged', 'in_progress'],
  acknowledged: ['in_progress', 'support_offered'],
  in_progress: ['support_offered'],
  needs_more_help: ['in_progress', 'support_offered'],
  support_offered: [], // waits for citizen confirmation
  confirmed_received: ['closed'],
  closed: [],
  withdrawn: [],
};

// Demo tracking credentials (fictional, used ONLY for deterministic demo seeding)
export const DEMO_TRACKING_CREDENTIALS = [
  {
    referral_code: 'REF-ANON-DM01',
    access_passcode: 'DEMO-ANON-7K2M-9Q4P',
    referral_mode: 'anonymous',
    description: 'Fictional seeded anonymous request (awaiting citizen confirmation & optional feedback).',
  },
  {
    referral_code: 'REF-CONF-DM02',
    access_passcode: 'DEMO-CONF-4R8T-2W6N',
    referral_mode: 'confidential',
    description: 'Fictional seeded confidential request (in progress; test follow-up & contact deletion).',
  },
];

// Passcode generation & hashing (scrypt + per-record random salt, timing-safe compare)
const PASSCODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomChars(count) {
  const bytes = crypto.randomBytes(count);
  let out = '';
  for (let i = 0; i < count; i += 1) {
    out += PASSCODE_ALPHABET[bytes[i] % PASSCODE_ALPHABET.length];
  }
  return out;
}

export function generateReferralCode(mode) {
  const prefix = mode === 'confidential' ? 'REF-CONF' : 'REF-ANON';
  return `${prefix}-${randomChars(4)}`;
}

export function generateAccessPasscode() {
  // 16 characters from a 32-char unambiguous alphabet => 80 bits of CSPRNG entropy
  return `${randomChars(4)}-${randomChars(4)}-${randomChars(4)}-${randomChars(4)}`;
}

export function normalizePasscode(raw) {
  return String(raw || '').trim().toUpperCase();
}

export function normalizeReferralCode(raw) {
  return String(raw || '').trim().toUpperCase();
}

export function hashTrackingPasscode(passcode, saltHex = null) {
  const normalized = normalizePasscode(passcode);
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(normalized, salt, 32).toString('hex');
  return { salt, hash };
}

export function verifyTrackingPasscode(passcode, storedSalt, storedHash) {
  if (!passcode || !storedSalt || !storedHash) return false;
  try {
    const derived = crypto.scryptSync(normalizePasscode(passcode), storedSalt, 32);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// In-memory rate limiter for passcode tracking & mutation endpoints
export function createRateLimiter({ maxAttempts = 15, windowMs = 5 * 60 * 1000 } = {}) {
  const buckets = new Map();

  const prune = (now) => {
    if (buckets.size < 500) return;
    for (const [k, v] of buckets.entries()) {
      if (now > v.resetAt) buckets.delete(k);
    }
  };

  return function checkLimit(key) {
    const now = Date.now();
    prune(now);
    const entry = buckets.get(key);
    if (!entry || now > entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }
    entry.count += 1;
    if (entry.count > maxAttempts) {
      return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
    }
    return { allowed: true, retryAfterSec: 0 };
  };
}

// Multi-pattern PII validator — rejects obvious contact/identifying info in anonymous notes
const AADHAAR_RE = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}/;
const LANDLINE_8_RE = /(?<!\d)(?:\d{4}[\s.-]?\d{4}|\d{3}[\s.-]\d{5})(?!\d)/g;
const COMPACT_DATE_RE = /^(?:19|20)\d{2}[\s.-]?(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/;
const URL_RE = /(?:https?:\/\/|www\.)\S+/i;
const HANDLE_RE = /(?:^|\s)@[a-zA-Z0-9_]{3,}/;
const SELF_ID_RE = /\b(?:my\s+name\s+is|i\s+am\s+called|call\s+me\s+(?:at|on)|reach\s+me\s+(?:at|on)|contact\s+me\s+(?:at|on)|whatsapp\s*(?:me|at|number|:)|phone\s*(?:no|number)?\s*[:#]?|email\s*(?:id|address)?\s*[:#]?)\b/i;

export function assertNoObviousPII(text, fieldLabel = 'message') {
  const cleaned = String(text || '').trim();
  if (!cleaned) return '';

  if (AADHAAR_RE.test(cleaned)) {
    const err = new Error(
      `Your ${fieldLabel} appears to contain a 12-digit ID number. Please remove identifying numbers and try again.`
    );
    err.status = 400;
    throw err;
  }
  if (EMAIL_RE.test(cleaned)) {
    const err = new Error(
      `Your ${fieldLabel} appears to contain an email address. Please remove personal contact information for privacy.`
    );
    err.status = 400;
    throw err;
  }
  const digitCount = (cleaned.match(/\d/g) || []).length;
  const landlineMatches = cleaned.match(LANDLINE_8_RE) || [];
  const hasLandline8 = landlineMatches.some((match) => !COMPACT_DATE_RE.test(match));
  if ((digitCount >= 9 && PHONE_RE.test(cleaned)) || hasLandline8) {
    const err = new Error(
      `Your ${fieldLabel} appears to contain a phone number. Please remove personal contact numbers for privacy.`
    );
    err.status = 400;
    throw err;
  }
  if (URL_RE.test(cleaned) || HANDLE_RE.test(cleaned)) {
    const err = new Error(
      `Your ${fieldLabel} appears to contain a web link or social handle. Please remove identifying links and try again.`
    );
    err.status = 400;
    throw err;
  }
  if (SELF_ID_RE.test(cleaned)) {
    const err = new Error(
      `Your ${fieldLabel} appears to include identifying contact wording. Anonymous notes must not contain names or contact requests.`
    );
    err.status = 400;
    throw err;
  }
  return cleaned.slice(0, 500);
}

export function validateConfidentialContact(contactInput) {
  const method = String(contactInput?.contact_method || '').trim().toLowerCase();
  const value = String(contactInput?.contact_value || '').trim();
  const preferredName = String(contactInput?.preferred_name || '').trim().slice(0, 80) || null;
  const bestTime = String(contactInput?.best_time_to_reach || '').trim().slice(0, 80) || null;
  const consent = Boolean(contactInput?.consent_to_contact);

  if (!consent) {
    const err = new Error('Explicit consent is required to store confidential contact information.');
    err.status = 400;
    throw err;
  }
  if (!['phone', 'email'].includes(method)) {
    const err = new Error("Confidential contact method must be 'phone' or 'email'.");
    err.status = 400;
    throw err;
  }
  if (AADHAAR_RE.test(value) || (preferredName && AADHAAR_RE.test(preferredName))) {
    const err = new Error('Unmasked 12-digit ID numbers are strictly prohibited.');
    err.status = 400;
    throw err;
  }
  if (method === 'email' && !EMAIL_RE.test(value)) {
    const err = new Error('Please enter a valid email address (or use a fictional demo address).');
    err.status = 400;
    throw err;
  }
  if (method === 'phone') {
    const digits = (value.match(/\d/g) || []).length;
    if (digits < 7 || digits > 15) {
      const err = new Error('Please enter a valid phone number (7–15 digits, fictional demo numbers welcome).');
      err.status = 400;
      throw err;
    }
  }
  return {
    preferred_name: preferredName,
    contact_method: method,
    contact_value: value.slice(0, 140),
    best_time_to_reach: bestTime,
    consent_to_contact: true,
    consent_recorded_at: new Date().toISOString(),
  };
}

export function maskContactSummary(contact) {
  if (!contact) return null;
  const raw = String(contact.contact_value || '');
  if (contact.contact_method === 'email') {
    const [local = '', domain = ''] = raw.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
  const digits = raw.replace(/\D/g, '');
  const tail = digits.slice(-4);
  return `***-${tail || 'XXXX'}`;
}

export function serializeResourceForRole(store, resource, role, minThreshold = 5) {
  const base = {
    id: resource.id,
    title: resource.title,
    category: resource.category,
    district: resource.district,
    zone: resource.zone || null,
    service_mode: resource.service_mode,
    description: resource.description,
    contact_info: resource.contact_info,
    availability_hours: resource.availability_hours,
    languages: Array.isArray(resource.languages) ? [...resource.languages] : [],
    cost_type: resource.cost_type,
    eligibility_note: resource.eligibility_note,
    is_active: resource.is_active,
    verification_status: resource.verification_status,
    verification_label:
      resource.verification_status === 'verified' ? 'Demo Verified' : 'Unverified (Demo)',
    verified_at: resource.verified_at || null,
    data_origin: resource.data_origin || 'seeded_demo',
    is_simulated: true,
  };

  if (role === 'healthcare' || role === 'government_admin') {
    const relatedReferrals = store.supportReferrals.filter((r) => r.resource_id === resource.id);
    const activeCount = relatedReferrals.filter((r) => ACTIVE_REFERRAL_STATUSES.has(r.status)).length;
    const totalCount = relatedReferrals.length;
    const closedOrOtherCount = totalCount - activeCount;
    const feedbacks = store.referralFeedback.filter((f) => f.resource_id === resource.id);
    const feedbackCount = feedbacks.length;

    const referralMetricsVisible = totalCount >= minThreshold;
    const activeBreakdownVisible =
      referralMetricsVisible && activeCount >= minThreshold && closedOrOtherCount >= minThreshold;
    const feedbackMetricsVisible = feedbackCount >= minThreshold;

    base.updated_at = resource.updated_at;
    base.metrics = {
      threshold: minThreshold,
      referral_metrics_suppressed: !referralMetricsVisible,
      total_referrals: referralMetricsVisible ? totalCount : null,
      active_referral_count: activeBreakdownVisible ? activeCount : null,
      active_referral_count_suppressed: !activeBreakdownVisible,
      feedback_metrics_suppressed: !feedbackMetricsVisible,
      feedback_count: feedbackMetricsVisible ? feedbackCount : null,
      avg_rating: feedbackMetricsVisible
        ? Math.round((feedbacks.reduce((a, f) => a + f.rating, 0) / feedbackCount) * 100) / 100
        : null,
    };
  }

  return base;
}

export function buildSuppressedReferralSummary(store, minThreshold = 5) {
  const resourceById = new Map(store.supportResources.map((r) => [r.id, r]));
  const total = store.supportReferrals.length;

  const byMode = { anonymous: 0, confidential: 0 };
  const byStatus = {};
  const byOrigin = { seeded_demo: 0, runtime_demo: 0 };
  const demoBuckets = new Map();
  const categoryBuckets = new Map();
  const resourceBuckets = new Map();
  const districtBuckets = new Map();

  for (const r of store.supportReferrals) {
    byMode[r.referral_mode] = (byMode[r.referral_mode] || 0) + 1;
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    const origin = r.data_origin === 'runtime_demo' ? 'runtime_demo' : 'seeded_demo';
    byOrigin[origin] = (byOrigin[origin] || 0) + 1;

    // Demographic bucket (strictly referral counts, NEVER distinct citizens)
    const dDistrict = r.district || 'Not Provided';
    const dZone = r.zone || 'Not Provided';
    const dAge = r.age_band || 'Not Provided';
    const dKey = `${dDistrict}||${dZone}||${dAge}`;
    if (!demoBuckets.has(dKey)) {
      demoBuckets.set(dKey, {
        district: dDistrict,
        zone: dZone,
        age_band: dAge,
        referral_count: 0,
        active_referral_count: 0,
        anonymous_count: 0,
        confidential_count: 0,
      });
    }
    const db = demoBuckets.get(dKey);
    db.referral_count += 1;
    if (ACTIVE_REFERRAL_STATUSES.has(r.status)) db.active_referral_count += 1;
    if (r.referral_mode === 'anonymous') db.anonymous_count += 1;
    else db.confidential_count += 1;

    // District bucket
    if (!districtBuckets.has(dDistrict)) {
      districtBuckets.set(dDistrict, { district: dDistrict, referral_count: 0, active_referral_count: 0 });
    }
    const dist = districtBuckets.get(dDistrict);
    dist.referral_count += 1;
    if (ACTIVE_REFERRAL_STATUSES.has(r.status)) dist.active_referral_count += 1;

    // Category bucket
    const cat = r.support_category || resourceById.get(r.resource_id)?.category || 'other';
    if (!categoryBuckets.has(cat)) {
      categoryBuckets.set(cat, { category: cat, referral_count: 0, active_referral_count: 0 });
    }
    const cb = categoryBuckets.get(cat);
    cb.referral_count += 1;
    if (ACTIVE_REFERRAL_STATUSES.has(r.status)) cb.active_referral_count += 1;

    // Resource bucket
    if (!resourceBuckets.has(r.resource_id)) {
      const res = resourceById.get(r.resource_id);
      resourceBuckets.set(r.resource_id, {
        resource_id: r.resource_id,
        resource_title: res ? res.title : 'Archived Demo Service',
        category: cat,
        verification_status: res ? res.verification_status : 'unverified',
        referral_count: 0,
        active_referral_count: 0,
      });
    }
    const rb = resourceBuckets.get(r.resource_id);
    rb.referral_count += 1;
    if (ACTIVE_REFERRAL_STATUSES.has(r.status)) rb.active_referral_count += 1;
  }

  const demographicRows = [];
  let suppressedDemographicGroups = 0;
  let suppressedDemographicReferrals = 0;
  for (const b of demoBuckets.values()) {
    if (b.referral_count < minThreshold) {
      suppressedDemographicGroups += 1;
      suppressedDemographicReferrals += b.referral_count;
      continue;
    }
    demographicRows.push({
      district: b.district,
      zone: b.zone,
      age_band: b.age_band,
      referral_count: b.referral_count,
      active_referral_count: b.active_referral_count,
      anonymous_count: b.anonymous_count,
      confidential_count: b.confidential_count,
      metric_unit: 'referral_requests',
      is_simulated: true,
    });
  }

  const byDistrict = [];
  let suppressedDistrictGroups = 0;
  for (const b of districtBuckets.values()) {
    if (b.referral_count < minThreshold) {
      suppressedDistrictGroups += 1;
      continue;
    }
    byDistrict.push({
      district: b.district,
      referral_count: b.referral_count,
      active_referral_count: b.active_referral_count,
      metric_unit: 'referral_requests',
    });
  }

  const byCategory = [];
  let suppressedCategoryGroups = 0;
  for (const b of categoryBuckets.values()) {
    if (b.referral_count < minThreshold) {
      suppressedCategoryGroups += 1;
      continue;
    }
    byCategory.push({
      category: b.category,
      referral_count: b.referral_count,
      active_referral_count: b.active_referral_count,
      metric_unit: 'referral_requests',
    });
  }

  const byResource = [];
  let suppressedResourceGroups = 0;
  for (const b of resourceBuckets.values()) {
    if (b.referral_count < minThreshold) {
      suppressedResourceGroups += 1;
      continue;
    }
    byResource.push({
      resource_id: b.resource_id,
      resource_title: b.resource_title,
      category: b.category,
      verification_label: b.verification_status === 'verified' ? 'Demo Verified' : 'Unverified (Demo)',
      referral_count: b.referral_count,
      active_referral_count: b.active_referral_count,
      metric_unit: 'referral_requests',
    });
  }

  const totalsSuppressed = total < minThreshold;
  const modeSuppressed =
    totalsSuppressed || byMode.anonymous < minThreshold || byMode.confidential < minThreshold;
  const activeCount = store.supportReferrals.filter((r) => ACTIVE_REFERRAL_STATUSES.has(r.status)).length;
  const closedCount = store.supportReferrals.filter((r) => r.status === 'closed').length;
  const withdrawnCount = store.supportReferrals.filter((r) => r.status === 'withdrawn').length;
  const confirmedReceivedCount = store.supportReferrals.filter(
    (r) => r.status === 'confirmed_received'
  ).length;

  return {
    min_referral_threshold: minThreshold,
    metric_label: 'Referral / Request Counts (NOT distinct citizens)',
    totals: {
      totals_suppressed: totalsSuppressed,
      total_referrals: totalsSuppressed ? null : total,
      active_referrals: totalsSuppressed ? null : activeCount,
      closed_referrals: totalsSuppressed ? null : closedCount,
      withdrawn_referrals: totalsSuppressed ? null : withdrawnCount,
      confirmed_received: totalsSuppressed ? null : confirmedReceivedCount,
      by_mode: modeSuppressed ? null : byMode,
      by_mode_suppressed: modeSuppressed,
      by_status: totalsSuppressed ? null : byStatus,
      by_status_suppressed: totalsSuppressed,
      by_origin: totalsSuppressed ? null : byOrigin,
      by_origin_suppressed: totalsSuppressed,
    },
    demographic_groups: demographicRows.sort((a, b) => b.referral_count - a.referral_count),
    suppressed_demographic_groups: suppressedDemographicGroups,
    suppressed_demographic_referrals:
      suppressedDemographicGroups >= 2 && suppressedDemographicReferrals >= minThreshold
        ? suppressedDemographicReferrals
        : null,
    by_district: byDistrict.sort((a, b) => b.referral_count - a.referral_count),
    suppressed_district_groups: suppressedDistrictGroups,
    by_category: byCategory.sort((a, b) => b.referral_count - a.referral_count),
    suppressed_category_groups: suppressedCategoryGroups,
    by_resource: byResource.sort((a, b) => b.referral_count - a.referral_count),
    suppressed_resource_groups: suppressedResourceGroups,
    privacy_note:
      `All referral metrics represent anonymous/confidential referral request counts — NOT distinct citizens. ` +
      `Demographic, district, category, and resource breakdowns with fewer than ${minThreshold} referral requests are suppressed. ` +
      `Zero citizen IDs, referral codes, messages, or confidential contacts are included.`,
    is_simulated: true,
  };
}

export function buildSuppressedFeedbackSummary(store, minThreshold = 5) {
  const resourceById = new Map(store.supportResources.map((r) => [r.id, r]));
  const totalFeedback = store.referralFeedback.length;
  const eligibleCount = store.supportReferrals.filter(
    (r) => r.status === 'confirmed_received' || r.status === 'closed'
  ).length;

  const overallSuppressed = totalFeedback < minThreshold;
  const overall = overallSuppressed
    ? {
        suppressed: true,
        feedback_count: null,
        avg_rating: null,
        helpful_percent: null,
        would_recommend_percent: null,
        response_rate_percent: null,
      }
    : {
        suppressed: false,
        feedback_count: totalFeedback,
        avg_rating:
          Math.round((store.referralFeedback.reduce((a, f) => a + f.rating, 0) / totalFeedback) * 100) / 100,
        helpful_percent:
          Math.round(
            (store.referralFeedback.filter((f) => f.helpful).length / totalFeedback) * 1000
          ) / 10,
        would_recommend_percent: (() => {
          const withFlag = store.referralFeedback.filter((f) => typeof f.would_recommend === 'boolean');
          if (withFlag.length < minThreshold) return null;
          return Math.round((withFlag.filter((f) => f.would_recommend).length / withFlag.length) * 1000) / 10;
        })(),
        response_rate_percent: eligibleCount
          ? Math.round((totalFeedback / eligibleCount) * 1000) / 10
          : 0,
      };

  const byRes = new Map();
  const byCat = new Map();
  for (const f of store.referralFeedback) {
    const res = resourceById.get(f.resource_id);
    const cat = res?.category || 'other';
    if (!byRes.has(f.resource_id)) {
      byRes.set(f.resource_id, {
        resource_id: f.resource_id,
        resource_title: res?.title || 'Archived Demo Service',
        category: cat,
        count: 0,
        sum: 0,
        helpful: 0,
      });
    }
    const rb = byRes.get(f.resource_id);
    rb.count += 1;
    rb.sum += f.rating;
    if (f.helpful) rb.helpful += 1;

    if (!byCat.has(cat)) byCat.set(cat, { category: cat, count: 0, sum: 0, helpful: 0 });
    const cb = byCat.get(cat);
    cb.count += 1;
    cb.sum += f.rating;
    if (f.helpful) cb.helpful += 1;
  }

  const byResource = [];
  let suppressedResourceGroups = 0;
  for (const rb of byRes.values()) {
    if (rb.count < minThreshold) {
      suppressedResourceGroups += 1;
      continue;
    }
    byResource.push({
      resource_id: rb.resource_id,
      resource_title: rb.resource_title,
      category: rb.category,
      feedback_count: rb.count,
      avg_rating: Math.round((rb.sum / rb.count) * 100) / 100,
      helpful_percent: Math.round((rb.helpful / rb.count) * 1000) / 10,
    });
  }

  const byCategory = [];
  let suppressedCategoryGroups = 0;
  for (const cb of byCat.values()) {
    if (cb.count < minThreshold) {
      suppressedCategoryGroups += 1;
      continue;
    }
    byCategory.push({
      category: cb.category,
      feedback_count: cb.count,
      avg_rating: Math.round((cb.sum / cb.count) * 100) / 100,
      helpful_percent: Math.round((cb.helpful / cb.count) * 1000) / 10,
    });
  }

  return {
    min_feedback_threshold: minThreshold,
    overall,
    by_resource: byResource,
    suppressed_resource_groups: suppressedResourceGroups,
    by_category: byCategory,
    suppressed_category_groups: suppressedCategoryGroups,
    privacy_note:
      `Aggregate feedback counts and ratings are suppressed whenever fewer than ${minThreshold} responses exist. ` +
      `Individual feedback comments are never included in aggregate summaries.`,
    is_simulated: true,
  };
}
