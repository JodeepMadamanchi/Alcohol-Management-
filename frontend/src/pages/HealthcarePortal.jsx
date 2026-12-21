import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  ClipboardList,
  Download,
  EyeOff,
  HeartHandshake,
  LayoutDashboard,
  MapPin,
  TrendingUp,
} from 'lucide-react';
import {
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
import { HealthcareDirectoryManager } from '../components/support/HealthcareDirectoryManager';
import { HealthcareReferralManager } from '../components/support/HealthcareReferralManager';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatCard,
} from '../components/ui/StateViews';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n';
import {
  formatAggregateMlRaw,
  formatAggregateVolume,
  unitsToMl,
  VOLUME_TOOLTIP_EN,
  VOLUME_TOOLTIP_KN,
} from '../utils/volumeDisplay';

const NAV_DEFS = [
  { id: 'overview', key: 'hc.overview', icon: LayoutDashboard },
  { id: 'areas', key: 'hc.areas', icon: MapPin },
  { id: 'planning', key: 'hc.planning', icon: TrendingUp },
  { id: 'referrals', key: 'hc.referrals', icon: HeartHandshake },
  { id: 'resources', key: 'hc.resources', icon: BarChart3 },
  { id: 'audit', key: 'hc.audit', icon: ClipboardList },
];

const TIMEFRAME_PILL = '90-Day Aggregate Window · Separate District-Scale Demo Cohorts';

