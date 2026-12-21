import crypto from 'node:crypto';
import { logAuditEvent } from './store.js';

// Aligned to Indian retail bottle sizes (internal `units` field kept untouched; 1.0 u = 30 ml spirits eq., 42.8% ABV)
const INITIAL_QUOTA = {
  token: 'CTK-89F2-BLR',
  dailyCap: 6.0, // 180 ml (1 × 180 ml Quarter)
  dailyUsed: 3.0, // 90 ml used -> 90 ml remaining (Fits: 1 x 90 ml nip OR 1 x 650 ml mild beer)
  weeklyCap: 18.0, // 540 ml (3 × 180 ml Quarters)
  weeklyUsed: 8.13, // 244 ml used -> 296 ml remaining
  monthlyCap: 60.0, // 1,800 ml (10 × 180 ml Quarters)
  monthlyUsed: 34.62, // 1,039 ml used -> 761 ml remaining (matches seeded 30d feed)
  policyDefaults: { daily: 6.0, weekly: 18.0, monthly: 60.0 },
  voluntaryCapActive: false,
};

function round2(val) {
  return Math.round(Number(val) * 100) / 100;
}

function toMl(units) {
  return Math.round(Number(units || 0) * 30);
}

function minsAgo(m) {
  return new Date(Date.now() - Number(m) * 60 * 1000).toISOString();
}

function makeInitialOvseState() {
  const istToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const datePart = istToday.replace(/-/g, '');
  const atIst = (hh, mm) => new Date(`${istToday}T${hh}:${mm}:00+05:30`).toISOString();

  return {
    terminalId: 'TRM-IND-01',
    shopName: 'Indiranagar Heritage Spirits (Demo)',
    shopLocation: 'Indiranagar, Bengaluru',
    quota: { ...INITIAL_QUOTA },
    processedIdempotencyKeys: {},
    zeroStorageCounters: {
      photosStored: 0,
      idNumbersStored: 0,
      rawDobsStored: 0,
    },
    salesHistory: [
      {
        id: 'sale-seed-1',
        timestamp: atIst('13', '15'),
        ref: `TXN-SIM-${datePart}-9041`,
        token: 'CTK-89F2-BLR',
        method: 'OVSE-App',
        units: 3.0,
        pack_label: '90 ml Spirits (Nip)',
        status: 'Completed',
        proxyAlert: false,
      },
      {
        id: 'sale-seed-2',
        timestamp: atIst('14', '40'),
        ref: `TXN-SIM-${datePart}-9038`,
        token: 'CTK-41C7-BLR',
        method: 'OVSE-PrintQR',
        units: 2.53,
        pack_label: '650 ml Mild Beer (76 ml eq.)',
        status: 'Completed',
        proxyAlert: false,
      },
      {
        id: 'sale-seed-3',
        timestamp: atIst('16', '05'),
        ref: `TXN-SIM-${datePart}-9033`,
        token: 'Unlinked (Alt ID)',
        method: 'Manual-AltID',
        units: 1.3,
        pack_label: '330 ml Mild Beer (39 ml eq.)',
        status: 'Alt ID (Unlinked)',
        altIdType: 'Driving License',
        proxyAlert: false,
      },
      {
        id: 'sale-seed-4',
        timestamp: atIst('17', '30'),
        ref: `TXN-SIM-${datePart}-9027`,
        token: 'CTK-7D18-BLR',
        method: 'OVSE-App',
        units: 6.0,
        pack_label: '180 ml Spirits (Quarter)',
        status: 'Flagged (Review)',
        proxyAlert: true,
      },
      {
        id: 'sale-seed-5',
        timestamp: atIst('18', '50'),
        ref: `TXN-SIM-${datePart}-9022`,
        token: 'CTK-52A4-BLR',
        method: 'OVSE-PrintQR',
        units: 3.1,
        pack_label: '500 ml Strong Beer (93 ml eq.)',
        status: 'Completed',
        proxyAlert: false,
      },
    ],
    verificationLogs: [
      {
        id: 'vlog-seed-1',
        timestamp: atIst('13', '15'),
        terminalId: 'TRM-IND-01',
        method: 'OVSE-App',
        outcome: 'Pass',
        note: '21+ confirmed in RAM; photo & DOB discarded (0 bytes stored).',
      },
      {
        id: 'vlog-seed-2',
        timestamp: atIst('14', '10'),
        terminalId: 'TRM-IND-01',
        method: 'OVSE-App',
        outcome: 'Minor Blocked',
        note: 'Selective-disclosure credential reported Under 21; sale blocked.',
      },
      {
        id: 'vlog-seed-3',
        timestamp: atIst('14', '40'),
        terminalId: 'TRM-IND-01',
        method: 'OVSE-PrintQR',
        outcome: 'Pass',
        note: 'Signed Secure QR validated offline; unified token resolved in RAM.',
      },
      {
        id: 'vlog-seed-4',
        timestamp: atIst('16', '55'),
        terminalId: 'TRM-IND-01',
        method: 'OVSE-App',
        outcome: 'Liveness Fail',
        note: 'Presentation spoof suspected in RAM; frame discarded immediately.',
      },
      {
        id: 'vlog-seed-5',
        timestamp: minsAgo(142),
        terminalId: 'TRM-IND-01',
        method: 'Manual-AltID',
        outcome: 'Alt-ID Fallback',
        note: 'Visual age check logged (Driving License); quota not unified.',
      },
      {
        id: 'vlog-seed-6',
        timestamp: minsAgo(195),
        terminalId: 'TRM-IND-01',
        method: 'OVSE-PrintQR',
        outcome: 'Uncertain Retry',
        note: 'Dim lighting detected during face match; clerk instructed to retry.',
      },
      {
        id: 'vlog-seed-7',
        timestamp: minsAgo(265),
        terminalId: 'TRM-IND-01',
        method: 'None',
        outcome: 'No ID Blocked',
        note: 'No valid credential presented; terminal remained locked.',
      },
      {
        id: 'vlog-seed-8',
        timestamp: minsAgo(310),
        terminalId: 'TRM-IND-01',
        method: 'OVSE-PrintQR',
        outcome: 'Pass',
        note: 'Offline Secure QR matched in RAM (0 bytes retained).',
      },
    ],
  };
}

