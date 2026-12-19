import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  DEMO_ACCOUNTS,
  DEMO_PASSWORD_PLAIN,
  DEMO_POLICY_DISCLAIMER,
  DEMO_POLICY_LABEL,
  config,
  logAuditEvent,
} from './store.js';
import {
  calculateUsage,
  checkPurchaseEligibility,
  getActivePolicy,
  getCitizenWellnessInsights,
  getHealthcareAreaAggregates,
  recordTransaction,
  updatePolicySettings,
  updateVoluntaryLimits,
} from './policy.js';
import { evaluatePurchaseRisk, trainAndGenerateForecasts } from './ml.js';

function createAccessToken(userId, role) {
  return jwt.sign(
    { sub: String(userId), role },
    config.secretKey,
    {
      algorithm: 'HS256',
      issuer: config.jwtIssuer,
      expiresIn: `${config.accessTokenExpireMinutes}m`,
    }
  );
}

function serializeUser(store, user) {
  const data = {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    district: user.district,
    is_active: user.is_active,
    is_demo: user.is_demo,
  };
  const profile = store.citizenProfiles.find((c) => c.user_id === user.id);
  if (profile) {
    data.civitrack_id = profile.civitrack_id;
    data.masked_id_ref = profile.masked_id_ref;
    data.zone = profile.zone;
  }
  return data;
}

