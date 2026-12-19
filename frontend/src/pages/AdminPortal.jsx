import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  FileText,
  Gavel,
  HeartHandshake,
  LayoutDashboard,
  MapPin,
  RefreshCw,
  Scale,
  Store,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
import { KarnatakaMap } from '../components/maps/KarnatakaMap';
import { HealthcareReferralManager } from '../components/support/HealthcareReferralManager';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatCard,
  StatusBadge,
  SuccessBanner,
} from '../components/ui/StateViews';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview & Map', icon: LayoutDashboard },
  { id: 'alerts', label: 'Risk Alerts', icon: AlertTriangle },
  { id: 'shops', label: 'Shops & Compliance', icon: Store },
  { id: 'transactions', label: 'Transactions', icon: Activity },
  { id: 'forecasts', label: 'Demand Forecast', icon: TrendingUp },
  { id: 'referrals', label: 'Referrals Summary', icon: HeartHandshake },
  { id: 'disputes', label: 'Disputes', icon: Gavel },
  { id: 'policy', label: 'Demo Policy', icon: Scale },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
];

export default function AdminPortal() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [overview, setOverview] = useState(null);
  const [regions, setRegions] = useState([]);
  const [shops, setShops] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [forecasts, setForecasts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [selectedZone, setSelectedZone] = useState('Indiranagar');

  const [policyForm, setPolicyForm] = useState({
    daily_limit_units: '4',
    weekly_limit_units: '14',
    monthly_limit_units: '45',
    change_reason: '',
  });
  const [reviewNotes, setReviewNotes] = useState({});
  const [disputeNotes, setDisputeNotes] = useState({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, reg, sh, tx, al, ds, fc, lg, pol] = await Promise.all([
        apiRequest('/api/admin/overview'),
        apiRequest('/api/admin/analytics/regions'),
        apiRequest('/api/admin/shops'),
        apiRequest('/api/admin/transactions?limit=100'),
        apiRequest('/api/admin/alerts'),
        apiRequest('/api/admin/disputes'),
        apiRequest('/api/admin/forecasts'),
        apiRequest('/api/admin/audit-logs?limit=80'),
        apiRequest('/api/admin/policy'),
      ]);
      setOverview(ov);
      setRegions(reg.regions || []);
      setShops(sh.shops || []);
      setTransactions(tx.transactions || []);
      setAlerts(al.alerts || []);
      setDisputes(ds.disputes || []);
      setForecasts(fc.forecasts || []);
      setAuditLogs(lg.logs || []);
      setPolicyForm({
        daily_limit_units: String(pol.daily_limit_units),
        weekly_limit_units: String(pol.weekly_limit_units),
        monthly_limit_units: String(pol.monthly_limit_units),
        change_reason: '',
      });
    } catch (err) {
      setError(err.message || 'Could not load admin portal data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleReviewAlert = async (alertId, reviewStatus) => {
    setError('');
    setSuccess('');
    const note = (reviewNotes[alertId] || '').trim() || `Marked as ${reviewStatus} by admin review.`;
    try {
      await apiRequest(`/api/admin/alerts/${alertId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ review_status: reviewStatus, review_note: note }),
      });
      setSuccess(`Alert #${alertId} marked as ${reviewStatus}.`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResolveDispute = async (disputeId, status) => {
    setError('');
    setSuccess('');
    const note = (disputeNotes[disputeId] || '').trim() || `Updated to ${status} after human review.`;
    try {
      await apiRequest(`/api/admin/disputes/${disputeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolution_note: note }),
      });
      setSuccess(`Dispute #${disputeId} marked as ${status}.`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleShopStatus = async (shopId, status) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/api/admin/shops/${shopId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note: 'Updated via Admin Portal' }),
      });
      setSuccess(`Shop #${shopId} status updated to ${status}.`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdatePolicy = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest('/api/admin/policy', {
        method: 'PUT',
        body: JSON.stringify({
          daily_limit_units: Number(policyForm.daily_limit_units),
          weekly_limit_units: Number(policyForm.weekly_limit_units),
          monthly_limit_units: Number(policyForm.monthly_limit_units),
          change_reason: policyForm.change_reason,
        }),
      });
      setSuccess(`Demo policy updated to version v${res.version}.`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRecomputeForecasts = async () => {
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest('/api/admin/forecasts/recompute', {
        method: 'POST',
        body: JSON.stringify({ horizon_days: 14 }),
      });
      setSuccess(
        `Recomputed ${res.forecasts_written} simulated forecast rows (MAE: ${res.mae_simulated}, RMSE: ${res.rmse_simulated}).`
      );
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const forecastZones = Array.from(new Set(forecasts.map((f) => f.zone)));
  const activeZone = forecastZones.includes(selectedZone) ? selectedZone : forecastZones[0] || '';
  const zoneForecastSeries = forecasts.filter((f) => f.zone === activeZone);

  return (
    <PortalShell
      title="Government Admin Portal"
      subtitle="Karnataka & Bengaluru oversight, human-reviewed alerts, forecasts & demo policy settings"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
    >
      <div className="space-y-5">
        <ErrorBanner message={error} onRetry={loadAll} />
        <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

        {loading ? (
          <LoadingState />
        ) : (
          <>
            {tab === 'overview' && overview && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    accent
                    label="30-Day Transactions"
                    value={overview.kpis.transactions_30d}
                    helper={`${overview.kpis.units_30d} total std units`}
                    icon={Activity}
                  />
                  <StatCard
                    label="Pending Alerts"
                    value={overview.kpis.pending_alerts}
                    helper={`${overview.kpis.flagged_transactions} flagged sales`}
                    icon={AlertTriangle}
                  />
                  <StatCard
                    label="Open Disputes"
                    value={overview.kpis.open_disputes}
                    helper="Citizen right-to-challenge"
                    icon={Gavel}
                  />
                  <StatCard
                    label="Active Outlets"
                    value={`${overview.kpis.active_shops} / ${overview.kpis.total_shops}`}
                    helper={`${overview.kpis.simulated_citizens} simulated citizens`}
                    icon={Store}
                  />
                </div>

                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="civic-card p-5 lg:col-span-7">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="flex items-center gap-2 text-base font-bold text-forest-900 dark:text-cream-50">
                        <MapPin className="h-4 w-4 text-marigold-500" />
                        Karnataka &amp; Bengaluru Outlets
                      </h2>
                      <span className="civic-pill text-[10px]">Interactive Map</span>
                    </div>
                    <KarnatakaMap shops={shops} />
                  </div>

                  <div className="civic-card p-5 lg:col-span-5">
                    <h2 className="mb-3 text-base font-bold text-forest-900 dark:text-cream-50">
                      Volume by Zone (Units)
                    </h2>
                    <div className="h-[360px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={regions.slice(0, 7)} layout="vertical" margin={{ left: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                          <XAxis type="number" tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="zone" width={95} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="total_units" fill="#2D6A4F" radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'alerts' && (
              <div className="space-y-4">
                <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  Human-in-the-Loop Risk Alerts ({alerts.length})
                </h2>
                {alerts.length === 0 ? (
                  <EmptyState title="No alerts in queue" />
                ) : (
                  alerts.map((a) => (
                    <div key={a.id} className="civic-card p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold">{a.civitrack_id}</span>
                          <StatusBadge value={a.severity} />
                          <span className="rounded bg-sage-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-charcoal-700">
                            {a.model_type} · score {a.score}
                          </span>
                        </div>
                        <StatusBadge value={a.review_status} />
                      </div>
                      <p className="mt-2 text-sm font-medium">{a.explanation_summary}</p>
                      <ul className="mt-2 space-y-1 text-xs text-charcoal-600 dark:text-sage-300">
                        {(a.contributing_factors || []).map((f) => (
                          <li key={f}>• {f}</li>
                        ))}
                      </ul>
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="Add review note..."
                          value={reviewNotes[a.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [a.id]: e.target.value }))
                          }
                          className="min-w-[200px] flex-1 rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                        />
                        <button
                          type="button"
                          onClick={() => handleReviewAlert(a.id, 'cleared')}
                          className="btn-secondary px-4 py-1.5 text-xs"
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewAlert(a.id, 'escalated')}
                          className="btn-primary px-4 py-1.5 text-xs"
                        >
                          Escalate
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'shops' && (
              <div className="civic-card overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                    <tr>
                      <th className="px-4 py-3">Shop</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Compliance</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                    {shops.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3 font-medium">
                          {s.name}
                          <div className="font-mono text-[10px] text-charcoal-600 dark:text-sage-300">
                            {s.shop_code} · {s.license_ref}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {s.zone}, {s.district}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold tabular-nums">
                          {s.compliance_score}%
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={s.status} />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {['active', 'under_review', 'suspended'].map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => handleShopStatus(s.id, st)}
                                className="rounded-full border border-sage-200 px-2.5 py-1 text-[10px] font-semibold capitalize hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700"
                              >
                                {st.replace(/_/g, ' ')}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'transactions' && (
              <div className="civic-card overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Citizen ID</th>
                      <th className="px-4 py-3">Zone</th>
                      <th className="px-4 py-3">Units</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                    {transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-2.5 text-xs tabular-nums">
                          {new Date(t.occurred_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs">{t.reference_code}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{t.civitrack_id}</td>
                        <td className="px-4 py-2.5 text-xs">{t.zone}</td>
                        <td className="px-4 py-2.5 text-xs font-bold tabular-nums">
                          {t.total_units}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge value={t.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'forecasts' && (
              <div className="space-y-5">
                <div className="civic-card flex flex-wrap items-center justify-between gap-3 p-5">
                  <div>
                    <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                      Simulated Area Demand Forecast (Statistical Baseline)
                    </h2>
                    <p className="text-xs text-charcoal-600 dark:text-sage-300">
                      Illustrative predictions trained on fictional simulated data — not real-world forecasts.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={activeZone}
                      onChange={(e) => setSelectedZone(e.target.value)}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs font-semibold dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      {forecastZones.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleRecomputeForecasts}
                      className="btn-primary px-4 py-2 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Recompute 14-Day
                    </button>
                  </div>
                </div>

                <div className="civic-card p-6">
                  {zoneForecastSeries.length === 0 ? (
                    <EmptyState title="No forecasts available" description="Click Recompute 14-Day to generate simulated predictions." />
                  ) : (
                    <div className="h-[320px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={zoneForecastSeries}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                          <XAxis dataKey="forecast_date" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Area
                            type="monotone"
                            dataKey="upper_bound_units"
                            stroke="#A3BAA8"
                            fill="#C7D6CA"
                            fillOpacity={0.25}
                            name="Upper Band"
                          />
                          <Area
                            type="monotone"
                            dataKey="predicted_units"
                            stroke="#133429"
                            fill="#40916C"
                            fillOpacity={0.3}
                            strokeWidth={2.2}
                            name="Predicted Units"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'disputes' && (
              <div className="space-y-4">
                <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  Citizen Disputes &amp; Appeals ({disputes.length})
                </h2>
                {disputes.length === 0 ? (
                  <EmptyState title="No open disputes" />
                ) : (
                  disputes.map((d) => (
                    <div key={d.id} className="civic-card p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-bold">
                          Dispute #{d.id} · <span className="font-mono text-xs">{d.transaction_ref}</span> ({d.civitrack_id})
                        </div>
                        <StatusBadge value={d.status} />
                      </div>
                      <p className="mt-2 text-xs text-charcoal-600 dark:text-sage-200">{d.reason}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <input
                          type="text"
                          placeholder="Resolution note..."
                          value={disputeNotes[d.id] ?? ''}
                          onChange={(e) =>
                            setDisputeNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          className="min-w-[200px] flex-1 rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                        />
                        <button
                          type="button"
                          onClick={() => handleResolveDispute(d.id, 'resolved')}
                          className="btn-primary px-4 py-1.5 text-xs"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveDispute(d.id, 'rejected')}
                          className="btn-secondary px-4 py-1.5 text-xs"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'policy' && (
              <form onSubmit={handleUpdatePolicy} className="civic-card max-w-xl space-y-4 p-6">
                <div className="civic-pill text-[10px]">Demo Policy Settings (Illustrative Only)</div>
                <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  Common Purchase Limits
                </h2>
                <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                  These limits apply uniformly to all citizens regardless of income or social
                  background. They are NOT medically recommended or legally established limits.
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Daily (units)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      required
                      value={policyForm.daily_limit_units}
                      onChange={(e) =>
                        setPolicyForm((p) => ({ ...p, daily_limit_units: e.target.value }))
                      }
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
                      value={policyForm.weekly_limit_units}
                      onChange={(e) =>
                        setPolicyForm((p) => ({ ...p, weekly_limit_units: e.target.value }))
                      }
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
                      value={policyForm.monthly_limit_units}
                      onChange={(e) =>
                        setPolicyForm((p) => ({ ...p, monthly_limit_units: e.target.value }))
                      }
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Reason for Change</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="e.g., Hackathon policy adjustment demo"
                    value={policyForm.change_reason}
                    onChange={(e) =>
                      setPolicyForm((p) => ({ ...p, change_reason: e.target.value }))
                    }
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <button type="submit" className="btn-primary py-2.5 text-xs">
                  Save Versioned Demo Policy
                </button>
              </form>
            )}

            {tab === 'referrals' && (
              <HealthcareReferralManager userRole="government_admin" />
            )}

            {tab === 'audit' && (
              <div className="civic-card overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                    {auditLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 text-xs tabular-nums">
                          {new Date(l.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-xs capitalize">{l.actor_role}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{l.action}</td>
                        <td className="px-4 py-2.5 text-xs">{l.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </PortalShell>
  );
}