function formatIst(iso) {
  if (!iso) return '—';
  try {
    return (
      new Date(iso).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }) + ' IST'
    );
  } catch {
    return iso;
  }
}

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function HealthcarePortal() {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const volumeTooltip = lang === 'kn' ? VOLUME_TOOLTIP_KN : VOLUME_TOOLTIP_EN;
  const navItems = useMemo(
    () => NAV_DEFS.map((item) => ({ id: item.id, label: t(item.key), icon: item.icon })),
    [t]
  );
  const isHealthcare = user?.role === 'healthcare';
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dirRefreshKey, setDirRefreshKey] = useState(0);

  const [trends, setTrends] = useState(null);
  const [areasRes, setAreasRes] = useState({
    areas: [],
    min_cohort_size: 5,
    suppressed_cohorts_count: 7,
    timeframe_label: TIMEFRAME_PILL,
    privacy_note: '',
  });
  const [planning, setPlanning] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditFilter, setAuditFilter] = useState('');

  // Area Cohort filters
  const [cohortFilters, setCohortFilters] = useState({
    district: '',
    zone: '',
    age_band: '',
  });

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [tr, ar, pl, al] = await Promise.all([
        apiRequest('/api/healthcare/trends'),
        apiRequest('/api/healthcare/areas'),
        apiRequest('/api/healthcare/demand-planning'),
        apiRequest('/api/healthcare/audit-logs'),
      ]);
      setTrends(tr);
      setAreasRes(ar);
      setPlanning(pl.planning || []);
      setAuditLogs(al.logs || []);
    } catch (err) {
      setError(err.message || 'Could not load healthcare analytics.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === 'audit') {
      apiRequest('/api/healthcare/audit-logs')
        .then((res) => setAuditLogs(res.logs || []))
        .catch(() => {});
    }
  }, [tab]);

  const handleDemoReset = useCallback(() => {
    setDirRefreshKey((k) => k + 1);
    loadAll(true);
  }, [loadAll]);

  const districts = useMemo(
    () => [...new Set((areasRes.areas || []).map((r) => r.district))].sort(),
    [areasRes.areas]
  );
  const zones = useMemo(
    () => [...new Set((areasRes.areas || []).map((r) => r.zone))].sort(),
    [areasRes.areas]
  );
  const ageBands = useMemo(
    () => [...new Set((areasRes.areas || []).map((r) => r.age_band))].sort(),
    [areasRes.areas]
  );

  const filteredAreas = useMemo(() => {
    return (areasRes.areas || [])
      .filter((row) => {
        if (cohortFilters.district && row.district !== cohortFilters.district) return false;
        if (cohortFilters.zone && row.zone !== cohortFilters.zone) return false;
        if (cohortFilters.age_band && row.age_band !== cohortFilters.age_band) return false;
        return true;
      })
      .sort((a, b) => Number(b.total_units) - Number(a.total_units));
  }, [areasRes.areas, cohortFilters]);

  const filteredAuditLogs = useMemo(() => {
    if (!auditFilter) return auditLogs;
    return auditLogs.filter((l) => String(l.action || '').startsWith(auditFilter));
  }, [auditLogs, auditFilter]);

  const ageBandChartData = useMemo(
    () =>
      (trends?.by_age_band || []).map((row) => ({
        ...row,
        total_ml: unitsToMl(row.total_units),
      })),
    [trends]
  );

  const handleExportCohortsCsv = () => {
    downloadCsv(
      'civitrack-healthcare-area-cohorts.csv',
      ['District', 'Zone', 'Age Band', 'Cohort Size', 'Purchases', 'Total Spirits Eq (ml)', 'Avg Spirits Eq / Txn (ml)'],
      filteredAreas.map((r) => [
        r.district,
        r.zone,
        r.age_band,
        r.cohort_size,
        r.transaction_count,
        unitsToMl(r.total_units),
        unitsToMl(r.avg_units_per_transaction),
      ])
    );
  };

  const handleExportAuditCsv = () => {
    downloadCsv(
      'civitrack-healthcare-access-audit-log.csv',
      ['Timestamp (IST)', 'Action', 'Operator Email', 'Summary'],
      filteredAuditLogs.map((l) => [formatIst(l.created_at), l.action, l.actor_email || 'system', l.summary])
    );
  };

  const timeframeBadge = (
    <span className="inline-flex items-center rounded-full border border-forest-600/25 bg-[#FAF9F5] px-3 py-1 text-[11px] font-semibold text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
      {areasRes.timeframe_label || TIMEFRAME_PILL}
    </span>
  );

  return (
    <PortalShell
      title={t('portal.healthcareTitle')}
      subtitle="Strict aggregate-only public-health analytics — zero identifiable citizen purchase histories"
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      operatorName={isHealthcare ? 'Dr. Devika Kulkarni · Public Health Demo' : user?.full_name}
      footerExtra={
        <div className="mt-2 space-y-1.5">
          <Link
            to="/login"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sage-200 bg-[#FAF9F5] px-3 py-1.5 text-[11px] font-semibold text-[#0B3423] transition hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700"
          >
            <ArrowLeftRight className="h-3 w-3" />
            {t('nav.switchPortal')}
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs font-medium text-forest-900 dark:border-forest-500/40 dark:bg-forest-900/30 dark:text-sage-100">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
          <span>
            <strong>Privacy Guardrails Active (Demo — Enforced Server-Side in Production).</strong>{' '}
            {isHealthcare
              ? 'Healthcare accounts cannot access individual citizen IDs, names, or purchase histories.'
              : 'Govt / Excise Admin access here is strictly aggregate-only and read-only — no individual referrals, contacts, timelines, or feedback messages.'}{' '}
            Any purchase cohort with fewer than <strong>{areasRes.min_cohort_size}</strong> distinct
            citizens is suppressed.
          </span>
        </div>

        <ErrorBanner message={error} onRetry={() => loadAll(false)} />

        {loading ? (
          <LoadingState />
        ) : (
          <>
            {tab === 'overview' && trends && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-charcoal-600 dark:text-sage-300">
                    District-scale aggregate cohorts (distinct from the Govt / Excise Admin 30-day single-sample feed).
                  </div>
                  {timeframeBadge}
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    accent
                    label="Qualifying Cohorts"
                    value={trends.summary.qualifying_cohorts}
                    helper={`>= ${areasRes.min_cohort_size} distinct citizens · ${trends.summary.suppressed_cohorts_count ?? 7} suppressed`}
                    icon={EyeOff}
                  />
                  <StatCard
                    label="Aggregated Volume"
                    value={formatAggregateVolume(trends.summary.total_units, {
                      decimals: 2,
                      preferLiters: true,
                    })}
                    helper="90-day cohort totals (spirits 42.8% eq.)"
                    icon={BarChart3}
                  />
                  <StatCard
                    label="Aggregated Purchases"
                    value={trends.summary.total_transactions}
                    helper="Anonymised counts only"
                  />
                  <StatCard
                    label="Referral Requests"
                    value={
                      trends.summary.total_referral_requests_suppressed ||
                      trends.summary.total_referral_requests === null
                        ? 'Suppressed'
                        : trends.summary.total_referral_requests
                    }
                    helper={
                      trends.summary.anonymous_referrals_suppressed ||
                      trends.summary.confidential_referrals_suppressed ||
                      trends.summary.anonymous_referrals === null ||
                      trends.summary.confidential_referrals === null
                        ? `Mode split suppressed (< ${trends.summary.min_referral_threshold ?? 5} requests; not distinct citizens)`
                        : `${trends.summary.anonymous_referrals} anon · ${trends.summary.confidential_referrals} conf (not distinct citizens)`
                    }
                    icon={HeartHandshake}
                  />
                </div>

                <div className="civic-card p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                      Total Volume by Anonymised Age Band (L eq.)
                    </h2>
                    <span className="text-[11px] font-medium text-charcoal-600 dark:text-sage-300">
                      {volumeTooltip}
                    </span>
                  </div>
                  <div className="h-[290px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={ageBandChartData} margin={{ top: 20, right: 16, left: 16, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                        <XAxis dataKey="age_band" tick={{ fontSize: 12 }} />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          tickFormatter={(v) => formatAggregateMlRaw(v, 1)}
                          width={62}
                          label={{ value: 'Volume (spirits eq.)', angle: -90, position: 'insideLeft', offset: 2, fontSize: 11, fill: '#4A5D52' }}
                        />
                        <Tooltip formatter={(val) => [formatAggregateMlRaw(val, 2), 'Total Volume']} />
                        <Bar dataKey="total_ml" fill="#2D6A4F" radius={[6, 6, 0, 0]} name="Total Volume">
                          <LabelList
                            dataKey="total_ml"
                            position="top"
                            formatter={(v) => formatAggregateMlRaw(v, 1)}
                            style={{ fontSize: 11, fontWeight: 700, fill: '#0B3423' }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-3 text-[11px] text-charcoal-600 dark:text-sage-300">
                    Age bands 21–24, 45–54, and 55+ suppressed (&lt;{areasRes.min_cohort_size} distinct citizens in sample zones).
                  </p>
                </div>
              </div>
            )}

            {tab === 'areas' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-sage-200 bg-sage-50 px-3 py-1 text-[11px] font-semibold text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
                    <EyeOff className="h-3.5 w-3.5" />
                    {areasRes.suppressed_cohorts_count ?? 7} cohorts suppressed (&lt;{areasRes.min_cohort_size} distinct citizens) — hidden for privacy.
                  </div>
                  {timeframeBadge}
                </div>

                <div className="civic-card flex flex-wrap items-center justify-between gap-2.5 p-4">
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={cohortFilters.district}
                      onChange={(e) => setCohortFilters((p) => ({ ...p, district: e.target.value }))}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="">All Districts</option>
                      {districts.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                    <select
                      value={cohortFilters.zone}
                      onChange={(e) => setCohortFilters((p) => ({ ...p, zone: e.target.value }))}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="">All Zones</option>
                      {zones.map((z) => (
                        <option key={z} value={z}>{z}</option>
                      ))}
                    </select>
                    <select
                      value={cohortFilters.age_band}
                      onChange={(e) => setCohortFilters((p) => ({ ...p, age_band: e.target.value }))}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="">All Age Bands</option>
                      {ageBands.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCohortsCsv}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>

                {filteredAreas.length === 0 ? (
                  <EmptyState title="No qualifying cohorts match these filters" />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-4 py-3">District</th>
                          <th className="px-4 py-3">Zone</th>
                          <th className="px-4 py-3">Age Band</th>
                          <th className="px-4 py-3">Cohort Size</th>
                          <th className="px-4 py-3">Purchases</th>
                          <th className="px-4 py-3">Total Volume (eq.)</th>
                          <th className="px-4 py-3">Avg / Txn (eq.)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {filteredAreas.map((row, idx) => (
                          <tr key={`${row.district}-${row.zone}-${row.age_band}-${idx}`}>
                            <td className="px-4 py-3 text-xs font-medium">{row.district}</td>
                            <td className="px-4 py-3 text-xs">{row.zone}</td>
                            <td className="px-4 py-3 text-xs">{row.age_band}</td>
                            <td className="px-4 py-3 text-xs font-bold tabular-nums">
                              {row.cohort_size}
                            </td>
                            <td className="px-4 py-3 text-xs tabular-nums">
                              {row.transaction_count}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold tabular-nums">
                              {formatAggregateVolume(row.total_units, { decimals: 2 })}
                            </td>
                            <td className="px-4 py-3 text-xs tabular-nums">
                              {formatAggregateVolume(row.avg_units_per_transaction, { decimals: 1 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="border-t border-sage-200 bg-[#FAF9F5] px-4 py-2.5 text-[11px] text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                      Sorted descending by Total Volume ({volumeTooltip}). Higher volume-per-person figures in Indiranagar, Koramangala, and Whitefield reflect simulated nightlife-hub demand compared with quieter residential zones such as Malleshwaram and HSR Layout.
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'planning' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-charcoal-600 dark:text-sage-300">
                    Proportional voluntary outreach demand vs. Demo Verified clinic capacity by zone.
                  </div>
                  {timeframeBadge}
                </div>

                <div className="civic-card p-6">
                  <h2 className="mb-1 text-base font-bold text-forest-900 dark:text-cream-50">
                    Outreach Demand vs. Verified Clinic Capacity (Simulated)
                  </h2>
                  <p className="mb-4 text-xs text-charcoal-600 dark:text-sage-300">
                    Demand bars scale proportionally to 90-day Area Cohorts (approx. 1 outreach session per 300 ml eq.), compared against active Demo Verified clinic capacity. Zero individual tracking.
                  </p>
                  {planning.length === 0 ? (
                    <EmptyState title="No demand planning forecasts yet" />
                  ) : (
                    <>
                      <div className="h-[340px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={planning} margin={{ top: 24, right: 20, left: 12, bottom: 26 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                            <XAxis
                              dataKey="display_label"
                              tick={{ fontSize: 11 }}
                              interval={0}
                              angle={-15}
                              textAnchor="end"
                              height={54}
                            />
                            <YAxis
                              tick={{ fontSize: 11 }}
                              label={{
                                value: 'Estimated Outreach Sessions / Month',
                                angle: -90,
                                position: 'insideLeft',
                                offset: 4,
                                fontSize: 11,
                                fill: '#4A5D52',
                              }}
                            />
                            <Tooltip
                              formatter={(val, name) => [`${val} sessions/mo`, name]}
                            />
                            <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                            <Bar
                              dataKey="estimated_outreach_sessions"
                              fill="#D99326"
                              radius={[6, 6, 0, 0]}
                              name="Estimated Outreach Demand"
                            >
                              <LabelList
                                dataKey="estimated_outreach_sessions"
                                position="top"
                                style={{ fontSize: 10, fontWeight: 700, fill: '#92400E' }}
                              />
                            </Bar>
                            <Bar
                              dataKey="verified_clinic_capacity"
                              fill="#2D6A4F"
                              radius={[6, 6, 0, 0]}
                              name="Demo Verified Clinic Capacity"
                            >
                              <LabelList
                                dataKey="verified_clinic_capacity"
                                position="top"
                                style={{ fontSize: 10, fontWeight: 700, fill: '#0B3423' }}
                              />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {planning.map((row) => (
                          <div
                            key={`${row.district}-${row.zone}`}
                            className={`rounded-xl border p-3 text-xs ${
                              row.capacity_gap
                                ? 'border-amber-300 bg-amber-50/60 dark:border-amber-700/60 dark:bg-amber-950/25'
                                : 'border-sage-200 bg-[#FAF9F5] dark:border-charcoal-700 dark:bg-charcoal-900'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#0B3423] dark:text-cream-50">
                                {row.display_label}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  row.capacity_gap
                                    ? 'bg-amber-200/80 text-amber-950 dark:bg-amber-900/60 dark:text-amber-100'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                                }`}
                              >
                                {row.capacity_gap ? 'Capacity Gap' : 'Covered'}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                              Demand: <strong>{row.estimated_outreach_sessions}</strong> sessions/mo · Verified cap: <strong>{row.verified_clinic_capacity}</strong> ({formatAggregateVolume(row.cohort_total_units, { decimals: 2 })} cohort)
                            </div>
                            {row.pending_verification_count > 0 && (
                              <div className="mt-1 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                                {row.pending_verification_count} outreach clinic pending Demo Verification — verify in Support Directory to close gap.
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {tab === 'referrals' && (
              <HealthcareReferralManager
                userRole={user?.role}
                onDemoReset={handleDemoReset}
              />
            )}

            {tab === 'resources' && (
              <HealthcareDirectoryManager
                userRole={user?.role}
                refreshKey={dirRefreshKey}
              />
            )}

            {tab === 'audit' && (
              <div className="space-y-4">
                <div className="civic-card flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <h2 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                      Access Audit Log (Read-Only)
                    </h2>
                    <p className="text-xs text-charcoal-600 dark:text-sage-300">
                      DPDP-style accountability trail recording callback reveals, referral status updates, and Support Directory verification/status changes. Zero contact text or citizen IDs are stored here.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={auditFilter}
                      onChange={(e) => setAuditFilter(e.target.value)}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="">All Actions</option>
                      <option value="referral.confidential_contact_viewed">Callback Reveals</option>
                      <option value="referral.">Referral Updates</option>
                      <option value="support_resource.">Directory Changes</option>
                      <option value="support_demo.">Demo Resets</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleExportAuditCsv}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  </div>
                </div>

                {filteredAuditLogs.length === 0 ? (
                  <EmptyState
                    title="No healthcare access events logged yet"
                    description="Reveal a confidential callback, update a referral status, or verify/add a Support Directory service to see live audit entries."
                  />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-4 py-3">Timestamp (IST)</th>
                          <th className="px-4 py-3">Action</th>
                          <th className="px-4 py-3">Operator</th>
                          <th className="px-4 py-3">Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {filteredAuditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-charcoal-600 dark:text-sage-300">
                              {formatIst(log.created_at)}
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded-full bg-sage-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-forest-800 dark:bg-forest-900/50 dark:text-sage-200">
                                {log.action}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-charcoal-700 dark:text-sage-200">
                              {log.actor_email || 'system'}
                            </td>
                            <td className="px-4 py-3">{log.summary}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </PortalShell>
  );
}
