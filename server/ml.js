import { COUNTABLE_STATUSES, createSeededRng } from './store.js';

const EARTH_RADIUS_KM = 6371.0;
const GEO_JUMP_MIN_DISTANCE_KM = 8.0;
const GEO_JUMP_WINDOW_MINUTES = 30.0;
const VELOCITY_MAX_TXNS_IN_WINDOW = 3;
const VELOCITY_WINDOW_MINUTES = 120.0;
const CROSS_DISTRICT_WINDOW_MINUTES = 120.0;
const ANOMALY_FLAG_THRESHOLD = 0.65;

const FEATURE_COLUMNS = [
  'total_units',
  'total_volume_ml',
  'total_amount_inr',
  'hour_of_day',
  'is_weekend',
  'ratio_vs_citizen_avg',
  'hours_since_prev_txn',
];

const MODEL_NAME = 'rf_demand_regressor_v1';

const TAG_TO_CATEGORIES = {
  upward_trend: [
    ['counselling', 'helpline'],
    'You are seeing this optional tip because recent simulated activity is above your earlier baseline.',
  ],
  frequent_recent_visits: [
    ['self_help', 'peer_support'],
    'You are seeing this optional tip because recent visits have been more frequent than usual.',
  ],
  weekend_concentration: [
    ['self_help', 'peer_support'],
    'You are seeing this optional tip because most recent simulated purchases occurred on weekends.',
  ],
  approaching_voluntary_cap: [
    ['self_help'],
    'You are seeing this optional tip because you are close to a voluntary personal cap you chose.',
  ],
};

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr) {
  if (!arr.length) return 0;
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((v) => (v - m) ** 2)));
}

function percentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const pos = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function clip(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function isWeekend(date) {
  const d = date.getUTCDay();
  return d === 5 || d === 6 || d === 0;
}

function pyWeekday(date) {
  // JS: Sun=0..Sat=6 -> Python: Mon=0..Sun=6
  return (date.getUTCDay() + 6) % 7;
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLambda = toRad(lon2 - lon1);
  const a = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function evaluateProxyRules(store, { citizenProfileId, shop, occurredAt, excludeTransactionId = null }) {
  const txTimeMs = occurredAt.getTime();
  const windowStartMs = txTimeMs - Math.max(VELOCITY_WINDOW_MINUTES, CROSS_DISTRICT_WINDOW_MINUTES) * 60 * 1000;

  const recentTxns = store.transactions
    .filter((t) => {
      if (t.citizen_profile_id !== citizenProfileId) return false;
      if (!COUNTABLE_STATUSES.has(t.status)) return false;
      if (excludeTransactionId !== null && t.id === excludeTransactionId) return false;
      const ms = new Date(t.occurred_at).getTime();
      return ms >= windowStartMs && ms <= txTimeMs;
    })
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  if (!recentTxns.length) return null;

  const factors = [];
  const summaryParts = [];
  let maxScore = 0;

  for (const prev of recentTxns) {
    const elapsedMin = Math.max(0, (txTimeMs - new Date(prev.occurred_at).getTime()) / 60000);
    const distanceKm = haversineKm(prev.latitude, prev.longitude, shop.latitude, shop.longitude);

    if (elapsedMin <= GEO_JUMP_WINDOW_MINUTES && distanceKm >= GEO_JUMP_MIN_DISTANCE_KM) {
      const score = Math.min(0.95, Math.round((0.72 + (distanceKm - GEO_JUMP_MIN_DISTANCE_KM) * 0.02) * 1000) / 1000);
      maxScore = Math.max(maxScore, score);
      summaryParts.push(`two purchases occurred ~${distanceKm.toFixed(1)} km apart within ${Math.round(elapsedMin)} minutes`);
      factors.push(`Cross-shop distance: ~${distanceKm.toFixed(1)} km (${prev.zone} to ${shop.zone})`);
      factors.push(`Elapsed time between purchases: ${Math.round(elapsedMin)} minutes`);
      factors.push(`Rule threshold: >=${GEO_JUMP_MIN_DISTANCE_KM} km within ${GEO_JUMP_WINDOW_MINUTES} minutes`);
      break;
    }

    if (prev.district !== shop.district && elapsedMin <= CROSS_DISTRICT_WINDOW_MINUTES) {
      maxScore = Math.max(maxScore, 0.78);
      summaryParts.push(
        `purchases occurred across different districts (${prev.district} and ${shop.district}) within ${Math.round(elapsedMin)} minutes`
      );
      factors.push(`District change: ${prev.district} -> ${shop.district}`);
      factors.push(`Elapsed time: ${Math.round(elapsedMin)} minutes`);
      factors.push(`Rule threshold: different districts within ${CROSS_DISTRICT_WINDOW_MINUTES} minutes`);
      break;
    }
  }

  const inVelocity = recentTxns.filter(
    (t) => (txTimeMs - new Date(t.occurred_at).getTime()) / 60000 <= VELOCITY_WINDOW_MINUTES
  );
  const totalRecentCount = inVelocity.length + 1;
  if (totalRecentCount >= VELOCITY_MAX_TXNS_IN_WINDOW) {
    const velocityScore = Math.min(0.9, Math.round((0.66 + (totalRecentCount - VELOCITY_MAX_TXNS_IN_WINDOW) * 0.08) * 1000) / 1000);
    maxScore = Math.max(maxScore, velocityScore);
    summaryParts.push(`${totalRecentCount} purchases recorded within ${VELOCITY_WINDOW_MINUTES} minutes`);
    factors.push(`Purchase velocity: ${totalRecentCount} purchases in ${VELOCITY_WINDOW_MINUTES} minutes`);
    factors.push(`Rule threshold: >=${VELOCITY_MAX_TXNS_IN_WINDOW} purchases in ${VELOCITY_WINDOW_MINUTES} minutes`);
  }

  if (!summaryParts.length) return null;

  factors.push('Advisory rule-based flag only; no automatic restriction applied.');
  return {
    alert_type: 'proxy_suspected',
    severity: maxScore >= 0.85 ? 'high' : 'medium',
    score: Math.round(maxScore * 1000) / 1000,
    model_type: 'rule_based',
    explanation_summary: `Flagged for human review (rule-based): ${summaryParts.join('; ')}.`.slice(0, 500),
    contributing_factors: factors,
  };
}

// --- Pure-JS Isolation Forest ---
function buildIsoTree(rows, cols, rng, depth, maxDepth) {
  if (rows.length <= 1 || depth >= maxDepth) {
    return { leaf: true, size: rows.length };
  }
  const col = cols[Math.floor(rng() * cols.length)];
  let min = Infinity;
  let max = -Infinity;
  for (const r of rows) {
    const v = r[col];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (max <= min) return { leaf: true, size: rows.length };
  const split = min + rng() * (max - min);
  const left = [];
  const right = [];
  for (const r of rows) {
    if (r[col] < split) left.push(r);
    else right.push(r);
  }
  return {
    leaf: false,
    col,
    split,
    left: buildIsoTree(left, cols, rng, depth + 1, maxDepth),
    right: buildIsoTree(right, cols, rng, depth + 1, maxDepth),
  };
}

function cFactor(n) {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  return 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n;
}

function pathLength(node, row, depth) {
  if (node.leaf) return depth + cFactor(node.size);
  return row[node.col] < node.split
    ? pathLength(node.left, row, depth + 1)
    : pathLength(node.right, row, depth + 1);
}

function buildFeatureRows(transactions) {
  const ordered = [...transactions].sort((a, b) => {
    if (a.citizen_profile_id !== b.citizen_profile_id) return a.citizen_profile_id - b.citizen_profile_id;
    return new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime();
  });
  const totals = new Map();
  const lastTime = new Map();
  return ordered.map((t) => {
    const cid = t.citizen_profile_id;
    const ts = new Date(t.occurred_at);
    const prior = totals.get(cid) || [];
    const avg = prior.length ? mean(prior) : t.total_units;
    const ratio = t.total_units / Math.max(avg, 0.5);
    const prevTs = lastTime.get(cid);
    const hoursSince = prevTs ? clip((ts.getTime() - prevTs.getTime()) / 3600000, 0, 720) : 168;

    prior.push(t.total_units);
    totals.set(cid, prior);
    lastTime.set(cid, ts);

    return {
      total_units: Number(t.total_units),
      total_volume_ml: Number(t.total_volume_ml),
      total_amount_inr: Number(t.total_amount_inr),
      hour_of_day: ts.getUTCHours() + ts.getUTCMinutes() / 60,
      is_weekend: isWeekend(ts) ? 1 : 0,
      ratio_vs_citizen_avg: Math.round(ratio * 1000) / 1000,
      hours_since_prev_txn: Math.round(hoursSince * 100) / 100,
    };
  });
}

export function trainAnomalyModel(store) {
  const txns = store.transactions.filter((t) => COUNTABLE_STATUSES.has(t.status));
  const rows = buildFeatureRows(txns);
  if (rows.length < 25) return null;

  const rng = createSeededRng(42);
  const sampleSize = Math.min(256, rows.length);
  const maxDepth = Math.ceil(Math.log2(sampleSize));
  const nTrees = 60;
  const trees = [];
  for (let i = 0; i < nTrees; i += 1) {
    const sample = [];
    for (let j = 0; j < sampleSize; j += 1) {
      sample.push(rows[Math.floor(rng() * rows.length)]);
    }
    trees.push(buildIsoTree(sample, FEATURE_COLUMNS, rng, 0, maxDepth));
  }

  const cNorm = cFactor(sampleSize);
  const rawScore = (row) => {
    const avgLen = mean(trees.map((tree) => pathLength(tree, row, 0)));
    return Math.pow(2, -avgLen / Math.max(cNorm, 1e-6));
  };

  const scores = rows.map(rawScore);
  const scoreMin = percentile(scores, 5);
  let scoreMax = percentile(scores, 99);
  if (scoreMax <= scoreMin) scoreMax = scoreMin + 0.1;

  const baselineStats = {};
  for (const col of FEATURE_COLUMNS) {
    const vals = rows.map((r) => r[col]);
    baselineStats[col] = {
      mean: Math.round(mean(vals) * 1000) / 1000,
      std: Math.round((std(vals) || 1) * 1000) / 1000,
      p95: Math.round(percentile(vals, 95) * 1000) / 1000,
    };
  }

  const bundle = {
    trees,
    cNorm,
    scoreMin,
    scoreMax,
    baselineStats,
    trainedSamples: rows.length,
    trainedAt: new Date().toISOString(),
    modelType: 'ml_isolation_forest',
  };
  store.mlState.anomalyModel = bundle;
  return {
    model_type: 'ml_isolation_forest',
    trained_samples: rows.length,
    is_simulated: true,
  };
}

export function scoreTransactionAnomaly(store, { citizenProfileId, totalUnits, totalVolumeMl, totalAmountInr, occurredAt, excludeTransactionId = null }) {
  const bundle = store.mlState.anomalyModel;
  if (!bundle) {
    return { available: false, score: 0, is_anomalous: false, flag: null, model_type: 'ml_isolation_forest', is_simulated: true };
  }

  const tsMs = occurredAt.getTime();
  const prior = store.transactions
    .filter((t) => {
      if (t.citizen_profile_id !== citizenProfileId) return false;
      if (!COUNTABLE_STATUSES.has(t.status)) return false;
      if (excludeTransactionId !== null && t.id === excludeTransactionId) return false;
      return new Date(t.occurred_at).getTime() < tsMs;
    })
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
    .slice(0, 30);

  const avgUnits = prior.length ? mean(prior.map((t) => t.total_units)) : totalUnits;
  const hoursSince = prior.length ? clip((tsMs - new Date(prior[0].occurred_at).getTime()) / 3600000, 0, 720) : 168;

  const features = {
    total_units: Number(totalUnits),
    total_volume_ml: Number(totalVolumeMl),
    total_amount_inr: Number(totalAmountInr),
    hour_of_day: occurredAt.getUTCHours() + occurredAt.getUTCMinutes() / 60,
    is_weekend: isWeekend(occurredAt) ? 1 : 0,
    ratio_vs_citizen_avg: Math.round((totalUnits / Math.max(avgUnits, 0.5)) * 1000) / 1000,
    hours_since_prev_txn: Math.round(hoursSince * 100) / 100,
  };

  const avgLen = mean(bundle.trees.map((tree) => pathLength(tree, features, 0)));
  const raw = Math.pow(2, -avgLen / Math.max(bundle.cNorm, 1e-6));
  const score = Math.round(clip((raw - bundle.scoreMin) / (bundle.scoreMax - bundle.scoreMin), 0, 1) * 1000) / 1000;
  const isAnomalous = score >= ANOMALY_FLAG_THRESHOLD;

  let flag = null;
  if (isAnomalous) {
    const factors = [];
    const bs = bundle.baselineStats;
    if (features.total_units >= Math.max(bs.total_units.p95, bs.total_units.mean * 1.6)) {
      factors.push(
        `Purchase size (${Math.round(features.total_units * 30)} ml eq.) is well above the simulated average (${Math.round(bs.total_units.mean * 30)} ml eq.).`
      );
    }
    if (features.ratio_vs_citizen_avg >= 1.8) {
      factors.push(`Purchase is ${features.ratio_vs_citizen_avg.toFixed(1)}x higher than this account's recent typical visit.`);
    }
    const hr = occurredAt.getUTCHours();
    if (hr >= 22 || hr < 10) {
      const hh = String(hr).padStart(2, '0');
      const mm = String(occurredAt.getUTCMinutes()).padStart(2, '0');
      factors.push(`Uncommon purchase hour: ${hh}:${mm} UTC.`);
    }
    if (features.total_amount_inr >= bs.total_amount_inr.p95) {
      factors.push(
        `Transaction amount (INR ${Math.round(features.total_amount_inr)}) exceeds the 95th percentile of simulated sales (INR ${Math.round(bs.total_amount_inr.p95)}).`
      );
    }
    if (features.hours_since_prev_txn <= 6) {
      factors.push(`Short interval since previous purchase: ${features.hours_since_prev_txn.toFixed(1)} hours.`);
    }
    if (!factors.length) {
      factors.push('Combined purchase pattern differs slightly from typical simulated baseline.');
    }
    factors.push('Flagged by transparent unusual-amount baseline rules (simulated data); pending human review.');

    flag = {
      alert_type: 'anomaly',
      severity: score >= 0.85 ? 'high' : 'medium',
      score: null,
      model_type: 'unusual_amount_rule',
      explanation_summary: `Unusual purchase pattern flagged for human review: ${factors[0]}`.slice(0, 500),
      contributing_factors: factors,
    };
  }

  return {
    available: true,
    score,
    is_anomalous: isAnomalous,
    features,
    flag,
    model_type: 'ml_isolation_forest',
    is_simulated: true,
  };
}

export function evaluatePurchaseRisk(store, params) {
  const proxyFlag = evaluateProxyRules(store, params);
  const anomaly = scoreTransactionAnomaly(store, params);
  const candidates = [proxyFlag, anomaly.flag].filter(Boolean);
  const primaryFlag = candidates.length ? candidates.reduce((best, cur) => (cur.score > best.score ? cur : best)) : null;
  return {
    primary_flag: primaryFlag,
    proxy_flag: proxyFlag,
    anomaly,
    non_blocking: true,
    is_simulated: true,
  };
}

export function analyzeCitizenBehavior(store, { citizenProfileId, referenceTime = new Date() }) {
  const nowMs = referenceTime.getTime();
  const recentStartMs = nowMs - 14 * 86400 * 1000;
  const baselineStartMs = recentStartMs - 60 * 86400 * 1000;

  const txns = store.transactions.filter((t) => {
    if (t.citizen_profile_id !== citizenProfileId) return false;
    if (!COUNTABLE_STATUSES.has(t.status)) return false;
    const ms = new Date(t.occurred_at).getTime();
    return ms >= baselineStartMs && ms <= nowMs;
  });

  const recent = txns.filter((t) => new Date(t.occurred_at).getTime() >= recentStartMs);
  const baseline = txns.filter((t) => new Date(t.occurred_at).getTime() < recentStartMs);

  const recentUnits = Math.round(recent.reduce((a, t) => a + t.total_units, 0) * 100) / 100;
  const baselineTotal = baseline.reduce((a, t) => a + t.total_units, 0);
  const baseline14dAvg = baseline.length ? Math.round(baselineTotal * (14 / 60) * 100) / 100 : 0;

  const recentFreq = recent.length;
  const baseline14dFreq = baseline.length ? Math.round(baseline.length * (14 / 60) * 100) / 100 : 0;

  const pctChangeUnits =
    baseline14dAvg > 0
      ? Math.round(((recentUnits - baseline14dAvg) / baseline14dAvg) * 1000) / 10
      : recentUnits > 0
        ? 100
        : 0;

  const weekdayRecent = recent.filter((t) => pyWeekday(new Date(t.occurred_at)) < 4).length;
  const weekendRecent = recent.length - weekdayRecent;
  const weekendShare = recent.length ? Math.round((weekendRecent / recent.length) * 1000) / 10 : 0;

  const patternTags = [];
  if (recentUnits >= 6 && (pctChangeUnits >= 40 || recentFreq >= Math.max(4, Math.floor(baseline14dFreq * 1.8) + 1))) {
    patternTags.push('upward_trend');
  }
  if (recentFreq >= 5 && recentUnits >= 6) {
    patternTags.push('frequent_recent_visits');
  }
  if (recent.length >= 3 && weekendShare >= 65) {
    patternTags.push('weekend_concentration');
  }
  if (weekdayRecent >= 4) {
    patternTags.push('weekday_spillover');
  }

  let score = 0;
  const factors = [];
  if (patternTags.includes('upward_trend')) {
    score += 0.4;
    factors.push(
      `Recent 14-day total (${Math.round(recentUnits * 30)} ml eq.) is higher than the prior 60-day 14-day average (${Math.round(baseline14dAvg * 30)} ml eq.).`
    );
  }
  if (patternTags.includes('frequent_recent_visits')) {
    score += 0.3;
    factors.push(`${recentFreq} visits recorded in the last 14 days (baseline average: ${baseline14dFreq.toFixed(1)}).`);
  }
  if (patternTags.includes('weekday_spillover')) {
    score += 0.15;
    factors.push(`${weekdayRecent} recent visits occurred on weekdays (Mon–Thu).`);
  }

  score = Math.min(0.95, Math.round(score * 1000) / 1000);
  let earlyWarningFlag = null;
  if (score >= 0.4) {
    factors.push('Informational check-in only: not a medical assessment, diagnosis, or penalty.');
    earlyWarningFlag = {
      alert_type: 'early_warning',
      severity: score >= 0.65 ? 'medium' : 'low',
      score,
      model_type: 'statistical_baseline',
      explanation_summary:
        'Optional wellness notice: recent simulated purchasing activity is higher than your prior baseline. Confidential support resources are available if helpful.',
      contributing_factors: factors,
    };
  }

  return {
    recent_14d_units: recentUnits,
    baseline_14d_avg_units: baseline14dAvg,
    percent_change_units: pctChangeUnits,
    recent_14d_count: recentFreq,
    baseline_14d_avg_count: baseline14dFreq,
    weekend_share_percent: weekendShare,
    pattern_tags: patternTags,
    early_warning_flag: earlyWarningFlag,
    is_diagnostic: false,
    is_simulated: true,
  };
}

export function recommendSupportResources(store, { citizen, patternTags, limit = 3 }) {
  if (!citizen.support_prompts_enabled || limit <= 0) return [];
  const active = store.supportResources.filter((r) => r.is_active);
  if (!active.length) return [];

  const preferred = [...active].sort((a, b) => {
    const pa = a.district === citizen.district || a.district === 'All Karnataka' ? 0 : 1;
    const pb = b.district === citizen.district || b.district === 'All Karnataka' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return a.id - b.id;
  });

  const recs = [];
  const seen = new Set();
  for (const tag of patternTags) {
    const mapping = TAG_TO_CATEGORIES[tag];
    if (!mapping) continue;
    const [categories, reason] = mapping;
    for (const res of preferred) {
      if (seen.has(res.id) || !categories.includes(res.category)) continue;
      recs.push({
        resource_id: res.id,
        title: res.title,
        category: res.category,
        district: res.district,
        description: res.description,
        contact_info: res.contact_info,
        why_shown: reason,
        is_voluntary: true,
        is_simulated: res.is_simulated,
      });
      seen.add(res.id);
      if (recs.length >= limit) return recs;
    }
  }

  if (!recs.length) {
    const selfHelp = preferred.find((r) => r.category === 'self_help');
    if (selfHelp) {
      recs.push({
        resource_id: selfHelp.id,
        title: selfHelp.title,
        category: selfHelp.category,
        district: selfHelp.district,
        description: selfHelp.description,
        contact_info: selfHelp.contact_info,
        why_shown: 'General optional wellness resource available to all citizens.',
        is_voluntary: true,
        is_simulated: selfHelp.is_simulated,
      });
    }
  }
  return recs;
}

export function trainAndGenerateForecasts(store, { horizonDays = 14 } = {}) {
  const countable = store.transactions.filter((t) => COUNTABLE_STATUSES.has(t.status));
  if (!countable.length) {
    throw new Error('No transaction history available to train demand forecasting model.');
  }

  // Build daily totals per (district, zone)
  const zoneMap = new Map();
  let minDateMs = Infinity;
  let maxDateMs = -Infinity;
  for (const t of countable) {
    const dStr = isoDate(new Date(t.occurred_at));
    const ms = Date.parse(`${dStr}T00:00:00.000Z`);
    if (ms < minDateMs) minDateMs = ms;
    if (ms > maxDateMs) maxDateMs = ms;
    const key = `${t.district}||${t.zone}`;
    if (!zoneMap.has(key)) zoneMap.set(key, { district: t.district, zone: t.zone, byDate: new Map() });
    const entry = zoneMap.get(key);
    entry.byDate.set(dStr, (entry.byDate.get(dStr) || 0) + Number(t.total_units));
  }

  const allDates = [];
  for (let ms = minDateMs; ms <= maxDateMs; ms += 86400 * 1000) {
    allDates.push(new Date(ms));
  }
  if (allDates.length < 15) {
    throw new Error(`Need at least 15 days of history for forecasting (found ${allDates.length}).`);
  }

  const holdoutDays = Math.max(5, Math.min(14, Math.floor(allDates.length / 5)));
  const splitIdx = allDates.length - holdoutDays;
  const absErrors = [];
  const sqErrors = [];
  const residuals = [];

  const nowIso = new Date().toISOString();
  const maxHistMs = allDates[allDates.length - 1].getTime();

  // Seasonal weekday/weekend + trailing 7d weighted baseline with holdout evaluation
  const zoneModels = [];
  for (const entry of zoneMap.values()) {
    const series = allDates.map((d) => entry.byDate.get(isoDate(d)) || 0);
    const trainSeries = series.slice(0, splitIdx);
    const trainDates = allDates.slice(0, splitIdx);

    const dowMeans = Array(7).fill(0);
    const dowCounts = Array(7).fill(0);
    for (let i = 0; i < trainSeries.length; i += 1) {
      const wd = pyWeekday(trainDates[i]);
      dowMeans[wd] += trainSeries[i];
      dowCounts[wd] += 1;
    }
    const overallTrainMean = mean(trainSeries);
    for (let wd = 0; wd < 7; wd += 1) {
      dowMeans[wd] = dowCounts[wd] ? dowMeans[wd] / dowCounts[wd] : overallTrainMean;
    }

    const hist = [...trainSeries];
    for (let i = splitIdx; i < series.length; i += 1) {
      const wd = pyWeekday(allDates[i]);
      const roll7 = mean(hist.slice(-7));
      const lag7 = hist.length >= 7 ? hist[hist.length - 7] : roll7;
      const pred = Math.max(0, 0.45 * dowMeans[wd] + 0.35 * roll7 + 0.2 * lag7);
      const err = series[i] - pred;
      absErrors.push(Math.abs(err));
      sqErrors.push(err * err);
      residuals.push(err);
      hist.push(series[i]);
    }

    // Refit on full series for forward forecast
    const fullDow = Array(7).fill(0);
    const fullCounts = Array(7).fill(0);
    for (let i = 0; i < series.length; i += 1) {
      const wd = pyWeekday(allDates[i]);
      fullDow[wd] += series[i];
      fullCounts[wd] += 1;
    }
    const overallMean = mean(series);
    for (let wd = 0; wd < 7; wd += 1) {
      fullDow[wd] = fullCounts[wd] ? fullDow[wd] / fullCounts[wd] : overallMean;
    }
    zoneModels.push({ district: entry.district, zone: entry.zone, series, fullDow });
  }

  const mae = Math.round(mean(absErrors) * 1000) / 1000;
  const rmse = Math.round(Math.sqrt(mean(sqErrors)) * 1000) / 1000;
  const bandHalfWidth = Math.max(0.5, Math.round(1.28 * std(residuals) * 100) / 100);

  let forecastsWritten = 0;
  for (const zm of zoneModels) {
    const history = [...zm.series];
    for (let step = 1; step <= horizonDays; step += 1) {
      const fDate = new Date(maxHistMs + step * 86400 * 1000);
      const fDateStr = isoDate(fDate);
      const wd = pyWeekday(fDate);
      const roll7 = mean(history.slice(-7));
      const lag7 = history.length >= 7 ? history[history.length - 7] : roll7;
      const pred = Math.round(Math.max(0, 0.45 * zm.fullDow[wd] + 0.35 * roll7 + 0.2 * lag7) * 100) / 100;
      const lower = Math.round(Math.max(0, pred - bandHalfWidth) * 100) / 100;
      const upper = Math.round(Math.max(pred, pred + bandHalfWidth) * 100) / 100;
      history.push(pred);

      const existing = store.demandForecasts.find(
        (f) =>
          f.district === zm.district &&
          f.zone === zm.zone &&
          f.forecast_date === fDateStr &&
          f.model_name === MODEL_NAME
      );
      if (existing) {
        existing.predicted_units = pred;
        existing.lower_bound_units = lower;
        existing.upper_bound_units = upper;
        existing.is_simulated = true;
        existing.generated_at = nowIso;
      } else {
        store.demandForecasts.push({
          id: store.seq.demandForecast++,
          district: zm.district,
          zone: zm.zone,
          forecast_date: fDateStr,
          predicted_units: pred,
          lower_bound_units: lower,
          upper_bound_units: upper,
          model_name: MODEL_NAME,
          is_simulated: true,
          generated_at: nowIso,
        });
      }
      forecastsWritten += 1;
    }
  }

  const meta = {
    model_name: MODEL_NAME,
    horizon_days: horizonDays,
    forecasts_written: forecastsWritten,
    holdout_days: holdoutDays,
    mae_simulated: mae,
    rmse_simulated: rmse,
    disclaimer: 'Demo model backtest metrics on fictional simulated data only.',
    is_simulated: true,
  };
  store.mlState.forecastMeta = meta;
  return meta;
}

export function trainAllModels(store, horizonDays = 14) {
  const anomaly = trainAnomalyModel(store);
  const forecast = trainAndGenerateForecasts(store, { horizonDays });
  return { anomaly, forecast, is_simulated: true };
}
