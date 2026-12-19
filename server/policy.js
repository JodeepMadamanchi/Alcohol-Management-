import crypto from 'node:crypto';
import {
  COUNTABLE_STATUSES,
  DEMO_POLICY_DISCLAIMER,
  DEMO_POLICY_LABEL,
  config,
  logAuditEvent,
} from './store.js';
import { analyzeCitizenBehavior, recommendSupportResources } from './ml.js';

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function validateLimitHierarchy(daily, weekly, monthly) {
  if (daily <= 0 || weekly <= 0 || monthly <= 0) {
    throw new Error('All policy limits must be greater than zero.');
  }
  if (daily > weekly) {
    throw new Error('Daily limit cannot exceed weekly limit.');
  }
  if (weekly > monthly) {
    throw new Error('Weekly limit cannot exceed monthly limit.');
  }
}

export function getActivePolicy(store) {
  const active = store.policySettings
    .filter((p) => p.is_active)
    .sort((a, b) => b.version - a.version);
  if (active.length) return active[0];

  const fallback = {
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
    updated_at: new Date().toISOString(),
  };
  store.policySettings.push(fallback);
  return fallback;
}

export function updatePolicySettings(store, { actorUser, daily, weekly, monthly, changeReason }) {
  validateLimitHierarchy(daily, weekly, monthly);
  const cleanedReason = String(changeReason || '').trim();
  if (cleanedReason.length < 3) {
    throw new Error('A brief reason is required when changing demo policy settings.');
  }

  const current = getActivePolicy(store);
  const prev = {
    version: current.version,
    daily_limit_units: current.daily_limit_units,
    weekly_limit_units: current.weekly_limit_units,
    monthly_limit_units: current.monthly_limit_units,
  };
  current.is_active = false;

  const maxVer = store.policySettings.reduce((m, p) => Math.max(m, p.version), current.version);
  const next = {
    id: store.seq.policySetting++,
    version: maxVer + 1,
    is_active: true,
    daily_limit_units: round2(daily),
    weekly_limit_units: round2(weekly),
    monthly_limit_units: round2(monthly),
    label: DEMO_POLICY_LABEL,
    disclaimer: DEMO_POLICY_DISCLAIMER,
    change_reason: cleanedReason.slice(0, 255),
    updated_by_user_id: actorUser.id,
    updated_at: new Date().toISOString(),
  };
  store.policySettings.push(next);

  logAuditEvent(store, {
    action: 'policy.updated',
    targetType: 'policy_setting',
    targetId: next.version,
    actorUser,
    summary: `Updated demo policy settings to v${next.version}`,
    details: {
      previous: prev,
      new: {
        version: next.version,
        daily_limit_units: next.daily_limit_units,
        weekly_limit_units: next.weekly_limit_units,
        monthly_limit_units: next.monthly_limit_units,
      },
      reason: next.change_reason,
      label: DEMO_POLICY_LABEL,
    },
  });
  return next;
}

export function getEffectiveLimits(citizen, policy) {
  let daily = policy.daily_limit_units;
  let weekly = policy.weekly_limit_units;
  let monthly = policy.monthly_limit_units;
  let hasOverride = false;

  if (citizen.voluntary_daily_limit_units !== null && citizen.voluntary_daily_limit_units !== undefined) {
    daily = Math.min(daily, citizen.voluntary_daily_limit_units);
    hasOverride = true;
  }
  if (citizen.voluntary_weekly_limit_units !== null && citizen.voluntary_weekly_limit_units !== undefined) {
    weekly = Math.min(weekly, citizen.voluntary_weekly_limit_units);
    hasOverride = true;
  }
  if (citizen.voluntary_monthly_limit_units !== null && citizen.voluntary_monthly_limit_units !== undefined) {
    monthly = Math.min(monthly, citizen.voluntary_monthly_limit_units);
    hasOverride = true;
  }

  return {
    daily_limit_units: round2(daily),
    weekly_limit_units: round2(weekly),
    monthly_limit_units: round2(monthly),
    policy_version: policy.version,
    has_voluntary_override: hasOverride,
  };
}

export const WEEKLY_LIMIT_INCREASE_COOLDOWN_DAYS = 7;
export const WEEKLY_LIMIT_INCREASE_COOLDOWN_MS =
  WEEKLY_LIMIT_INCREASE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

