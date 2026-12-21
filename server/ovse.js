import crypto from 'node:crypto';

const INITIAL_QUOTA = {
  token: 'CTK-89F2-BLR',
  dailyCap: 3.5,
  dailyUsed: 1.0, // 2.5 u remaining
  weeklyCap: 12.0,
  weeklyUsed: 4.9, // 7.1 u remaining
  monthlyCap: 45.0,
  monthlyUsed: 17.7, // 27.3 u remaining
  policyDefaults: { daily: 4, weekly: 14, monthly: 45 },
  voluntaryCapActive: true,
};

function round1(val) {
  return Math.round(Number(val) * 10) / 10;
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
        units: 1.0,
        status: 'Completed',
        proxyAlert: false,
      },
      {
        id: 'sale-seed-2',
        timestamp: atIst('14', '40'),
        ref: `TXN-SIM-${datePart}-9038`,
        token: 'CTK-41C7-BLR',
        method: 'OVSE-PrintQR',
        units: 1.5,
        status: 'Completed',
        proxyAlert: false,
      },
      {
        id: 'sale-seed-3',
        timestamp: atIst('16', '05'),
        ref: `TXN-SIM-${datePart}-9033`,
        token: 'Unlinked (Alt ID)',
        method: 'Manual-AltID',
        units: 1.0,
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
        units: 2.0,
        status: 'Flagged (Review)',
        proxyAlert: true,
      },
      {
        id: 'sale-seed-5',
        timestamp: atIst('18', '50'),
        ref: `TXN-SIM-${datePart}-9022`,
        token: 'CTK-52A4-BLR',
        method: 'OVSE-PrintQR',
        units: 1.0,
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
    daily_cap: round1(q.dailyCap),
    daily_used: round1(q.dailyUsed),
    daily_remaining: round1(Math.max(0, q.dailyCap - q.dailyUsed)),
    weekly_cap: round1(q.weeklyCap),
    weekly_used: round1(q.weeklyUsed),
    weekly_remaining: round1(Math.max(0, q.weeklyCap - q.weeklyUsed)),
    monthly_cap: round1(q.monthlyCap),
    monthly_used: round1(q.monthlyUsed),
    monthly_remaining: round1(Math.max(0, q.monthlyCap - q.monthlyUsed)),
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
    const units = round1(req.body?.units);
    const proxyAlert = Boolean(req.body?.proxy_alert);
    const altIdType = req.body?.alt_id_type ? String(req.body.alt_id_type).slice(0, 40) : null;

    const isAltId = method === 'Manual-AltID';
    const eventDailyCapRaw = req.body?.event_daily_cap;
    const eventRefId = req.body?.event_ref_id ? String(req.body.event_ref_id).slice(0, 32) : null;
    const hasEventBoost =
      !isAltId &&
      Number.isFinite(Number(eventDailyCapRaw)) &&
      Number(eventDailyCapRaw) > ovse.quota.dailyCap &&
      Number(eventDailyCapRaw) <= 50;
    const activeEventCap = hasEventBoost ? round1(eventDailyCapRaw) : null;

    if (!['OVSE-App', 'OVSE-PrintQR', 'Manual-AltID'].includes(method)) {
      return res.status(400).json({ detail: 'Unsupported verification method.' });
    }
    if (!Number.isFinite(units) || units <= 0 || units > (hasEventBoost ? 50 : 10)) {
      return res.status(400).json({
        detail: hasEventBoost
          ? 'Units must be between 0.5 and 50.0.'
          : 'Units must be between 0.5 and 10.0.',
      });
    }

    if (isAltId) {
      if (units > 1.0) {
        return res.status(400).json({ detail: 'Manual Alt-ID fallback demo is capped at 1.0 u per sale.' });
      }
    } else {
      const snap = getQuotaSnapshot(ovse.quota);
      const effectiveDailyRemaining = hasEventBoost
        ? round1(Math.max(0, activeEventCap - snap.daily_used))
        : snap.daily_remaining;
      if (units > effectiveDailyRemaining + 1e-6) {
        return res.status(409).json({
          detail: hasEventBoost
            ? `Exceeds approved 1-day event remaining quota (${effectiveDailyRemaining.toFixed(1)} u available).`
            : `Exceeds daily remaining quota (${effectiveDailyRemaining.toFixed(1)} u available).`,
        });
      }
      if (!hasEventBoost && units > snap.weekly_remaining + 1e-6) {
        return res.status(409).json({
          detail: `Exceeds weekly remaining quota (${snap.weekly_remaining.toFixed(1)} u available).`,
        });
      }
      if (!hasEventBoost && units > snap.monthly_remaining + 1e-6) {
        return res.status(409).json({
          detail: `Exceeds monthly remaining quota (${snap.monthly_remaining.toFixed(1)} u available).`,
        });
      }

      ovse.quota.dailyUsed = round1(ovse.quota.dailyUsed + units);
      if (!hasEventBoost) {
        ovse.quota.weeklyUsed = round1(ovse.quota.weeklyUsed + units);
        ovse.quota.monthlyUsed = round1(ovse.quota.monthlyUsed + units);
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
    const nowIso = new Date(
      `${saleIstDate}T${String(istHour).padStart(2, '0')}:${String(istMin).padStart(2, '0')}:00+05:30`
    ).toISOString();
    const datePart = saleIstDate.replace(/-/g, '');
    const suffix = crypto.randomInt(1000, 9999);
    const sale = {
      id: `sale-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: nowIso,
      ref: `TXN-SIM-${datePart}-${suffix}`,
      token: isAltId ? 'Unlinked (Alt ID)' : ovse.quota.token,
      method,
      units,
      status: isAltId
        ? 'Alt ID (Unlinked)'
        : proxyAlert
          ? 'Flagged (Review)'
          : hasEventBoost
            ? `Completed (${eventRefId || 'Event Cap'})`
            : 'Completed',
      ...(isSimulatedCounterTime ? { counter_time_note: 'Simulated Counter Time' } : {}),
      ...(isAltId && altIdType ? { altIdType } : {}),
      proxyAlert: !isAltId && proxyAlert,
    };
    ovse.salesHistory.unshift(sale);

    const logEntry = {
      id: `vlog-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: nowIso,
      terminalId: ovse.terminalId,
      method,
      outcome: isAltId ? 'Alt-ID Fallback' : 'Pass',
      note: isAltId
        ? `Sale ${sale.ref} (${units.toFixed(1)} u) logged via visual ${altIdType || 'physical ID'} check — unlinked quota.${isSimulatedCounterTime ? ' (Simulated Counter Time)' : ''}`
        : `Sale ${sale.ref} (${units.toFixed(1)} u) authorized via ${method}${
            hasEventBoost ? ` · 1-Day Event Cap ${activeEventCap.toFixed(1)} u (${eventRefId || 'EVT-SIM'})` : ''
          }${proxyAlert ? ' · Proxy alert flagged for review' : ''}${isSimulatedCounterTime ? ' · Simulated Counter Time' : ''}; 0 bytes stored.`,
    };
    ovse.verificationLogs.unshift(logEntry);

    return res.status(201).json({
      sale,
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
