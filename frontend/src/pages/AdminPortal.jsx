import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Gavel,
  HeartHandshake,
  Info,
  LayoutDashboard,
  Lock,
  MapPin,
  RefreshCw,
  Scale,
  Search,
  Store,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';
import { PortalShell } from '../components/layout/PortalShell';
import { KarnatakaMap } from '../components/maps/KarnatakaMap';
import { HealthcareReferralManager } from '../components/support/HealthcareReferralManager';
import { EventApprovalsView } from '../components/shopkeeper/EventApprovalsView';
import { DemoDateControl } from '../components/ui/DemoDateControl';
import { useEventRequests } from '../context/EventRequestsContext';
import { useLanguage } from '../i18n';
import {
  describeTransactionPack,
  formatAggregateMlRaw,
  formatAggregateVolume,
  formatMl,
  formatMlRaw,
  getFitLine,
  mlToUnits,
  unitsToMl,
  VOLUME_TOOLTIP_EN,
  VOLUME_TOOLTIP_KN,
} from '../utils/volumeDisplay';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatCard,
  StatusBadge,
  SuccessBanner,
} from '../components/ui/StateViews';

const NAV_DEFS = [
  { id: 'overview', key: 'adm.overview', icon: LayoutDashboard },
  { id: 'event_approvals', key: 'adm.eventApprovals', icon: ClipboardCheck },
  { id: 'alerts', key: 'adm.alerts', icon: AlertTriangle },
  { id: 'shops', key: 'adm.shops', icon: Store },
  { id: 'transactions', key: 'adm.transactions', icon: Activity },
  { id: 'forecasts', key: 'adm.forecasts', icon: TrendingUp },
  { id: 'referrals', key: 'adm.referrals', icon: HeartHandshake },
  { id: 'disputes', key: 'adm.disputes', icon: Gavel },
  { id: 'policy', key: 'adm.policy', icon: Scale },
  { id: 'audit', key: 'adm.audit', icon: FileText },
];

const ROLE_DISPLAY_MAP = {
  government_admin: 'Govt / Excise Admin',
  shopkeeper: 'Shopkeeper',
  healthcare: 'Public Health',
  citizen: 'Citizen',
  system: 'System',
  anonymous: 'Anonymous',
};

function formatRoleLabel(role) {
  return ROLE_DISPLAY_MAP[role] || String(role || 'System').replace(/_/g, ' ');
}