function formatCooldownTimestamp(isoString) {
  return `${new Date(isoString).toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

export function getWeeklyLimitCooldown(citizen, referenceTime = new Date()) {
  const rawLast = citizen?.last_weekly_limit_increase_at || null;
  if (!rawLast) {
    return {
      cooldown_days: WEEKLY_LIMIT_INCREASE_COOLDOWN_DAYS,
      last_weekly_limit_increase_at: null,
      next_increase_allowed_at: null,
      is_cooldown_active: false,
      remaining_ms: 0,
    };
  }
  const lastMs = new Date(rawLast).getTime();
  if (!Number.isFinite(lastMs)) {
    return {
      cooldown_days: WEEKLY_LIMIT_INCREASE_COOLDOWN_DAYS,
      last_weekly_limit_increase_at: null,
      next_increase_allowed_at: null,
      is_cooldown_active: false,
      remaining_ms: 0,
    };
  }
  const nowMs = referenceTime.getTime();
  const nextAllowedMs = lastMs + WEEKLY_LIMIT_INCREASE_COOLDOWN_MS;
  const remainingMs = Math.max(0, nextAllowedMs - nowMs);
  return {
    cooldown_days: WEEKLY_LIMIT_INCREASE_COOLDOWN_DAYS,
    last_weekly_limit_increase_at: new Date(lastMs).toISOString(),
    next_increase_allowed_at: new Date(nextAllowedMs).toISOString(),
    is_cooldown_active: remainingMs > 0,
    remaining_ms: remainingMs,
  };
}

export function updateVoluntaryLimits(
  store,
  { actorUser, citizen, daily, weekly, monthly, referenceTime = new Date() }
) {
  const policy = getActivePolicy(store);
  const currentEffective = getEffectiveLimits(citizen, policy);
  const validateOne = (val, commonCap, name) => {
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) {
      throw new Error(`Voluntary ${name} limit must be greater than zero.`);
    }
    if (num > commonCap) {
      throw new Error(`Voluntary ${name} limit (${num}) cannot exceed the common demo policy limit (${commonCap}).`);
    }
    return round2(num);
  };

  const d = validateOne(daily, policy.daily_limit_units, 'daily');
  const w = validateOne(weekly, policy.weekly_limit_units, 'weekly');
  const m = validateOne(monthly, policy.monthly_limit_units, 'monthly');
  validateLimitHierarchy(
    d !== null ? d : policy.daily_limit_units,
    w !== null ? w : policy.weekly_limit_units,
    m !== null ? m : policy.monthly_limit_units
  );

  const nextWeeklyEffective = w !== null ? Math.min(w, policy.weekly_limit_units) : policy.weekly_limit_units;
  const weeklyDelta = round2(nextWeeklyEffective - currentEffective.weekly_limit_units);
  const isWeeklyIncrease = weeklyDelta > 0;
  const isWeeklyDecrease = weeklyDelta < 0;

  if (isWeeklyIncrease) {
    const cooldown = getWeeklyLimitCooldown(citizen, referenceTime);
    if (cooldown.is_cooldown_active) {
      const err = new Error(
        `Weekly limit increases have a 7-day cooldown. Your next increase will be permitted on ${formatCooldownTimestamp(
          cooldown.next_increase_allowed_at
        )}. You can still decrease your weekly limit immediately.`
      );
      err.status = 409;
      err.cooldown = cooldown;
      throw err;
    }
  }

  citizen.voluntary_daily_limit_units = d;
  citizen.voluntary_weekly_limit_units = w;
  citizen.voluntary_monthly_limit_units = m;

  if (isWeeklyIncrease) {
    citizen.last_weekly_limit_increase_at = referenceTime.toISOString();
  }

  logAuditEvent(store, {
    action: 'citizen.voluntary_limits_updated',
    targetType: 'citizen_profile',
    targetId: citizen.civitrack_id,
    actorUser,
    summary: 'Citizen updated voluntary personal limit preferences',
    details: {
      voluntary_daily: d,
      voluntary_weekly: w,
      voluntary_monthly: m,
      weekly_change: isWeeklyIncrease ? 'increase' : isWeeklyDecrease ? 'decrease' : 'unchanged',
      last_weekly_limit_increase_at: citizen.last_weekly_limit_increase_at || null,
      policy_version: policy.version,
    },
  });
  return getEffectiveLimits(citizen, policy);
}

function sumUnitsSince(store, citizenProfileId, sinceMs, untilMs) {
  let sum = 0;
  for (const t of store.transactions) {
    if (t.citizen_profile_id !== citizenProfileId) continue;
    if (!COUNTABLE_STATUSES.has(t.status)) continue;
    const ms = new Date(t.occurred_at).getTime();
    if (ms >= sinceMs && ms <= untilMs) {
      sum += Number(t.total_units);
    }
  }
  return round2(sum);
}

export function calculateUsage(store, citizen, referenceTime = new Date()) {
  const nowMs = referenceTime.getTime();
  const policy = getActivePolicy(store);
  const effective = getEffectiveLimits(citizen, policy);

  const dailyUsed = sumUnitsSince(store, citizen.id, nowMs - 24 * 3600 * 1000, nowMs);
  const weeklyUsed = sumUnitsSince(store, citizen.id, nowMs - 7 * 86400 * 1000, nowMs);
  const monthlyUsed = sumUnitsSince(store, citizen.id, nowMs - 30 * 86400 * 1000, nowMs);

  return {
    daily_used_units: dailyUsed,
    weekly_used_units: weeklyUsed,
    monthly_used_units: monthlyUsed,
    daily_remaining_units: round2(Math.max(0, effective.daily_limit_units - dailyUsed)),
    weekly_remaining_units: round2(Math.max(0, effective.weekly_limit_units - weeklyUsed)),
    monthly_remaining_units: round2(Math.max(0, effective.monthly_limit_units - monthlyUsed)),
    effective_limits: effective,
  };
}

export function checkPurchaseEligibility(store, citizen, requestedUnits, referenceTime = new Date()) {
  const req = Number(requestedUnits);
  if (!Number.isFinite(req) || req <= 0) {
    throw new Error('Requested standard units must be greater than zero.');
  }
  const usage = calculateUsage(store, citizen, referenceTime);
  if (!citizen.age_verified) {
    return { eligible: false, reason: 'Simulated age verification is incomplete.', requested_units: round2(req), usage };
  }
  if (req > usage.daily_remaining_units + 1e-9) {
    return {
      eligible: false,
      reason: `Exceeds daily demo policy allowance (${usage.daily_remaining_units.toFixed(2)} units remaining).`,
      requested_units: round2(req),
      usage,
    };
  }
  if (req > usage.weekly_remaining_units + 1e-9) {
    return {
      eligible: false,
      reason: `Exceeds weekly demo policy allowance (${usage.weekly_remaining_units.toFixed(2)} units remaining).`,
      requested_units: round2(req),
      usage,
    };
  }
  if (req > usage.monthly_remaining_units + 1e-9) {
    return {
      eligible: false,
      reason: `Exceeds monthly demo policy allowance (${usage.monthly_remaining_units.toFixed(2)} units remaining).`,
      requested_units: round2(req),
      usage,
    };
  }
  return { eligible: true, reason: 'Eligible within active demo policy limits.', requested_units: round2(req), usage };
}

export function recordTransaction(store, { actorUser, shop, citizen, items, occurredAt = new Date(), riskFlag = null }) {
  if (shop.owner_user_id !== actorUser.id) {
    const err = new Error('Shopkeeper can only record transactions for their own shop.');
    err.status = 400;
    throw err;
  }
  if (shop.status !== 'active') {
    const err = new Error(`Shop '${shop.shop_code}' is not active (status: ${shop.status}).`);
    err.status = 400;
    throw err;
  }
  if (!Array.isArray(items) || !items.length) {
    const err = new Error('Transaction must include at least one item.');
    err.status = 400;
    throw err;
  }

  const qtyByProduct = new Map();
  for (const line of items) {
    const qty = Number(line.quantity);
    const pid = Number(line.product_id);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 100) {
      const err = new Error('Item quantity must be a positive integer.');
      err.status = 400;
      throw err;
    }
    qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
  }

  const resolved = [];
  let totalVolumeMl = 0;
  let totalUnits = 0;
  let totalAmountInr = 0;

  for (const [productId, qty] of qtyByProduct.entries()) {
    const product = store.products.find((p) => p.id === productId);
    if (!product) {
      const err = new Error(`Product ID ${productId} not found.`);
      err.status = 400;
      throw err;
    }
    const inv = store.shopInventory.find((i) => i.shop_id === shop.id && i.product_id === productId);
    if (!inv || inv.quantity < qty) {
      const avail = inv ? inv.quantity : 0;
      const err = new Error(`Insufficient stock for '${product.name}' (available: ${avail}, requested: ${qty}).`);
      err.status = 409;
      throw err;
    }
    resolved.push([product, inv, qty]);
    totalVolumeMl += product.volume_ml * qty;
    totalUnits += product.standard_units * qty;
    totalAmountInr += product.unit_price_inr * qty;
  }

  totalUnits = round2(totalUnits);
  totalAmountInr = round2(totalAmountInr);

  const eligibility = checkPurchaseEligibility(store, citizen, totalUnits, occurredAt);
  if (!eligibility.eligible) {
    logAuditEvent(store, {
      action: 'transaction.blocked_policy_limit',
      targetType: 'shop',
      targetId: shop.shop_code,
      actorUser,
      summary: 'Purchase declined due to active demo policy limit or verification check',
      details: {
        shop_code: shop.shop_code,
        requested_units: totalUnits,
        reason: eligibility.reason,
        policy_version: eligibility.usage.effective_limits.policy_version,
      },
    });
    const err = new Error(eligibility.reason);
    err.status = 409;
    throw err;
  }

  const status = riskFlag ? 'flagged' : 'completed';
  const yyyymmdd = occurredAt.toISOString().slice(0, 10).replace(/-/g, '');
  const refSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const verSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();

  const txn = {
    id: store.seq.transaction++,
    reference_code: `TXN-${yyyymmdd}-${refSuffix}`,
    citizen_profile_id: citizen.id,
    shop_id: shop.id,
    total_volume_ml: totalVolumeMl,
    total_units: totalUnits,
    total_amount_inr: totalAmountInr,
    status,
    verification_ref: `SIM-VER-${verSuffix}`,
    latitude: shop.latitude,
    longitude: shop.longitude,
    district: shop.district,
    zone: shop.zone,
    flag_reason: riskFlag ? String(riskFlag.explanation_summary).slice(0, 255) : null,
    occurred_at: occurredAt.toISOString(),
    created_at: occurredAt.toISOString(),
    is_simulated: true,
  };
  store.transactions.push(txn);

  for (const [product, inv, qty] of resolved) {
    inv.quantity -= qty;
    inv.updated_at = occurredAt.toISOString();
    store.transactionItems.push({
      id: store.seq.transactionItem++,
      transaction_id: txn.id,
      product_id: product.id,
      quantity: qty,
      unit_volume_ml: product.volume_ml,
      unit_standard_units: product.standard_units,
      unit_price_inr: product.unit_price_inr,
    });
  }

  if (riskFlag) {
    store.riskAlerts.push({
      id: store.seq.riskAlert++,
      transaction_id: txn.id,
      citizen_profile_id: citizen.id,
      alert_type: riskFlag.alert_type,
      severity: riskFlag.severity,
      score: Math.round(Number(riskFlag.score) * 1000) / 1000,
      model_type: riskFlag.model_type,
      explanation_summary: riskFlag.explanation_summary,
      contributing_factors: [...(riskFlag.contributing_factors || [])],
      review_status: 'pending_review',
      reviewed_by_user_id: null,
      review_note: null,
      reviewed_at: null,
      created_at: occurredAt.toISOString(),
      is_simulated: true,
    });
  }

  logAuditEvent(store, {
    action: riskFlag ? 'transaction.flagged_for_review' : 'transaction.recorded',
    targetType: 'transaction',
    targetId: txn.reference_code,
    actorUser,
    summary: `Recorded simulated transaction ${txn.reference_code} (${status}, ${totalUnits.toFixed(2)} units)`,
    details: {
      shop_code: shop.shop_code,
      district: shop.district,
      zone: shop.zone,
      total_units: totalUnits,
      total_amount_inr: totalAmountInr,
      status,
      has_advisory_flag: Boolean(riskFlag),
    },
  });

  return txn;
}

export function getCitizenWellnessInsights(store, citizen, referenceTime = new Date()) {
  const behavior = analyzeCitizenBehavior(store, { citizenProfileId: citizen.id, referenceTime });
  const patternTags = [...behavior.pattern_tags];
  const usage = calculateUsage(store, citizen, referenceTime);
  if (usage.effective_limits.has_voluntary_override) {
    if (usage.weekly_remaining_units <= Math.max(2, usage.effective_limits.weekly_limit_units * 0.25)) {
      if (!patternTags.includes('approaching_voluntary_cap')) {
        patternTags.push('approaching_voluntary_cap');
      }
    }
  }
  const recommendations = recommendSupportResources(store, { citizen, patternTags });
  return { behavior, pattern_tags: patternTags, recommendations, is_diagnostic: false, is_simulated: true };
}

export function getHealthcareAreaAggregates(store, minCohortSize = config.healthcareMinCohortSize) {
  const citizenMap = new Map(store.citizenProfiles.map((c) => [c.id, c]));
  const buckets = new Map();

  for (const t of store.transactions) {
    if (!COUNTABLE_STATUSES.has(t.status)) continue;
    const c = citizenMap.get(t.citizen_profile_id);
    if (!c || !c.share_anonymised_trends) continue;
    const key = `${t.district}||${t.zone}||${c.age_band}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        district: t.district,
        zone: t.zone,
        age_band: c.age_band,
        citizens: new Set(),
        transaction_count: 0,
        total_units: 0,
      });
    }
    const b = buckets.get(key);
    b.citizens.add(c.id);
    b.transaction_count += 1;
    b.total_units += Number(t.total_units);
  }

  const results = [];
  for (const b of buckets.values()) {
    const cohortSize = b.citizens.size;
    if (cohortSize < minCohortSize) continue;
    results.push({
      district: b.district,
      zone: b.zone,
      age_band: b.age_band,
      cohort_size: cohortSize,
      transaction_count: b.transaction_count,
      total_units: round2(b.total_units),
      avg_units_per_transaction: round2(b.transaction_count ? b.total_units / b.transaction_count : 0),
      is_simulated: true,
    });
  }
  return results;
}
