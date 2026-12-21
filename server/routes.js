import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  COUNTABLE_STATUSES,
  DEMO_ACCOUNTS,
  DEMO_PASSWORD_PLAIN,
  DEMO_POLICY_DISCLAIMER,
  DEMO_POLICY_LABEL,
  config,
  logAuditEvent,
  resetSupportDemoData,
} from './store.js';
import {
  calculateUsage,
  checkPurchaseEligibility,
  getActivePolicy,
  getCitizenWellnessInsights,
  getHealthcareAreaAggregates,
  getWeeklyLimitCooldown,
  recordTransaction,
  updatePolicySettings,
  updateVoluntaryLimits,
} from './policy.js';
import { evaluatePurchaseRisk, trainAndGenerateForecasts } from './ml.js';
import { registerOvseRoutes } from './ovse.js';
import {
  ACTIVE_REFERRAL_STATUSES,
  AGE_BANDS,
  COST_TYPES,
  DEMO_TRACKING_CREDENTIALS,
  FOLLOW_UP_TOPICS,
  HEALTHCARE_ALLOWED_TRANSITIONS,
  PREFERRED_MODES,
  PREFERRED_TIME_WINDOWS,
  SERVICE_MODES,
  SUPPORT_CATEGORIES,
  SUPPORT_TOPICS,
  assertNoObviousPII,
  buildSuppressedFeedbackSummary,
  buildSuppressedReferralSummary,
  createRateLimiter,
  generateAccessPasscode,
  generateReferralCode,
  hashTrackingPasscode,
  maskContactSummary,
  normalizePasscode,
  normalizeReferralCode,
  serializeResourceForRole,
  validateConfidentialContact,
  verifyTrackingPasscode,
} from './referrals.js';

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

  const getClientIp = (req) => req.ip || req.socket?.remoteAddress || 'unknown';
  const loginLimiter = createRateLimiter({ maxAttempts: 12, windowMs: 5 * 60 * 1000 });
  const loginIpLimiter = createRateLimiter({ maxAttempts: 30, windowMs: 5 * 60 * 1000 });
  const referralCreateLimiter = createRateLimiter({ maxAttempts: 15, windowMs: 10 * 60 * 1000 });
  const referralCreateIpLimiter = createRateLimiter({ maxAttempts: 40, windowMs: 10 * 60 * 1000 });
  const referralTrackLimiter = createRateLimiter({ maxAttempts: 15, windowMs: 5 * 60 * 1000 });
  const referralTrackIpLimiter = createRateLimiter({ maxAttempts: 40, windowMs: 5 * 60 * 1000 });

  // --- Auth ---
  router.post('/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const ip = getClientIp(req);
    const acctLimit = loginLimiter(`${ip}||${email || 'empty'}`);
    const ipLimit = loginIpLimiter(ip);
    if (!acctLimit.allowed || !ipLimit.allowed) {
      const retryAfterSec = Math.max(acctLimit.retryAfterSec, ipLimit.retryAfterSec);
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        detail: `Too many sign-in attempts. Please try again in ${retryAfterSec} seconds.`,
      });
    }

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
    const roleLabel =
      user.role === 'government_admin'
        ? 'Govt / Excise Admin'
        : user.role === 'shopkeeper'
          ? 'Shopkeeper'
          : user.role === 'healthcare'
            ? 'Public Health'
            : 'Citizen';
    logAuditEvent(store, {
      action: 'auth.login_success',
      targetType: 'user',
      targetId: user.id,
      actorUser: user,
      actorEmail: user.email,
      summary: `Signed in as ${user.email} (${roleLabel})`,
      details: { role: user.role, role_label: roleLabel },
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
      weekly_limit_cooldown: getWeeklyLimitCooldown(profile),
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
    const prodById = new Map(store.products.map((p) => [p.id, p]));
    const itemsByTxn = new Map();
    for (const it of store.transactionItems) {
      if (!itemsByTxn.has(it.transaction_id)) itemsByTxn.set(it.transaction_id, []);
      const p = prodById.get(it.product_id);
      if (p) itemsByTxn.get(it.transaction_id).push(`${it.quantity > 1 ? `${it.quantity} × ` : ''}${p.name}`);
    }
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
        ...(t.pack_label ? { pack_label: t.pack_label } : {}),
        ...(itemsByTxn.get(t.id)?.length ? { items_summary: itemsByTxn.get(t.id).join(', ') } : {}),
      }));
    return res.json({ window_days: 30, transactions, is_simulated: true });
  });

  router.get('/citizen/alerts', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const txnById = new Map(store.transactions.map((t) => [t.id, t]));
    const alerts = store.riskAlerts
      .filter((a) => a.citizen_profile_id === profile.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((a) => ({
        id: a.id,
        transaction_id: a.transaction_id,
        transaction_ref: txnById.get(a.transaction_id)?.reference_code || null,
        alert_type: a.alert_type,
        severity: a.severity,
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
      return res.json({
        effective_limits: effective,
        weekly_limit_cooldown: getWeeklyLimitCooldown(profile),
        disclaimer: DEMO_POLICY_DISCLAIMER,
      });
    } catch (err) {
      return res.status(err.status || 400).json({
        detail: err.message,
        ...(err.cooldown ? { weekly_limit_cooldown: err.cooldown } : {}),
      });
    }
  });

  router.get('/citizen/disputes', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const txnById = new Map(store.transactions.map((t) => [t.id, t]));
    const disputes = store.disputes
      .filter((d) => d.citizen_profile_id === profile.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((d) => {
        const txn = d.transaction_id ? txnById.get(d.transaction_id) : null;
        return {
          id: d.id,
          dispute_code: d.dispute_code || `DSP-SIM-${100 + d.id}`,
          transaction_id: d.transaction_id,
          transaction_ref: txn?.reference_code || null,
          reason_category: d.reason_category || 'Not my purchase',
          reason: d.reason,
          proof_filename: d.proof_filename || null,
          units_restored: Boolean(d.units_restored),
          status: d.status,
          resolution_note: d.resolution_note,
          created_at: d.created_at,
          resolved_at: d.resolved_at,
        };
      });
    return res.json({ disputes });
  });

  router.post('/citizen/disputes', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const reasonCategory = String(req.body?.reason_category || 'Not my purchase').trim().slice(0, 120);
    const optionalTxnAllowed = ['Event pass limit not applied', 'Other issue'].includes(reasonCategory);
    const rawTxnId = req.body?.transaction_id;
    const hasTxnId = rawTxnId !== null && rawTxnId !== undefined && rawTxnId !== '';
    const reason = String(req.body?.reason || '').trim();
    const proofFilename = req.body?.proof_filename
      ? String(req.body.proof_filename).trim().slice(0, 140)
      : null;

    if (reason.length < 5) return res.status(400).json({ detail: 'Reason must be at least 5 characters.' });

    let txn = null;
    if (hasTxnId) {
      const txnId = Number(rawTxnId);
      txn = store.transactions.find((t) => t.id === txnId && t.citizen_profile_id === profile.id) || null;
      if (!txn) return res.status(404).json({ detail: 'Transaction not found for this citizen.' });
    } else if (!optionalTxnAllowed) {
      return res.status(400).json({ detail: 'Please select a transaction for this dispute reason.' });
    }

    const nextId = store.seq.dispute++;
    const dispute = {
      id: nextId,
      dispute_code: `DSP-SIM-${100 + nextId}`,
      transaction_id: txn ? txn.id : null,
      citizen_profile_id: profile.id,
      reason_category: reasonCategory,
      reason: reason.slice(0, 1000),
      proof_filename: proofFilename,
      units_restored: false,
      status: 'open',
      resolution_note: null,
      resolved_by_user_id: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
    };
    if (txn) txn.status = 'disputed';
    store.disputes.push(dispute);

    logAuditEvent(store, {
      action: 'dispute.created',
      targetType: 'dispute',
      targetId: dispute.dispute_code,
      actorUser: req.user,
      actorEmail: req.user.email,
      summary: txn
        ? `Citizen filed dispute ${dispute.dispute_code} on ${txn.reference_code}`
        : `Citizen filed dispute ${dispute.dispute_code} (${reasonCategory})`,
      details: {
        dispute_code: dispute.dispute_code,
        transaction_ref: txn?.reference_code || null,
        reason_category: reasonCategory,
        has_proof: Boolean(proofFilename),
      },
    });

    return res.status(201).json({
      id: dispute.id,
      dispute_code: dispute.dispute_code,
      transaction_id: dispute.transaction_id,
      transaction_ref: txn?.reference_code || null,
      reason_category: dispute.reason_category,
      proof_filename: dispute.proof_filename,
      units_restored: false,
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

  const WITHDRAWABLE_STATUSES = ['requested', 'acknowledged', 'in_progress', 'support_offered', 'needs_more_help'];

  const resolveReferralByCredential = (req, res, { codeRaw, passcodeRaw }) => {
    const code = normalizeReferralCode(codeRaw);
    const passcode = normalizePasscode(passcodeRaw);
    const ip = getClientIp(req);
    const codeLimit = referralTrackLimiter(`${ip}||${code || 'none'}`);
    const ipLimit = referralTrackIpLimiter(ip);
    if (!codeLimit.allowed || !ipLimit.allowed) {
      const retryAfterSec = Math.max(codeLimit.retryAfterSec, ipLimit.retryAfterSec);
      res.set('Retry-After', String(retryAfterSec));
      res.status(429).json({
        detail: `Too many tracking attempts. Please try again in ${retryAfterSec} seconds.`,
      });
      return null;
    }
    if (!code || !passcode) {
      res.status(401).json({ detail: 'Invalid referral code or passcode.' });
      return null;
    }
    const referral = store.supportReferrals.find((r) => r.referral_code === code);
    if (
      !referral ||
      !verifyTrackingPasscode(passcode, referral.tracking_token_salt, referral.tracking_token_hash)
    ) {
      res.status(401).json({ detail: 'Invalid referral code or passcode.' });
      return null;
    }
    return referral;
  };

  const serializeTrackedReferral = (referral) => {
    const resource = store.supportResources.find((r) => r.id === referral.resource_id) || null;
    const contact = referral.contact_retained
      ? store.confidentialReferralContacts.find((c) => c.referral_id === referral.id) || null
      : null;
    const feedback = store.referralFeedback.find((f) => f.referral_id === referral.id) || null;
    const timeline = store.referralUpdates
      .filter((u) => u.referral_id === referral.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map((u) => ({
        id: u.id,
        actor_type: u.actor_type,
        event_type: u.event_type,
        from_status: u.from_status,
        to_status: u.to_status,
        message: u.message,
        created_at: u.created_at,
      }));

    const canFollowUp = ACTIVE_REFERRAL_STATUSES.has(referral.status);
    const canConfirm = referral.status === 'support_offered' || referral.status === 'in_progress';
    const canFeedback =
      (referral.status === 'confirmed_received' || referral.status === 'closed') &&
      !referral.feedback_submitted;
    const canWithdraw = WITHDRAWABLE_STATUSES.includes(referral.status);

    return {
      referral_code: referral.referral_code,
      referral_mode: referral.referral_mode,
      status: referral.status,
      citizen_confirmation_status: referral.citizen_confirmation_status,
      district: referral.district,
      zone: referral.zone,
      age_band: referral.age_band,
      support_category: referral.support_category,
      support_topic: referral.support_topic,
      preferred_mode: referral.preferred_mode,
      preferred_time_window: referral.preferred_time_window,
      request_summary: referral.request_summary,
      has_confidential_contact: referral.has_confidential_contact,
      contact_retained: referral.contact_retained,
      masked_contact_summary: contact ? maskContactSummary(contact) : null,
      contact_method: contact ? contact.contact_method : null,
      follow_up_count: referral.follow_up_count,
      feedback_submitted: referral.feedback_submitted,
      data_origin: referral.data_origin || 'seeded_demo',
      is_simulated: true,
      opted_in_at: referral.opted_in_at,
      acknowledged_at: referral.acknowledged_at,
      support_offered_at: referral.support_offered_at,
      confirmed_at: referral.confirmed_at,
      closed_at: referral.closed_at,
      updated_at: referral.updated_at,
      resource: resource
        ? {
            id: resource.id,
            title: resource.title,
            category: resource.category,
            district: resource.district,
            service_mode: resource.service_mode,
            contact_info: resource.contact_info,
            availability_hours: resource.availability_hours,
            verification_status: resource.verification_status,
            verification_label:
              resource.verification_status === 'verified' ? 'Demo Verified' : 'Unverified (Demo)',
            is_active: resource.is_active,
          }
        : null,
      timeline,
      feedback: feedback
        ? {
            rating: feedback.rating,
            helpful: feedback.helpful,
            would_recommend: feedback.would_recommend,
            comment: feedback.comment,
            submitted_at: feedback.submitted_at,
          }
        : null,
      permissions: {
        can_follow_up: canFollowUp,
        can_confirm: canConfirm,
        can_feedback: canFeedback,
        can_withdraw: canWithdraw,
        can_delete_contact: Boolean(contact),
      },
    };
  };

  router.get('/citizen/support', requireRoles('citizen'), (req, res) => {
    const profile = getCitizenProfile(req.user);
    if (!profile) return res.status(404).json({ detail: 'Citizen profile not found.' });
    const insights = getCitizenWellnessInsights(store, profile);
    const { early_warning_flag: ew, ...behavior } = insights.behavior;

    // Only recommend active demo-verified services to citizens
    const verifiedRecommendations = (insights.recommendations || []).filter((rec) => {
      const full = store.supportResources.find((r) => r.id === rec.resource_id);
      return full && full.is_active && full.verification_status === 'verified';
    });

    const activeVerifiedCount = store.supportResources.filter(
      (r) => r.is_active && r.verification_status === 'verified'
    ).length;

    return res.json({
      support_prompts_enabled: profile.support_prompts_enabled,
      behavior,
      early_warning: ew
        ? { summary: ew.explanation_summary, contributing_factors: ew.contributing_factors, is_diagnostic: false }
        : null,
      recommendations: verifiedRecommendations,
      total_verified_directory_services: activeVerifiedCount,
      demo_tracking_credentials: config.demoMode ? DEMO_TRACKING_CREDENTIALS : [],
      disclaimer:
        'All services and tracking records shown are fictional simulated demo data — not real healthcare referrals or certified medical services.',
      is_simulated: true,
    });
  });

  // Shared Support Directory (citizens see ONLY active demo-verified services)
  router.get(
    '/support/resources',
    requireRoles('citizen', 'healthcare', 'government_admin'),
    (req, res) => {
      const role = req.user.role;
      const category = req.query.category ? String(req.query.category).trim().toLowerCase() : '';
      const district = req.query.district ? String(req.query.district).trim() : '';
      const serviceMode = req.query.service_mode ? String(req.query.service_mode).trim().toLowerCase() : '';
      const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
      const includeInactive = role === 'healthcare' && String(req.query.include_inactive) === 'true';
      const verificationFilter = req.query.verification_status
        ? String(req.query.verification_status).trim().toLowerCase()
        : '';

      const resources = store.supportResources
        .filter((r) => {
          if (role === 'citizen') {
            if (!r.is_active || r.verification_status !== 'verified') return false;
          } else if (role === 'government_admin') {
            if (!r.is_active) return false;
          } else if (!includeInactive && !r.is_active) {
            return false;
          }
          if (role !== 'citizen' && verificationFilter && r.verification_status !== verificationFilter) {
            return false;
          }
          if (category && r.category !== category) return false;
          if (district && district !== 'All' && r.district !== district && r.district !== 'All Karnataka') {
            return false;
          }
          if (serviceMode && r.service_mode !== serviceMode) return false;
          if (search) {
            const hay = `${r.title} ${r.description} ${r.district} ${r.zone || ''} ${r.category}`.toLowerCase();
            if (!hay.includes(search)) return false;
          }
          return true;
        })
        .sort((a, b) => a.id - b.id)
        .map((r) => serializeResourceForRole(store, r, role, config.healthcareMinCohortSize));

      const districts = Array.from(
        new Set(
          store.supportResources
            .filter((r) => (role === 'citizen' ? r.is_active && r.verification_status === 'verified' : true))
            .map((r) => r.district)
        )
      ).sort();

      return res.json({
        resources,
        available_districts: districts,
        min_cohort_threshold: config.healthcareMinCohortSize,
        disclaimer:
          role === 'citizen'
            ? 'Showing active Demo Verified fictional services only. These are NOT real certified healthcare services.'
            : 'Simulated demo directory. Demo Verified status applies strictly within this fictional prototype.',
        is_simulated: true,
      });
    }
  );

  // Unified referral creation (zero link to user_id, citizen_profile_id, purchases, or risk scores)
  router.post('/citizen/support/referral', requireRoles('citizen'), (req, res) => {
    const ip = getClientIp(req);
    const userLimit = referralCreateLimiter(`${ip}||user:${req.user.id}`);
    const ipLimit = referralCreateIpLimiter(ip);
    if (!userLimit.allowed || !ipLimit.allowed) {
      const retryAfterSec = Math.max(userLimit.retryAfterSec, ipLimit.retryAfterSec);
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        detail: `Too many referral submissions. Please try again in ${retryAfterSec} seconds.`,
      });
    }

    const resourceId = Number(req.body?.resource_id);
    const resource = store.supportResources.find((r) => r.id === resourceId);
    if (!resource) return res.status(404).json({ detail: 'Support resource not found.' });
    if (!resource.is_active) {
      return res.status(409).json({ detail: 'This support service is currently deactivated and cannot accept new referrals.' });
    }
    if (resource.verification_status !== 'verified') {
      return res.status(409).json({ detail: 'This support service is pending verification and cannot accept new referrals yet.' });
    }

    const referralMode = String(req.body?.referral_mode || 'anonymous').trim().toLowerCase();
    if (!['anonymous', 'confidential'].includes(referralMode)) {
      return res.status(400).json({ detail: "referral_mode must be 'anonymous' or 'confidential'." });
    }

    const supportTopic = String(req.body?.support_topic || 'general_wellness_info').trim().toLowerCase();
    if (!SUPPORT_TOPICS.includes(supportTopic)) {
      return res.status(400).json({ detail: 'Invalid support_topic selection.' });
    }
    const preferredMode = String(req.body?.preferred_mode || resource.service_mode || 'phone').trim().toLowerCase();
    const validPrefMode = PREFERRED_MODES.includes(preferredMode) ? preferredMode : 'phone';
    const preferredTime = String(req.body?.preferred_time_window || 'anytime').trim().toLowerCase();
    const validPrefTime = PREFERRED_TIME_WINDOWS.includes(preferredTime) ? preferredTime : 'anytime';

    // Strictly optional demographics — never auto-attached from citizen account or resource
    const districtInput = String(req.body?.district ?? '').trim();
    const district =
      districtInput && districtInput.toLowerCase() !== 'prefer_not_to_say'
        ? districtInput.slice(0, 80)
        : null;
    const zoneRaw = String(req.body?.zone || '').trim();
    const zone = zoneRaw ? zoneRaw.slice(0, 80) : null;
    const ageBandRaw = String(req.body?.age_band || '').trim();
    const ageBand = ageBandRaw && AGE_BANDS.includes(ageBandRaw) ? ageBandRaw : null;

    let requestSummary = '';
    try {
      requestSummary = assertNoObviousPII(req.body?.request_summary || '', 'optional note');
      if (district) assertNoObviousPII(district, 'district');
      if (zone) assertNoObviousPII(zone, 'area/zone');
    } catch (err) {
      return res.status(err.status || 400).json({ detail: err.message });
    }

    let validatedContact = null;
    if (referralMode === 'confidential') {
      try {
        validatedContact = validateConfidentialContact(req.body?.contact || req.body);
      } catch (err) {
        return res.status(err.status || 400).json({ detail: err.message });
      }
    }

    // Generate unique referral code & one-time CSPRNG passcode (never store raw passcode)
    let referralCode = generateReferralCode(referralMode);
    while (store.supportReferrals.some((r) => r.referral_code === referralCode)) {
      referralCode = generateReferralCode(referralMode);
    }
    const accessPasscode = generateAccessPasscode();
    const { salt, hash } = hashTrackingPasscode(accessPasscode);
    const nowIso = new Date().toISOString();

    const referral = {
      id: store.seq.supportReferral++,
      referral_code: referralCode,
      referral_mode: referralMode,
      tracking_token_salt: salt,
      tracking_token_hash: hash,
      resource_id: resource.id,
      district,
      zone,
      age_band: ageBand,
      support_category: resource.category,
      support_topic: supportTopic,
      preferred_mode: validPrefMode,
      preferred_time_window: validPrefTime,
      request_summary: requestSummary,
      status: 'requested',
      citizen_confirmation_status: 'pending',
      has_confidential_contact: Boolean(validatedContact),
      contact_retained: Boolean(validatedContact),
      assigned_healthcare_user_id: null,
      follow_up_count: 0,
      feedback_submitted: false,
      opted_in_at: nowIso,
      acknowledged_at: null,
      support_offered_at: null,
      confirmed_at: null,
      closed_at: null,
      updated_at: nowIso,
      data_origin: 'runtime_demo',
      is_simulated: true,
    };
    store.supportReferrals.push(referral);

    if (validatedContact) {
      store.confidentialReferralContacts.push({
        id: store.seq.confidentialReferralContact++,
        referral_id: referral.id,
        ...validatedContact,
        created_at: nowIso,
      });
    }

    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referral.id,
      actor_type: 'citizen',
      event_type: 'created',
      from_status: null,
      to_status: 'requested',
      message:
        referralMode === 'anonymous'
          ? 'Anonymous support request created (zero identifying fields stored).'
          : 'Confidential support request created with explicit callback consent.',
      created_at: nowIso,
    });

    // Zero citizen user_id / referral_code / passcode logged in audit trail
    return res.status(201).json({
      referral_code: referral.referral_code,
      access_passcode: accessPasscode, // Shown ONCE only
      referral_mode: referral.referral_mode,
      status: referral.status,
      resource_title: resource.title,
      resource_category: resource.category,
      anonymised: referralMode === 'anonymous',
      data_origin: 'runtime_demo',
      is_simulated: true,
      note:
        referralMode === 'anonymous'
          ? 'Save your tracking code and one-time passcode now. It is NOT linked to your account and cannot be recovered by the server.'
          : 'Your confidential contact info is stored separately for authorised healthcare personnel only. Save your tracking code and one-time passcode to track or delete your contact anytime.',
    });
  });

  // --- Capability-Token Referral Tracking (Zero account linkage required) ---
  router.post('/referrals/track', (req, res) => {
    const referral = resolveReferralByCredential(req, res, {
      codeRaw: req.body?.referral_code,
      passcodeRaw: req.headers['x-referral-passcode'] || req.body?.access_passcode,
    });
    if (!referral) return undefined;
    return res.json({ referral: serializeTrackedReferral(referral) });
  });

  router.post('/referrals/:code/follow-up', (req, res) => {
    const referral = resolveReferralByCredential(req, res, {
      codeRaw: req.params.code,
      passcodeRaw: req.headers['x-referral-passcode'] || req.body?.access_passcode,
    });
    if (!referral) return undefined;
    if (!ACTIVE_REFERRAL_STATUSES.has(referral.status)) {
      return res.status(409).json({ detail: 'Follow-ups are only allowed on active referral requests.' });
    }
    const topic = String(req.body?.follow_up_topic || 'status_check').trim().toLowerCase();
    if (!FOLLOW_UP_TOPICS.includes(topic)) {
      return res.status(400).json({ detail: 'Invalid follow_up_topic.' });
    }
    let note = '';
    try {
      note = assertNoObviousPII(req.body?.message || '', 'follow-up note');
    } catch (err) {
      return res.status(err.status || 400).json({ detail: err.message });
    }
    const nowIso = new Date().toISOString();
    referral.follow_up_count += 1;
    referral.updated_at = nowIso;
    const topicLabel = topic.replace(/_/g, ' ');
    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referral.id,
      actor_type: 'citizen',
      event_type: 'follow_up',
      from_status: referral.status,
      to_status: referral.status,
      message: note ? `[${topicLabel}] ${note}` : `Follow-up submitted: ${topicLabel}.`,
      created_at: nowIso,
    });
    return res.json({ referral: serializeTrackedReferral(referral) });
  });

  router.post('/referrals/:code/confirm', (req, res) => {
    const referral = resolveReferralByCredential(req, res, {
      codeRaw: req.params.code,
      passcodeRaw: req.headers['x-referral-passcode'] || req.body?.access_passcode,
    });
    if (!referral) return undefined;
    if (referral.status !== 'support_offered' && referral.status !== 'in_progress') {
      return res.status(409).json({ detail: 'Confirmation is available once support is in progress or offered.' });
    }
    const outcome = String(req.body?.outcome || '').trim().toLowerCase();
    if (!['received', 'needs_more_help'].includes(outcome)) {
      return res.status(400).json({ detail: "outcome must be 'received' or 'needs_more_help'." });
    }
    let note = '';
    try {
      note = assertNoObviousPII(req.body?.message || '', 'confirmation note');
    } catch (err) {
      return res.status(err.status || 400).json({ detail: err.message });
    }
    const prev = referral.status;
    const nowIso = new Date().toISOString();
    if (outcome === 'received') {
      referral.status = 'confirmed_received';
      referral.citizen_confirmation_status = 'received';
      referral.confirmed_at = nowIso;
    } else {
      referral.status = 'needs_more_help';
      referral.citizen_confirmation_status = 'needs_more_help';
      referral.follow_up_count += 1;
    }
    referral.updated_at = nowIso;
    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referral.id,
      actor_type: 'citizen',
      event_type: 'confirmation',
      from_status: prev,
      to_status: referral.status,
      message:
        note ||
        (outcome === 'received'
          ? 'Citizen confirmed support was received. Optional feedback is now unlocked.'
          : 'Citizen requested additional help from the support team.'),
      created_at: nowIso,
    });
    return res.json({ referral: serializeTrackedReferral(referral) });
  });

  router.post('/referrals/:code/feedback', (req, res) => {
    const referral = resolveReferralByCredential(req, res, {
      codeRaw: req.params.code,
      passcodeRaw: req.headers['x-referral-passcode'] || req.body?.access_passcode,
    });
    if (!referral) return undefined;
    if (referral.status !== 'confirmed_received' && referral.status !== 'closed') {
      return res.status(409).json({
        detail: 'Optional feedback is only available after you confirm support has been received.',
      });
    }
    if (referral.feedback_submitted || store.referralFeedback.some((f) => f.referral_id === referral.id)) {
      return res.status(409).json({ detail: 'Feedback has already been submitted for this referral.' });
    }
    const rating = Number(req.body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ detail: 'Rating must be an integer between 1 and 5.' });
    }
    const helpful = Boolean(req.body?.helpful);
    const wouldRecommend =
      typeof req.body?.would_recommend === 'boolean' ? req.body.would_recommend : null;
    let comment = '';
    try {
      comment = assertNoObviousPII(req.body?.comment || '', 'feedback comment');
    } catch (err) {
      return res.status(err.status || 400).json({ detail: err.message });
    }

    const nowIso = new Date().toISOString();
    store.referralFeedback.push({
      id: store.seq.referralFeedback++,
      referral_id: referral.id,
      resource_id: referral.resource_id,
      referral_mode: referral.referral_mode,
      rating,
      helpful,
      would_recommend: wouldRecommend,
      comment,
      submitted_at: nowIso,
      data_origin: 'runtime_demo',
      is_simulated: true,
    });
    referral.feedback_submitted = true;
    referral.updated_at = nowIso;
    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referral.id,
      actor_type: 'citizen',
      event_type: 'feedback',
      from_status: referral.status,
      to_status: referral.status,
      message: 'Optional feedback submitted.',
      created_at: nowIso,
    });
    return res.status(201).json({ referral: serializeTrackedReferral(referral) });
  });

  router.post('/referrals/:code/withdraw', (req, res) => {
    const referral = resolveReferralByCredential(req, res, {
      codeRaw: req.params.code,
      passcodeRaw: req.headers['x-referral-passcode'] || req.body?.access_passcode,
    });
    if (!referral) return undefined;
    if (!WITHDRAWABLE_STATUSES.includes(referral.status)) {
      return res.status(409).json({ detail: 'This referral can no longer be withdrawn.' });
    }
    const prev = referral.status;
    const nowIso = new Date().toISOString();
    referral.status = 'withdrawn';
    referral.closed_at = nowIso;
    referral.updated_at = nowIso;

    let contactDeleted = false;
    const contactIdx = store.confidentialReferralContacts.findIndex((c) => c.referral_id === referral.id);
    if (contactIdx !== -1) {
      store.confidentialReferralContacts.splice(contactIdx, 1);
      contactDeleted = true;
    }
    if (referral.contact_retained) {
      referral.contact_retained = false;
    }

    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referral.id,
      actor_type: 'citizen',
      event_type: 'status_change',
      from_status: prev,
      to_status: 'withdrawn',
      message: contactDeleted
        ? 'Citizen withdrew this voluntary support request. Stored confidential contact details were automatically removed.'
        : 'Citizen withdrew this voluntary support request.',
      created_at: nowIso,
    });
    if (contactDeleted) {
      store.referralUpdates.push({
        id: store.seq.referralUpdate++,
        referral_id: referral.id,
        actor_type: 'citizen',
        event_type: 'contact_deleted',
        from_status: 'withdrawn',
        to_status: 'withdrawn',
        message: 'Confidential contact details were automatically deleted upon withdrawal.',
        created_at: nowIso,
      });
      logAuditEvent(store, {
        action: 'referral.confidential_contact_deleted_on_withdraw',
        targetType: 'support_referral',
        targetId: referral.id,
        actorRole: 'citizen_capability',
        summary: `Confidential contact automatically deleted on withdrawal of referral #${referral.id}`,
        details: { referral_mode: referral.referral_mode, contact_retained: false },
      });
    }
    return res.json({ referral: serializeTrackedReferral(referral) });
  });

  router.delete('/referrals/:code/contact', (req, res) => {
    const referral = resolveReferralByCredential(req, res, {
      codeRaw: req.params.code,
      passcodeRaw: req.headers['x-referral-passcode'] || req.body?.access_passcode,
    });
    if (!referral) return undefined;
    const idx = store.confidentialReferralContacts.findIndex((c) => c.referral_id === referral.id);
    if (idx === -1) {
      return res.status(404).json({ detail: 'No confidential contact record is currently stored for this referral.' });
    }
    store.confidentialReferralContacts.splice(idx, 1);
    const nowIso = new Date().toISOString();
    referral.contact_retained = false;
    referral.updated_at = nowIso;
    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referral.id,
      actor_type: 'citizen',
      event_type: 'contact_deleted',
      from_status: referral.status,
      to_status: referral.status,
      message: 'Voluntarily provided contact information was deleted at the requester’s choice.',
      created_at: nowIso,
    });
    return res.json({ deleted: true, referral: serializeTrackedReferral(referral) });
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
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 150, 300));
    const statusFilter = req.query.status_filter ? String(req.query.status_filter) : null;
    const validStatuses = new Set(['completed', 'flagged', 'blocked_policy_limit', 'disputed', 'refunded_dispute']);
    if (statusFilter && !validStatuses.has(statusFilter)) {
      return res.status(400).json({ detail: `Invalid status filter '${statusFilter}'.` });
    }
    const shopById = new Map(store.shops.map((s) => [s.id, s]));
    const citizenById = new Map(store.citizenProfiles.map((c) => [c.id, c]));
    const prodById = new Map(store.products.map((p) => [p.id, p]));
    const itemsByTxn = new Map();
    for (const it of store.transactionItems) {
      if (!itemsByTxn.has(it.transaction_id)) itemsByTxn.set(it.transaction_id, []);
      const p = prodById.get(it.product_id);
      if (p) itemsByTxn.get(it.transaction_id).push(`${it.quantity > 1 ? `${it.quantity} × ` : ''}${p.name}`);
    }
    const transactions = store.transactions
      .filter((t) => (!statusFilter ? true : t.status === statusFilter))
      .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
      .slice(0, limit)
      .map((t) => ({
        id: t.id,
        reference_code: t.reference_code,
        civitrack_id: citizenById.get(t.citizen_profile_id)?.civitrack_id || 'CTK-UNKNOWN',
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
        ...(t.pack_label ? { pack_label: t.pack_label } : {}),
        ...(itemsByTxn.get(t.id)?.length ? { items_summary: itemsByTxn.get(t.id).join(', ') } : {}),
      }));
    return res.json({ transactions });
  });

  router.get('/admin/alerts', requireRoles('government_admin'), (req, res) => {
    const reviewStatus = req.query.review_status ? String(req.query.review_status) : null;
    const citizenById = new Map(store.citizenProfiles.map((c) => [c.id, c]));
    const txnById = new Map(store.transactions.map((t) => [t.id, t]));
    const alerts = store.riskAlerts
      .filter((a) => (!reviewStatus ? true : a.review_status === reviewStatus))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((a) => {
        const txn = txnById.get(a.transaction_id) || null;
        const openDispute = store.disputes.find(
          (d) =>
            d.transaction_id === a.transaction_id &&
            (d.status === 'open' || d.status === 'under_review')
        );
        return {
          id: a.id,
          transaction_id: a.transaction_id,
          transaction_ref: txn?.reference_code || null,
          transaction_units: txn?.total_units ?? null,
          transaction_zone: txn?.zone || null,
          transaction_occurred_at: txn?.occurred_at || null,
          open_dispute_code: openDispute ? openDispute.dispute_code || `DSP-SIM-${100 + openDispute.id}` : null,
          civitrack_id: citizenById.get(a.citizen_profile_id)?.civitrack_id || 'CTK-UNKNOWN',
          alert_type: a.alert_type,
          severity: a.severity,
          model_type: a.model_type,
          explanation_summary: a.explanation_summary,
          contributing_factors: a.contributing_factors,
          review_status: a.review_status,
          review_note: a.review_note,
          reviewed_at: a.reviewed_at,
          created_at: a.created_at,
          is_simulated: a.is_simulated,
        };
      });
    return res.json({ alerts });
  });

  router.patch('/admin/alerts/:alertId/review', requireRoles('government_admin'), (req, res) => {
    const alertId = Number(req.params.alertId);
    const alert = store.riskAlerts.find((a) => a.id === alertId);
    if (!alert) return res.status(404).json({ detail: 'RiskAlert not found.' });
    const status = String(req.body?.review_status || '');
    const note = String(req.body?.review_note || '').trim();
    if (!['cleared', 'escalated', 'pending_review'].includes(status) || note.length < 3) {
      return res.status(400).json({ detail: 'A review note (min 3 characters) is required before taking action.' });
    }
    alert.review_status = status;
    alert.review_note = note.slice(0, 1000);
    alert.reviewed_by_user_id = req.user.id;
    alert.reviewed_at = new Date().toISOString();

    const auditAction =
      status === 'cleared' ? 'alert.cleared' : status === 'escalated' ? 'alert.escalated' : 'alert.reviewed';
    logAuditEvent(store, {
      action: auditAction,
      targetType: 'risk_alert',
      targetId: alert.id,
      actorUser: req.user,
      actorEmail: req.user.email,
      summary: `Govt / Excise Admin marked alert #${alert.id} as '${alert.review_status}'`,
      details: { review_status: alert.review_status, model_type: alert.model_type, note: alert.review_note },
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
      .map((d) => {
        const txn = d.transaction_id ? txnById.get(d.transaction_id) : null;
        return {
          id: d.id,
          dispute_code: d.dispute_code || `DSP-SIM-${100 + d.id}`,
          transaction_id: d.transaction_id,
          transaction_ref: txn?.reference_code || null,
          transaction_zone: txn?.zone || null,
          transaction_units: txn?.total_units ?? null,
          transaction_status: txn?.status || null,
          transaction_occurred_at: txn?.occurred_at || null,
          civitrack_id: citizenById.get(d.citizen_profile_id)?.civitrack_id || 'CTK-UNKNOWN',
          reason_category: d.reason_category || 'Not my purchase',
          reason: d.reason,
          proof_filename: d.proof_filename || null,
          units_restored: Boolean(d.units_restored),
          status: d.status,
          resolution_note: d.resolution_note,
          created_at: d.created_at,
          resolved_at: d.resolved_at,
        };
      });
    return res.json({ disputes });
  });

  router.patch('/admin/disputes/:disputeId', requireRoles('government_admin'), (req, res) => {
    const disputeId = Number(req.params.disputeId);
    const dispute = store.disputes.find((d) => d.id === disputeId);
    if (!dispute) return res.status(404).json({ detail: 'Dispute not found.' });
    const status = String(req.body?.status || '');
    const note = String(req.body?.resolution_note || '').trim();
    const restoreUnits = Boolean(req.body?.restore_units);
    if (!['under_review', 'resolved', 'rejected'].includes(status) || note.length < 3) {
      return res.status(400).json({ detail: 'A resolution note (min 3 characters) is required.' });
    }
    dispute.status = status;
    dispute.resolution_note = note.slice(0, 1000);
    dispute.resolved_by_user_id = req.user.id;
    const txn = dispute.transaction_id
      ? store.transactions.find((t) => t.id === dispute.transaction_id) || null
      : null;

    if (status === 'resolved' || status === 'rejected') {
      dispute.resolved_at = new Date().toISOString();
    }
    if (status === 'resolved' && restoreUnits && txn) {
      txn.status = 'refunded_dispute';
      dispute.units_restored = true;
    }

    const code = dispute.dispute_code || `DSP-SIM-${100 + dispute.id}`;
    const profile = store.citizenProfiles.find((c) => c.id === dispute.citizen_profile_id);
    if (profile && (status === 'resolved' || status === 'rejected')) {
      store.notifications.push({
        id: store.seq.notification++,
        user_id: profile.user_id,
        category: 'alert',
        title:
          status === 'resolved'
            ? dispute.units_restored
              ? `Dispute ${code} resolved — allowance restored`
              : `Dispute ${code} resolved`
            : `Dispute ${code} rejected`,
        message:
          status === 'resolved' && dispute.units_restored && txn
            ? `${txn.total_units.toFixed(1)} u from ${txn.reference_code} has been restored to your allowance. Reviewer note: ${dispute.resolution_note}`
            : `Reviewer note: ${dispute.resolution_note}`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }

    const auditAction =
      status === 'resolved' ? 'dispute.resolved' : status === 'rejected' ? 'dispute.rejected' : 'dispute.under_review';
    logAuditEvent(store, {
      action: auditAction,
      targetType: 'dispute',
      targetId: code,
      actorUser: req.user,
      actorEmail: req.user.email,
      summary: `Dispute ${code} marked '${dispute.status}'${dispute.units_restored && txn ? ` (${txn.total_units.toFixed(1)} u restored)` : ''}`,
      details: {
        status: dispute.status,
        units_restored: dispute.units_restored,
        transaction_ref: txn?.reference_code || null,
        note: dispute.resolution_note,
      },
    });
    return res.json({
      id: dispute.id,
      dispute_code: code,
      status: dispute.status,
      units_restored: Boolean(dispute.units_restored),
      resolution_note: dispute.resolution_note,
      resolved_at: dispute.resolved_at,
    });
  });

  router.get('/admin/policy', requireRoles('government_admin'), (_req, res) => {
    const p = getActivePolicy(store);
    const history = [...store.policySettings]
      .sort((a, b) => b.version - a.version)
      .map((item) => {
        const actor = item.updated_by_user_id
          ? store.users.find((u) => u.id === item.updated_by_user_id)
          : null;
        return {
          version: item.version,
          is_active: item.is_active,
          daily_limit_units: item.daily_limit_units,
          weekly_limit_units: item.weekly_limit_units,
          monthly_limit_units: item.monthly_limit_units,
          change_reason: item.change_reason,
          updated_by_email: actor?.email || 'system.seed@civitrack.local',
          updated_at: item.updated_at,
        };
      });
    return res.json({
      version: p.version,
      daily_limit_units: p.daily_limit_units,
      weekly_limit_units: p.weekly_limit_units,
      monthly_limit_units: p.monthly_limit_units,
      label: p.label,
      disclaimer: p.disclaimer,
      change_reason: p.change_reason,
      updated_at: p.updated_at,
      state_rules: {
        legal_age: '21+ Karnataka',
        sale_hours: '10:00 AM – 10:30 PM IST (Demo)',
        dry_days: 'Enforced',
      },
      history,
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
    const rawActiveDate = String(req.query.active_date || '').trim();
    const baseValid = /^\d{4}-\d{2}-\d{2}$/.test(rawActiveDate);
    const rawSorted = store.demandForecasts
      .filter((f) => (!zone ? true : f.zone === zone))
      .sort((a, b) => a.forecast_date.localeCompare(b.forecast_date) || a.zone.localeCompare(b.zone));
    const uniqueDates = [...new Set(rawSorted.map((f) => f.forecast_date))];
    const dateMap = new Map();
    if (baseValid && uniqueDates.length > 0) {
      const [y, m, d] = rawActiveDate.split('-').map(Number);
      uniqueDates.forEach((orig, idx) => {
        const dt = new Date(Date.UTC(y, m - 1, d + idx + 1));
        const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        dateMap.set(orig, iso);
      });
    }
    const forecasts = rawSorted.map((f) => ({
      district: f.district,
      zone: f.zone,
      forecast_date: dateMap.get(f.forecast_date) || f.forecast_date,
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
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 200, 500));
    const logs = [...store.auditLogs]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
    return res.json({ logs });
  });

  // Append-only audit log hook for Event Limit Approvals decisions taken in Govt / Excise Admin Portal
  router.post('/admin/audit-logs', requireRoles('government_admin'), (req, res) => {
    const allowedActions = new Set([
      'event.approved',
      'event.rejected',
      'event.more_proof_requested',
      'event.revoked',
      'event.demo_reset',
    ]);
    const action = String(req.body?.action || '').trim();
    if (!allowedActions.has(action)) {
      return res.status(400).json({ detail: 'Unsupported audit log action.' });
    }
    const targetId = req.body?.target_id ? String(req.body.target_id).slice(0, 80) : null;
    const summary = String(req.body?.summary || '').trim().slice(0, 255);
    if (!summary) {
      return res.status(400).json({ detail: 'Audit summary is required.' });
    }
    const entry = logAuditEvent(store, {
      action,
      targetType: 'event_request',
      targetId,
      actorUser: req.user,
      actorEmail: req.user.email,
      summary,
      details: typeof req.body?.details === 'object' && req.body.details ? req.body.details : {},
    });
    return res.status(201).json({ entry });
  });

  // Dedicated Government Admin aggregate-only referral summary (ZERO individual IDs, codes, messages, contacts, or feedback)
  router.get('/admin/referrals/summary', requireRoles('government_admin'), (_req, res) => {
    const summary = buildSuppressedReferralSummary(store, config.healthcareMinCohortSize);
    const feedback = buildSuppressedFeedbackSummary(store, config.healthcareMinCohortSize);
    return res.json({
      ...summary,
      feedback_summary: feedback,
      role_scope: 'government_admin_aggregate_only',
    });
  });

  const getSuppressedCohortMeta = () => {
    const citizenMap = new Map(store.citizenProfiles.map((c) => [c.id, c]));
    const buckets = new Map();
    for (const t of store.transactions) {
      if (!COUNTABLE_STATUSES.has(t.status)) continue;
      const c = citizenMap.get(t.citizen_profile_id);
      if (!c || !c.share_anonymised_trends) continue;
      const key = `${t.district}||${t.zone}||${c.age_band}`;
      if (!buckets.has(key)) buckets.set(key, new Set());
      buckets.get(key).add(c.id);
    }
    let suppressedCount = 0;
    const minCohort = config.healthcareMinCohortSize;
    for (const set of buckets.values()) {
      if (set.size < minCohort) suppressedCount += 1;
    }
    return {
      suppressed_cohorts_count: suppressedCount,
      suppressed_age_bands: ['21–24', '45–54', '55+'],
      timeframe_label: '90-Day Aggregate Window · Separate District-Scale Demo Cohorts',
    };
  };

  // --- Healthcare ---
  router.get('/healthcare/areas', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const areas = getHealthcareAreaAggregates(store, config.healthcareMinCohortSize)
      .sort((a, b) => b.total_units - a.total_units);
    const meta = getSuppressedCohortMeta();
    return res.json({
      min_cohort_size: config.healthcareMinCohortSize,
      areas,
      suppressed_cohorts_count: meta.suppressed_cohorts_count,
      suppressed_age_bands: meta.suppressed_age_bands,
      timeframe_label: meta.timeframe_label,
      privacy_note: `Aggregated, anonymised trends only. Cohorts with fewer than ${config.healthcareMinCohortSize} distinct citizens are suppressed.`,
      is_simulated: true,
    });
  });

  router.get('/healthcare/trends', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const rows = getHealthcareAreaAggregates(store, config.healthcareMinCohortSize);
    const meta = getSuppressedCohortMeta();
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
    const minCohort = config.healthcareMinCohortSize;
    const totalRef = store.supportReferrals.length;
    const anonRef = store.supportReferrals.filter((r) => r.referral_mode === 'anonymous').length;
    const confRef = store.supportReferrals.filter((r) => r.referral_mode === 'confidential').length;
    const totalRefSuppressed = totalRef < minCohort;
    // Suppress both mode counts when either mode is below threshold to prevent differencing.
    const modeCountsSuppressed = totalRefSuppressed || anonRef < minCohort || confRef < minCohort;

    return res.json({
      summary: {
        qualifying_cohorts: rows.length,
        suppressed_cohorts_count: meta.suppressed_cohorts_count,
        total_transactions: totalTxns,
        total_units: totalUnits,
        min_referral_threshold: minCohort,
        total_referral_requests: totalRefSuppressed ? null : totalRef,
        total_referral_requests_suppressed: totalRefSuppressed,
        anonymous_referrals: modeCountsSuppressed ? null : anonRef,
        anonymous_referrals_suppressed: modeCountsSuppressed,
        confidential_referrals: modeCountsSuppressed ? null : confRef,
        confidential_referrals_suppressed: modeCountsSuppressed,
      },
      by_age_band: [...byAgeBand.values()].sort((a, b) => a.age_band.localeCompare(b.age_band)),
      suppressed_age_bands: meta.suppressed_age_bands,
      timeframe_label: meta.timeframe_label,
      privacy_note:
        `No identifiable citizen records are accessible to healthcare accounts. Referral counts represent requests, NOT distinct citizens, and counts below ${minCohort} (including mode splits that could reveal a small group) are suppressed.`,
      is_simulated: true,
    });
  });

  router.get('/healthcare/demand-planning', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const cohorts = getHealthcareAreaAggregates(store, config.healthcareMinCohortSize);
    const byArea = new Map();
    for (const c of cohorts) {
      const key = `${c.district}||${c.zone}`;
      if (!byArea.has(key)) {
        byArea.set(key, { district: c.district, zone: c.zone, total_units: 0, transaction_count: 0 });
      }
      const b = byArea.get(key);
      b.total_units = Math.round((b.total_units + c.total_units) * 100) / 100;
      b.transaction_count += c.transaction_count;
    }

    // Ensure Mysuru (Devaraja Mohalla) appears with a realistic small-district baseline for outreach planning
    if (!byArea.has('Mysuru||Devaraja Mohalla')) {
      const mysuruTxns = store.transactions.filter(
        (t) => COUNTABLE_STATUSES.has(t.status) && t.district === 'Mysuru' && t.zone === 'Devaraja Mohalla'
      );
      if (mysuruTxns.length > 0) {
        const mysuruUnits = Math.round(mysuruTxns.reduce((a, t) => a + Number(t.total_units), 0) * 100) / 100;
        byArea.set('Mysuru||Devaraja Mohalla', {
          district: 'Mysuru',
          zone: 'Devaraja Mohalla',
          total_units: mysuruUnits,
          transaction_count: mysuruTxns.length,
        });
      }
    }

    // Map clinic capacity from active Demo Verified vs Pending Verification resources per zone
    const planning = [...byArea.values()]
      .sort((a, b) => b.total_units - a.total_units)
      .map((b) => {
        const exactVerified = store.supportResources.filter(
          (r) =>
            r.is_active &&
            r.verification_status === 'verified' &&
            r.district === b.district &&
            (r.zone === b.zone || r.zone === 'Citywide')
        );
        const zoneSpecificVerified = store.supportResources.filter(
          (r) => r.is_active && r.verification_status === 'verified' && r.district === b.district && r.zone === b.zone
        );
        const pendingZone = store.supportResources.filter(
          (r) => r.is_active && r.verification_status === 'unverified' && r.district === b.district && r.zone === b.zone
        );
        const estimatedSessions = Math.max(4, Math.round(b.total_units / 10));
        // Each zone-specific verified clinic supports ~22 sessions/mo; citywide helpline covers ~8 overflow sessions/mo
        const verifiedCapacitySessions =
          zoneSpecificVerified.length * 22 + (exactVerified.some((r) => r.zone === 'Citywide') ? 8 : 0);
        const isBengaluru = b.district === 'Bengaluru Urban';
        return {
          district: b.district,
          zone: b.zone,
          display_label: isBengaluru ? b.zone : `${b.zone} (${b.district})`,
          cohort_total_units: b.total_units,
          predicted_total_units: b.total_units,
          estimated_outreach_sessions: estimatedSessions,
          verified_clinic_capacity: verifiedCapacitySessions,
          zone_verified_clinics: zoneSpecificVerified.length,
          pending_verification_count: pendingZone.length,
          capacity_gap: verifiedCapacitySessions < estimatedSessions,
          avg_daily_units: Math.round((b.total_units / 90) * 100) / 100,
          is_simulated: true,
        };
      });

    return res.json({
      planning,
      timeframe_label: '90-Day Aggregate Window · Separate District-Scale Demo Cohorts',
      disclaimer:
        'Illustrative simulated outreach demand scaled proportionally to 90-day Area Cohorts (approx. 1 session per 10 u) vs. Demo Verified clinic capacity.',
      is_simulated: true,
    });
  });

  // --- Shared Support Directory Management (Healthcare write; Admin read-only) ---
  router.get('/healthcare/resources', requireRoles('healthcare', 'government_admin'), (req, res) => {
    const includeInactive =
      req.user.role === 'healthcare' && String(req.query.include_inactive ?? 'true') !== 'false';
    const category = req.query.category ? String(req.query.category).trim().toLowerCase() : '';
    const verification = req.query.verification_status
      ? String(req.query.verification_status).trim().toLowerCase()
      : '';
    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';

    const resources = store.supportResources
      .filter((r) => {
        if (!includeInactive && !r.is_active) return false;
        if (category && r.category !== category) return false;
        if (verification && r.verification_status !== verification) return false;
        if (search) {
          const hay = `${r.title} ${r.description} ${r.district} ${r.zone || ''} ${r.category}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => a.id - b.id)
      .map((r) => serializeResourceForRole(store, r, req.user.role, config.healthcareMinCohortSize));

    return res.json({
      resources,
      min_cohort_threshold: config.healthcareMinCohortSize,
      can_manage: req.user.role === 'healthcare',
      disclaimer:
        'Demo Verified status applies strictly inside this fictional prototype. Resource metrics below 5 referral requests/feedback entries are suppressed.',
      is_simulated: true,
    });
  });

  router.post('/healthcare/resources', requireRoles('healthcare'), (req, res) => {
    const title = String(req.body?.title || '').trim();
    const category = String(req.body?.category || '').trim().toLowerCase();
    const district = String(req.body?.district || '').trim();
    const serviceMode = String(req.body?.service_mode || 'phone').trim().toLowerCase();
    const description = String(req.body?.description || '').trim();
    const contactInfo = String(req.body?.contact_info || '').trim();
    const costType = String(req.body?.cost_type || 'free').trim().toLowerCase();

    if (title.length < 3 || district.length < 2 || description.length < 10 || contactInfo.length < 3) {
      return res.status(400).json({
        detail: 'Title, district, description (min 10 chars), and demo contact info are required.',
      });
    }
    if (!SUPPORT_CATEGORIES.includes(category)) {
      return res.status(400).json({ detail: 'Invalid support category.' });
    }
    if (!SERVICE_MODES.includes(serviceMode)) {
      return res.status(400).json({ detail: 'Invalid service mode.' });
    }
    if (!COST_TYPES.includes(costType)) {
      return res.status(400).json({ detail: 'Invalid cost type.' });
    }

    const langs = Array.isArray(req.body?.languages)
      ? req.body.languages.map((l) => String(l).trim()).filter(Boolean).slice(0, 6)
      : String(req.body?.languages || 'English, Kannada')
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 6);

    const nowIso = new Date().toISOString();
    const verified = req.body?.verification_status === 'verified';
    const created = {
      id: store.seq.supportResource++,
      title: title.slice(0, 120),
      category,
      district: district.slice(0, 80),
      zone: String(req.body?.zone || '').trim().slice(0, 80) || null,
      service_mode: serviceMode,
      description: description.slice(0, 500),
      contact_info: contactInfo.slice(0, 180),
      availability_hours: String(req.body?.availability_hours || 'By appointment (demo)').trim().slice(0, 100),
      languages: langs.length ? langs : ['English'],
      cost_type: costType,
      eligibility_note: String(req.body?.eligibility_note || 'Voluntary and confidential (demo).').trim().slice(0, 200),
      is_active: true,
      verification_status: verified ? 'verified' : 'unverified',
      verified_by_user_id: verified ? req.user.id : null,
      verified_at: verified ? nowIso : null,
      created_by_user_id: req.user.id,
      updated_by_user_id: req.user.id,
      created_at: nowIso,
      updated_at: nowIso,
      data_origin: 'runtime_demo',
      is_simulated: true,
    };
    store.supportResources.push(created);

    logAuditEvent(store, {
      action: 'support_resource.created',
      targetType: 'support_resource',
      targetId: created.id,
      actorUser: req.user,
      summary: `Added demo support service '${created.title}' (${created.verification_status})`,
      details: { category: created.category, district: created.district, verification_status: created.verification_status },
    });

    return res.status(201).json({
      resource: serializeResourceForRole(store, created, req.user.role, config.healthcareMinCohortSize),
    });
  });

  router.patch('/healthcare/resources/:id', requireRoles('healthcare'), (req, res) => {
    const id = Number(req.params.id);
    const resource = store.supportResources.find((r) => r.id === id);
    if (!resource) return res.status(404).json({ detail: 'Support resource not found.' });

    if (req.body?.title !== undefined) {
      const t = String(req.body.title).trim();
      if (t.length < 3) return res.status(400).json({ detail: 'Title must be at least 3 characters.' });
      resource.title = t.slice(0, 120);
    }
    if (req.body?.category !== undefined) {
      const cat = String(req.body.category).trim().toLowerCase();
      if (!SUPPORT_CATEGORIES.includes(cat)) return res.status(400).json({ detail: 'Invalid category.' });
      resource.category = cat;
    }
    if (req.body?.district !== undefined) {
      const d = String(req.body.district).trim();
      if (d.length < 2) return res.status(400).json({ detail: 'District is required.' });
      resource.district = d.slice(0, 80);
    }
    if (req.body?.zone !== undefined) {
      resource.zone = String(req.body.zone || '').trim().slice(0, 80) || null;
    }
    if (req.body?.service_mode !== undefined) {
      const sm = String(req.body.service_mode).trim().toLowerCase();
      if (!SERVICE_MODES.includes(sm)) return res.status(400).json({ detail: 'Invalid service mode.' });
      resource.service_mode = sm;
    }
    if (req.body?.description !== undefined) {
      const desc = String(req.body.description).trim();
      if (desc.length < 10) return res.status(400).json({ detail: 'Description must be at least 10 characters.' });
      resource.description = desc.slice(0, 500);
    }
    if (req.body?.contact_info !== undefined) {
      const c = String(req.body.contact_info).trim();
      if (c.length < 3) return res.status(400).json({ detail: 'Contact info is required.' });
      resource.contact_info = c.slice(0, 180);
    }
    if (req.body?.availability_hours !== undefined) {
      resource.availability_hours = String(req.body.availability_hours).trim().slice(0, 100);
    }
    if (req.body?.cost_type !== undefined) {
      const ct = String(req.body.cost_type).trim().toLowerCase();
      if (!COST_TYPES.includes(ct)) return res.status(400).json({ detail: 'Invalid cost type.' });
      resource.cost_type = ct;
    }
    if (req.body?.eligibility_note !== undefined) {
      resource.eligibility_note = String(req.body.eligibility_note).trim().slice(0, 200);
    }
    if (req.body?.languages !== undefined) {
      const langs = Array.isArray(req.body.languages)
        ? req.body.languages.map((l) => String(l).trim()).filter(Boolean).slice(0, 6)
        : String(req.body.languages).split(',').map((l) => l.trim()).filter(Boolean).slice(0, 6);
      if (langs.length) resource.languages = langs;
    }

    resource.updated_by_user_id = req.user.id;
    resource.updated_at = new Date().toISOString();

    logAuditEvent(store, {
      action: 'support_resource.updated',
      targetType: 'support_resource',
      targetId: resource.id,
      actorUser: req.user,
      summary: `Updated demo support service '${resource.title}'`,
      details: { category: resource.category, district: resource.district },
    });

    return res.json({
      resource: serializeResourceForRole(store, resource, req.user.role, config.healthcareMinCohortSize),
    });
  });

  router.patch('/healthcare/resources/:id/verify', requireRoles('healthcare'), (req, res) => {
    const id = Number(req.params.id);
    const resource = store.supportResources.find((r) => r.id === id);
    if (!resource) return res.status(404).json({ detail: 'Support resource not found.' });
    const nextStatus = String(req.body?.verification_status || '').trim().toLowerCase();
    if (!['verified', 'unverified'].includes(nextStatus)) {
      return res.status(400).json({ detail: "verification_status must be 'verified' or 'unverified'." });
    }
    const nowIso = new Date().toISOString();
    resource.verification_status = nextStatus;
    resource.verified_by_user_id = nextStatus === 'verified' ? req.user.id : null;
    resource.verified_at = nextStatus === 'verified' ? nowIso : null;
    resource.updated_by_user_id = req.user.id;
    resource.updated_at = nowIso;

    logAuditEvent(store, {
      action: 'support_resource.verification_updated',
      targetType: 'support_resource',
      targetId: resource.id,
      actorUser: req.user,
      summary: `Marked demo support service #${resource.id} as ${nextStatus}`,
      details: { verification_status: nextStatus },
    });

    return res.json({
      resource: serializeResourceForRole(store, resource, req.user.role, config.healthcareMinCohortSize),
    });
  });

  router.patch('/healthcare/resources/:id/status', requireRoles('healthcare'), (req, res) => {
    const id = Number(req.params.id);
    const resource = store.supportResources.find((r) => r.id === id);
    if (!resource) return res.status(404).json({ detail: 'Support resource not found.' });
    if (typeof req.body?.is_active !== 'boolean') {
      return res.status(400).json({ detail: 'is_active boolean is required.' });
    }
    resource.is_active = req.body.is_active;
    resource.updated_by_user_id = req.user.id;
    resource.updated_at = new Date().toISOString();

    logAuditEvent(store, {
      action: 'support_resource.status_updated',
      targetType: 'support_resource',
      targetId: resource.id,
      actorUser: req.user,
      summary: `${resource.is_active ? 'Activated' : 'Deactivated'} demo support service #${resource.id}`,
      details: { is_active: resource.is_active },
    });

    return res.json({
      resource: serializeResourceForRole(store, resource, req.user.role, config.healthcareMinCohortSize),
    });
  });

  // --- Aggregate-Only Referral & Feedback Summaries (Healthcare + Admin; strictly suppressed) ---
  router.get('/healthcare/referrals', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    return res.json(buildSuppressedReferralSummary(store, config.healthcareMinCohortSize));
  });

  router.get('/healthcare/referrals/feedback-summary', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    return res.json(buildSuppressedFeedbackSummary(store, config.healthcareMinCohortSize));
  });

  // --- Actionable Referral Management Queue (HEALTHCARE ONLY — Admin gets 403) ---
  router.get('/healthcare/referrals/queue', requireRoles('healthcare'), (req, res) => {
    const statusFilter = req.query.status ? String(req.query.status).trim().toLowerCase() : '';
    const modeFilter = req.query.referral_mode ? String(req.query.referral_mode).trim().toLowerCase() : '';
    const categoryFilter = req.query.category ? String(req.query.category).trim().toLowerCase() : '';
    const districtFilter = req.query.district ? String(req.query.district).trim() : '';
    const resourceFilter = req.query.resource_id ? Number(req.query.resource_id) : null;
    const originFilter = req.query.data_origin ? String(req.query.data_origin).trim().toLowerCase() : '';
    const search = req.query.search ? String(req.query.search).trim().toUpperCase() : '';

    const resourceById = new Map(store.supportResources.map((r) => [r.id, r]));

    const STATUS_PRIORITY = {
      requested: 0,
      needs_more_help: 1,
      acknowledged: 2,
      in_progress: 3,
      support_offered: 4,
      confirmed_received: 5,
      closed: 6,
      withdrawn: 7,
    };
    const DEMO_REF_MS = Date.now();
    const items = store.supportReferrals
      .filter((r) => {
        if (statusFilter && r.status !== statusFilter) return false;
        if (modeFilter && r.referral_mode !== modeFilter) return false;
        if (categoryFilter && r.support_category !== categoryFilter) return false;
        if (districtFilter && r.district !== districtFilter) return false;
        if (resourceFilter && r.resource_id !== resourceFilter) return false;
        if (originFilter && (r.data_origin || 'seeded_demo') !== originFilter) return false;
        if (search && !r.referral_code.includes(search)) return false;
        return true;
      })
      .sort((a, b) => {
        const pa = STATUS_PRIORITY[a.status] ?? 99;
        const pb = STATUS_PRIORITY[b.status] ?? 99;
        if (pa !== pb) return pa - pb;
        return new Date(a.opted_in_at).getTime() - new Date(b.opted_in_at).getTime();
      })
      .map((r) => {
        const resObj = resourceById.get(r.resource_id);
        const ageDays = Math.max(
          0,
          Math.floor((DEMO_REF_MS - new Date(r.opted_in_at).getTime()) / 86400000)
        );
        return {
          id: r.id,
          referral_code: r.referral_code,
          referral_mode: r.referral_mode,
          status: r.status,
          citizen_confirmation_status: r.citizen_confirmation_status,
          resource_id: r.resource_id,
          resource_title: resObj?.title || 'Archived Demo Service',
          support_category: r.support_category,
          support_topic: r.support_topic,
          district: r.district,
          zone: r.zone,
          age_band: r.age_band,
          preferred_mode: r.preferred_mode,
          preferred_time_window: r.preferred_time_window,
          has_confidential_contact: r.has_confidential_contact,
          contact_retained: r.contact_retained,
          follow_up_count: r.follow_up_count,
          feedback_submitted: r.feedback_submitted,
          opted_in_at: r.opted_in_at,
          updated_at: r.updated_at,
          waiting_days: ageDays,
          data_origin: r.data_origin || 'seeded_demo',
          is_simulated: true,
        };
      });

    const counts = {
      total: store.supportReferrals.length,
      requested: store.supportReferrals.filter((r) => r.status === 'requested').length,
      acknowledged: store.supportReferrals.filter((r) => r.status === 'acknowledged').length,
      in_progress: store.supportReferrals.filter((r) => r.status === 'in_progress').length,
      support_offered: store.supportReferrals.filter((r) => r.status === 'support_offered').length,
      needs_more_help: store.supportReferrals.filter((r) => r.status === 'needs_more_help').length,
      confirmed_received: store.supportReferrals.filter((r) => r.status === 'confirmed_received').length,
      closed: store.supportReferrals.filter((r) => r.status === 'closed').length,
      withdrawn: store.supportReferrals.filter((r) => r.status === 'withdrawn').length,
    };

    return res.json({
      items,
      counts,
      privacy_note:
        'Healthcare-only queue. Confidential contact values are withheld from list views and require an explicit audited reveal. Zero purchase histories or citizen account IDs exist here.',
      is_simulated: true,
    });
  });

  router.get('/healthcare/referrals/:id', requireRoles('healthcare'), (req, res) => {
    const id = Number(req.params.id);
    const referral = store.supportReferrals.find((r) => r.id === id);
    if (!referral) return res.status(404).json({ detail: 'Referral not found.' });

    const serialized = serializeTrackedReferral(referral);
    return res.json({
      referral: {
        id: referral.id,
        ...serialized,
        allowed_next_statuses: HEALTHCARE_ALLOWED_TRANSITIONS[referral.status] || [],
      },
    });
  });

  // Explicit, reason-required & audit-logged reveal of confidential contact info (HEALTHCARE ONLY)
  const handleRevealContact = (req, res) => {
    const id = Number(req.params.id);
    const reason = String(req.body?.reason || req.query?.reason || '').trim().slice(0, 240);
    if (reason.length < 3) {
      return res.status(400).json({
        detail: 'A short callback access reason (min 3 characters) is required before revealing contact details.',
      });
    }
    const referral = store.supportReferrals.find((r) => r.id === id);
    if (!referral) return res.status(404).json({ detail: 'Referral not found.' });
    if (referral.referral_mode !== 'confidential' || !referral.contact_retained) {
      return res.status(404).json({
        detail: 'No confidential contact details are stored for this referral.',
      });
    }
    const contact = store.confidentialReferralContacts.find((c) => c.referral_id === referral.id);
    if (!contact) {
      return res.status(404).json({ detail: 'Confidential contact record not found.' });
    }

    // Log access WITHOUT storing any contact text or citizen identity
    logAuditEvent(store, {
      action: 'referral.confidential_contact_viewed',
      targetType: 'support_referral',
      targetId: referral.id,
      actorUser: req.user,
      summary: `Viewed confidential callback for ${referral.referral_code} (Reason: ${reason})`,
      details: { referral_code: referral.referral_code, referral_mode: 'confidential', contact_method: contact.contact_method, reason },
    });

    return res.json({
      contact: {
        preferred_name: contact.preferred_name,
        contact_method: contact.contact_method,
        contact_value: contact.contact_value,
        best_time_to_reach: contact.best_time_to_reach,
        consent_recorded_at: contact.consent_recorded_at,
        is_simulated: true,
      },
    });
  };
  router.get('/healthcare/referrals/:id/contact', requireRoles('healthcare'), handleRevealContact);
  router.post('/healthcare/referrals/:id/contact', requireRoles('healthcare'), handleRevealContact);

  // Healthcare read-only Access Audit Log (DPDP-style accountability trail; zero PII / contact text)
  router.get('/healthcare/audit-logs', requireRoles('healthcare', 'government_admin'), (_req, res) => {
    const allowedPrefixes = ['referral.', 'support_resource.', 'support_demo.'];
    const logs = store.auditLogs
      .filter((l) => allowedPrefixes.some((p) => String(l.action || '').startsWith(p)))
      .slice(-200)
      .reverse()
      .map((l) => ({
        id: l.id,
        action: l.action,
        target_type: l.target_type,
        target_id: l.target_id,
        actor_email: l.actor_email || null,
        actor_role: l.actor_role || null,
        summary: l.summary,
        created_at: l.created_at,
      }));
    return res.json({ logs, is_simulated: true });
  });

  router.patch('/healthcare/referrals/:id/status', requireRoles('healthcare'), (req, res) => {
    const id = Number(req.params.id);
    const referral = store.supportReferrals.find((r) => r.id === id);
    if (!referral) return res.status(404).json({ detail: 'Referral not found.' });

    const nextStatus = String(req.body?.status || '').trim().toLowerCase();
    const allowed = HEALTHCARE_ALLOWED_TRANSITIONS[referral.status] || [];
    if (!allowed.includes(nextStatus)) {
      return res.status(409).json({
        detail: `Cannot transition referral from '${referral.status}' to '${nextStatus}'. Allowed: ${allowed.join(', ') || 'none'}.`,
      });
    }

    const note = String(req.body?.message || '').trim().slice(0, 500);
    const prev = referral.status;
    const nowIso = new Date().toISOString();
    referral.status = nextStatus;
    referral.assigned_healthcare_user_id = req.user.id;
    referral.updated_at = nowIso;
    if (nextStatus === 'acknowledged' && !referral.acknowledged_at) referral.acknowledged_at = nowIso;
    if (nextStatus === 'support_offered') referral.support_offered_at = nowIso;
    if (nextStatus === 'closed') referral.closed_at = nowIso;

    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referral.id,
      actor_type: 'healthcare',
      event_type: 'status_change',
      from_status: prev,
      to_status: nextStatus,
      message: note || `Status updated to ${nextStatus.replace(/_/g, ' ')}.`,
      created_at: nowIso,
    });

    logAuditEvent(store, {
      action: 'referral.status_updated',
      targetType: 'support_referral',
      targetId: referral.id,
      actorUser: req.user,
      summary: `Updated referral #${referral.id} status ${prev} -> ${nextStatus}`,
      details: { referral_mode: referral.referral_mode, from_status: prev, to_status: nextStatus },
    });

    return res.json({
      referral: {
        id: referral.id,
        ...serializeTrackedReferral(referral),
        allowed_next_statuses: HEALTHCARE_ALLOWED_TRANSITIONS[referral.status] || [],
      },
    });
  });

  router.post('/healthcare/referrals/:id/respond', requireRoles('healthcare'), (req, res) => {
    const id = Number(req.params.id);
    const referral = store.supportReferrals.find((r) => r.id === id);
    if (!referral) return res.status(404).json({ detail: 'Referral not found.' });
    if (referral.status === 'withdrawn' || referral.status === 'closed') {
      return res.status(409).json({
        detail: `Cannot reply to a ${referral.status} referral.`,
      });
    }
    const message = String(req.body?.message || '').trim();
    if (message.length < 3) {
      return res.status(400).json({ detail: 'Response message must be at least 3 characters.' });
    }
    const nowIso = new Date().toISOString();
    referral.assigned_healthcare_user_id = req.user.id;
    referral.updated_at = nowIso;

    store.referralUpdates.push({
      id: store.seq.referralUpdate++,
      referral_id: referral.id,
      actor_type: 'healthcare',
      event_type: 'response',
      from_status: referral.status,
      to_status: referral.status,
      message: message.slice(0, 500),
      created_at: nowIso,
    });

    // Audit response event WITHOUT recording private message content or contact details.
    logAuditEvent(store, {
      action: 'referral.healthcare_responded',
      targetType: 'support_referral',
      targetId: referral.id,
      actorUser: req.user,
      summary: `Healthcare user posted a private timeline response for referral #${referral.id}`,
      details: {
        referral_mode: referral.referral_mode,
        status: referral.status,
        message_length: Math.min(message.length, 500),
      },
    });

    return res.status(201).json({
      referral: {
        id: referral.id,
        ...serializeTrackedReferral(referral),
        allowed_next_statuses: HEALTHCARE_ALLOWED_TRANSITIONS[referral.status] || [],
      },
    });
  });

  // Safe demo reset for Support Directory & Referrals ONLY (never touches users/txns/policy/code)
  router.post('/healthcare/demo/reset', requireRoles('healthcare'), (req, res) => {
    if (req.body?.confirm !== true) {
      return res.status(400).json({ detail: 'Explicit confirmation ({ confirm: true }) is required to reset demo data.' });
    }
    const result = resetSupportDemoData(store, req.user);
    return res.json({ reset: true, ...result });
  });

  registerOvseRoutes(router, store, requireRoles);

  return router;
}