function formatIst(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return `${dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })} IST`;
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsv(filename, headers, rows) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function computeShopBreakdown(shop) {
  const score = Number(shop.compliance_score) || 90;
  // Deterministic illustrative breakdown that averages to shop.compliance_score
  const timelyScans = Math.min(100, Math.max(70, Math.round((score + 1.4) * 10) / 10));
  const livenessPass = Math.min(100, Math.max(68, Math.round((score - 0.8) * 10) / 10));
  const noOverrides = Math.min(100, Math.max(72, Math.round((score * 3 - timelyScans - livenessPass) * 10) / 10));
  return [
    { label: 'Timely QR / Credential Scans', weight: '40%', value: timelyScans },
    { label: 'Live Face-Match Liveness Checks', weight: '35%', value: livenessPass },
    { label: 'Zero Unverified Overrides', weight: '25%', value: noOverrides },
  ];
}

export default function AdminPortal() {
  const location = useLocation();
  const { lang, t } = useLanguage();
  const volumeTooltip = lang === 'kn' ? VOLUME_TOOLTIP_KN : VOLUME_TOOLTIP_EN;
  const navItems = useMemo(
    () => NAV_DEFS.map((item) => ({ id: item.id, label: t(item.key), icon: item.icon })),
    [t]
  );
  const [tab, setTab] = useState(
    location.state?.initialTab === 'event_approvals' ? 'event_approvals' : 'overview'
  );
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
  const { activeDemoDate } = useEventRequests();
  const [policyMeta, setPolicyMeta] = useState({
    version: 1,
    updated_at: null,
    state_rules: {
      legal_age: '21+ Karnataka',
      sale_hours: '10:00 AM – 10:30 PM IST (Demo)',
      dry_days: 'Enforced',
    },
    history: [],
  });
  const [selectedZone, setSelectedZone] = useState('Indiranagar');

  const [policyForm, setPolicyForm] = useState({
    daily_limit_ml: '180',
    weekly_limit_ml: '540',
    monthly_limit_ml: '1800',
    change_reason: '',
  });
  const [reviewNotes, setReviewNotes] = useState({});
  const [disputeNotes, setDisputeNotes] = useState({});
  const [disputeRestoreUnits, setDisputeRestoreUnits] = useState({});
  const [proofPreview, setProofPreview] = useState(null);
  const [breakdownShop, setBreakdownShop] = useState(null);

  // Filters: Transactions
  const [txnSearch, setTxnSearch] = useState('');
  const [txnZoneFilter, setTxnZoneFilter] = useState('All');
  const [txnStatusFilter, setTxnStatusFilter] = useState('All');

  // Filters: Audit Logs
  const [auditSearch, setAuditSearch] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState('All');

  const handleTabChange = (nextTab) => {
    setTab(nextTab);
    setSuccess('');
    setError('');
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, reg, sh, tx, al, ds, fc, lg, pol] = await Promise.all([
        apiRequest('/api/admin/overview'),
        apiRequest('/api/admin/analytics/regions'),
        apiRequest('/api/admin/shops'),
        apiRequest('/api/admin/transactions?limit=150'),
        apiRequest('/api/admin/alerts'),
        apiRequest('/api/admin/disputes'),
        apiRequest(`/api/admin/forecasts?active_date=${encodeURIComponent(activeDemoDate)}`),
        apiRequest('/api/admin/audit-logs?limit=200'),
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
      setPolicyMeta({
        version: pol.version || 1,
        updated_at: pol.updated_at || null,
        state_rules: pol.state_rules || {
          legal_age: '21+ Karnataka',
          sale_hours: '10:00 AM – 10:30 PM IST (Demo)',
          dry_days: 'Enforced',
        },
        history: pol.history || [],
      });
      setPolicyForm({
        daily_limit_ml: String(unitsToMl(pol.daily_limit_units)),
        weekly_limit_ml: String(unitsToMl(pol.weekly_limit_units)),
        monthly_limit_ml: String(unitsToMl(pol.monthly_limit_units)),
        change_reason: '',
      });
    } catch (err) {
      setError(err.message || 'Could not load admin portal data.');
    } finally {
      setLoading(false);
    }
  }, [activeDemoDate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleReviewAlert = async (alertId, reviewStatus) => {
    setError('');
    setSuccess('');
    const note = (reviewNotes[alertId] || '').trim();
    if (note.length < 3) {
      setError('Please enter a review note (at least 3 characters) before clearing or escalating an alert.');
      return;
    }
    try {
      await apiRequest(`/api/admin/alerts/${alertId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ review_status: reviewStatus, review_note: note }),
      });
      setSuccess(`Alert #${alertId} marked as ${reviewStatus}.`);
      setReviewNotes((prev) => ({ ...prev, [alertId]: '' }));
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResolveDispute = async (dispute, status) => {
    setError('');
    setSuccess('');
    const note = (disputeNotes[dispute.id] || '').trim();
    if (note.length < 3) {
      setError('Please enter a resolution note (at least 3 characters) before updating a dispute.');
      return;
    }
    const restoreUnits = status === 'resolved' && Boolean(disputeRestoreUnits[dispute.id] ?? true);
    try {
      const res = await apiRequest(`/api/admin/disputes/${dispute.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resolution_note: note,
          restore_units: restoreUnits,
        }),
      });
      setSuccess(
        `Dispute ${res.dispute_code || `#${dispute.id}`} marked as ${status}${
          res.units_restored ? ' (allowance ml restored).' : '.'
        }`
      );
      setDisputeNotes((prev) => ({ ...prev, [dispute.id]: '' }));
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
        body: JSON.stringify({ status, note: 'Updated via Govt / Excise Admin Portal' }),
      });
      setSuccess(`Shop #${shopId} status updated to ${status.replace(/_/g, ' ')}.`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdatePolicy = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const dMl = Number(policyForm.daily_limit_ml);
    const wMl = Number(policyForm.weekly_limit_ml);
    const mMl = Number(policyForm.monthly_limit_ml);
    if (!(dMl > 0 && wMl > 0 && mMl > 0)) {
      setError('All policy limits must be greater than zero.');
      return;
    }
    if (dMl > wMl || wMl > mMl) {
      setError('Limit hierarchy invalid: Daily must be ≤ Weekly, and Weekly must be ≤ Monthly.');
      return;
    }
    if (policyForm.change_reason.trim().length < 3) {
      setError('Please provide a Reason for Change (at least 3 characters).');
      return;
    }
    try {
      const res = await apiRequest('/api/admin/policy', {
        method: 'PUT',
        body: JSON.stringify({
          daily_limit_units: mlToUnits(dMl),
          weekly_limit_units: mlToUnits(wMl),
          monthly_limit_units: mlToUnits(mMl),
          change_reason: policyForm.change_reason.trim(),
        }),
      });
      setSuccess(`Demo policy updated to version v${res.version} (${formatMlRaw(dMl)} / ${formatMlRaw(wMl)} / ${formatMlRaw(mMl)}).`);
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

  const sortedRegions = useMemo(
    () =>
      [...regions]
        .sort((a, b) => b.total_units - a.total_units)
        .slice(0, 7)
        .map((r) => ({ ...r, total_ml: unitsToMl(r.total_units) })),
    [regions]
  );

  const forecastZones = useMemo(
    () => Array.from(new Set(forecasts.map((f) => f.zone))),
    [forecasts]
  );
  const activeZone = forecastZones.includes(selectedZone) ? selectedZone : forecastZones[0] || '';
  const zoneForecastSeries = useMemo(
    () =>
      forecasts
        .filter((f) => f.zone === activeZone)
        .map((f) => ({
          ...f,
          predicted_ml: unitsToMl(f.predicted_units),
          upper_bound_ml: unitsToMl(f.upper_bound_units),
        })),
    [forecasts, activeZone]
  );

  const txnZones = useMemo(
    () => ['All', ...Array.from(new Set(transactions.map((t) => t.zone))).sort()],
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    const q = txnSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (txnZoneFilter !== 'All' && t.zone !== txnZoneFilter) return false;
      if (txnStatusFilter !== 'All' && t.status !== txnStatusFilter) return false;
      if (q) {
        const hay = `${t.reference_code} ${t.civitrack_id} ${t.shop_name || ''} ${t.zone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, txnSearch, txnZoneFilter, txnStatusFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (auditRoleFilter !== 'All' && l.actor_role !== auditRoleFilter) return false;
      if (q) {
        const hay = `${l.action} ${l.summary} ${l.actor_email || ''} ${formatRoleLabel(l.actor_role)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, auditSearch, auditRoleFilter]);

  const handleExportTransactionsCsv = () => {
    downloadCsv(
      'civitrack-transactions-demo.csv',
      ['Timestamp (IST)', 'Reference', 'Anonymous Token', 'Shop Name', 'Zone', 'Pack Description', 'Spirits Eq (ml)', 'Amount (INR)', 'Status'],
      filteredTransactions.map((t) => [
        formatIst(t.occurred_at),
        t.reference_code,
        t.civitrack_id,
        t.shop_name || '—',
        t.zone,
        describeTransactionPack(t),
        unitsToMl(t.total_units),
        t.total_amount_inr ?? 0,
        t.status,
      ])
    );
  };

  const handleExportAuditCsv = () => {
    downloadCsv(
      'civitrack-audit-logs-demo.csv',
      ['Timestamp (IST)', 'Role', 'Operator Email', 'Action', 'Summary'],
      filteredAuditLogs.map((l) => [
        formatIst(l.created_at),
        formatRoleLabel(l.actor_role),
        l.actor_email || '—',
        l.action,
        l.summary,
      ])
    );
  };

  return (
    <PortalShell
      title={t('portal.adminTitle')}
      subtitle="Karnataka & Bengaluru oversight, independent 1-day event limit approvals, human-reviewed alerts & demo policy"
      navItems={navItems}
      activeTab={tab}
      onTabChange={handleTabChange}
      bannerText={t('app.exciseBanner')}
      sidebarLabel="GOVT / EXCISE ADMIN"
      operatorName="Excise Officer · Demo Admin"
      operatorEmail="excise.admin@civitrack.local"
    >
      <div className="space-y-5">
        <DemoDateControl compact />
        <ErrorBanner message={error} onRetry={loadAll} />
        <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

        {tab === 'event_approvals' && <EventApprovalsView onAuditLogged={loadAll} />}

        {tab !== 'event_approvals' &&
          (loading ? (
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
                      helper={`${formatAggregateVolume(overview.kpis.units_30d, { decimals: 2 })} total (spirits 42.8% eq.)`}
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
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                          Volume by Zone (L / ml eq.)
                        </h2>
                        <span className="text-[11px] font-medium text-charcoal-500 dark:text-sage-300">
                          Sorted high to low
                        </span>
                      </div>
                      <p className="mb-2 text-[11px] text-charcoal-500 dark:text-sage-300">
                        {volumeTooltip}
                      </p>
                      <div className="h-[340px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={sortedRegions}
                            layout="vertical"
                            margin={{ left: 6, right: 56, top: 6, bottom: 16 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                            <XAxis
                              type="number"
                              tick={{ fontSize: 11 }}
                              tickCount={5}
                              tickFormatter={(v) => formatAggregateMlRaw(v, 1)}
                              label={{
                                value: 'Total Volume (spirits 42.8% eq.)',
                                position: 'insideBottom',
                                offset: -10,
                                style: { fontSize: 10, fill: '#5B6760' },
                              }}
                            />
                            <YAxis
                              type="category"
                              dataKey="zone"
                              width={102}
                              tick={{ fontSize: 11 }}
                            />
                            <Tooltip formatter={(val) => [formatAggregateMlRaw(val, 2), 'Total Volume']} />
                            <Bar dataKey="total_ml" fill="#2D6A4F" radius={[0, 6, 6, 0]}>
                              <LabelList
                                dataKey="total_ml"
                                position="right"
                                formatter={(v) => formatAggregateMlRaw(v, 2)}
                                style={{ fontSize: 11, fontWeight: 700, fill: '#0B3423' }}
                              />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'alerts' && (
                <div className="space-y-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                      Human-in-the-Loop Risk Alerts ({alerts.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
                      Transparent, rule-based review flags only — no ML/AI scores and no automatic blocks.
                    </p>
                  </div>
                  {alerts.length === 0 ? (
                    <EmptyState title="No alerts in queue" />
                  ) : (
                    alerts.map((a) => {
                      const noteVal = (reviewNotes[a.id] ?? '').trim();
                      return (
                        <div key={a.id} className="civic-card p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#0B3423] dark:text-marigold-300">
                                {a.civitrack_id}
                              </span>
                              <StatusBadge value={a.severity} />
                              <span className="rounded-md bg-sage-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-forest-900 dark:bg-charcoal-700 dark:text-sage-200">
                                {a.model_type}
                              </span>
                              {a.transaction_ref && (
                                <span className="rounded-md border border-[#E5E3DA] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[10px] font-semibold text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
                                  {a.transaction_ref}
                                </span>
                              )}
                              {a.open_dispute_code && (
                                <button
                                  type="button"
                                  onClick={() => handleTabChange('disputes')}
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                                >
                                  <Gavel className="h-3 w-3" />
                                  Citizen Dispute Open ({a.open_dispute_code})
                                </button>
                              )}
                            </div>
                            <StatusBadge value={a.review_status} />
                          </div>
                          <p className="mt-2 text-sm font-medium text-charcoal-900 dark:text-cream-50">
                            {a.explanation_summary}
                          </p>
                          <ul className="mt-2 space-y-1 text-xs text-charcoal-600 dark:text-sage-300">
                            {(a.contributing_factors || []).map((f) => (
                              <li key={f}>• {f}</li>
                            ))}
                          </ul>
                          {a.review_note && (
                            <p className="mt-3 rounded-xl border border-sage-200 bg-sage-50/70 px-3 py-2 text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
                              <strong>Latest review note:</strong> {a.review_note}
                            </p>
                          )}
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              placeholder="Required review note (min 3 chars)..."
                              value={reviewNotes[a.id] ?? ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({ ...prev, [a.id]: e.target.value }))
                              }
                              className="min-w-[220px] flex-1 rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                            />
                            <button
                              type="button"
                              disabled={noteVal.length < 3}
                              onClick={() => handleReviewAlert(a.id, 'cleared')}
                              className="btn-secondary px-4 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              Clear
                            </button>
                            <button
                              type="button"
                              disabled={noteVal.length < 3}
                              onClick={() => handleReviewAlert(a.id, 'escalated')}
                              className="btn-primary px-4 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              Escalate
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'shops' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                        Shops &amp; Compliance ({shops.length})
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-charcoal-600 dark:text-sage-300">
                        <Info className="h-3.5 w-3.5 shrink-0 text-forest-700 dark:text-marigold-300" />
                        Compliance scores are simulated demo metrics weighted from timely QR scans, live face-match checks, and override audits.
                      </p>
                    </div>
                  </div>
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-3 py-2.5">Shop</th>
                          <th className="px-3 py-2.5">Location</th>
                          <th className="px-3 py-2.5">Compliance</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {shops.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2.5 font-medium">
                              <div className="text-xs font-bold text-[#0B3423] dark:text-cream-50">
                                {s.name}
                              </div>
                              <div className="font-mono text-[10px] text-charcoal-500 dark:text-sage-300">
                                {s.shop_code} · {s.license_ref}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-xs">
                              {s.zone}, {s.district}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-xs font-bold tabular-nums ${
                                    Number(s.compliance_score) >= 90
                                      ? 'text-emerald-800 dark:text-emerald-300'
                                      : 'text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {s.compliance_score}%
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setBreakdownShop(s)}
                                  className="rounded-full border border-sage-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0B3423] hover:bg-sage-50 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200"
                                >
                                  View Breakdown
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <StatusBadge value={s.status} />
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap gap-1">
                                {['active', 'under_review', 'suspended'].map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => handleShopStatus(s.id, st)}
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize transition ${
                                      s.status === st
                                        ? 'border-[#0B3423] bg-[#0B3423] text-white dark:border-marigold-400 dark:bg-marigold-400 dark:text-charcoal-950'
                                        : 'border-sage-200 hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700'
                                    }`}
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
                </div>
              )}

              {tab === 'transactions' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                        Transactions ({filteredTransactions.length})
                      </h2>
                      <p className="text-xs text-charcoal-600 dark:text-sage-300">
                        Uniform anonymous tokens only — all timestamps displayed in IST · {volumeTooltip}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportTransactionsCsv}
                      className="btn-secondary px-3.5 py-2 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  </div>

                  <div className="civic-card grid gap-2.5 p-3.5 sm:grid-cols-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-sage-400" />
                      <input
                        type="text"
                        value={txnSearch}
                        onChange={(e) => setTxnSearch(e.target.value)}
                        placeholder="Search token, ref, or shop..."
                        className="w-full rounded-xl border border-sage-200 bg-white py-1.5 pl-8 pr-3 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <select
                      value={txnZoneFilter}
                      onChange={(e) => setTxnZoneFilter(e.target.value)}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      {txnZones.map((z) => (
                        <option key={z} value={z}>
                          {z === 'All' ? 'All Zones' : z}
                        </option>
                      ))}
                    </select>
                    <select
                      value={txnStatusFilter}
                      onChange={(e) => setTxnStatusFilter(e.target.value)}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="All">All Statuses</option>
                      <option value="completed">Completed</option>
                      <option value="flagged">Flagged</option>
                      <option value="disputed">Disputed</option>
                      <option value="refunded_dispute">Refunded Dispute</option>
                    </select>
                  </div>

                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[780px] text-left text-xs">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-3 py-2.5">Time (IST)</th>
                          <th className="px-3 py-2.5">Reference</th>
                          <th className="px-3 py-2.5">ANONYMOUS TOKEN</th>
                          <th className="px-3 py-2.5">Shop Name</th>
                          <th className="px-3 py-2.5">Zone</th>
                          <th className="px-3 py-2.5">Pack / Volume (ml eq.)</th>
                          <th className="px-3 py-2.5">Amount (₹)</th>
                          <th className="px-3 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {filteredTransactions.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-xs text-charcoal-500">
                              No transactions match the selected filters.
                            </td>
                          </tr>
                        ) : (
                          filteredTransactions.map((t) => (
                            <tr key={t.id}>
                              <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                                {formatIst(t.occurred_at)}
                              </td>
                              <td className="px-3 py-2 font-mono">{t.reference_code}</td>
                              <td className="px-3 py-2 font-mono font-semibold text-[#0B3423] dark:text-marigold-300">
                                {t.civitrack_id}
                              </td>
                              <td className="px-3 py-2 max-w-[180px] truncate">
                                {t.shop_name || '—'}
                              </td>
                              <td className="px-3 py-2">{t.zone}</td>
                              <td className="px-3 py-2">
                                <div className="font-semibold text-[#0B3423] dark:text-cream-100">
                                  {describeTransactionPack(t)}
                                </div>
                                <div className="text-[10px] font-medium tabular-nums text-charcoal-500 dark:text-sage-300">
                                  {formatMl(t.total_units)} eq.
                                </div>
                              </td>
                              <td className="px-3 py-2 tabular-nums">
                                ₹{Number(t.total_amount_inr || 0).toFixed(0)}
                              </td>
                              <td className="px-3 py-2">
                                <StatusBadge value={t.status} />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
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
                        Illustrative predictions trained on historical demo sales only — excludes private event approvals.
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
                      <EmptyState
                        title="No forecasts available"
                        description="Click Recompute 14-Day to generate simulated predictions."
                      />
                    ) : (
                      <div className="h-[360px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={zoneForecastSeries}
                            margin={{ top: 12, right: 20, left: 12, bottom: 38 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                            <XAxis
                              dataKey="forecast_date"
                              angle={-30}
                              textAnchor="end"
                              height={50}
                              interval={1}
                              tick={{ fontSize: 10 }}
                            />
                            <YAxis
                              tick={{ fontSize: 11 }}
                              tickFormatter={(v) => formatAggregateMlRaw(v, 1)}
                              width={64}
                              label={{
                                value: 'Volume / Day (spirits eq.)',
                                angle: -90,
                                position: 'insideLeft',
                                offset: 4,
                                style: { fontSize: 11, fill: '#5B6760' },
                              }}
                            />
                            <Tooltip formatter={(val, name) => [formatAggregateMlRaw(val, 2), name]} />
                            <Legend verticalAlign="top" height={28} />
                            <Area
                              type="monotone"
                              dataKey="upper_bound_ml"
                              stroke="#A3BAA8"
                              fill="#C7D6CA"
                              fillOpacity={0.28}
                              name="Expected Range Band"
                            />
                            <Area
                              type="monotone"
                              dataKey="predicted_ml"
                              stroke="#133429"
                              fill="#40916C"
                              fillOpacity={0.32}
                              strokeWidth={2.2}
                              name="Projected Avg"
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
                  <div>
                    <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                      Citizen Disputes &amp; Appeals ({disputes.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
                      Human review required for every dispute; optionally restore allowance ml when upheld.
                    </p>
                  </div>
                  {disputes.length === 0 ? (
                    <EmptyState title="No open disputes" />
                  ) : (
                    disputes.map((d) => {
                      const code = d.dispute_code || `DSP-SIM-${100 + d.id}`;
                      const noteVal = (disputeNotes[d.id] ?? '').trim();
                      const restoreChecked = disputeRestoreUnits[d.id] ?? true;
                      const isClosed = d.status === 'resolved' || d.status === 'rejected';
                      return (
                        <div key={d.id} className="civic-card p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                              <span className="font-mono text-xs font-extrabold text-[#0B3423] dark:text-marigold-300">
                                {code}
                              </span>
                              <span className="rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-semibold text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
                                {d.reason_category || 'Not my purchase'}
                              </span>
                              <span className="font-mono text-xs text-charcoal-600 dark:text-sage-300">
                                ({d.civitrack_id})
                              </span>
                            </div>
                            <StatusBadge value={d.status} />
                          </div>

                          {d.transaction_ref && (
                            <div className="mt-2.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 text-[11px] text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/70 dark:text-sage-200">
                              <strong>Linked Transaction:</strong>{' '}
                              <span className="font-mono font-semibold">{d.transaction_ref}</span> ·{' '}
                              {formatShortDate(d.transaction_occurred_at)} · {d.transaction_zone || '—'} ·{' '}
                              <strong>{formatMl(d.transaction_units)}</strong> ·{' '}
                              <span className="capitalize">{String(d.transaction_status || '').replace(/_/g, ' ')}</span>
                            </div>
                          )}

                          <p className="mt-2.5 text-xs leading-relaxed text-charcoal-700 dark:text-sage-200">
                            {d.reason}
                          </p>

                          {d.proof_filename && (
                            <div className="mt-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setProofPreview({
                                    code,
                                    filename: d.proof_filename,
                                    reasonCategory: d.reason_category,
                                    transactionRef: d.transaction_ref,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6D3C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B3423] hover:bg-sage-50 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                {d.proof_filename} · Preview Proof
                              </button>
                            </div>
                          )}

                          {d.resolution_note && (
                            <p className="mt-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                              <strong>Resolution note:</strong> {d.resolution_note}
                              {d.units_restored ? ' · Allowance ml restored.' : ''}
                            </p>
                          )}

                          {!isClosed && (
                            <div className="mt-3 space-y-2.5 border-t border-sage-200/70 pt-3 dark:border-charcoal-700">
                              {d.transaction_ref && (
                                <label className="flex cursor-pointer flex-wrap items-center gap-3 text-xs text-charcoal-700 dark:text-sage-200">
                                  <span className="font-semibold">When resolving:</span>
                                  <span className="inline-flex items-center gap-1.5">
                                    <input
                                      type="radio"
                                      name={`restore-${d.id}`}
                                      checked={restoreChecked}
                                      onChange={() =>
                                        setDisputeRestoreUnits((p) => ({ ...p, [d.id]: true }))
                                      }
                                      className="accent-[#0B3423]"
                                    />
                                    Restore {formatMl(d.transaction_units)} to citizen allowance
                                  </span>
                                  <span className="inline-flex items-center gap-1.5">
                                    <input
                                      type="radio"
                                      name={`restore-${d.id}`}
                                      checked={!restoreChecked}
                                      onChange={() =>
                                        setDisputeRestoreUnits((p) => ({ ...p, [d.id]: false }))
                                      }
                                      className="accent-[#0B3423]"
                                    />
                                    Mark verified — allowance remains counted
                                  </span>
                                </label>
                              )}
                              <div className="flex flex-wrap gap-2">
                                <input
                                  type="text"
                                  placeholder="Required resolution note (min 3 chars)..."
                                  value={disputeNotes[d.id] ?? ''}
                                  onChange={(e) =>
                                    setDisputeNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                                  }
                                  className="min-w-[220px] flex-1 rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                                />
                                <button
                                  type="button"
                                  disabled={noteVal.length < 3}
                                  onClick={() => handleResolveDispute(d, 'resolved')}
                                  className="btn-primary px-4 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  Resolve
                                </button>
                                <button
                                  type="button"
                                  disabled={noteVal.length < 3}
                                  onClick={() => handleResolveDispute(d, 'rejected')}
                                  className="btn-secondary px-4 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'policy' && (
                <div className="grid gap-6 lg:grid-cols-12">
                  <form onSubmit={handleUpdatePolicy} className="civic-card space-y-4 p-6 lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="civic-pill text-[10px]">
                        Demo Policy Settings (Illustrative Only)
                      </span>
                      <span className="rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-bold text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-marigold-300">
                        v{policyMeta.version} · Effective {formatShortDate(policyMeta.updated_at)}
                      </span>
                    </div>
                    <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                      Common Purchase Limits
                    </h2>
                    <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                      These limits apply uniformly to all citizens regardless of income or social
                      background. A citizen&apos;s effective cap is always the{' '}
                      <strong>lower of Common Policy Cap and their Voluntary Personal Cap</strong>.
                    </p>

                    {/* Read-only state rules */}
                    <div className="grid gap-2.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3.5 text-xs sm:grid-cols-3 dark:border-charcoal-700 dark:bg-charcoal-800/70">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500">
                          Legal Age
                        </div>
                        <div className="mt-0.5 font-bold text-[#0B3423] dark:text-cream-50">
                          {policyMeta.state_rules?.legal_age || '21+ Karnataka'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500">
                          Demo Sale Hours
                        </div>
                        <div className="mt-0.5 font-bold text-[#0B3423] dark:text-cream-50">
                          {policyMeta.state_rules?.sale_hours || '10:00 AM – 10:30 PM IST'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500">
                          Dry Days
                        </div>
                        <div className="mt-0.5 font-bold text-[#0B3423] dark:text-cream-50">
                          {policyMeta.state_rules?.dry_days || 'Enforced'}
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Daily (ml eq.)</label>
                        <input
                          type="number"
                          step="30"
                          min="30"
                          required
                          value={policyForm.daily_limit_ml}
                          onChange={(e) =>
                            setPolicyForm((p) => ({ ...p, daily_limit_ml: e.target.value }))
                          }
                          className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Weekly (ml eq.)</label>
                        <input
                          type="number"
                          step="30"
                          min="30"
                          required
                          value={policyForm.weekly_limit_ml}
                          onChange={(e) =>
                            setPolicyForm((p) => ({ ...p, weekly_limit_ml: e.target.value }))
                          }
                          className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Monthly (ml eq.)</label>
                        <input
                          type="number"
                          step="30"
                          min="30"
                          required
                          value={policyForm.monthly_limit_ml}
                          onChange={(e) =>
                            setPolicyForm((p) => ({ ...p, monthly_limit_ml: e.target.value }))
                          }
                          className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-[#0B3423] dark:text-marigold-300">
                        Daily cap ({formatMlRaw(Number(policyForm.daily_limit_ml) || 0)}):{' '}
                        {getFitLine(Number(policyForm.daily_limit_ml) || 0, lang)}
                      </p>
                      <p className="text-[11px] text-charcoal-500 dark:text-sage-300">
                        Rule enforced: Daily &le; Weekly &le; Monthly · {volumeTooltip}.
                      </p>
                      <p className="text-[11px] leading-relaxed text-charcoal-500 dark:text-sage-300">
                        Illustrative demo caps informed by international adult low-risk benchmarks (~300–500 ml/week spirits eq.) and rounded to real sealed retail packs (180 ml Quarter). Not medical advice — voluntary lower caps available anytime.
                      </p>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Reason for Change (required)
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        placeholder="e.g., Festive period review policy demo"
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

                  <div className="civic-card space-y-3 p-6 lg:col-span-5">
                    <h3 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                      Policy Change History ({policyMeta.history.length})
                    </h3>
                    <div className="space-y-2.5">
                      {policyMeta.history.map((h) => (
                        <div
                          key={h.version}
                          className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 text-xs dark:border-charcoal-700 dark:bg-charcoal-800/70"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#0B3423] dark:text-cream-50">
                              v{h.version} {h.is_active ? '(Active)' : ''}
                            </span>
                            <span className="text-[11px] text-charcoal-500 tabular-nums">
                              {formatShortDate(h.updated_at)}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-charcoal-700 dark:text-sage-200">
                            Daily {formatMl(h.daily_limit_units)} · Weekly {formatMl(h.weekly_limit_units)} · Monthly{' '}
                            {formatMl(h.monthly_limit_units)}
                          </div>
                          <p className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                            {h.change_reason}
                          </p>
                          <div className="mt-1 text-[10px] text-charcoal-500">
                            By {h.updated_by_email}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'referrals' && (
                <HealthcareReferralManager userRole="government_admin" />
              )}

              {tab === 'audit' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                        Audit Logs ({filteredAuditLogs.length})
                      </h2>
                      <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-charcoal-600 dark:text-sage-300">
                        <Lock className="h-3.5 w-3.5 text-forest-700 dark:text-marigold-300" />
                        Append-only audit trail (entries cannot be edited or deleted).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportAuditCsv}
                      className="btn-secondary px-3.5 py-2 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  </div>

                  <div className="civic-card grid gap-2.5 p-3.5 sm:grid-cols-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-sage-400" />
                      <input
                        type="text"
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder="Search action, operator email, or summary..."
                        className="w-full rounded-xl border border-sage-200 bg-white py-1.5 pl-8 pr-3 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <select
                      value={auditRoleFilter}
                      onChange={(e) => setAuditRoleFilter(e.target.value)}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="All">All Roles</option>
                      <option value="government_admin">Govt / Excise Admin</option>
                      <option value="shopkeeper">Shopkeeper</option>
                      <option value="citizen">Citizen</option>
                      <option value="healthcare">Public Health</option>
                      <option value="system">System</option>
                    </select>
                  </div>

                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[740px] text-left text-xs">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-3 py-2.5">Timestamp (IST)</th>
                          <th className="px-3 py-2.5">Role</th>
                          <th className="px-3 py-2.5">Operator Email</th>
                          <th className="px-3 py-2.5">Action</th>
                          <th className="px-3 py-2.5">Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {filteredAuditLogs.map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                              {formatIst(l.created_at)}
                            </td>
                            <td className="px-3 py-2 font-semibold whitespace-nowrap">
                              {formatRoleLabel(l.actor_role)}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-charcoal-600 dark:text-sage-300">
                              {l.actor_email || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px]">{l.action}</td>
                            <td className="px-3 py-2">{l.summary}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          ))}
      </div>

      {/* Dispute Proof Preview Modal */}
      {proofPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setProofPreview(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E3DA] bg-white shadow-elevated dark:border-charcoal-700 dark:bg-charcoal-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E3DA] bg-[#FAF9F5] px-5 py-3.5 dark:border-charcoal-700 dark:bg-charcoal-800">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500">
                  Dispute Proof · {proofPreview.code}
                </div>
                <div className="text-sm font-bold text-[#0B3423] dark:text-cream-50">
                  {proofPreview.filename}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProofPreview(null)}
                className="rounded-full p-1.5 hover:bg-sage-100 dark:hover:bg-charcoal-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5E3DA] bg-[#FAF9F5] text-[#0B3423]">
                <FileText className="h-6 w-6" />
              </div>
              <p className="text-xs font-semibold text-charcoal-700 dark:text-sage-200">
                Simulated Receipt / Supporting Proof (Demo Attachment)
              </p>
              <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 text-left text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
                <div>
                  <strong>Reason:</strong> {proofPreview.reasonCategory || '—'}
                </div>
                <div>
                  <strong>Linked Ref:</strong> {proofPreview.transactionRef || 'None'}
                </div>
                <div className="mt-1 text-[11px] text-charcoal-500">
                  Held in demo browser/memory state only — no external cloud storage.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shop Compliance Breakdown Drawer */}
      {breakdownShop && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
          onClick={() => setBreakdownShop(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[#E5E3DA] bg-white p-6 shadow-elevated dark:border-charcoal-700 dark:bg-charcoal-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#E5E3DA] pb-4 dark:border-charcoal-700">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500">
                  Compliance Score Breakdown (Demo)
                </div>
                <h3 className="mt-0.5 text-base font-extrabold text-[#0B3423] dark:text-cream-50">
                  {breakdownShop.name}
                </h3>
                <p className="text-xs text-charcoal-600 dark:text-sage-300">
                  {breakdownShop.zone}, {breakdownShop.district} · {breakdownShop.shop_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBreakdownShop(null)}
                className="rounded-full p-1.5 hover:bg-sage-100 dark:hover:bg-charcoal-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex items-baseline justify-between rounded-2xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 dark:border-charcoal-700 dark:bg-charcoal-800">
              <span className="text-xs font-bold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                Overall Weighted Score
              </span>
              <span className="text-2xl font-extrabold tabular-nums text-[#0B3423] dark:text-marigold-300">
                {breakdownShop.compliance_score}%
              </span>
            </div>

            <div className="mt-5 space-y-4">
              {computeShopBreakdown(breakdownShop).map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-charcoal-800 dark:text-cream-100">
                      {item.label}{' '}
                      <span className="font-normal text-charcoal-500">({item.weight})</span>
                    </span>
                    <span className="font-bold tabular-nums text-[#0B3423] dark:text-marigold-300">
                      {item.value.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-sage-100 dark:bg-charcoal-800">
                    <div
                      className={`h-full rounded-full ${
                        item.value >= 90 ? 'bg-[#2D6A4F]' : 'bg-[#D99326]'
                      }`}
                      style={{ width: `${Math.min(100, item.value)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-auto rounded-xl border border-sage-200 bg-sage-50/70 p-3 text-[11px] text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
              Note: Simulated weighted scoring shown for transparency in this prototype.
            </p>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
