import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  FileWarning,
  HeartHandshake,
  History,
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';
import { PortalShell } from '../components/layout/PortalShell';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatCard,
  StatusBadge,
  SuccessBanner,
} from '../components/ui/StateViews';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'history', label: '30-Day History', icon: History },
  { id: 'alerts', label: 'Alerts & Disputes', icon: AlertTriangle },
  { id: 'limits', label: 'Voluntary Limits', icon: SlidersHorizontal },
  { id: 'support', label: 'Optional Support', icon: HeartHandshake },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'privacy', label: 'Privacy', icon: ShieldCheck },
];

export default function CitizenPortal() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [dashboard, setDashboard] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [supportData, setSupportData] = useState(null);

  const [disputeTxnId, setDisputeTxnId] = useState('');
  const [disputeReason, setDisputeReason] = useState('');
  const [selectedTxn, setSelectedTxn] = useState(null);

  const [limitForm, setLimitForm] = useState({
    daily: '',
    weekly: '',
    monthly: '',
  });
  const [privacyForm, setPrivacyForm] = useState({
    share_anonymised_trends: true,
    support_prompts_enabled: true,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, txnRes, alertRes, disputeRes, noteRes, supRes] = await Promise.all([
        apiRequest('/api/citizen/dashboard'),
        apiRequest('/api/citizen/transactions'),
        apiRequest('/api/citizen/alerts'),
        apiRequest('/api/citizen/disputes'),
        apiRequest('/api/citizen/notifications'),
        apiRequest('/api/citizen/support'),
      ]);
      setDashboard(dashRes);
      setTransactions(txnRes.transactions || []);
      setAlerts(alertRes.alerts || []);
      setDisputes(disputeRes.disputes || []);
      setNotifications(noteRes.notifications || []);
      setSupportData(supRes);

      const eff = dashRes.usage.effective_limits;
      setLimitForm({
        daily: String(eff.daily_limit_units),
        weekly: String(eff.weekly_limit_units),
        monthly: String(eff.monthly_limit_units),
      });
      setPrivacyForm({
        share_anonymised_trends: dashRes.profile.share_anonymised_trends,
        support_prompts_enabled: dashRes.profile.support_prompts_enabled,
      });
    } catch (err) {
      setError(err.message || 'Could not load citizen portal data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveLimits = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest('/api/citizen/limits', {
        method: 'PUT',
        body: JSON.stringify({
          voluntary_daily_limit_units: Number(limitForm.daily),
          voluntary_weekly_limit_units: Number(limitForm.weekly),
          voluntary_monthly_limit_units: Number(limitForm.monthly),
        }),
      });
      setSuccess('Voluntary personal limits updated.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateDispute = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest('/api/citizen/disputes', {
        method: 'POST',
        body: JSON.stringify({
          transaction_id: Number(disputeTxnId),
          reason: disputeReason,
        }),
      });
      setDisputeReason('');
      setDisputeTxnId('');
      setSuccess('Dispute submitted for human review.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSavePrivacy = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest('/api/citizen/privacy', {
        method: 'PUT',
        body: JSON.stringify(privacyForm),
      });
      setSuccess('Privacy and support preferences saved.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleMarkRead = async (id) => {
    try {
      await apiRequest(`/api/citizen/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAnonymousReferral = async (resourceId) => {
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest('/api/citizen/support/referral', {
        method: 'POST',
        body: JSON.stringify({ resource_id: resourceId }),
      });
      setSuccess(`Anonymous referral logged (${res.referral_code}). Not linked to your purchase history.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const allowanceChart = dashboard
    ? [
        {
          period: 'Daily',
          Used: dashboard.usage.daily_used_units,
          Remaining: dashboard.usage.daily_remaining_units,
        },
        {
          period: 'Weekly',
          Used: dashboard.usage.weekly_used_units,
          Remaining: dashboard.usage.weekly_remaining_units,
        },
        {
          period: 'Monthly',
          Used: dashboard.usage.monthly_used_units,
          Remaining: dashboard.usage.monthly_remaining_units,
        },
      ]
    : [];

  return (
    <PortalShell
      title="Citizen Portal"
      subtitle={
        dashboard
          ? `${dashboard.profile.civitrack_id} · Masked Ref ${dashboard.profile.masked_id_ref} · ${dashboard.profile.zone}`
          : 'Your personal allowance, 30-day history, disputes & voluntary support'
      }
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
    >
      <div className="space-y-5">
        <ErrorBanner message={error} onRetry={loadAll} />
        <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

        {loading ? (
          <LoadingState />
        ) : !dashboard ? (
          <EmptyState title="Dashboard unavailable" description="Please verify the backend server is running." />
        ) : (
          <>
            {tab === 'overview' && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    accent
                    label="Daily Remaining"
                    value={`${dashboard.usage.daily_remaining_units} u`}
                    helper={`of ${dashboard.usage.effective_limits.daily_limit_units} units cap`}
                    icon={ShieldCheck}
                  />
                  <StatCard
                    label="Weekly Remaining"
                    value={`${dashboard.usage.weekly_remaining_units} u`}
                    helper={`of ${dashboard.usage.effective_limits.weekly_limit_units} units cap`}
                  />
                  <StatCard
                    label="Monthly Remaining"
                    value={`${dashboard.usage.monthly_remaining_units} u`}
                    helper={`of ${dashboard.usage.effective_limits.monthly_limit_units} units cap`}
                  />
                  <StatCard
                    label="30-Day Purchases"
                    value={dashboard.counts.transactions_30d}
                    helper={`${dashboard.counts.open_disputes} open dispute(s)`}
                    icon={History}
                  />
                </div>

                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="civic-card p-6 lg:col-span-7">
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                          Remaining Allowance vs. Usage
                        </h2>
                        <p className="text-xs text-charcoal-600 dark:text-sage-300">
                          Demo policy v{dashboard.common_policy.version} (illustrative only)
                        </p>
                      </div>
                      {dashboard.usage.effective_limits.has_voluntary_override && (
                        <span className="civic-pill text-[11px]">Voluntary Cap Active</span>
                      )}
                    </div>
                    <div className="h-[250px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={allowanceChart}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                          <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                          <YAxis tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Bar dataKey="Used" stackId="a" fill="#D99326" radius={[0, 0, 6, 6]} />
                          <Bar dataKey="Remaining" stackId="a" fill="#2D6A4F" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="civic-card p-6 lg:col-span-5">
                    <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                      Policy Transparency
                    </h2>
                    <p className="mt-2 text-xs leading-relaxed text-charcoal-600 dark:text-sage-200/85">
                      {dashboard.common_policy.disclaimer}
                    </p>
                    <div className="mt-5 grid grid-cols-3 gap-2.5 text-center tabular-nums">
                      <div className="rounded-xl bg-sage-50 p-3 dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                          Daily
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-forest-900 dark:text-cream-50">
                          {dashboard.common_policy.daily_limit_units}
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                          Weekly
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-forest-900 dark:text-cream-50">
                          {dashboard.common_policy.weekly_limit_units}
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                          Monthly
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-forest-900 dark:text-cream-50">
                          {dashboard.common_policy.monthly_limit_units}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('limits')}
                      className="btn-secondary mt-5 w-full py-2.5 text-xs"
                    >
                      Set Voluntary Lower Limit
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'history' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                      30-Day Purchase History
                    </h2>
                    <p className="text-xs text-charcoal-600 dark:text-sage-300">
                      Click any row to view details or challenge a transaction.
                    </p>
                  </div>
                </div>
                {transactions.length === 0 ? (
                  <EmptyState title="No transactions in the last 30 days" />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Reference</th>
                          <th className="px-4 py-3">Shop</th>
                          <th className="px-4 py-3">Units</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {transactions.map((txn) => (
                          <tr
                            key={txn.id}
                            onClick={() => setSelectedTxn(txn)}
                            className="cursor-pointer transition hover:bg-sage-50/70 dark:hover:bg-charcoal-700/40"
                          >
                            <td className="px-4 py-3 text-xs tabular-nums">
                              {new Date(txn.occurred_at).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs">{txn.reference_code}</td>
                            <td className="px-4 py-3 text-xs font-medium">{txn.shop_name}</td>
                            <td className="px-4 py-3 text-xs font-bold tabular-nums">{txn.total_units}</td>
                            <td className="px-4 py-3 text-xs tabular-nums">₹{txn.total_amount_inr}</td>
                            <td className="px-4 py-3">
                              <StatusBadge value={txn.status} />
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDisputeTxnId(String(txn.id));
                                  setTab('alerts');
                                }}
                                className="text-xs font-semibold text-forest-700 hover:underline dark:text-marigold-300"
                              >
                                Dispute
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {selectedTxn && (
                  <div className="civic-card p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                          Transaction Detail · {selectedTxn.reference_code}
                        </h3>
                        <p className="mt-1 text-xs text-charcoal-600 dark:text-sage-300">
                          {selectedTxn.shop_name} ({selectedTxn.zone}, {selectedTxn.district}) ·{' '}
                          {selectedTxn.total_volume_ml} ml · {selectedTxn.total_units} std units
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedTxn(null)}
                        className="text-xs font-semibold underline"
                      >
                        Close
                      </button>
                    </div>
                    {selectedTxn.flag_reason && (
                      <p className="mt-3 rounded-xl bg-marigold-300/20 px-3 py-2 text-xs font-medium text-forest-900 dark:text-marigold-300">
                        Advisory note: {selectedTxn.flag_reason}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'alerts' && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                    Explainable Alerts (Human Review)
                  </h2>
                  {alerts.length === 0 ? (
                    <EmptyState title="No alerts on your account" description="Alerts never automatically punish you." />
                  ) : (
                    alerts.map((a) => (
                      <div key={a.id} className="civic-card p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <FileWarning className="h-4 w-4 text-marigold-500" />
                            <span className="text-sm font-bold capitalize">
                              {a.alert_type.replace(/_/g, ' ')}
                            </span>
                            <span className="rounded bg-sage-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-charcoal-700">
                              {a.model_type}
                            </span>
                          </div>
                          <StatusBadge value={a.review_status} />
                        </div>
                        <p className="mt-2.5 text-sm text-charcoal-700 dark:text-sage-100">
                          {a.explanation_summary}
                        </p>
                        <ul className="mt-3 space-y-1 text-xs text-charcoal-600 dark:text-sage-300">
                          {(a.contributing_factors || []).map((f) => (
                            <li key={f}>• {f}</li>
                          ))}
                        </ul>
                        {a.review_note && (
                          <div className="mt-3 rounded-xl bg-sage-50 p-2.5 text-xs dark:bg-charcoal-900">
                            Reviewer note: {a.review_note}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-5 lg:col-span-5">
                  <form onSubmit={handleCreateDispute} className="civic-card space-y-4 p-5">
                    <h3 className="text-base font-bold text-forest-900 dark:text-cream-50">
                      Submit a Transaction Dispute
                    </h3>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Transaction</label>
                      <select
                        required
                        value={disputeTxnId}
                        onChange={(e) => setDisputeTxnId(e.target.value)}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      >
                        <option value="">Select a transaction...</option>
                        {transactions.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.reference_code} ({t.total_units} u · {t.zone})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Explanation</label>
                      <textarea
                        required
                        minLength={5}
                        rows={3}
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                        placeholder="Explain why you are challenging this transaction..."
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <button type="submit" className="btn-primary w-full py-2.5 text-xs">
                      Submit Dispute
                    </button>
                  </form>

                  <div className="civic-card p-5">
                    <h3 className="mb-3 text-sm font-bold text-forest-900 dark:text-cream-50">
                      Your Disputes ({disputes.length})
                    </h3>
                    {disputes.length === 0 ? (
                      <p className="text-xs text-charcoal-600 dark:text-sage-300">
                        No disputes submitted yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {disputes.map((d) => (
                          <div key={d.id} className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold">Dispute #{d.id}</span>
                              <StatusBadge value={d.status} />
                            </div>
                            <p className="mt-1 text-charcoal-600 dark:text-sage-300">{d.reason}</p>
                            {d.resolution_note && (
                              <p className="mt-1 font-medium text-forest-800 dark:text-marigold-300">
                                Resolution: {d.resolution_note}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === 'limits' && (
              <form onSubmit={handleSaveLimits} className="civic-card max-w-xl space-y-4 p-6">
                <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  Voluntary Personal Limits
                </h2>
                <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                  You may voluntarily set <strong>lower</strong> caps than the common demo policy (
                  {dashboard.common_policy.daily_limit_units} /{' '}
                  {dashboard.common_policy.weekly_limit_units} /{' '}
                  {dashboard.common_policy.monthly_limit_units} units). Higher limits are rejected
                  by the backend.
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Daily (units)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={limitForm.daily}
                      onChange={(e) => setLimitForm((p) => ({ ...p, daily: e.target.value }))}
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Weekly (units)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={limitForm.weekly}
                      onChange={(e) => setLimitForm((p) => ({ ...p, weekly: e.target.value }))}
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Monthly (units)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={limitForm.monthly}
                      onChange={(e) => setLimitForm((p) => ({ ...p, monthly: e.target.value }))}
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                  </div>
                </div>
                <button type="submit" className="btn-primary py-2.5 text-xs">
                  Save Voluntary Limits
                </button>
              </form>
            )}

            {tab === 'support' && supportData && (
              <div className="space-y-5">
                {supportData.early_warning && (
                  <div className="civic-card border-marigold-400/50 bg-marigold-300/15 p-5">
                    <div className="text-xs font-bold uppercase tracking-wider text-marigold-600 dark:text-marigold-300">
                      Optional Wellness Notice · Non-Diagnostic
                    </div>
                    <p className="mt-1.5 text-sm font-medium">{supportData.early_warning.summary}</p>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {(supportData.recommendations || []).length === 0 ? (
                    <EmptyState
                      title="Support prompts paused"
                      description="Enable voluntary support tips in the Privacy tab whenever you want."
                    />
                  ) : (
                    supportData.recommendations.map((res) => (
                      <div key={res.resource_id} className="civic-card flex flex-col justify-between p-5">
                        <div>
                          <div className="civic-pill text-[10px] capitalize">{res.category}</div>
                          <h3 className="mt-3 text-base font-bold text-forest-900 dark:text-cream-50">
                            {res.title}
                          </h3>
                          <p className="mt-1.5 text-xs text-charcoal-600 dark:text-sage-200/85">
                            {res.description}
                          </p>
                          <p className="mt-3 rounded-lg bg-sage-50 p-2.5 text-[11px] text-forest-800 dark:bg-charcoal-900 dark:text-sage-200">
                            <strong>Why shown:</strong> {res.why_shown}
                          </p>
                        </div>
                        <div className="mt-4">
                          <div className="mb-2 text-[11px] font-medium text-charcoal-600 dark:text-sage-300">
                            {res.contact_info}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAnonymousReferral(res.resource_id)}
                            className="btn-secondary w-full py-2 text-xs"
                          >
                            Request Anonymous Referral
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'notifications' && (
              <div className="space-y-3">
                <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  Notifications
                </h2>
                {notifications.length === 0 ? (
                  <EmptyState title="You're all caught up" />
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`civic-card flex flex-wrap items-center justify-between gap-3 p-4 ${
                        !n.is_read ? 'border-marigold-400/60' : 'opacity-80'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold text-forest-900 dark:text-cream-50">
                          {n.title}
                        </div>
                        <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
                          {n.message}
                        </p>
                      </div>
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(n.id)}
                          className="btn-secondary px-3 py-1.5 text-xs"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'privacy' && (
              <form onSubmit={handleSavePrivacy} className="civic-card max-w-xl space-y-5 p-6">
                <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  Privacy &amp; Support Settings
                </h2>
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={privacyForm.share_anonymised_trends}
                    onChange={(e) =>
                      setPrivacyForm((p) => ({ ...p, share_anonymised_trends: e.target.checked }))
                    }
                    className="mt-1 h-4 w-4 rounded accent-forest-700"
                  />
                  <span>
                    <strong>Include in anonymised area trends</strong>
                    <span className="block text-xs text-charcoal-600 dark:text-sage-300">
                      Allows your district/age-band counts to appear in aggregated public-health
                      reports (minimum cohort size 5). Never shares your identity.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={privacyForm.support_prompts_enabled}
                    onChange={(e) =>
                      setPrivacyForm((p) => ({ ...p, support_prompts_enabled: e.target.checked }))
                    }
                    className="mt-1 h-4 w-4 rounded accent-forest-700"
                  />
                  <span>
                    <strong>Show optional wellness support suggestions</strong>
                    <span className="block text-xs text-charcoal-600 dark:text-sage-300">
                      Voluntary and non-judgmental. Disable anytime with zero impact on your account.
                    </span>
                  </span>
                </label>

                <button type="submit" className="btn-primary py-2.5 text-xs">
                  Save Preferences
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </PortalShell>
  );
}