function getQuotaSnapshot(q) {
  return {
    token: q.token,
    daily_cap: round2(q.dailyCap),
    daily_used: round2(q.dailyUsed),
    daily_remaining: round2(Math.max(0, q.dailyCap - q.dailyUsed)),
    weekly_cap: round2(q.weeklyCap),
    weekly_used: round2(q.weeklyUsed),
    weekly_remaining: round2(Math.max(0, q.weeklyCap - q.weeklyUsed)),
    monthly_cap: round2(q.monthlyCap),
    monthly_used: round2(q.monthlyUsed),
    monthly_remaining: round2(Math.max(0, q.monthlyCap - q.monthlyUsed)),
    policy_defaults: q.policyDefaults,
    voluntary_cap_active: q.voluntaryCapActive,
  };
}

function computeSummary(ovse) {
  const logs = ovse.verificationLogs;
  const sales = ovse.salesHistory;

  const verifiedToday = logs.filter((l) => l.outcome === 'Pass' || l.outcome === 'Alt-ID Fallback').length;
  const minorsBlocked = logs.filter((l) => l.outcome === 'Minor Blocked').length;
  const mismatchesBlocked = logs.filter(
    (l) => l.outcome === 'Mismatch' || l.outcome === 'Liveness Fail'
  ).length;
  const altIdFallbacks = logs.filter((l) => l.outcome === 'Alt-ID Fallback').length;

  const methodSplit = {
    app: sales.filter((s) => s.method === 'OVSE-App').length,
    printQr: sales.filter((s) => s.method === 'OVSE-PrintQR').length,
    altId: sales.filter((s) => s.method === 'Manual-AltID').length,
  };

  return {
    verifiedToday,
    minorsBlocked,
    mismatchesBlocked,
    altIdFallbacks,
    photosStored: 0,
    methodSplit,
  };
}

function ensureOvse(store) {
  if (!store.ovse) {
    store.ovse = makeInitialOvseState();
  }
  if (!store.ovse.processedIdempotencyKeys) {
    store.ovse.processedIdempotencyKeys = {};
  }
  return store.ovse;
}

const VALID_METHODS = new Set(['OVSE-App', 'OVSE-PrintQR', 'Manual-AltID', 'None']);
const VALID_OUTCOMES = new Set([
  'Pass',
  'Minor Blocked',
  'Mismatch',
  'Liveness Fail',
  'Uncertain Retry',
  'Alt-ID Fallback',
  'No ID Blocked',
]);