export function createApiRouter(store) {
  const router = express.Router();

  const requireAuth = (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return res.status(401).json({ detail: 'Missing Bearer authentication token.' });
    }
    const token = authHeader.slice(7).trim();
    try {
      const payload = jwt.verify(token, config.secretKey, {
        algorithms: ['HS256'],
        issuer: config.jwtIssuer,
      });
      const userId = Number(payload.sub);
      const user = store.users.find((u) => u.id === userId);
      if (!user || !user.is_active) {
        return res.status(401).json({ detail: 'Account not found or inactive.' });
      }
      if (payload.role !== user.role) {
        return res.status(401).json({ detail: 'Session role mismatch. Please sign in again.' });
      }
      req.user = user;
      return next();
    } catch {
      return res.status(401).json({ detail: 'Invalid or expired authentication token.' });
    }
  };

  const requireRoles = (...allowed) => (req, res, next) =>
    requireAuth(req, res, () => {
      if (!allowed.includes(req.user.role)) {
        return res.status(403).json({ detail: 'You do not have permission to access this resource.' });
      }
      return next();
    });

  const getCitizenProfile = (user) => store.citizenProfiles.find((c) => c.user_id === user.id) || null;
  const getOwnedShop = (user) =>
    store.shops.filter((s) => s.owner_user_id === user.id).sort((a, b) => a.id - b.id)[0] || null;

  // --- System ---
  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: config.appName,
      demo_mode: config.demoMode,
      is_simulated: true,
    });
  });

  // --- Auth ---
  router.post('/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = store.users.find((u) => u.email === email && u.is_active);
    if (!user || !password || !bcrypt.compareSync(password, user.password_hash)) {
      logAuditEvent(store, {
        action: 'auth.login_failed',
        targetType: 'user',
        actorRole: 'anonymous',
        summary: 'Failed login attempt',
        details: { reason: 'invalid_credentials' },
      });
      return res.status(401).json({ detail: 'Invalid email or password.' });
    }

    const token = createAccessToken(user.id, user.role);
    logAuditEvent(store, {
      action: 'auth.login_success',
      targetType: 'user',
      targetId: user.id,
      actorUser: user,
      summary: `User signed in with role '${user.role}'`,
      details: { role: user.role },
    });
    return res.json({
      access_token: token,
      token_type: 'bearer',
      user: serializeUser(store, user),
      is_simulated: true,
    });
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    res.json({ user: serializeUser(store, req.user), is_simulated: true });
  });

  router.get('/auth/demo-accounts', (_req, res) => {
    if (!config.demoMode) {
      return res.status(404).json({ detail: 'Demo accounts endpoint is disabled.' });
    }
    return res.json({
      demo_mode: true,
      disclaimer: 'Fictional local hackathon demo accounts only — no real identities.',
      accounts: DEMO_ACCOUNTS.map((acct) => ({
        email: acct.email,
        full_name: acct.full_name,
        role: acct.role,
        district: acct.district,
        demo_password: DEMO_PASSWORD_PLAIN,
      })),
    });
  });

  // --- Citizen ---
  router.get('/citizen/dashboard', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const policy = getActivePolicy(store);
    const usage = calculateUsage(store, profile);
    const insights = getCitizenWellnessInsights(store, profile);

    const since30d = Date.now() - 30 * 86400 * 1000;
    const recentTxns = store.transactions.filter(
      (t) => t.citizen_profile_id === profile.id && new Date(t.occurred_at).getTime() >= since30d
    );
    const openAlerts = store.riskAlerts.filter((a) => a.citizen_profile_id === profile.id);
    const unreadNotifications = store.notifications.filter((n) => n.user_id === req.user.id && !n.is_read).length;
    const openDisputes = store.disputes.filter(
      (d) => d.citizen_profile_id === profile.id && (d.status === 'open' || d.status === 'under_review')
    ).length;

    const { early_warning_flag: ewFlag, ...behaviorWithoutFlag } = insights.behavior;
    return res.json({
      profile: {
        full_name: req.user.full_name,
        civitrack_id: profile.civitrack_id,
        masked_id_ref: profile.masked_id_ref,
        age_verified: profile.age_verified,
        district: profile.district,
        zone: profile.zone,
        share_anonymised_trends: profile.share_anonymised_trends,
        support_prompts_enabled: profile.support_prompts_enabled,
      },
      usage,
      common_policy: {
        version: policy.version,
        daily_limit_units: policy.daily_limit_units,
        weekly_limit_units: policy.weekly_limit_units,
        monthly_limit_units: policy.monthly_limit_units,
        label: DEMO_POLICY_LABEL,
        disclaimer: DEMO_POLICY_DISCLAIMER,
      },
      counts: {
        transactions_30d: recentTxns.length,
        alerts_count: Math.min(openAlerts.length, 5),
        unread_notifications: unreadNotifications,
        open_disputes: openDisputes,
      },
      wellness_insights: {
        behavior: behaviorWithoutFlag,
        has_optional_checkin: ewFlag !== null,
        pattern_tags: insights.pattern_tags,
        recommendations: insights.recommendations,
        is_diagnostic: false,
      },
      is_simulated: true,
    });
  });

  router.get('/citizen/transactions', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const shopById = new Map(store.shops.map((s) => [s.id, s]));
    const cutoff = Date.now() - 30 * 86400 * 1000;
    const transactions = store.transactions
      .filter((t) => t.citizen_profile_id === profile.id && new Date(t.occurred_at).getTime() >= cutoff)
      .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
      .map((t) => ({
        id: t.id,
        reference_code: t.reference_code,
        shop_name: shopById.get(t.shop_id)?.name || 'Unknown Shop',
        district: t.district,
        zone: t.zone,
        total_volume_ml: t.total_volume_ml,
        total_units: t.total_units,
        total_amount_inr: t.total_amount_inr,
        status: t.status,
        flag_reason: t.flag_reason,
        occurred_at: t.occurred_at,
        is_simulated: t.is_simulated,
      }));
    return res.json({ window_days: 30, transactions, is_simulated: true });
  });

  router.get('/citizen/alerts', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const alerts = store.riskAlerts
      .filter((a) => a.citizen_profile_id === profile.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((a) => ({
        id: a.id,
        transaction_id: a.transaction_id,
        alert_type: a.alert_type,
        severity: a.severity,
        score: a.score,
        model_type: a.model_type,
        explanation_summary: a.explanation_summary,
        contributing_factors: a.contributing_factors,
        review_status: a.review_status,
        review_note: a.review_note,
        created_at: a.created_at,
        is_simulated: a.is_simulated,
      }));
    return res.json({ alerts, is_simulated: true });
  });

  router.put('/citizen/limits', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    try {
      const effective = updateVoluntaryLimits(store, {
        actorUser: req.user,
        citizen: profile,
        daily: req.body?.voluntary_daily_limit_units ?? null,
        weekly: req.body?.voluntary_weekly_limit_units ?? null,
        monthly: req.body?.voluntary_monthly_limit_units ?? null,
      });
      return res.json({ effective_limits: effective, disclaimer: DEMO_POLICY_DISCLAIMER });
    } catch (err) {
      return res.status(400).json({ detail: err.message });
    }
  });

  router.get('/citizen/disputes', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const disputes = store.disputes
      .filter((d) => d.citizen_profile_id === profile.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((d) => ({
        id: d.id,
        transaction_id: d.transaction_id,
        reason: d.reason,
        status: d.status,
        resolution_note: d.resolution_note,
        created_at: d.created_at,
        resolved_at: d.resolved_at,
      }));
    return res.json({ disputes });
  });

  router.post('/citizen/disputes', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const txnId = Number(req.body?.transaction_id);
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 5) return res.status(400).json({ detail: 'Reason must be at least 5 characters.' });

    const txn = store.transactions.find((t) => t.id === txnId && t.citizen_profile_id === profile.id);
    if (!txn) return res.status(404).json({ detail: 'Transaction not found for this citizen.' });

    const dispute = {
      id: store.seq.dispute++,
      transaction_id: txn.id,
      citizen_profile_id: profile.id,
      reason: reason.slice(0, 1000),
      status: 'open',
      resolution_note: null,
      resolved_by_user_id: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
    };
    txn.status = 'disputed';
    store.disputes.push(dispute);

    logAuditEvent(store, {
      action: 'dispute.created',
      targetType: 'dispute',
      targetId: dispute.id,
      actorUser: req.user,
      summary: `Citizen disputed transaction ${txn.reference_code}`,
      details: { transaction_ref: txn.reference_code },
    });

    return res.status(201).json({
      id: dispute.id,
      transaction_id: dispute.transaction_id,
      status: dispute.status,
      reason: dispute.reason,
      created_at: dispute.created_at,
    });
  });

  router.get('/citizen/notifications', requireRoles('citizen'), (req, res) => {
    const notifications = store.notifications
      .filter((n) => n.user_id === req.user.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((n) => ({
        id: n.id,
        category: n.category,
        title: n.title,
        message: n.message,
        is_read: n.is_read,
        created_at: n.created_at,
      }));
    return res.json({ notifications });
  });

  router.patch('/citizen/notifications/:id/read', requireRoles('citizen'), (req, res) => {
    const id = Number(req.params.id);
    const note = store.notifications.find((n) => n.id === id && n.user_id === req.user.id);
    if (!note) return res.status(404).json({ detail: 'Notification not found.' });
    note.is_read = true;
    return res.json({ id: note.id, is_read: true });
  });

  router.get('/citizen/support', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const insights = getCitizenWellnessInsights(store, profile);
    const { early_warning_flag: ew, ...behavior } = insights.behavior;
    return res.json({
      support_prompts_enabled: profile.support_prompts_enabled,
      behavior,
      early_warning: ew
        ? { summary: ew.explanation_summary, contributing_factors: ew.contributing_factors, is_diagnostic: false }
        : null,
      recommendations: insights.recommendations,
      is_simulated: true,
    });
  });

  router.post('/citizen/support/referral', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const resourceId = Number(req.body?.resource_id);
    const resource = store.supportResources.find((r) => r.id === resourceId && r.is_active);
    if (!resource) return res.status(404).json({ detail: 'Support resource not found.' });

    const referral = {
      id: store.seq.supportReferral++,
      referral_code: `REF-ANON-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      district: profile.district,
      zone: profile.zone,
      age_band: profile.age_band,
      resource_id: resource.id,
      status: 'requested',
      opted_in_at: new Date().toISOString(),
      is_simulated: true,
    };
    store.supportReferrals.push(referral);
    return res.status(201).json({
      referral_code: referral.referral_code,
      status: referral.status,
      anonymised: true,
      note: 'Your request was logged anonymously without linking to your purchase history.',
    });
  });

  router.put('/citizen/privacy', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    if (typeof req.body?.share_anonymised_trends === 'boolean') {
      profile.share_anonymised_trends = req.body.share_anonymised_trends;
    }
    if (typeof req.body?.support_prompts_enabled === 'boolean') {
      profile.support_prompts_enabled = req.body.support_prompts_enabled;
    }
    logAuditEvent(store, {
      action: 'citizen.privacy_updated',
      targetType: 'citizen_profile',
      targetId: profile.civitrack_id,
      actorUser: req.user,
      summary: 'Citizen updated privacy and support prompt preferences',
      details: {
        share_anonymised_trends: profile.share_anonymised_trends,
        support_prompts_enabled: profile.support_prompts_enabled,
      },
    });
    return res.json({
      share_anonymised_trends: profile.share_anonymised_trends,
      support_prompts_enabled: profile.support_prompts_enabled,
    });
  });

  // --- Shopkeeper ---
  router.post('/shopkeeper/verify', requireRoles('shopkeeper'), (req, res) => {
    const shop = getOwnedShop(req.user);
    if (!shop) return res.status(404).json({ detail: 'No shop assigned to this shopkeeper account.' });
    const cid = String(req.body?.civitrack_id || '').trim().toUpperCase();
    const requestedUnits = Number(req.body?.requested_units ?? 1);
    const citizen = store.citizenProfiles.find((c) => c.civitrack_id === cid);
    if (!citizen) return res.status(404).json({ detail: `Simulated CiviTrack ID '${cid}' not found.` });

    const now = new Date();
    const eligibility = checkPurchaseEligibility(store, citizen, requestedUnits, now);
    const risk = evaluatePurchaseRisk(store, {
      citizenProfileId: citizen.id,
      shop,
      totalUnits: requestedUnits,
      totalVolumeMl: Math.round(requestedUnits * 330),
      totalAmountInr: Math.round(requestedUnits * 15000) / 100,
      occurredAt: now,
    });
    const flag = risk.primary_flag;
    return res.json({
      verified: true,
      civitrack_id: citizen.civitrack_id,
      masked_id_ref: citizen.masked_id_ref,
      age_verified: citizen.age_verified,
      eligible: eligibility.eligible,
      reason: eligibility.reason,
      remaining_allowance: {
        daily_remaining_units: eligibility.usage.daily_remaining_units,
        weekly_remaining_units: eligibility.usage.weekly_remaining_units,
        monthly_remaining_units: eligibility.usage.monthly_remaining_units,
      },
      advisory_warning: flag
        ? {
            alert_type: flag.alert_type,
            severity: flag.severity,
            model_type: flag.model_type,
            summary: flag.explanation_summary,
            non_blocking: true,
          }
        : null,
      privacy_note: 'Individual cross-shop purchase history is intentionally withheld.',
      is_simulated: true,
    });
  });

  router.post('/shopkeeper/transactions', requireRoles('shopkeeper'), (req, res) => {
    const shop = getOwnedShop(req.user);
    if (!shop) return res.status(404).json({ detail: 'No shop assigned to this shopkeeper account.' });
    const cid = String(req.body?.civitrack_id || '').trim().toUpperCase();
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const citizen = store.citizenProfiles.find((c) => c.civitrack_id === cid);
    if (!citizen) return res.status(404).json({ detail: `Simulated CiviTrack ID '${cid}' not found.` });

    const txTime = new Date();
    let estUnits = 0;
    let estVolume = 0;
    let estAmount = 0;
    for (const item of items) {
      const product = store.products.find((p) => p.id === Number(item.product_id));
      if (!product) return res.status(404).json({ detail: `Product ID ${item.product_id} not found.` });
      const qty = Number(item.quantity) || 0;
      estUnits += product.standard_units * qty;
      estVolume += product.volume_ml * qty;
      estAmount += product.unit_price_inr * qty;
    }

    const risk = evaluatePurchaseRisk(store, {
      citizenProfileId: citizen.id,
      shop,
      totalUnits: Math.round(estUnits * 100) / 100,
      totalVolumeMl: estVolume,
      totalAmountInr: Math.round(estAmount * 100) / 100,
      occurredAt: txTime,
    });
    const advisoryFlag = risk.primary_flag;

    try {
      const txn = recordTransaction(store, {
        actorUser: req.user,
        shop,
        citizen,
        items,
        occurredAt: txTime,
        riskFlag: advisoryFlag,
      });
      return res.status(201).json({
        id: txn.id,
        reference_code: txn.reference_code,
        status: txn.status,
        verification_ref: txn.verification_ref,
        total_volume_ml: txn.total_volume_ml,
        total_units: txn.total_units,
        total_amount_inr: txn.total_amount_inr,
        occurred_at: txn.occurred_at,
        advisory_flag: advisoryFlag ? { ...advisoryFlag, non_blocking: true } : null,
        is_simulated: true,
      });
    } catch (err) {
      return res.status(err.status || 400).json({ detail: err.message });
    }
  });

  router.get('/shopkeeper/transactions', requireRoles('shopkeeper'), (req, res) => {
    const shop = getOwnedShop(req.user);
    if (!shop) return res.status(404).json({ detail: 'No shop assigned to this shopkeeper account.' });
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 50, 200));
    const citizenById = new Map(store.citizenProfiles.map((c) => [c.id, c]));
    const transactions = store.transactions
      .filter((t) => t.shop_id === shop.id)
      .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
      .slice(0, limit)
      .map((t) => ({
        id: t.id,
        reference_code: t.reference_code,
        masked_id_ref: citizenById.get(t.citizen_profile_id)?.masked_id_ref || 'XXXX-XXXX-0000',
        total_volume_ml: t.total_volume_ml,
        total_units: t.total_units,
        total_amount_inr: t.total_amount_inr,
        status: t.status,
        flag_reason: t.flag_reason,
        occurred_at: t.occurred_at,
        is_simulated: t.is_simulated,
      }));
    return res.json({ shop_code: shop.shop_code, shop_name: shop.name, transactions });
  });

  router.get('/shopkeeper/inventory', requireRoles('shopkeeper'), (req, res) => {
    const shop = getOwnedShop(req.user);
    if (!shop) return res.status(404).json({ detail: 'No shop assigned to this shopkeeper account.' });
    const productById = new Map(store.products.map((p) => [p.id, p]));
    const items = store.shopInventory
      .filter((i) => i.shop_id === shop.id)
      .map((inv) => {
        const prod = productById.get(inv.product_id);
        return {
          inventory_id: inv.id,
          product_id: prod.id,
          sku: prod.sku,
          name: prod.name,
          category: prod.category,
          volume_ml: prod.volume_ml,
          standard_units: prod.standard_units,
          unit_price_inr: prod.unit_price_inr,
          quantity: inv.quantity,
          reorder_threshold: inv.reorder_threshold,
          low_stock: inv.quantity <= inv.reorder_threshold,
        };
      })
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    return res.json({ shop_code: shop.shop_code, shop_name: shop.name, items });
  });

  router.patch('/shopkeeper/inventory/:inventoryId', requireRoles('shopkeeper'), (req, res) => {
    const shop = getOwnedShop(req.user);
    if (!shop) return res.status(404).json({ detail: 'No shop assigned to this shopkeeper account.' });
    const invId = Number(req.params.inventoryId);
    const inv = store.shopInventory.find((i) => i.id === invId && i.shop_id === shop.id);
    if (!inv) return res.status(404).json({ detail: 'Inventory item not found for this shop.' });

    const qty = Number(req.body?.quantity);
    if (!Number.isInteger(qty) || qty < 0 || qty > 100000) {
      return res.status(400).json({ detail: 'Invalid quantity value.' });
    }
    const oldQty = inv.quantity;
    inv.quantity = qty;
    if (req.body?.reorder_threshold !== undefined && req.body?.reorder_threshold !== null) {
      inv.reorder_threshold = Math.max(0, Math.min(10000, Number(req.body.reorder_threshold)));
    }
    inv.updated_at = new Date().toISOString();

    logAuditEvent(store, {
      action: 'inventory.updated',
      targetType: 'shop_inventory',
      targetId: inv.id,
      actorUser: req.user,
      summary: `Updated stock count for inventory #${inv.id}`,
      details: { shop_code: shop.shop_code, old_qty: oldQty, new_qty: inv.quantity },
    });
    return res.json({
      inventory_id: inv.id,
      quantity: inv.quantity,
      reorder_threshold: inv.reorder_threshold,
      low_stock: inv.quantity <= inv.reorder_threshold,
    });
  });

  router.get('/shopkeeper/analytics', requireRoles('shopkeeper'), (req, res) => {
    const shop = getOwnedShop(req.user);
    if (!shop) return res.status(404).json({ detail: 'No shop assigned to this shopkeeper account.' });
    const nowMs = Date.now();
    const last24h = nowMs - 24 * 3600 * 1000;
    const last14d = nowMs - 14 * 86400 * 1000;

    const txns14d = store.transactions.filter(
      (t) => t.shop_id === shop.id && new Date(t.occurred_at).getTime() >= last14d
    );
    const txns24h = txns14d.filter((t) => new Date(t.occurred_at).getTime() >= last24h);

    const byDay = new Map();
    for (const t of txns14d) {
      const dayKey = t.occurred_at.slice(0, 10);
      if (!byDay.has(dayKey)) byDay.set(dayKey, { date: dayKey, transactions: 0, units: 0, revenue_inr: 0 });
      const b = byDay.get(dayKey);
      b.transactions += 1;
      b.units = Math.round((b.units + t.total_units) * 100) / 100;
      b.revenue_inr = Math.round((b.revenue_inr + t.total_amount_inr) * 100) / 100;
    }

    const lowStockItems = store.shopInventory.filter(
      (i) => i.shop_id === shop.id && i.quantity <= i.reorder_threshold
    ).length;

    return res.json({
      shop: {
        shop_code: shop.shop_code,
        name: shop.name,
        district: shop.district,
        zone: shop.zone,
        status: shop.status,
        compliance_score: shop.compliance_score,
      },
      summary_24h: {
        transactions: txns24h.length,
        total_units: Math.round(txns24h.reduce((a, t) => a + t.total_units, 0) * 100) / 100,
        revenue_inr: Math.round(txns24h.reduce((a, t) => a + t.total_amount_inr, 0) * 100) / 100,
        flagged_warnings: txns24h.filter((t) => t.status === 'flagged').length,
      },
      low_stock_items: lowStockItems,
      daily_series: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
      is_simulated: true,
    });
  });

  // --- Admin ---
  router.get('/admin/overview', requireRoles('government_admin'), (_req, res) => {
    const since30d = Date.now() - 30 * 86400 * 1000;
    const txns30d = store.transactions.filter((t) => new Date(t.occurred_at).getTime() >= since30d);
    const units30d = Math.round(txns30d.reduce((a, t) => a + t.total_units, 0) * 100) / 100;
    const policy = getActivePolicy(store);

    return res.json({
      kpis: {
        total_transactions: store.transactions.length,
        transactions_30d: txns30d.length,
        units_30d: units30d,
        flagged_transactions: store.transactions.filter((t) => t.status === 'flagged').length,
        pending_alerts: store.riskAlerts.filter((a) => a.review_status === 'pending_review').length,
        open_disputes: store.disputes.filter((d) => d.status === 'open' || d.status === 'under_review').length,
        active_shops: store.shops.filter((s) => s.status === 'active').length,
        total_shops: store.shops.length,
        simulated_citizens: store.citizenProfiles.length,
      },
      policy: {
        version: policy.version,
        daily_limit_units: policy.daily_limit_units,
        weekly_limit_units: policy.weekly_limit_units,
        monthly_limit_units: policy.monthly_limit_units,
        label: DEMO_POLICY_LABEL,
        disclaimer: DEMO_POLICY_DISCLAIMER,
      },
      is_simulated: true,
    });
  });

  router.get('/admin/analytics/regions', requireRoles('government_admin'), (_req, res) => {
    const map = new Map();
    const flaggedByZone = new Map();
    for (const t of store.transactions) {
      const key = `${t.district}||${t.zone}`;
      if (!map.has(key)) {
        map.set(key, { district: t.district, zone: t.zone, transactions: 0, total_units: 0, revenue_inr: 0 });
      }
      const r = map.get(key);
      r.transactions += 1;
      r.total_units += t.total_units;
      r.revenue_inr += t.total_amount_inr;
      if (t.status === 'flagged') {
        flaggedByZone.set(t.zone, (flaggedByZone.get(t.zone) || 0) + 1);
      }
    }
    const regions = [...map.values()]
      .sort((a, b) => b.total_units - a.total_units)
      .map((r) => ({
        district: r.district,
        zone: r.zone,
        transactions: r.transactions,
        total_units: Math.round(r.total_units * 100) / 100,
        revenue_inr: Math.round(r.revenue_inr * 100) / 100,
        flagged_count: flaggedByZone.get(r.zone) || 0,
        is_simulated: true,
      }));
    return res.json({ regions, is_simulated: true });
  });

  router.get('/admin/transactions', requireRoles('government_admin'), (req, res) => {
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 100, 300));
    const statusFilter = req.query.status_filter ? String(req.query.status_filter) : null;
    const validStatuses = new Set(['completed', 'flagged', 'blocked_policy_limit', 'disputed']);
    if (statusFilter && !validStatuses.has(statusFilter)) {
      return res.status(400).json({ detail: `Invalid status filter '${statusFilter}'.` });
    }
    const shopById = new Map(store.shops.map((s) => [s.id, s]));
    const citizenById = new Map(store.citizenProfiles.map((c) => [c.id, c]));
    const transactions = store.transactions
      .filter((t) => (!statusFilter ? true : t.status === statusFilter))
      .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
      .slice(0, limit)
      .map((t) => ({
        id: t.id,
        reference_code: t.reference_code,
        civitrack_id: citizenById.get(t.citizen_profile_id)?.civitrack_id || 'CVT-UNKNOWN',
        shop_name: shopById.get(t.shop_id)?.name || 'Unknown Shop',
        district: t.district,
        zone: t.zone,
        total_units: t.total_units,
        total_amount_inr: t.total_amount_inr,
        status: t.status,
        flag_reason: t.flag_reason,
        occurred_at: t.occurred_at,
        is_simulated: t.is_simulated,
      }));
    return res.json({ transactions });
  });

  router.get('/admin/alerts', requireRoles('government_admin'), (req, res) => {
    const reviewStatus = req.query.review_status ? String(req.query.review_status) : null;
    const citizenById = new Map(store.citizenProfiles.map((c) => [c.id, c]));
    const alerts = store.riskAlerts
      .filter((a) => (!reviewStatus ? true : a.review_status === reviewStatus))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((a) => ({
        id: a.id,
        transaction_id: a.transaction_id,
        civitrack_id: citizenById.get(a.citizen_profile_id)?.civitrack_id || 'CVT-UNKNOWN',
        alert_type: a.alert_type,
        severity: a.severity,
        score: a.score,
        model_type: a.model_type,
        explanation_summary: a.explanation_summary,
        contributing_factors: a.contributing_factors,
        review_status: a.review_status,
        review_note: a.review_note,
        reviewed_at: a.reviewed_at,
        created_at: a.created_at,
        is_simulated: a.is_simulated,
      }));
    return res.json({ alerts });
  });

  router.patch('/admin/alerts/:alertId/review', requireRoles('government_admin'), (req, res) => {
    const alertId = Number(req.params.alertId);
    const alert = store.riskAlerts.find((a) => a.id === alertId);
    if (!alert) return res.status(404).json({ detail: 'RiskAlert not found.' });
    const status = String(req.body?.review_status || '');
    const note = String(req.body?.review_note || '').trim();
    if (!['cleared', 'escalated', 'pending_review'].includes(status) || note.length < 3) {
      return res.status(400).json({ detail: 'Invalid review_status or review_note.' });
    }
    alert.review_status = status;
    alert.review_note = note.slice(0, 1000);
    alert.reviewed_by_user_id = req.user.id;
    alert.reviewed_at = new Date().toISOString();

    logAuditEvent(store, {
      action: 'alert.reviewed',
      targetType: 'risk_alert',
      targetId: alert.id,
      actorUser: req.user,
      summary: `Admin marked alert #${alert.id} as '${alert.review_status}'`,
      details: { review_status: alert.review_status, model_type: alert.model_type },
    });
    return res.json({
      id: alert.id,
      review_status: alert.review_status,
      review_note: alert.review_note,
      reviewed_at: alert.reviewed_at,
    });
  });

  router.get('/admin/shops', requireRoles('government_admin'), (_req, res) => {
    const shops = [...store.shops]
      .sort((a, b) => a.district.localeCompare(b.district) || a.zone.localeCompare(b.zone))
      .map((s) => ({
        id: s.id,
        shop_code: s.shop_code,
        name: s.name,
        license_ref: s.license_ref,
        district: s.district,
        zone: s.zone,
        latitude: s.latitude,
        longitude: s.longitude,
        status: s.status,
        compliance_score: s.compliance_score,
        is_simulated: s.is_simulated,
      }));
    return res.json({ shops });
  });

  router.patch('/admin/shops/:shopId', requireRoles('government_admin'), (req, res) => {
    const shopId = Number(req.params.shopId);
    const shop = store.shops.find((s) => s.id === shopId);
    if (!shop) return res.status(404).json({ detail: 'Shop not found.' });
    const status = String(req.body?.status || '');
    if (!['active', 'under_review', 'suspended'].includes(status)) {
      return res.status(400).json({ detail: 'Invalid shop status.' });
    }
    const oldStatus = shop.status;
    shop.status = status;
    if (req.body?.compliance_score !== undefined && req.body?.compliance_score !== null) {
      shop.compliance_score = Math.round(Math.max(0, Math.min(100, Number(req.body.compliance_score))) * 10) / 10;
    }
    logAuditEvent(store, {
      action: 'shop.status_updated',
      targetType: 'shop',
      targetId: shop.shop_code,
      actorUser: req.user,
      summary: `Shop ${shop.shop_code} status changed ${oldStatus} -> ${shop.status}`,
      details: {
        old_status: oldStatus,
        new_status: shop.status,
        compliance_score: shop.compliance_score,
        note: String(req.body?.note || ''),
      },
    });
    return res.json({
      id: shop.id,
      shop_code: shop.shop_code,
      status: shop.status,
      compliance_score: shop.compliance_score,
    });
  });

  router.get('/admin/disputes', requireRoles('government_admin'), (_req, res) => {
    const citizenById = new Map(store.citizenProfiles.map((c) => [c.id, c]));
    const txnById = new Map(store.transactions.map((t) => [t.id, t]));
    const disputes = [...store.disputes]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((d) => ({
        id: d.id,
        transaction_id: d.transaction_id,
        transaction_ref: txnById.get(d.transaction_id)?.reference_code || 'TXN-UNKNOWN',
        civitrack_id: citizenById.get(d.citizen_profile_id)?.civitrack_id || 'CVT-UNKNOWN',
        reason: d.reason,
        status: d.status,
        resolution_note: d.resolution_note,
        created_at: d.created_at,
        resolved_at: d.resolved_at,
      }));
    return res.json({ disputes });
  });

  router.patch('/admin/disputes/:disputeId', requireRoles('government_admin'), (req, res) => {
    const disputeId = Number(req.params.disputeId);
    const dispute = store.disputes.find((d) => d.id === disputeId);
    if (!dispute) return res.status(404).json({ detail: 'Dispute not found.' });
    const status = String(req.body?.status || '');
    const note = String(req.body?.resolution_note || '').trim();
    if (!['under_review', 'resolved', 'rejected'].includes(status) || note.length < 3) {
      return res.status(400).json({ detail: 'Invalid status or resolution_note.' });
    }
    dispute.status = status;
    dispute.resolution_note = note.slice(0, 1000);
    dispute.resolved_by_user_id = req.user.id;
    if (status === 'resolved' || status === 'rejected') {
      dispute.resolved_at = new Date().toISOString();
    }
    logAuditEvent(store, {
      action: 'dispute.updated',
      targetType: 'dispute',
      targetId: dispute.id,
      actorUser: req.user,
      summary: `Dispute #${dispute.id} updated to '${dispute.status}'`,
      details: { status: dispute.status },
    });
    return res.json({
      id: dispute.id,
      status: dispute.status,
      resolution_note: dispute.resolution_note,
      resolved_at: dispute.resolved_at,
    });
  });

  router.get('/admin/policy', requireRoles('government_admin'), (_req, res) => {
    const p = getActivePolicy(store);
    return res.json({
      version: p.version,
      daily_limit_units: p.daily_limit_units,
      weekly_limit_units: p.weekly_limit_units,
      monthly_limit_units: p.monthly_limit_units,
      label: p.label,
      disclaimer: p.disclaimer,
      change_reason: p.change_reason,
      updated_at: p.updated_at,
    });
  });

  router.put('/admin/policy', requireRoles('government_admin'), (req, res) => {
    try {
      const updated = updatePolicySettings(store, {
        actorUser: req.user,
        daily: Number(req.body?.daily_limit_units),
        weekly: Number(req.body?.weekly_limit_units),
        monthly: Number(req.body?.monthly_limit_units),
        changeReason: req.body?.change_reason,
      });
      return res.json({
        version: updated.version,
        daily_limit_units: updated.daily_limit_units,
        weekly_limit_units: updated.weekly_limit_units,
        monthly_limit_units: updated.monthly_limit_units,
        label: updated.label,
        disclaimer: updated.disclaimer,
        change_reason: updated.change_reason,
        updated_at: updated.updated_at,
      });
    } catch (err) {
      return res.status(400).json({ detail: err.message });
    }
  });

  router.get('/admin/forecasts', requireRoles('government_admin'), (req, res) => {
    const zone = req.query.zone ? String(req.query.zone) : null;
    const forecasts = store.demandForecasts
      .filter((f) => (!zone ? true : f.zone === zone))
      .sort((a, b) => a.forecast_date.localeCompare(b.forecast_date) || a.zone.localeCompare(b.zone))
      .map((f) => ({
        district: f.district,
        zone: f.zone,
        forecast_date: f.forecast_date,
        predicted_units: f.predicted_units,
        lower_bound_units: f.lower_bound_units,
        upper_bound_units: f.upper_bound_units,
        model_name: f.model_name,
        is_simulated: f.is_simulated,
      }));
    return res.json({
      forecasts,
      disclaimer: 'Simulated demand forecasts for hackathon demonstration only.',
      is_simulated: true,
    });
  });

  router.post('/admin/forecasts/recompute', requireRoles('government_admin'), (req, res) => {
    const horizonDays = Math.max(7, Math.min(30, Number(req.body?.horizon_days) || 14));
    try {
      const meta = trainAndGenerateForecasts(store, { horizonDays });
      logAuditEvent(store, {
        action: 'forecast.recomputed',
        targetType: 'demand_forecast',
        targetId: meta.model_name,
        actorUser: req.user,
        summary: `Recomputed ${meta.horizon_days}-day simulated demand forecasts`,
        details: {
          horizon_days: meta.horizon_days,
          forecasts_written: meta.forecasts_written,
          mae_simulated: meta.mae_simulated,
          rmse_simulated: meta.rmse_simulated,
        },
      });
      return res.json(meta);
    } catch (err) {
      return res.status(400).json({ detail: err.message });
    }
  });

  router.get('/admin/audit-logs', requireRoles('government_admin'), (req, res) => {
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 100, 300));
    const logs = [...store.auditLogs]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
    return res.json({ logs });
  });

  // --- Healthcare ---
  router.get('/healthcare/areas', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const areas = getHealthcareAreaAggregates(store, config.healthcareMinCohortSize);
    return res.json({
      min_cohort_size: config.healthcareMinCohortSize,
      areas,
      privacy_note: `Aggregated, anonymised trends only. Cohorts with fewer than ${config.healthcareMinCohortSize} distinct citizens are suppressed.`,
      is_simulated: true,
    });
  });

  router.get('/healthcare/trends', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const rows = getHealthcareAreaAggregates(store, config.healthcareMinCohortSize);
    const totalUnits = Math.round(rows.reduce((a, r) => a + r.total_units, 0) * 100) / 100;
    const totalTxns = rows.reduce((a, r) => a + r.transaction_count, 0);
    const byAgeBand = new Map();
    for (const r of rows) {
      if (!byAgeBand.has(r.age_band)) {
        byAgeBand.set(r.age_band, { age_band: r.age_band, cohort_size: 0, transaction_count: 0, total_units: 0 });
      }
      const e = byAgeBand.get(r.age_band);
      e.cohort_size += r.cohort_size;
      e.transaction_count += r.transaction_count;
      e.total_units = Math.round((e.total_units + r.total_units) * 100) / 100;
    }
    return res.json({
      summary: {
        qualifying_cohorts: rows.length,
        total_transactions: totalTxns,
        total_units: totalUnits,
        anonymous_referrals: store.supportReferrals.length,
      },
      by_age_band: [...byAgeBand.values()],
      privacy_note: 'No identifiable citizen records are accessible to healthcare accounts.',
      is_simulated: true,
    });
  });

  router.get('/healthcare/demand-planning', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const byArea = new Map();
    for (const f of store.demandForecasts) {
      const key = `${f.district}||${f.zone}`;
      if (!byArea.has(key)) byArea.set(key, { district: f.district, zone: f.zone, sum: 0, count: 0 });
      const b = byArea.get(key);
      b.sum += f.predicted_units;
      b.count += 1;
    }
    const planning = [...byArea.values()]
      .sort((a, b) => b.sum - a.sum)
      .map((b) => ({
        district: b.district,
        zone: b.zone,
        predicted_total_units: Math.round(b.sum * 100) / 100,
        avg_daily_units: Math.round((b.count ? b.sum / b.count : 0) * 100) / 100,
        is_simulated: true,
      }));
    return res.json({
      planning,
      disclaimer: 'Illustrative simulated forecast for voluntary support planning only.',
      is_simulated: true,
    });
  });

  router.get('/healthcare/resources', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const resources = store.supportResources
      .filter((r) => r.is_active)
      .map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        district: r.district,
        description: r.description,
        contact_info: r.contact_info,
        is_simulated: r.is_simulated,
      }));
    return res.json({ resources });
  });

  router.get('/healthcare/referrals', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const grouped = new Map();
    for (const r of store.supportReferrals) {
      const key = `${r.district}||${r.zone}||${r.age_band}||${r.status}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          district: r.district,
          zone: r.zone,
          age_band: r.age_band,
          status: r.status,
          count: 0,
          anonymised: true,
          is_simulated: true,
        });
      }
      grouped.get(key).count += 1;
    }
    return res.json({
      referrals_summary: [...grouped.values()],
      privacy_note: 'Referrals contain zero citizen IDs and are never linked to purchase logs.',
    });
  });

  return router;
}
