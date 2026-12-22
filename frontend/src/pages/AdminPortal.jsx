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
import {
  localizeAuditAction,
  translateBackendMessage,
  translateDisputeReason,
  translateDistrict,
  translateRole,
  translateShopName,
  translateStatus,
  translateZone,
  useLanguage,
} from '../i18n';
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

function formatRoleLabel(role, lang) {
  return translateRole(role || 'system', lang);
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

function computeShopBreakdown(shop, lang) {
  const score = Number(shop.compliance_score) || 90;
  // Deterministic illustrative breakdown that averages to shop.compliance_score
  const timelyScans = Math.min(100, Math.max(70, Math.round((score + 1.4) * 10) / 10));
  const livenessPass = Math.min(100, Math.max(68, Math.round((score - 0.8) * 10) / 10));
  const noOverrides = Math.min(100, Math.max(72, Math.round((score * 3 - timelyScans - livenessPass) * 10) / 10));
  return [
    {
      label: lang === 'kn' ? 'ಸಕಾಲಿಕ QR / ಗುರುತಿನ ಸ್ಕ್ಯಾನ್‌ಗಳು' : 'Timely QR / Credential Scans',
      weight: '40%',
      value: timelyScans,
    },
    {
      label: lang === 'kn' ? 'ನೇರ ಮುಖ-ಹೊಂದಾಣಿಕೆ ಜೀವಂತಿಕೆ ಪರಿಶೀಲನೆಗಳು' : 'Live Face-Match Liveness Checks',
      weight: '35%',
      value: livenessPass,
    },
    {
      label: lang === 'kn' ? 'ದೃಢೀಕರಿಸದ ಮೀರಿದ ಕ್ರಮಗಳಿಲ್ಲ' : 'Zero Unverified Overrides',
      weight: '25%',
      value: noOverrides,
    },
  ];
}

function translateStateRule(value, fallbackEn, fallbackKn, lang) {
  if (lang !== 'kn') return value || fallbackEn;
  const v = String(value || '').trim();
  if (!v) return fallbackKn;
  if (/21\+\s*karnataka/i.test(v)) return '21+ ಕರ್ನಾಟಕ';
  if (/enforced/i.test(v)) return 'ಜಾರಿಯಲ್ಲಿದೆ';
  if (/10:00 AM\s*[–-]\s*10:30 PM IST/i.test(v)) {
    return v.replace('(Demo)', '(ಪ್ರದರ್ಶನ)');
  }
  return translateBackendMessage(v, lang);
}

export default function AdminPortal() {
  const location = useLocation();
  const { lang, t, tr } = useLanguage();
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
      setError(
        tr(
          'Please enter a review note (at least 3 characters) before clearing or escalating an alert.',
          'ಎಚ್ಚರಿಕೆಯನ್ನು ತೆರವುಗೊಳಿಸುವ ಅಥವಾ ಮುಂದಕ್ಕೆ ಕಳುಹಿಸುವ ಮೊದಲು ದಯವಿಟ್ಟು ಪರಿಶೀಲನಾ ಟಿಪ್ಪಣಿಯನ್ನು ನಮೂದಿಸಿ (ಕನಿಷ್ಠ 3 ಅಕ್ಷರಗಳು).'
        )
      );
      return;
    }
    try {
      await apiRequest(`/api/admin/alerts/${alertId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ review_status: reviewStatus, review_note: note }),
      });
      setSuccess(
        lang === 'kn'
          ? `ಎಚ್ಚರಿಕೆ #${alertId} ಅನ್ನು "${translateStatus(reviewStatus, lang)}" ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ.`
          : `Alert #${alertId} marked as ${reviewStatus}.`
      );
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
      setError(
        tr(
          'Please enter a resolution note (at least 3 characters) before updating a dispute.',
          'ಆಕ್ಷೇಪಣೆಯನ್ನು ನವೀಕರಿಸುವ ಮೊದಲು ದಯವಿಟ್ಟು ಪರಿಹಾರ ಟಿಪ್ಪಣಿಯನ್ನು ನಮೂದಿಸಿ (ಕನಿಷ್ಠ 3 ಅಕ್ಷರಗಳು).'
        )
      );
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
        lang === 'kn'
          ? `ಆಕ್ಷೇಪಣೆ ${res.dispute_code || `#${dispute.id}`} ಅನ್ನು "${translateStatus(status, lang)}" ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ${res.units_restored ? ' (ಅನುಮತಿಸಿದ ml ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ).' : '.'}`
          : `Dispute ${res.dispute_code || `#${dispute.id}`} marked as ${status}${res.units_restored ? ' (allowance ml restored).' : '.'}`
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
      setSuccess(
        lang === 'kn'
          ? `ಮಳಿಗೆ #${shopId} ಸ್ಥಿತಿಯನ್ನು "${translateStatus(status, lang)}" ಗೆ ನವೀಕರಿಸಲಾಗಿದೆ.`
          : `Shop #${shopId} status updated to ${status.replace(/_/g, ' ')}.`
      );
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
      setError(
        tr(
          'All policy limits must be greater than zero.',
          'ಎಲ್ಲಾ ನೀತಿ ಮಿತಿಗಳು ಶೂನ್ಯಕ್ಕಿಂತ ಹೆಚ್ಚಿರಬೇಕು.'
        )
      );
      return;
    }
    if (dMl > wMl || wMl > mMl) {
      setError(
        tr(
          'Limit hierarchy invalid: Daily must be ≤ Weekly, and Weekly must be ≤ Monthly.',
          'ಮಿತಿ ಕ್ರಮ ಸರಿಯಿಲ್ಲ: ದಿನನಿತ್ಯ ≤ ವಾರದ, ಮತ್ತು ವಾರದ ≤ ತಿಂಗಳ ಮಿತಿಯಾಗಿರಬೇಕು.'
        )
      );
      return;
    }
    if (policyForm.change_reason.trim().length < 3) {
      setError(
        tr(
          'Please provide a Reason for Change (at least 3 characters).',
          'ದಯವಿಟ್ಟು ಬದಲಾವಣೆಯ ಕಾರಣವನ್ನು ನೀಡಿ (ಕನಿಷ್ಠ 3 ಅಕ್ಷರಗಳು).'
        )
      );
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
      setSuccess(
        lang === 'kn'
          ? `ಪ್ರದರ್ಶನ ನೀತಿಯನ್ನು ಆವೃತ್ತಿ v${res.version} ಗೆ ನವೀಕರಿಸಲಾಗಿದೆ (${formatMlRaw(dMl)} / ${formatMlRaw(wMl)} / ${formatMlRaw(mMl)}).`
          : `Demo policy updated to version v${res.version} (${formatMlRaw(dMl)} / ${formatMlRaw(wMl)} / ${formatMlRaw(mMl)}).`
      );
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
        lang === 'kn'
          ? `${res.forecasts_written} ಪ್ರದರ್ಶನ ಬೇಡಿಕೆ ಅಂದಾಜು ಸಾಲುಗಳನ್ನು ಮರುಲೆಕ್ಕಾಚಾರ ಮಾಡಲಾಗಿದೆ.`
          : `Recomputed ${res.forecasts_written} simulated forecast rows.`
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
        .map((r) => ({
          ...r,
          zone_label: translateZone(r.zone, lang),
          total_ml: unitsToMl(r.total_units),
        })),
    [regions, lang]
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
    () => ['All', ...Array.from(new Set(transactions.map((tx) => tx.zone))).sort()],
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    const q = txnSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txnZoneFilter !== 'All' && tx.zone !== txnZoneFilter) return false;
      if (txnStatusFilter !== 'All' && tx.status !== txnStatusFilter) return false;
      if (q) {
        const hay = `${tx.reference_code} ${tx.civitrack_id} ${tx.shop_name || ''} ${tx.zone}`.toLowerCase();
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
        const hay = `${l.action} ${l.summary} ${l.actor_email || ''} ${formatRoleLabel(l.actor_role, 'en')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, auditSearch, auditRoleFilter]);

  const handleExportTransactionsCsv = () => {
    downloadCsv(
      'civitrack-transactions-demo.csv',
      ['Timestamp (IST)', 'Reference', 'Anonymous Token', 'Shop Name', 'Zone', 'Pack Description', 'Spirits Eq (ml)', 'Amount (INR)', 'Status'],
      filteredTransactions.map((tx) => [
        formatIst(tx.occurred_at),
        tx.reference_code,
        tx.civitrack_id,
        tx.shop_name || '—',
        tx.zone,
        describeTransactionPack(tx, 'en'),
        unitsToMl(tx.total_units),
        tx.total_amount_inr ?? 0,
        tx.status,
      ])
    );
  };

  const handleExportAuditCsv = () => {
    downloadCsv(
      'civitrack-audit-logs-demo.csv',
      ['Timestamp (IST)', 'Role', 'Operator Email', 'Action', 'Summary'],
      filteredAuditLogs.map((l) => [
        formatIst(l.created_at),
        formatRoleLabel(l.actor_role, 'en'),
        l.actor_email || '—',
        l.action,
        l.summary,
      ])
    );
  };

  return (
    <PortalShell
      title={t('portal.adminTitle')}
      subtitle={tr(
        'Karnataka & Bengaluru oversight, independent 1-day event limit approvals, human-reviewed alerts & demo policy',
        'ಕರ್ನಾಟಕ ಮತ್ತು ಬೆಂಗಳೂರು ಮೇಲ್ವಿಚಾರಣೆ, ಸ್ವತಂತ್ರ 1-ದಿನದ ಕಾರ್ಯಕ್ರಮ ಮಿತಿ ಅನುಮೋದನೆಗಳು, ಮಾನವ-ಪರಿಶೀಲಿತ ಎಚ್ಚರಿಕೆಗಳು ಮತ್ತು ಪ್ರದರ್ಶನ ನೀತಿ'
      )}
      navItems={navItems}
      activeTab={tab}
      onTabChange={handleTabChange}
      bannerText={t('app.exciseBanner')}
      sidebarLabel={tr('GOVT / EXCISE ADMIN', 'ಸರ್ಕಾರ / ಅಬಕಾರಿ ಆಡಳಿತ')}
      operatorName={tr('Excise Officer · Demo Admin', 'ಅಬಕಾರಿ ಅಧಿಕಾರಿ · ಪ್ರದರ್ಶನ ಆಡಳಿತ')}
      operatorEmail="excise.admin@civitrack.local"
    >
      <div className="space-y-5">
        <DemoDateControl compact />
        <ErrorBanner message={error ? translateBackendMessage(error, lang) : ''} onRetry={loadAll} />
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
                      label={tr('30-Day Transactions', '30-ದಿನದ ವಹಿವಾಟುಗಳು')}
                      value={overview.kpis.transactions_30d}
                      helper={
                        lang === 'kn'
                          ? `${formatAggregateVolume(overview.kpis.units_30d, { decimals: 2 })} ಒಟ್ಟು (ಸ್ಪಿರಿಟ್ 42.8% ಸಮಾನ)`
                          : `${formatAggregateVolume(overview.kpis.units_30d, { decimals: 2 })} total (spirits 42.8% eq.)`
                      }
                      icon={Activity}
                    />
                    <StatCard
                      label={tr('Pending Alerts', 'ಬಾಕಿ ಎಚ್ಚರಿಕೆಗಳು')}
                      value={overview.kpis.pending_alerts}
                      helper={
                        lang === 'kn'
                          ? `${overview.kpis.flagged_transactions} ಗುರುತಿಸಿದ ಮಾರಾಟಗಳು`
                          : `${overview.kpis.flagged_transactions} flagged sales`
                      }
                      icon={AlertTriangle}
                    />
                    <StatCard
                      label={tr('Open Disputes', 'ತೆರೆದ ಆಕ್ಷೇಪಣೆಗಳು')}
                      value={overview.kpis.open_disputes}
                      helper={tr('Citizen right-to-challenge', 'ನಾಗರಿಕರ ಆಕ್ಷೇಪಣಾ ಹಕ್ಕು')}
                      icon={Gavel}
                    />
                    <StatCard
                      label={tr('Active Outlets', 'ಸಕ್ರಿಯ ಮಳಿಗೆಗಳು')}
                      value={`${overview.kpis.active_shops} / ${overview.kpis.total_shops}`}
                      helper={
                        lang === 'kn'
                          ? `${overview.kpis.simulated_citizens} ಪ್ರದರ್ಶನ ನಾಗರಿಕರು`
                          : `${overview.kpis.simulated_citizens} simulated citizens`
                      }
                      icon={Store}
                    />
                  </div>

                  <div className="grid gap-6 lg:grid-cols-12">
                    <div className="civic-card p-5 lg:col-span-7">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="flex items-center gap-2 text-base font-bold text-forest-900 dark:text-cream-50">
                          <MapPin className="h-4 w-4 shrink-0 text-marigold-500" />
                          {tr('Karnataka & Bengaluru Outlets', 'ಕರ್ನಾಟಕ ಮತ್ತು ಬೆಂಗಳೂರು ಮಳಿಗೆಗಳು')}
                        </h2>
                        <span className="civic-pill whitespace-normal break-words text-[10px] leading-snug">
                          {tr('Interactive Map', 'ಸಂವಾದಾತ್ಮಕ ನಕ್ಷೆ')}
                        </span>
                      </div>
                      <KarnatakaMap shops={shops} />
                    </div>

                    <div className="civic-card p-5 lg:col-span-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                          {tr('Volume by Zone (L / ml eq.)', 'ವಲಯದ ಪ್ರಕಾರ ಪ್ರಮಾಣ (L / ml ಸಮಾನ)')}
                        </h2>
                        <span className="text-[11px] font-medium text-charcoal-500 dark:text-sage-300">
                          {tr('Sorted high to low', 'ಹೆಚ್ಚಿನಿಂದ ಕಡಿಮೆಗೆ ವಿಂಗಡಿಸಲಾಗಿದೆ')}
                        </span>
                      </div>
                      <p className="mb-2 text-[11px] text-charcoal-500 dark:text-sage-300">
                        {volumeTooltip}
                      </p>
                      <div className="h-[380px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={sortedRegions}
                            layout="vertical"
                            margin={{ left: 6, right: 56, top: 6, bottom: 32 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                            <XAxis
                              type="number"
                              tick={{ fontSize: 11 }}
                              tickCount={5}
                              tickFormatter={(v) => formatAggregateMlRaw(v, 1)}
                              label={{
                                value: tr('Total Volume (spirits 42.8% eq.)', 'ಒಟ್ಟು ಪ್ರಮಾಣ (ಸ್ಪಿರಿಟ್ 42.8% ಸಮಾನ)'),
                                position: 'insideBottom',
                                offset: -10,
                                style: { fontSize: 10, fill: '#5B6760' },
                              }}
                            />
                            <YAxis
                              type="category"
                              dataKey="zone_label"
                              width={116}
                              tick={{ fontSize: 11 }}
                            />
                            <Tooltip
                              formatter={(val) => [
                                formatAggregateMlRaw(val, 2),
                                tr('Total Volume', 'ಒಟ್ಟು ಪ್ರಮಾಣ'),
                              ]}
                            />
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
                      {tr('Human-in-the-Loop Risk Alerts', 'ಮಾನವ-ಪರಿಶೀಲಿತ ಅಪಾಯ ಎಚ್ಚರಿಕೆಗಳು')} ({alerts.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'Transparent, rule-based review flags only — no automated blocks.',
                        'ಪಾರದರ್ಶಕ, ನಿಯಮ-ಆಧಾರಿತ ಪರಿಶೀಲನಾ ಸೂಚನೆಗಳು ಮಾತ್ರ — ಯಾವುದೇ ಸ್ವಯಂಚಾಲಿತ ನಿರ್ಬಂಧಗಳಿಲ್ಲ.'
                      )}
                    </p>
                  </div>
                  {alerts.length === 0 ? (
                    <EmptyState title={tr('No alerts in queue', 'ಸರದಿಯಲ್ಲಿ ಯಾವುದೇ ಎಚ್ಚರಿಕೆಗಳಿಲ್ಲ')} />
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
                              <span className="whitespace-normal break-words rounded-md bg-sage-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-forest-900 dark:bg-charcoal-700 dark:text-sage-200">
                                {tr('Rule Review Flag', 'ನಿಯಮ ಪರಿಶೀಲನಾ ಸೂಚನೆ')}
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
                                  className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold leading-snug text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                                >
                                  <Gavel className="h-3 w-3 shrink-0" />
                                  {lang === 'kn'
                                    ? `ನಾಗರಿಕ ಆಕ್ಷೇಪಣೆ ತೆರೆದಿದೆ (${a.open_dispute_code})`
                                    : `Citizen Dispute Open (${a.open_dispute_code})`}
                                </button>
                              )}
                            </div>
                            <StatusBadge value={a.review_status} />
                          </div>
                          <p className="mt-2 text-sm font-medium text-charcoal-900 dark:text-cream-50">
                            {translateBackendMessage(a.explanation_summary, lang)}
                          </p>
                          <ul className="mt-2 space-y-1 text-xs text-charcoal-600 dark:text-sage-300">
                            {(a.contributing_factors || []).map((f) => (
                              <li key={f}>• {translateBackendMessage(f, lang)}</li>
                            ))}
                          </ul>
                          {a.review_note && (
                            <p className="mt-3 rounded-xl border border-sage-200 bg-sage-50/70 px-3 py-2 text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
                              <strong>{tr('Latest review note:', 'ಇತ್ತೀಚಿನ ಪರಿಶೀಲನಾ ಟಿಪ್ಪಣಿ:')}</strong>{' '}
                              {translateBackendMessage(a.review_note, lang)}
                            </p>
                          )}
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              placeholder={tr(
                                'Required review note (min 3 chars)...',
                                'ಅಗತ್ಯವಿರುವ ಪರಿಶೀಲನಾ ಟಿಪ್ಪಣಿ (ಕನಿಷ್ಠ 3 ಅಕ್ಷರಗಳು)...'
                              )}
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
                              className="btn-secondary whitespace-normal break-words px-4 py-1.5 text-xs leading-snug disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {tr('Clear', 'ತೆರವುಗೊಳಿಸಿ')}
                            </button>
                            <button
                              type="button"
                              disabled={noteVal.length < 3}
                              onClick={() => handleReviewAlert(a.id, 'escalated')}
                              className="btn-primary whitespace-normal break-words px-4 py-1.5 text-xs leading-snug disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {tr('Escalate', 'ಮುಂದಕ್ಕೆ ಕಳುಹಿಸಿ')}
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
                        {tr('Shops & Compliance', 'ಮಳಿಗೆಗಳು ಮತ್ತು ಅನುಸರಣೆ')} ({shops.length})
                      </h2>
                      <p className="mt-0.5 flex items-start gap-1.5 text-xs text-charcoal-600 dark:text-sage-300">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700 dark:text-marigold-300" />
                        <span>
                          {tr(
                            'Compliance percentages are simulated demo metrics weighted from timely QR scans, live face-match checks, and override audits.',
                            'ಅನುಸರಣೆ ಶೇಕಡಾವಾರುಗಳು ಸಕಾಲಿಕ QR ಸ್ಕ್ಯಾನ್‌ಗಳು, ನೇರ ಮುಖ-ಹೊಂದಾಣಿಕೆ ಪರಿಶೀಲನೆಗಳು ಮತ್ತು ಮೀರಿದ ಕ್ರಮಗಳ ಲೆಕ್ಕಪರಿಶೋಧನೆಯನ್ನು ಆಧರಿಸಿದ ಪ್ರದರ್ಶನ ಅಂಕಿಅಂಶಗಳಾಗಿವೆ.'
                          )}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Shop', 'ಮಳಿಗೆ')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Location', 'ಸ್ಥಳ')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Compliance', 'ಅನುಸರಣೆ')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Status', 'ಸ್ಥಿತಿ')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Actions', 'ಕ್ರಿಯೆಗಳು')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {shops.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2.5 font-medium">
                              <div className="text-xs font-bold text-[#0B3423] dark:text-cream-50">
                                {translateShopName(s.name, lang)}
                              </div>
                              <div className="font-mono text-[10px] text-charcoal-500 dark:text-sage-300">
                                {s.shop_code} · {s.license_ref}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-xs">
                              {translateZone(s.zone, lang)}, {translateDistrict(s.district, lang)}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-2">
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
                                  className="whitespace-normal break-words rounded-full border border-sage-200 bg-white px-2 py-0.5 text-[10px] font-semibold leading-snug text-[#0B3423] hover:bg-sage-50 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200"
                                >
                                  {tr('View Breakdown', 'ವಿಭಜನೆ ನೋಡಿ')}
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
                                    className={`whitespace-normal break-words rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-snug transition ${
                                      s.status === st
                                        ? 'border-[#0B3423] bg-[#0B3423] text-white dark:border-marigold-400 dark:bg-marigold-400 dark:text-charcoal-950'
                                        : 'border-sage-200 hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700'
                                    }`}
                                  >
                                    {translateStatus(st, lang)}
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
                        {tr('Transactions', 'ವಹಿವಾಟುಗಳು')} ({filteredTransactions.length})
                      </h2>
                      <p className="text-xs text-charcoal-600 dark:text-sage-300">
                        {tr(
                          'Uniform anonymous tokens only — all timestamps displayed in IST',
                          'ಏಕರೂಪದ ಅನಾಮಧೇಯ ಟೋಕನ್‌ಗಳು ಮಾತ್ರ — ಎಲ್ಲಾ ಸಮಯ ಮುದ್ರೆಗಳು IST ನಲ್ಲಿ'
                        )}{' '}
                        · {volumeTooltip}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportTransactionsCsv}
                      className="btn-secondary whitespace-normal break-words px-3.5 py-2 text-xs leading-snug"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      {tr('Export CSV', 'CSV ರಫ್ತು ಮಾಡಿ')}
                    </button>
                  </div>

                  <div className="civic-card grid gap-2.5 p-3.5 sm:grid-cols-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-sage-400" />
                      <input
                        type="text"
                        value={txnSearch}
                        onChange={(e) => setTxnSearch(e.target.value)}
                        placeholder={tr('Search token, ref, or shop...', 'ಟೋಕನ್, ಉಲ್ಲೇಖ ಅಥವಾ ಮಳಿಗೆ ಹುಡುಕಿ...')}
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
                          {z === 'All' ? tr('All Zones', 'ಎಲ್ಲಾ ವಲಯಗಳು') : translateZone(z, lang)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={txnStatusFilter}
                      onChange={(e) => setTxnStatusFilter(e.target.value)}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="All">{tr('All Statuses', 'ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು')}</option>
                      <option value="completed">{translateStatus('completed', lang)}</option>
                      <option value="flagged">{translateStatus('flagged', lang)}</option>
                      <option value="disputed">{translateStatus('disputed', lang)}</option>
                      <option value="refunded_dispute">{translateStatus('refunded_dispute', lang)}</option>
                    </select>
                  </div>

                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[780px] text-left text-xs">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Time (IST)', 'ಸಮಯ (IST)')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Reference', 'ಉಲ್ಲೇಖ')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('ANONYMOUS TOKEN', 'ಅನಾಮಧೇಯ ಟೋಕನ್')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Shop Name', 'ಮಳಿಗೆ ಹೆಸರು')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Zone', 'ವಲಯ')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Pack / Volume (ml eq.)', 'ಪ್ಯಾಕ್ / ಪ್ರಮಾಣ (ml ಸಮಾನ)')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Amount (₹)', 'ಮೊತ್ತ (₹)')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Status', 'ಸ್ಥಿತಿ')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {filteredTransactions.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-xs text-charcoal-500">
                              {tr(
                                'No transactions match the selected filters.',
                                'ಆಯ್ಕೆ ಮಾಡಿದ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಹೊಂದುವ ವಹಿವಾಟುಗಳಿಲ್ಲ.'
                              )}
                            </td>
                          </tr>
                        ) : (
                          filteredTransactions.map((tx) => (
                            <tr key={tx.id}>
                              <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                                {formatIst(tx.occurred_at)}
                              </td>
                              <td className="px-3 py-2 font-mono">{tx.reference_code}</td>
                              <td className="px-3 py-2 font-mono font-semibold text-[#0B3423] dark:text-marigold-300">
                                {tx.civitrack_id}
                              </td>
                              <td className="max-w-[180px] break-words px-3 py-2">
                                {translateShopName(tx.shop_name, lang)}
                              </td>
                              <td className="px-3 py-2">{translateZone(tx.zone, lang)}</td>
                              <td className="px-3 py-2">
                                <div className="font-semibold text-[#0B3423] dark:text-cream-100">
                                  {describeTransactionPack(tx, lang)}
                                </div>
                                <div className="text-[10px] font-medium tabular-nums text-charcoal-500 dark:text-sage-300">
                                  {formatMl(tx.total_units)} {tr('eq.', 'ಸಮಾನ')}
                                </div>
                              </td>
                              <td className="px-3 py-2 tabular-nums">
                                ₹{Number(tx.total_amount_inr || 0).toFixed(0)}
                              </td>
                              <td className="px-3 py-2">
                                <StatusBadge value={tx.status} />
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
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                        {tr(
                          'Simulated Area Demand Forecast (Statistical Baseline)',
                          'ಪ್ರದರ್ಶನ ಪ್ರದೇಶ ಬೇಡಿಕೆ ಅಂದಾಜು (ಸಾಂಖ್ಯಿಕ ಆಧಾರ)'
                        )}
                      </h2>
                      <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                        {tr(
                          'Illustrative projections based on historical demo sales only — excludes private event approvals.',
                          'ಐತಿಹಾಸಿಕ ಪ್ರದರ್ಶನ ಮಾರಾಟಗಳನ್ನು ಮಾತ್ರ ಆಧರಿಸಿದ ವಿವರಣಾತ್ಮಕ ಅಂದಾಜುಗಳು — ಖಾಸಗಿ ಕಾರ್ಯಕ್ರಮ ಅನುಮೋದನೆಗಳನ್ನು ಹೊರತುಪಡಿಸಲಾಗಿದೆ.'
                        )}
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
                            {translateZone(z, lang)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleRecomputeForecasts}
                        className="btn-primary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
                      >
                        <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                        {tr('Recompute 14-Day', '14-ದಿನ ಮರುಲೆಕ್ಕಾಚಾರ')}
                      </button>
                    </div>
                  </div>

                  <div className="civic-card p-6">
                    {zoneForecastSeries.length === 0 ? (
                      <EmptyState
                        title={tr('No forecasts available', 'ಯಾವುದೇ ಅಂದಾಜುಗಳು ಲಭ್ಯವಿಲ್ಲ')}
                        description={tr(
                          'Click Recompute 14-Day to generate simulated projections.',
                          'ಪ್ರದರ್ಶನ ಅಂದಾಜುಗಳನ್ನು ರಚಿಸಲು "14-ದಿನ ಮರುಲೆಕ್ಕಾಚಾರ" ಕ್ಲಿಕ್ ಮಾಡಿ.'
                        )}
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
                              width={68}
                              label={{
                                value: tr('Volume / Day (spirits eq.)', 'ಪ್ರಮಾಣ / ದಿನ (ಸ್ಪಿರಿಟ್ ಸಮಾನ)'),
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
                              name={tr('Expected Range Band', 'ನಿರೀಕ್ಷಿತ ವ್ಯಾಪ್ತಿ ಪಟ್ಟಿ')}
                            />
                            <Area
                              type="monotone"
                              dataKey="predicted_ml"
                              stroke="#133429"
                              fill="#40916C"
                              fillOpacity={0.32}
                              strokeWidth={2.2}
                              name={tr('Projected Avg', 'ಅಂದಾಜು ಸರಾಸರಿ')}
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
                      {tr('Citizen Disputes & Appeals', 'ನಾಗರಿಕ ಆಕ್ಷೇಪಣೆಗಳು ಮತ್ತು ಮೇಲ್ಮನವಿಗಳು')} ({disputes.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'Human review required for every dispute; optionally restore allowance ml when upheld.',
                        'ಪ್ರತಿ ಆಕ್ಷೇಪಣೆಗೂ ಮಾನವ ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿದೆ; ಆಕ್ಷೇಪಣೆ ಮಾನ್ಯವಾದಾಗ ಐಚ್ಛಿಕವಾಗಿ ಅನುಮತಿಸಿದ ml ಅನ್ನು ಮರುಸ್ಥಾಪಿಸಿ.'
                      )}
                    </p>
                  </div>
                  {disputes.length === 0 ? (
                    <EmptyState title={tr('No open disputes', 'ಯಾವುದೇ ತೆರೆದ ಆಕ್ಷೇಪಣೆಗಳಿಲ್ಲ')} />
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
                              <span className="whitespace-normal break-words rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-semibold leading-snug text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
                                {translateDisputeReason(d.reason_category || 'Not my purchase', lang)}
                              </span>
                              <span className="font-mono text-xs text-charcoal-600 dark:text-sage-300">
                                ({d.civitrack_id})
                              </span>
                            </div>
                            <StatusBadge value={d.status} />
                          </div>

                          {d.transaction_ref && (
                            <div className="mt-2.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 text-[11px] leading-relaxed text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/70 dark:text-sage-200">
                              <strong>{tr('Linked Transaction:', 'ಸಂಬಂಧಿತ ವಹಿವಾಟು:')}</strong>{' '}
                              <span className="font-mono font-semibold">{d.transaction_ref}</span> ·{' '}
                              {formatShortDate(d.transaction_occurred_at)} ·{' '}
                              {d.transaction_zone ? translateZone(d.transaction_zone, lang) : '—'} ·{' '}
                              <strong>{formatMl(d.transaction_units)}</strong> ·{' '}
                              <span>{translateStatus(d.transaction_status || '', lang)}</span>
                            </div>
                          )}

                          <p className="mt-2.5 text-xs leading-relaxed text-charcoal-700 dark:text-sage-200">
                            {translateBackendMessage(d.reason, lang)}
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
                                className="inline-flex items-center gap-1.5 whitespace-normal break-words rounded-xl border border-[#D6D3C8] bg-white px-3 py-1.5 text-xs font-semibold leading-snug text-[#0B3423] hover:bg-sage-50 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100"
                              >
                                <Eye className="h-3.5 w-3.5 shrink-0" />
                                {d.proof_filename} · {tr('Preview Proof', 'ಪುರಾವೆ ಪೂರ್ವವೀಕ್ಷಣೆ')}
                              </button>
                            </div>
                          )}

                          {d.resolution_note && (
                            <p className="mt-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                              <strong>{tr('Resolution note:', 'ಪರಿಹಾರ ಟಿಪ್ಪಣಿ:')}</strong> {translateBackendMessage(d.resolution_note, lang)}
                              {d.units_restored ? tr(' · Allowance ml restored.', ' · ಅನುಮತಿಸಿದ ml ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.') : ''}
                            </p>
                          )}

                          {!isClosed && (
                            <div className="mt-3 space-y-2.5 border-t border-sage-200/70 pt-3 dark:border-charcoal-700">
                              {d.transaction_ref && (
                                <label className="flex cursor-pointer flex-wrap items-center gap-3 text-xs text-charcoal-700 dark:text-sage-200">
                                  <span className="font-semibold">{tr('When resolving:', 'ಪರಿಹರಿಸುವಾಗ:')}</span>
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
                                    {lang === 'kn'
                                      ? `ನಾಗರಿಕರ ಮಿತಿಗೆ ${formatMl(d.transaction_units)} ಮರುಸ್ಥಾಪಿಸಿ`
                                      : `Restore ${formatMl(d.transaction_units)} to citizen allowance`}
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
                                    {tr(
                                      'Mark verified — allowance remains counted',
                                      'ದೃಢೀಕೃತ ಎಂದು ಗುರುತಿಸಿ — ಮಿತಿ ಲೆಕ್ಕದಲ್ಲೇ ಇರುತ್ತದೆ'
                                    )}
                                  </span>
                                </label>
                              )}
                              <div className="flex flex-wrap gap-2">
                                <input
                                  type="text"
                                  placeholder={tr(
                                    'Required resolution note (min 3 chars)...',
                                    'ಅಗತ್ಯವಿರುವ ಪರಿಹಾರ ಟಿಪ್ಪಣಿ (ಕನಿಷ್ಠ 3 ಅಕ್ಷರಗಳು)...'
                                  )}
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
                                  className="btn-primary whitespace-normal break-words px-4 py-1.5 text-xs leading-snug disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  {tr('Resolve', 'ಪರಿಹರಿಸಿ')}
                                </button>
                                <button
                                  type="button"
                                  disabled={noteVal.length < 3}
                                  onClick={() => handleResolveDispute(d, 'rejected')}
                                  className="btn-secondary whitespace-normal break-words px-4 py-1.5 text-xs leading-snug disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  {tr('Reject', 'ತಿರಸ್ಕರಿಸಿ')}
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
                      <span className="civic-pill whitespace-normal break-words text-[10px] leading-snug">
                        {tr('Demo Policy Settings (Illustrative Only)', 'ಪ್ರದರ್ಶನ ನೀತಿ ಸೆಟ್ಟಿಂಗ್‌ಗಳು (ವಿವರಣಾತ್ಮಕ ಮಾತ್ರ)')}
                      </span>
                      <span className="whitespace-normal break-words rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-bold leading-snug text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-marigold-300">
                        v{policyMeta.version} · {tr('Effective', 'ಜಾರಿಯಾದ ದಿನಾಂಕ')} {formatShortDate(policyMeta.updated_at)}
                      </span>
                    </div>
                    <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                      {tr('Common Purchase Limits', 'ಸಾಮಾನ್ಯ ಖರೀದಿ ಮಿತಿಗಳು')}
                    </h2>
                    <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                      {lang === 'kn' ? (
                        <>
                          ಈ ಮಿತಿಗಳು ಆದಾಯ ಅಥವಾ ಸಾಮಾಜಿಕ ಹಿನ್ನೆಲೆಯನ್ನು ಲೆಕ್ಕಿಸದೆ ಎಲ್ಲಾ ನಾಗರಿಕರಿಗೆ ಸಮಾನವಾಗಿ ಅನ್ವಯಿಸುತ್ತವೆ. ನಾಗರಿಕರ ಪರಿಣಾಮಕಾರಿ ಮಿತಿಯು ಯಾವಾಗಲೂ{' '}
                          <strong>ಸಾಮಾನ್ಯ ನೀತಿ ಮಿತಿ ಮತ್ತು ಅವರ ಸ್ವಯಂಪ್ರೇರಿತ ವೈಯಕ್ತಿಕ ಮಿತಿಯಲ್ಲಿ ಕಡಿಮೆಯದಾಗಿರುತ್ತದೆ</strong>.
                        </>
                      ) : (
                        <>
                          These limits apply uniformly to all citizens regardless of income or social
                          background. A citizen&apos;s effective cap is always the{' '}
                          <strong>lower of Common Policy Cap and their Voluntary Personal Cap</strong>.
                        </>
                      )}
                    </p>

                    {/* Read-only state rules */}
                    <div className="grid gap-2.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3.5 text-xs sm:grid-cols-3 dark:border-charcoal-700 dark:bg-charcoal-800/70">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500">
                          {tr('Legal Age', 'ಕಾನೂನುಬದ್ಧ ವಯಸ್ಸು')}
                        </div>
                        <div className="mt-0.5 font-bold text-[#0B3423] dark:text-cream-50">
                          {translateStateRule(policyMeta.state_rules?.legal_age, '21+ Karnataka', '21+ ಕರ್ನಾಟಕ', lang)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500">
                          {tr('Demo Sale Hours', 'ಪ್ರದರ್ಶನ ಮಾರಾಟ ಸಮಯ')}
                        </div>
                        <div className="mt-0.5 font-bold text-[#0B3423] dark:text-cream-50">
                          {translateStateRule(policyMeta.state_rules?.sale_hours, '10:00 AM – 10:30 PM IST', '10:00 AM – 10:30 PM IST', lang)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500">
                          {tr('Dry Days', 'ಮದ್ಯ ನಿಷೇಧ ದಿನಗಳು')}
                        </div>
                        <div className="mt-0.5 font-bold text-[#0B3423] dark:text-cream-50">
                          {translateStateRule(policyMeta.state_rules?.dry_days, 'Enforced', 'ಜಾರಿಯಲ್ಲಿದೆ', lang)}
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">{tr('Daily (ml eq.)', 'ದಿನನಿತ್ಯ (ml ಸಮಾನ)')}</label>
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
                        <label className="mb-1 block text-xs font-semibold">{tr('Weekly (ml eq.)', 'ವಾರದ (ml ಸಮಾನ)')}</label>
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
                        <label className="mb-1 block text-xs font-semibold">{tr('Monthly (ml eq.)', 'ತಿಂಗಳ (ml ಸಮಾನ)')}</label>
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
                        {tr('Daily cap', 'ದಿನನಿತ್ಯದ ಮಿತಿ')} ({formatMlRaw(Number(policyForm.daily_limit_ml) || 0)}):{' '}
                        {getFitLine(Number(policyForm.daily_limit_ml) || 0, lang)}
                      </p>
                      <p className="text-[11px] text-charcoal-500 dark:text-sage-300">
                        {tr('Rule enforced: Daily ≤ Weekly ≤ Monthly', 'ಜಾರಿಯಿರುವ ನಿಯಮ: ದಿನನಿತ್ಯ ≤ ವಾರದ ≤ ತಿಂಗಳ')} · {volumeTooltip}.
                      </p>
                      <p className="text-[11px] leading-relaxed text-charcoal-500 dark:text-sage-300">
                        {tr(
                          'Illustrative demo caps informed by international adult low-risk benchmarks (~300–500 ml/week spirits eq.) and rounded to real sealed retail packs (180 ml Quarter). Not medical advice — voluntary lower caps available anytime.',
                          'ಅಂತರರಾಷ್ಟ್ರೀಯ ವಯಸ್ಕ ಕಡಿಮೆ-ಅಪಾಯದ ಮಾರ್ಗಸೂಚಿಗಳಿಂದ (~300–500 ml/ವಾರ ಸ್ಪಿರಿಟ್ ಸಮಾನ) ಪ್ರೇರಿತವಾದ ಮತ್ತು ನೈಜ ಸೀಲ್ ಮಾಡಿದ ಪ್ಯಾಕ್‌ಗಳಿಗೆ (180 ml ಕ್ವಾರ್ಟರ್) ಸರಿಹೊಂದಿಸಿದ ಪ್ರದರ್ಶನ ಮಿತಿಗಳು. ಇದು ವೈದ್ಯಕೀಯ ಸಲಹೆಯಲ್ಲ — ಯಾವಾಗ ಬೇಕಾದರೂ ಕಡಿಮೆ ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿಯನ್ನು ಹೊಂದಿಸಬಹುದು.'
                        )}
                      </p>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {tr('Reason for Change (required)', 'ಬದಲಾವಣೆಯ ಕಾರಣ (ಅಗತ್ಯ)')}
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        placeholder={tr(
                          'e.g., Festive period review policy demo',
                          'ಉದಾ., ಹಬ್ಬದ ಅವಧಿ ನೀತಿ ಪರಿಶೀಲನೆ ಪ್ರದರ್ಶನ'
                        )}
                        value={policyForm.change_reason}
                        onChange={(e) =>
                          setPolicyForm((p) => ({ ...p, change_reason: e.target.value }))
                        }
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <button type="submit" className="btn-primary whitespace-normal break-words py-2.5 text-xs leading-snug">
                      {tr('Save Versioned Demo Policy', 'ಆವೃತ್ತಿಯ ಪ್ರದರ್ಶನ ನೀತಿಯನ್ನು ಉಳಿಸಿ')}
                    </button>
                  </form>

                  <div className="civic-card space-y-3 p-6 lg:col-span-5">
                    <h3 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                      {tr('Policy Change History', 'ನೀತಿ ಬದಲಾವಣೆ ಇತಿಹಾಸ')} ({policyMeta.history.length})
                    </h3>
                    <div className="space-y-2.5">
                      {policyMeta.history.map((h) => (
                        <div
                          key={h.version}
                          className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 text-xs dark:border-charcoal-700 dark:bg-charcoal-800/70"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#0B3423] dark:text-cream-50">
                              v{h.version} {h.is_active ? tr('(Active)', '(ಸಕ್ರಿಯ)') : ''}
                            </span>
                            <span className="text-[11px] tabular-nums text-charcoal-500">
                              {formatShortDate(h.updated_at)}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-charcoal-700 dark:text-sage-200">
                            {tr('Daily', 'ದಿನನಿತ್ಯ')} {formatMl(h.daily_limit_units)} · {tr('Weekly', 'ವಾರದ')}{' '}
                            {formatMl(h.weekly_limit_units)} · {tr('Monthly', 'ತಿಂಗಳ')}{' '}
                            {formatMl(h.monthly_limit_units)}
                          </div>
                          <p className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                            {translateBackendMessage(h.change_reason, lang)}
                          </p>
                          <div className="mt-1 text-[10px] text-charcoal-500">
                            {tr('By', 'ಇವರಿಂದ')} {h.updated_by_email}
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
                        {tr('Audit Logs', 'ಲೆಕ್ಕಪರಿಶೋಧನಾ ಲಾಗ್‌ಗಳು')} ({filteredAuditLogs.length})
                      </h2>
                      <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-charcoal-600 dark:text-sage-300">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-forest-700 dark:text-marigold-300" />
                        {tr(
                          'Append-only audit trail (entries cannot be edited or deleted).',
                          'ಸೇರಿಸಲು-ಮಾತ್ರ ಲೆಕ್ಕಪರಿಶೋಧನಾ ದಾಖಲೆ (ದಾಖಲೆಗಳನ್ನು ತಿದ್ದುಪಡಿ ಅಥವಾ ಅಳಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ).'
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportAuditCsv}
                      className="btn-secondary whitespace-normal break-words px-3.5 py-2 text-xs leading-snug"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      {tr('Export CSV', 'CSV ರಫ್ತು ಮಾಡಿ')}
                    </button>
                  </div>

                  <div className="civic-card grid gap-2.5 p-3.5 sm:grid-cols-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-sage-400" />
                      <input
                        type="text"
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder={tr(
                          'Search action, operator email, or summary...',
                          'ಕ್ರಿಯೆ, ಆಪರೇಟರ್ ಇಮೇಲ್ ಅಥವಾ ಸಾರಾಂಶ ಹುಡುಕಿ...'
                        )}
                        className="w-full rounded-xl border border-sage-200 bg-white py-1.5 pl-8 pr-3 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <select
                      value={auditRoleFilter}
                      onChange={(e) => setAuditRoleFilter(e.target.value)}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="All">{tr('All Roles', 'ಎಲ್ಲಾ ಪಾತ್ರಗಳು')}</option>
                      <option value="government_admin">{formatRoleLabel('government_admin', lang)}</option>
                      <option value="shopkeeper">{formatRoleLabel('shopkeeper', lang)}</option>
                      <option value="citizen">{formatRoleLabel('citizen', lang)}</option>
                      <option value="healthcare">{formatRoleLabel('healthcare', lang)}</option>
                      <option value="system">{formatRoleLabel('system', lang)}</option>
                    </select>
                  </div>

                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[740px] text-left text-xs">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Timestamp (IST)', 'ಸಮಯ ಮುದ್ರೆ (IST)')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Role', 'ಪಾತ್ರ')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Operator Email', 'ಆಪರೇಟರ್ ಇಮೇಲ್')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Action', 'ಕ್ರಿಯೆ')}</th>
                          <th className="whitespace-normal break-words px-3 py-2.5 leading-snug">{tr('Summary', 'ಸಾರಾಂಶ')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {filteredAuditLogs.map((l) => (
                          <tr key={l.id}>
                            <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                              {formatIst(l.created_at)}
                            </td>
                            <td className="whitespace-normal break-words px-3 py-2 font-semibold">
                              {formatRoleLabel(l.actor_role, lang)}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-charcoal-600 dark:text-sage-300">
                              {l.actor_email || '—'}
                            </td>
                            <td className="whitespace-normal break-words px-3 py-2 text-[11px] font-medium leading-snug" title={l.action}>
                              {localizeAuditAction(l.action, lang)}
                            </td>
                            <td className="px-3 py-2">{translateBackendMessage(l.summary, lang)}</td>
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
                  {tr('Dispute Proof', 'ಆಕ್ಷೇಪಣೆ ಪುರಾವೆ')} · {proofPreview.code}
                </div>
                <div className="text-sm font-bold text-[#0B3423] dark:text-cream-50">
                  {proofPreview.filename}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProofPreview(null)}
                className="rounded-full p-1.5 hover:bg-sage-100 dark:hover:bg-charcoal-700"
                aria-label={tr('Close', 'ಮುಚ್ಚಿ')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5E3DA] bg-[#FAF9F5] text-[#0B3423]">
                <FileText className="h-6 w-6" />
              </div>
              <p className="text-xs font-semibold text-charcoal-700 dark:text-sage-200">
                {tr(
                  'Simulated Receipt / Supporting Proof (Demo Attachment)',
                  'ಪ್ರದರ್ಶನ ರಸೀದಿ / ಪೂರಕ ಪುರಾವೆ (ಪ್ರದರ್ಶನ ಲಗತ್ತು)'
                )}
              </p>
              <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 text-left text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
                <div>
                  <strong>{tr('Reason:', 'ಕಾರಣ:')}</strong>{' '}
                  {proofPreview.reasonCategory
                    ? translateDisputeReason(proofPreview.reasonCategory, lang)
                    : '—'}
                </div>
                <div>
                  <strong>{tr('Linked Ref:', 'ಸಂಬಂಧಿತ ಉಲ್ಲೇಖ:')}</strong>{' '}
                  {proofPreview.transactionRef || tr('None', 'ಯಾವುದೂ ಇಲ್ಲ')}
                </div>
                <div className="mt-1 text-[11px] text-charcoal-500">
                  {tr(
                    'Held in demo browser/memory state only — no external cloud storage.',
                    'ಪ್ರದರ್ಶನ ಬ್ರೌಸರ್/ಮೆಮೊರಿಯಲ್ಲಿ ಮಾತ್ರ ಇಡಲಾಗಿದೆ — ಯಾವುದೇ ಬಾಹ್ಯ ಕ್ಲೌಡ್ ಸಂಗ್ರಹಣೆಯಿಲ್ಲ.'
                  )}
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
                  {tr('Compliance Breakdown (Demo)', 'ಅನುಸರಣೆ ವಿಭಜನೆ (ಪ್ರದರ್ಶನ)')}
                </div>
                <h3 className="mt-0.5 text-base font-extrabold text-[#0B3423] dark:text-cream-50">
                  {breakdownShop.name}
                </h3>
                <p className="text-xs text-charcoal-600 dark:text-sage-300">
                  {translateZone(breakdownShop.zone, lang)}, {translateDistrict(breakdownShop.district, lang)} · {breakdownShop.shop_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBreakdownShop(null)}
                className="rounded-full p-1.5 hover:bg-sage-100 dark:hover:bg-charcoal-700"
                aria-label={tr('Close', 'ಮುಚ್ಚಿ')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex items-baseline justify-between gap-2 rounded-2xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 dark:border-charcoal-700 dark:bg-charcoal-800">
              <span className="text-xs font-bold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                {tr('Overall Weighted Rating', 'ಒಟ್ಟು ತೂಕದ ಅನುಸರಣೆ')}
              </span>
              <span className="text-2xl font-extrabold tabular-nums text-[#0B3423] dark:text-marigold-300">
                {breakdownShop.compliance_score}%
              </span>
            </div>

            <div className="mt-5 space-y-4">
              {computeShopBreakdown(breakdownShop, lang).map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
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

            <p className="mt-auto rounded-xl border border-sage-200 bg-sage-50/70 p-3 text-[11px] leading-relaxed text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
              {tr(
                'Note: Simulated weighted breakdown shown for transparency in this prototype.',
                'ಸೂಚನೆ: ಈ ಮಾದರಿಯಲ್ಲಿ ಪಾರದರ್ಶಕತೆಗಾಗಿ ಪ್ರದರ್ಶನ ತೂಕದ ವಿಭಜನೆಯನ್ನು ತೋರಿಸಲಾಗಿದೆ.'
              )}
            </p>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