export function registerOvseRoutes(router, store, requireRoles) {
  router.get('/shopkeeper/ovse/state', requireRoles('shopkeeper'), (_req, res) => {
    const ovse = ensureOvse(store);
    return res.json({
      terminal_id: ovse.terminalId,
      shop_name: ovse.shopName,
      shop_location: ovse.shopLocation,
      quota: getQuotaSnapshot(ovse.quota),
      zero_storage_counters: {
        photos_stored: 0,
        id_numbers_stored: 0,
        raw_dobs_stored: 0,
      },
      summary: computeSummary(ovse),
      sales_history: ovse.salesHistory.slice(0, 100),
      verification_logs: ovse.verificationLogs.slice(0, 150),
      is_simulated: true,
    });
  });

  router.post('/shopkeeper/ovse/logs', requireRoles('shopkeeper'), (req, res) => {
    const ovse = ensureOvse(store);
    const method = VALID_METHODS.has(req.body?.method) ? req.body.method : 'None';
    const outcome = VALID_OUTCOMES.has(req.body?.outcome) ? req.body.outcome : null;
    if (!outcome) {
      return res.status(400).json({ detail: 'Invalid verification outcome.' });
    }
    const rawNote = String(req.body?.note || '').trim().slice(0, 220);
    // Reject any accidental 12-digit numeric string (Aadhaar-like pattern)
    const safeNote = rawNote.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[redacted]');

    const entry = {
      id: `vlog-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      terminalId: ovse.terminalId,
      method,
      outcome,
      note: safeNote || 'Zero-storage verification event recorded.',
    };
    ovse.verificationLogs.unshift(entry);
    if (ovse.verificationLogs.length > 250) {
      ovse.verificationLogs.length = 250;
    }

    return res.status(201).json({
      entry,
      summary: computeSummary(ovse),
      zero_storage_counters: { photos_stored: 0, id_numbers_stored: 0, raw_dobs_stored: 0 },
    });
  });

  router.post('/shopkeeper/ovse/authorize', requireRoles('shopkeeper'), (req, res) => {
    const ovse = ensureOvse(store);
    const method = String(req.body?.method || '');
    const units = round2(req.body?.units);
    const mlEq = toMl(units);
    const packLabel = req.body?.pack_label ? String(req.body.pack_label).slice(0, 80) : `${mlEq} ml spirits eq.`;
    const proxyAlert = Boolean(req.body?.proxy_alert);
    const altIdType = req.body?.alt_id_type ? String(req.body.alt_id_type).slice(0, 40) : null;
    const isOfflineSync = Boolean(req.body?.offline_sync);
    const idempotencyKey = req.body?.idempotency_key
      ? String(req.body.idempotency_key).trim().slice(0, 64)
      : null;

    // Idempotency check: skip duplicate queued offline receipts
    if (idempotencyKey && ovse.processedIdempotencyKeys[idempotencyKey]) {
      const existingSale = ovse.processedIdempotencyKeys[idempotencyKey];
      return res.status(200).json({
        duplicate_skipped: true,
        sale: existingSale,
        quota: getQuotaSnapshot(ovse.quota),
        summary: computeSummary(ovse),
        sales_history: ovse.salesHistory.slice(0, 100),
        verification_logs: ovse.verificationLogs.slice(0, 150),
        zero_storage_counters: { photos_stored: 0, id_numbers_stored: 0, raw_dobs_stored: 0 },
      });
    }

    const isAltId = method === 'Manual-AltID';
    const eventDailyCapRaw = req.body?.event_daily_cap;
    const eventRefId = req.body?.event_ref_id ? String(req.body.event_ref_id).slice(0, 32) : null;
    const hasEventBoost =
      !isAltId &&
      Number.isFinite(Number(eventDailyCapRaw)) &&
      Number(eventDailyCapRaw) > ovse.quota.dailyCap &&
      Number(eventDailyCapRaw) <= 60;
    const activeEventCap = hasEventBoost ? round2(eventDailyCapRaw) : null;

    if (!['OVSE-App', 'OVSE-PrintQR', 'Manual-AltID'].includes(method)) {
      return res.status(400).json({ detail: 'Unsupported verification method.' });
    }
    if (!Number.isFinite(units) || units <= 0 || units > (hasEventBoost ? 60 : 35)) {
      return res.status(400).json({
        detail: hasEventBoost
          ? 'Requested volume must be between 15 ml and 1,800 ml eq.'
          : 'Requested volume must be between 15 ml and 1,050 ml eq.',
      });
    }

    let concurrentOverage = false;
    let overageReason = '';

    if (isAltId) {
      if (units > 3.05 && !isOfflineSync) {
        return res.status(400).json({ detail: 'Manual Alt-ID fallback demo is capped at 90 ml eq. per sale.' });
      }
      if (units > 3.05 && isOfflineSync) {
        concurrentOverage = true;
        overageReason = 'Offline Alt-ID sale exceeded 90 ml eq. demo cap; flagged for human review.';
      }
    } else {
      const snap = getQuotaSnapshot(ovse.quota);
      const effectiveDailyRemaining = hasEventBoost
        ? round2(Math.max(0, activeEventCap - snap.daily_used))
        : snap.daily_remaining;
      if (units > effectiveDailyRemaining + 0.05) {
        if (isOfflineSync) {
          concurrentOverage = true;
          overageReason = `Offline sync overage: ${mlEq} ml eq. exceeded remaining ${toMl(effectiveDailyRemaining)} ml daily allowance; flagged for Govt Admin review.`;
        } else {
          return res.status(409).json({
            detail: hasEventBoost
              ? `Exceeds approved 1-day event remaining limit (${toMl(effectiveDailyRemaining)} ml available).`
              : `Exceeds daily remaining limit (${toMl(effectiveDailyRemaining)} ml available).`,
          });
        }
      }
      if (!concurrentOverage && !hasEventBoost && units > snap.weekly_remaining + 0.05) {
        if (isOfflineSync) {
          concurrentOverage = true;
          overageReason = `Offline sync overage: ${mlEq} ml eq. exceeded remaining ${toMl(snap.weekly_remaining)} ml weekly allowance; flagged for Govt Admin review.`;
        } else {
          return res.status(409).json({
            detail: `Exceeds weekly remaining limit (${toMl(snap.weekly_remaining)} ml available).`,
          });
        }
      }
      if (!concurrentOverage && !hasEventBoost && units > snap.monthly_remaining + 0.05) {
        if (isOfflineSync) {
          concurrentOverage = true;
          overageReason = `Offline sync overage: ${mlEq} ml eq. exceeded remaining ${toMl(snap.monthly_remaining)} ml monthly allowance; flagged for Govt Admin review.`;
        } else {
          return res.status(409).json({
            detail: `Exceeds monthly remaining limit (${toMl(snap.monthly_remaining)} ml available).`,
          });
        }
      }

      ovse.quota.dailyUsed = round2(ovse.quota.dailyUsed + units);
      if (!hasEventBoost) {
        ovse.quota.weeklyUsed = round2(ovse.quota.weeklyUsed + units);
        ovse.quota.monthlyUsed = round2(ovse.quota.monthlyUsed + units);
      }
    }

    const rawActiveDate = String(req.body?.active_demo_date || '').trim();
    const saleIstDate = /^\d{4}-\d{2}-\d{2}$/.test(rawActiveDate)
      ? rawActiveDate
      : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const tParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const istHour = Number(tParts.find((p) => p.type === 'hour')?.value ?? 14);
    const istMin = Number(tParts.find((p) => p.type === 'minute')?.value ?? 0);
    const totalMins = istHour * 60 + istMin;
    const isSimulatedCounterTime = totalMins < 600 || totalMins > 1350;
    const nowIso = req.body?.queued_at && !Number.isNaN(new Date(req.body.queued_at).getTime())
      ? new Date(req.body.queued_at).toISOString()
      : new Date(
          `${saleIstDate}T${String(istHour).padStart(2, '0')}:${String(istMin).padStart(2, '0')}:00+05:30`
        ).toISOString();
    const datePart = saleIstDate.replace(/-/g, '');
    const suffix = crypto.randomInt(1000, 9999);
    const refCode = idempotencyKey || `TXN-SIM-${datePart}-${suffix}`;
    const flagged = !isAltId && (proxyAlert || concurrentOverage);

    const sale = {
      id: `sale-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: nowIso,
      ref: refCode,
      token: isAltId ? 'Unlinked (Alt ID)' : ovse.quota.token,
      method,
      units,
      pack_label: packLabel,
      offline_synced: isOfflineSync,
      status: isAltId
        ? concurrentOverage
          ? 'Flagged (Review)'
          : 'Alt ID (Unlinked)'
        : flagged
          ? 'Flagged (Review)'
          : hasEventBoost
            ? `Completed (${eventRefId || 'Event Cap'})`
            : 'Completed',
      ...(isSimulatedCounterTime ? { counter_time_note: 'Simulated Counter Time' } : {}),
      ...(isAltId && altIdType ? { altIdType } : {}),
      proxyAlert: flagged,
    };
    ovse.salesHistory.unshift(sale);

    if (idempotencyKey) {
      ovse.processedIdempotencyKeys[idempotencyKey] = sale;
    }

    // Mirror live counter sale into primary citizen's store.transactions so Citizen Overview/30-Day History & Admin Transactions update live
    const primaryCitizen = store.citizenProfiles.find((c) => c.civitrack_id === ovse.quota.token);
    const primaryShop = store.shops[0];
    if (!isAltId && primaryCitizen && primaryShop) {
      const txn = {
        id: store.seq.transaction++,
        reference_code: refCode,
        citizen_profile_id: primaryCitizen.id,
        shop_id: primaryShop.id,
        total_volume_ml: mlEq,
        total_units: units,
        total_amount_inr: Math.round(mlEq * 2.5),
        status: flagged ? 'flagged' : 'completed',
        verification_ref: `SIM-VER-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        latitude: primaryShop.latitude,
        longitude: primaryShop.longitude,
        district: primaryShop.district,
        zone: primaryShop.zone,
        flag_reason: concurrentOverage
          ? overageReason
          : proxyAlert
            ? 'Cross-shop proximity rule triggered (>8 km / 30 min); queued for human review.'
            : null,
        occurred_at: nowIso,
        created_at: nowIso,
        is_simulated: true,
        pack_label: packLabel,
      };
      store.transactions.push(txn);
      if (concurrentOverage) {
        store.riskAlerts.push({
          id: store.seq.riskAlert++,
          transaction_id: txn.id,
          citizen_profile_id: primaryCitizen.id,
          alert_type: 'offline_sync_overage',
          severity: 'medium',
          score: null,
          model_type: 'rule_based',
          explanation_summary: overageReason,
          contributing_factors: [
            `Queued offline receipt: ${refCode} (${packLabel})`,
            `Spirits-equivalent volume: ${mlEq} ml eq.`,
            'Recorded on reconnect without dropping receipt; pending human review.',
          ],
          review_status: 'pending_review',
          reviewed_by_user_id: null,
          review_note: null,
          reviewed_at: null,
          created_at: new Date().toISOString(),
          is_simulated: true,
        });
      }
    }

    const logEntry = {
      id: `vlog-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: nowIso,
      terminalId: ovse.terminalId,
      method,
      outcome: isAltId ? 'Alt-ID Fallback' : 'Pass',
      note: isAltId
        ? `Sale ${sale.ref} (${packLabel} · ${mlEq} ml eq.) logged via visual ${altIdType || 'physical ID'} check — unlinked quota.${isOfflineSync ? ' · Synced offline' : ''}${isSimulatedCounterTime ? ' · Simulated Counter Time' : ''}`
        : `Sale ${sale.ref} (${packLabel} · ${mlEq} ml eq.) authorized via ${method}${
            hasEventBoost ? ` · 1-Day Event Cap ${toMl(activeEventCap)} ml (${eventRefId || 'EVT-SIM'})` : ''
          }${isOfflineSync ? ' · Synced offline queue' : ''}${concurrentOverage ? ' · Flagged concurrent overage for review' : proxyAlert ? ' · Proxy alert flagged for review' : ''}${isSimulatedCounterTime ? ' · Simulated Counter Time' : ''}; 0 bytes stored.`,
    };
    ovse.verificationLogs.unshift(logEntry);

    if (isOfflineSync) {
      logAuditEvent(store, {
        action: 'sale.offline_synced',
        targetType: 'transaction',
        targetId: sale.ref,
        actorUser: req.user,
        summary: `Synced offline receipt ${sale.ref} (${packLabel} · ${mlEq} ml eq.) for ${sale.token}${concurrentOverage ? ' · Flagged overage' : ''}`,
        details: {
          receipt_ref: sale.ref,
          anonymous_token: sale.token,
          method,
          pack_label: packLabel,
          spirits_eq_ml: mlEq,
          flagged_overage: concurrentOverage,
        },
      });
    }

    return res.status(201).json({
      sale,
      concurrent_overage: concurrentOverage,
      log_entry: logEntry,
      quota: getQuotaSnapshot(ovse.quota),
      summary: computeSummary(ovse),
      sales_history: ovse.salesHistory.slice(0, 100),
      verification_logs: ovse.verificationLogs.slice(0, 150),
      zero_storage_counters: { photos_stored: 0, id_numbers_stored: 0, raw_dobs_stored: 0 },
    });
  });

  router.post('/shopkeeper/ovse/reset-quota', requireRoles('shopkeeper'), (_req, res) => {
    const ovse = ensureOvse(store);
    ovse.quota = { ...INITIAL_QUOTA };
    return res.json({
      quota: getQuotaSnapshot(ovse.quota),
      summary: computeSummary(ovse),
    });
  });
}
