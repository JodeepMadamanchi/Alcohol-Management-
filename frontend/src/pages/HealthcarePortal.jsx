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
import {
  localizeAuditAction,
  translateAgeBand,
  translateBackendMessage,
  translateDistrict,
  translateZone,
  useLanguage,
} from '../i18n';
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
  const { lang, t, tr } = useLanguage();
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
      const [trData, ar, pl, al] = await Promise.all([
        apiRequest('/api/healthcare/trends'),
        apiRequest('/api/healthcare/areas'),
        apiRequest('/api/healthcare/demand-planning'),
        apiRequest('/api/healthcare/audit-logs'),
      ]);
      setTrends(trData);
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
        age_band_label: translateAgeBand(row.age_band, lang),
        total_ml: unitsToMl(row.total_units),
      })),
    [trends, lang]
  );

  const planningChartData = useMemo(
    () =>
      planning.map((row) => ({
        ...row,
        display_label_i18n:
          lang === 'kn'
            ? `${translateZone(row.zone, lang)} (${translateDistrict(row.district, lang)})`
            : row.display_label,
      })),
    [planning, lang]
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

  const timeframeLabel = areasRes.timeframe_label || TIMEFRAME_PILL;
  const timeframeBadge = (
    <span className="inline-flex max-w-full items-center whitespace-normal break-words rounded-full border border-forest-600/25 bg-[#FAF9F5] px-3 py-1 text-[11px] font-semibold leading-snug text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
      {lang === 'kn'
        ? timeframeLabel === TIMEFRAME_PILL
          ? '90-ದಿನದ ಒಟ್ಟು ಅವಧಿ · ಪ್ರತ್ಯೇಕ ಜಿಲ್ಲಾ ಮಟ್ಟದ ಪ್ರದರ್ಶನ ಗುಂಪುಗಳು'
          : translateBackendMessage(timeframeLabel, lang)
        : timeframeLabel}
    </span>
  );

  return (
    <PortalShell
      title={t('portal.healthcareTitle')}
      subtitle={tr(
        'Strict aggregate-only public-health analytics — zero identifiable citizen purchase histories',
        'ಕಟ್ಟುನಿಟ್ಟಾಗಿ ಒಟ್ಟು-ಮಾತ್ರ ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ ವಿಶ್ಲೇಷಣೆ — ಗುರುತಿಸಬಹುದಾದ ನಾಗರಿಕ ಖರೀದಿ ಇತಿಹಾಸಗಳಿಲ್ಲ'
      )}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      operatorName={
        isHealthcare
          ? tr('Dr. Devika Kulkarni · Public Health Demo', 'ಡಾ. ದೇವಿಕಾ ಕುಲಕರ್ಣಿ · ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ ಪ್ರದರ್ಶನ')
          : user?.full_name
      }
      footerExtra={
        <div className="mt-2 space-y-1.5">
          <Link
            to="/login"
            className="inline-flex w-full items-center justify-center gap-1.5 whitespace-normal break-words rounded-xl border border-sage-200 bg-[#FAF9F5] px-3 py-1.5 text-center text-[11px] font-semibold leading-snug text-[#0B3423] transition hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700"
          >
            <ArrowLeftRight className="h-3 w-3 shrink-0" />
            {t('nav.switchPortal')}
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs font-medium leading-relaxed text-forest-900 dark:border-forest-500/40 dark:bg-forest-900/30 dark:text-sage-100">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
          <span>
            <strong>
              {tr(
                'Privacy Guardrails Active (Demo — Enforced Server-Side in Production).',
                'ಗೌಪ್ಯತಾ ರಕ್ಷಣೆ ಸಕ್ರಿಯವಾಗಿದೆ (ಪ್ರದರ್ಶನ — ನೈಜ ಬಳಕೆಯಲ್ಲಿ ಸರ್ವರ್ ಮಟ್ಟದಲ್ಲಿ ಜಾರಿಗೊಳಿಸಲಾಗುತ್ತದೆ).'
              )}
            </strong>{' '}
            {isHealthcare
              ? tr(
                  'Healthcare accounts cannot access individual citizen IDs, names, or purchase histories.',
                  'ಆರೋಗ್ಯ ಸೇವಾ ಖಾತೆಗಳು ವೈಯಕ್ತಿಕ ನಾಗರಿಕ ಗುರುತು ಸಂಖ್ಯೆಗಳು, ಹೆಸರುಗಳು ಅಥವಾ ಖರೀದಿ ಇತಿಹಾಸಗಳನ್ನು ಪ್ರವೇಶಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.'
                )
              : tr(
                  'Govt / Excise Admin access here is strictly aggregate-only and read-only — no individual referrals, contacts, timelines, or feedback messages.',
                  'ಇಲ್ಲಿ ಸರ್ಕಾರ / ಅಬಕಾರಿ ಆಡಳಿತ ಪ್ರವೇಶವು ಕಟ್ಟುನಿಟ್ಟಾಗಿ ಒಟ್ಟು-ಮಾತ್ರ ಮತ್ತು ಓದಲು-ಮಾತ್ರ — ವೈಯಕ್ತಿಕ ಶಿಫಾರಸುಗಳು, ಸಂಪರ್ಕಗಳು, ಸಮಯರೇಖೆಗಳು ಅಥವಾ ಪ್ರತಿಕ್ರಿಯೆ ಸಂದೇಶಗಳಿಲ್ಲ.'
                )}{' '}
            {lang === 'kn' ? (
              <>
                <strong>{areasRes.min_cohort_size}</strong> ಕ್ಕಿಂತ ಕಡಿಮೆ ವಿಭಿನ್ನ ನಾಗರಿಕರನ್ನು ಹೊಂದಿರುವ ಯಾವುದೇ ಖರೀದಿ ಗುಂಪನ್ನು ಮರೆಮಾಡಲಾಗುತ್ತದೆ.
              </>
            ) : (
              <>
                Any purchase cohort with fewer than <strong>{areasRes.min_cohort_size}</strong> distinct
                citizens is suppressed.
              </>
            )}
          </span>
        </div>

        <ErrorBanner message={error ? translateBackendMessage(error, lang) : ''} onRetry={() => loadAll(false)} />

        {loading ? (
          <LoadingState />
        ) : (
          <>
            {tab === 'overview' && trends && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                    {tr(
                      'District-scale aggregate cohorts (distinct from the Govt / Excise Admin 30-day single-sample feed).',
                      'ಜಿಲ್ಲಾ ಮಟ್ಟದ ಒಟ್ಟು ಗುಂಪುಗಳು (ಸರ್ಕಾರ / ಅಬಕಾರಿ ಆಡಳಿತದ 30-ದಿನದ ಏಕ-ಮಾದರಿ ಫೀಡ್‌ನಿಂದ ಪ್ರತ್ಯೇಕ).'
                    )}
                  </div>
                  {timeframeBadge}
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    accent
                    label={tr('Qualifying Cohorts', 'ಅರ್ಹ ಗುಂಪುಗಳು')}
                    value={trends.summary.qualifying_cohorts}
                    helper={
                      lang === 'kn'
                        ? `>= ${areasRes.min_cohort_size} ವಿಭಿನ್ನ ನಾಗರಿಕರು · ${trends.summary.suppressed_cohorts_count ?? 7} ಮರೆಮಾಡಲಾಗಿದೆ`
                        : `>= ${areasRes.min_cohort_size} distinct citizens · ${trends.summary.suppressed_cohorts_count ?? 7} suppressed`
                    }
                    icon={EyeOff}
                  />
                  <StatCard
                    label={tr('Aggregated Volume', 'ಒಟ್ಟು ಪ್ರಮಾಣ')}
                    value={formatAggregateVolume(trends.summary.total_units, {
                      decimals: 2,
                      preferLiters: true,
                    })}
                    helper={tr(
                      '90-day cohort totals (spirits 42.8% eq.)',
                      '90-ದಿನದ ಗುಂಪು ಒಟ್ಟು (ಸ್ಪಿರಿಟ್ 42.8% ಸಮಾನ)'
                    )}
                    icon={BarChart3}
                  />
                  <StatCard
                    label={tr('Aggregated Purchases', 'ಒಟ್ಟು ಖರೀದಿಗಳು')}
                    value={trends.summary.total_transactions}
                    helper={tr('Anonymised counts only', 'ಅನಾಮಧೇಯ ಎಣಿಕೆಗಳು ಮಾತ್ರ')}
                  />
                  <StatCard
                    label={tr('Referral Requests', 'ಶಿಫಾರಸು ವಿನಂತಿಗಳು')}
                    value={
                      trends.summary.total_referral_requests_suppressed ||
                      trends.summary.total_referral_requests === null
                        ? tr('Suppressed', 'ಮರೆಮಾಡಲಾಗಿದೆ')
                        : trends.summary.total_referral_requests
                    }
                    helper={
                      trends.summary.anonymous_referrals_suppressed ||
                      trends.summary.confidential_referrals_suppressed ||
                      trends.summary.anonymous_referrals === null ||
                      trends.summary.confidential_referrals === null
                        ? lang === 'kn'
                          ? `ವಿಧಾನ ವಿಭಜನೆ ಮರೆಮಾಡಲಾಗಿದೆ (< ${trends.summary.min_referral_threshold ?? 5} ವಿನಂತಿಗಳು; ವಿಭಿನ್ನ ನಾಗರಿಕರಲ್ಲ)`
                          : `Mode split suppressed (< ${trends.summary.min_referral_threshold ?? 5} requests; not distinct citizens)`
                        : lang === 'kn'
                          ? `${trends.summary.anonymous_referrals} ಅನಾಮಧೇಯ · ${trends.summary.confidential_referrals} ಗೌಪ್ಯ (ವಿಭಿನ್ನ ನಾಗರಿಕರಲ್ಲ)`
                          : `${trends.summary.anonymous_referrals} anon · ${trends.summary.confidential_referrals} conf (not distinct citizens)`
                    }
                    icon={HeartHandshake}
                  />
                </div>

                <div className="civic-card p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                      {tr(
                        'Total Volume by Anonymised Age Band (L eq.)',
                        'ಅನಾಮಧೇಯ ವಯೋಮಾನದ ಪ್ರಕಾರ ಒಟ್ಟು ಪ್ರಮಾಣ (L ಸಮಾನ)'
                      )}
                    </h2>
                    <span className="text-[11px] font-medium text-charcoal-600 dark:text-sage-300">
                      {volumeTooltip}
                    </span>
                  </div>
                  <div className="h-[290px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={ageBandChartData} margin={{ top: 20, right: 16, left: 16, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                        <XAxis dataKey="age_band_label" tick={{ fontSize: 12 }} />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          tickFormatter={(v) => formatAggregateMlRaw(v, 1)}
                          width={68}
                          label={{
                            value: tr('Volume (spirits eq.)', 'ಪ್ರಮಾಣ (ಸ್ಪಿರಿಟ್ ಸಮಾನ)'),
                            angle: -90,
                            position: 'insideLeft',
                            offset: 2,
                            fontSize: 11,
                            fill: '#4A5D52',
                          }}
                        />
                        <Tooltip
                          formatter={(val) => [
                            formatAggregateMlRaw(val, 2),
                            tr('Total Volume', 'ಒಟ್ಟು ಪ್ರಮಾಣ'),
                          ]}
                        />
                        <Bar
                          dataKey="total_ml"
                          fill="#2D6A4F"
                          radius={[6, 6, 0, 0]}
                          name={tr('Total Volume', 'ಒಟ್ಟು ಪ್ರಮಾಣ')}
                        >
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
                  <p className="mt-3 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                    {lang === 'kn'
                      ? `ಮಾದರಿ ವಲಯಗಳಲ್ಲಿ ${areasRes.min_cohort_size} ಕ್ಕಿಂತ ಕಡಿಮೆ ವಿಭಿನ್ನ ನಾಗರಿಕರಿರುವುದರಿಂದ 21–24, 45–54, ಮತ್ತು 55+ ವಯೋಮಾನಗಳನ್ನು ಮರೆಮಾಡಲಾಗಿದೆ.`
                      : `Age bands 21–24, 45–54, and 55+ suppressed (<${areasRes.min_cohort_size} distinct citizens in sample zones).`}
                  </p>
                </div>
              </div>
            )}

            {tab === 'areas' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex max-w-full items-center gap-1.5 whitespace-normal break-words rounded-full border border-sage-200 bg-sage-50 px-3 py-1 text-[11px] font-semibold leading-snug text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    {lang === 'kn'
                      ? `${areasRes.suppressed_cohorts_count ?? 7} ಗುಂಪುಗಳನ್ನು ಮರೆಮಾಡಲಾಗಿದೆ (<${areasRes.min_cohort_size} ವಿಭಿನ್ನ ನಾಗರಿಕರು) — ಗೌಪ್ಯತೆಗಾಗಿ ಅಡಗಿಸಲಾಗಿದೆ.`
                      : `${areasRes.suppressed_cohorts_count ?? 7} cohorts suppressed (<${areasRes.min_cohort_size} distinct citizens) — hidden for privacy.`}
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
                      <option value="">{tr('All Districts', 'ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು')}</option>
                      {districts.map((d) => (
                        <option key={d} value={d}>{translateDistrict(d, lang)}</option>
                      ))}
                    </select>
                    <select
                      value={cohortFilters.zone}
                      onChange={(e) => setCohortFilters((p) => ({ ...p, zone: e.target.value }))}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="">{tr('All Zones', 'ಎಲ್ಲಾ ವಲಯಗಳು')}</option>
                      {zones.map((z) => (
                        <option key={z} value={z}>{translateZone(z, lang)}</option>
                      ))}
                    </select>
                    <select
                      value={cohortFilters.age_band}
                      onChange={(e) => setCohortFilters((p) => ({ ...p, age_band: e.target.value }))}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="">{tr('All Age Bands', 'ಎಲ್ಲಾ ವಯೋಮಾನಗಳು')}</option>
                      {ageBands.map((a) => (
                        <option key={a} value={a}>{translateAgeBand(a, lang)}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCohortsCsv}
                    className="btn-secondary whitespace-normal break-words px-3 py-1.5 text-xs leading-snug"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    {tr('Export CSV', 'CSV ರಫ್ತು ಮಾಡಿ')}
                  </button>
                </div>

                {filteredAreas.length === 0 ? (
                  <EmptyState
                    title={tr(
                      'No qualifying cohorts match these filters',
                      'ಈ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಹೊಂದುವ ಅರ್ಹ ಗುಂಪುಗಳಿಲ್ಲ'
                    )}
                  />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('District', 'ಜಿಲ್ಲೆ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Zone', 'ವಲಯ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Age Band', 'ವಯೋಮಾನ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Cohort Size', 'ಗುಂಪಿನ ಗಾತ್ರ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Purchases', 'ಖರೀದಿಗಳು')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Total Volume (eq.)', 'ಒಟ್ಟು ಪ್ರಮಾಣ (ಸಮಾನ)')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Avg / Txn (eq.)', 'ಸರಾಸರಿ / ವಹಿವಾಟು (ಸಮಾನ)')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {filteredAreas.map((row, idx) => (
                          <tr key={`${row.district}-${row.zone}-${row.age_band}-${idx}`}>
                            <td className="px-4 py-3 text-xs font-medium">{translateDistrict(row.district, lang)}</td>
                            <td className="px-4 py-3 text-xs">{translateZone(row.zone, lang)}</td>
                            <td className="px-4 py-3 text-xs">{translateAgeBand(row.age_band, lang)}</td>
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
                    <div className="border-t border-sage-200 bg-[#FAF9F5] px-4 py-2.5 text-[11px] leading-relaxed text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                      {lang === 'kn'
                        ? `ಒಟ್ಟು ಪ್ರಮಾಣದ ಇಳಿಕೆ ಕ್ರಮದಲ್ಲಿ ವಿಂಗಡಿಸಲಾಗಿದೆ (${volumeTooltip}). ಮಲ್ಲೇಶ್ವರಂ ಮತ್ತು ಎಚ್‌ಎಸ್‌ಆರ್ ಲೇಔಟ್‌ನಂತಹ ಶಾಂತ ವಸತಿ ವಲಯಗಳಿಗೆ ಹೋಲಿಸಿದರೆ ಇಂದಿರಾನಗರ, ಕೋರಮಂಗಲ ಮತ್ತು ವೈಟ್‌ಫೀಲ್ಡ್‌ನಲ್ಲಿ ಹೆಚ್ಚಿನ ವ್ಯಕ್ತಿ-ಪ್ರತಿ ಪ್ರಮಾಣವು ಪ್ರದರ್ಶನ ನೈಟ್‌ಲೈಫ್ ಬೇಡಿಕೆಯನ್ನು ಪ್ರತಿಬಿಂಬಿಸುತ್ತದೆ.`
                        : `Sorted descending by Total Volume (${volumeTooltip}). Higher volume-per-person figures in Indiranagar, Koramangala, and Whitefield reflect simulated nightlife-hub demand compared with quieter residential zones such as Malleshwaram and HSR Layout.`}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'planning' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                    {tr(
                      'Proportional voluntary outreach demand vs. Demo Verified clinic capacity by zone.',
                      'ವಲಯದ ಪ್ರಕಾರ ಸ್ವಯಂಪ್ರೇರಿತ ಬೆಂಬಲ ಬೇಡಿಕೆ ಮತ್ತು ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ ಕ್ಲಿನಿಕ್ ಸಾಮರ್ಥ್ಯದ ಹೋಲಿಕೆ.'
                    )}
                  </div>
                  {timeframeBadge}
                </div>

                <div className="civic-card p-6">
                  <h2 className="mb-1 text-base font-bold text-forest-900 dark:text-cream-50">
                    {tr(
                      'Outreach Demand vs. Verified Clinic Capacity (Simulated)',
                      'ಸಂಪರ್ಕ ಬೇಡಿಕೆ ಮತ್ತು ದೃಢೀಕೃತ ಕ್ಲಿನಿಕ್ ಸಾಮರ್ಥ್ಯ (ಪ್ರದರ್ಶನ)'
                    )}
                  </h2>
                  <p className="mb-4 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                    {tr(
                      'Demand bars scale proportionally to 90-day Area Cohorts (approx. 1 outreach session per 300 ml eq.), compared against active Demo Verified clinic capacity. Zero individual tracking.',
                      'ಬೇಡಿಕೆ ಕಂಬಗಳು 90-ದಿನದ ಪ್ರದೇಶ ಗುಂಪುಗಳಿಗೆ ಅನುಪಾತವಾಗಿವೆ (ಸುಮಾರು ಪ್ರತಿ 300 ml ಸಮಾನಕ್ಕೆ 1 ಸಂಪರ್ಕ ಅಧಿವೇಶನ), ಮತ್ತು ಸಕ್ರಿಯ ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ ಕ್ಲಿನಿಕ್ ಸಾಮರ್ಥ್ಯದೊಂದಿಗೆ ಹೋಲಿಸಲಾಗಿದೆ. ಯಾವುದೇ ವೈಯಕ್ತಿಕ ಟ್ರ್ಯಾಕಿಂಗ್ ಇಲ್ಲ.'
                    )}
                  </p>
                  {planning.length === 0 ? (
                    <EmptyState
                      title={tr(
                        'No demand planning forecasts yet',
                        'ಬೇಡಿಕೆ ಯೋಜನೆಯ ಅಂದಾಜುಗಳು ಇನ್ನೂ ಇಲ್ಲ'
                      )}
                    />
                  ) : (
                    <>
                      <div className="h-[340px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={planningChartData} margin={{ top: 24, right: 20, left: 12, bottom: 28 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                            <XAxis
                              dataKey="display_label_i18n"
                              tick={{ fontSize: 11 }}
                              interval={0}
                              angle={-15}
                              textAnchor="end"
                              height={58}
                            />
                            <YAxis
                              tick={{ fontSize: 11 }}
                              label={{
                                value: tr('Estimated Outreach Sessions / Month', 'ಅಂದಾಜು ಸಂಪರ್ಕ ಅಧಿವೇಶನಗಳು / ತಿಂಗಳು'),
                                angle: -90,
                                position: 'insideLeft',
                                offset: 4,
                                fontSize: 11,
                                fill: '#4A5D52',
                              }}
                            />
                            <Tooltip
                              formatter={(val, name) => [
                                `${val} ${tr('sessions/mo', 'ಅಧಿವೇಶನ/ತಿಂಗಳು')}`,
                                name,
                              ]}
                            />
                            <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                            <Bar
                              dataKey="estimated_outreach_sessions"
                              fill="#D99326"
                              radius={[6, 6, 0, 0]}
                              name={tr('Estimated Outreach Demand', 'ಅಂದಾಜು ಸಂಪರ್ಕ ಬೇಡಿಕೆ')}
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
                              name={tr('Demo Verified Clinic Capacity', 'ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ ಕ್ಲಿನಿಕ್ ಸಾಮರ್ಥ್ಯ')}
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
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#0B3423] dark:text-cream-50">
                                {lang === 'kn'
                                  ? `${translateZone(row.zone, lang)} (${translateDistrict(row.district, lang)})`
                                  : row.display_label}
                              </span>
                              <span
                                className={`whitespace-normal break-words rounded-full px-2 py-0.5 text-[10px] font-semibold leading-snug ${
                                  row.capacity_gap
                                    ? 'bg-amber-200/80 text-amber-950 dark:bg-amber-900/60 dark:text-amber-100'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                                }`}
                              >
                                {row.capacity_gap
                                  ? tr('Capacity Gap', 'ಸಾಮರ್ಥ್ಯದ ಕೊರತೆ')
                                  : tr('Covered', 'ಪೂರೈಸಲಾಗಿದೆ')}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                              {lang === 'kn' ? (
                                <>
                                  ಬೇಡಿಕೆ: <strong>{row.estimated_outreach_sessions}</strong> ಅಧಿವೇಶನ/ತಿಂಗಳು · ದೃಢೀಕೃತ ಸಾಮರ್ಥ್ಯ: <strong>{row.verified_clinic_capacity}</strong> ({formatAggregateVolume(row.cohort_total_units, { decimals: 2 })} ಗುಂಪು)
                                </>
                              ) : (
                                <>
                                  Demand: <strong>{row.estimated_outreach_sessions}</strong> sessions/mo · Verified cap: <strong>{row.verified_clinic_capacity}</strong> ({formatAggregateVolume(row.cohort_total_units, { decimals: 2 })} cohort)
                                </>
                              )}
                            </div>
                            {row.pending_verification_count > 0 && (
                              <div className="mt-1 text-[10px] font-semibold leading-snug text-amber-900 dark:text-amber-200">
                                {lang === 'kn'
                                  ? `${row.pending_verification_count} ಸಂಪರ್ಕ ಕ್ಲಿನಿಕ್ ಪ್ರದರ್ಶನ ದೃಢೀಕರಣಕ್ಕಾಗಿ ಬಾಕಿಯಿದೆ — ಕೊರತೆ ನೀಗಿಸಲು ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿಯಲ್ಲಿ ದೃಢೀಕರಿಸಿ.`
                                  : `${row.pending_verification_count} outreach clinic pending Demo Verification — verify in Support Directory to close gap.`}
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
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                      {tr('Access Audit Log (Read-Only)', 'ಪ್ರವೇಶ ಲೆಕ್ಕಪರಿಶೋಧನಾ ಲಾಗ್ (ಓದಲು-ಮಾತ್ರ)')}
                    </h2>
                    <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'DPDP-style accountability trail recording callback reveals, referral status updates, and Support Directory verification/status changes. Zero contact text or citizen IDs are stored here.',
                        'ಕರೆ-ಬ್ಯಾಕ್ ಬಹಿರಂಗಪಡಿಸುವಿಕೆಗಳು, ಶಿಫಾರಸು ಸ್ಥಿತಿ ನವೀಕರಣಗಳು ಮತ್ತು ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ ದೃಢೀಕರಣ/ಸ್ಥಿತಿ ಬದಲಾವಣೆಗಳನ್ನು ದಾಖಲಿಸುವ DPDP-ಶೈಲಿಯ ಹೊಣೆಗಾರಿಕೆ ದಾಖಲೆ. ಯಾವುದೇ ಸಂಪರ್ಕ ಪಠ್ಯ ಅಥವಾ ನಾಗರಿಕ ಗುರುತುಗಳನ್ನು ಇಲ್ಲಿ ಸಂಗ್ರಹಿಸಲಾಗುವುದಿಲ್ಲ.'
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={auditFilter}
                      onChange={(e) => setAuditFilter(e.target.value)}
                      className="rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    >
                      <option value="">{tr('All Actions', 'ಎಲ್ಲಾ ಕ್ರಿಯೆಗಳು')}</option>
                      <option value="referral.confidential_contact_viewed">{tr('Callback Reveals', 'ಸಂಪರ್ಕ ಬಹಿರಂಗಪಡಿಸುವಿಕೆಗಳು')}</option>
                      <option value="referral.">{tr('Referral Updates', 'ಶಿಫಾರಸು ನವೀಕರಣಗಳು')}</option>
                      <option value="support_resource.">{tr('Directory Changes', 'ಡೈರೆಕ್ಟರಿ ಬದಲಾವಣೆಗಳು')}</option>
                      <option value="support_demo.">{tr('Demo Resets', 'ಪ್ರದರ್ಶನ ಮರುಹೊಂದಿಕೆಗಳು')}</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleExportAuditCsv}
                      className="btn-secondary whitespace-normal break-words px-3 py-1.5 text-xs leading-snug"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      {tr('Export CSV', 'CSV ರಫ್ತು ಮಾಡಿ')}
                    </button>
                  </div>
                </div>

                {filteredAuditLogs.length === 0 ? (
                  <EmptyState
                    title={tr(
                      'No healthcare access events logged yet',
                      'ಆರೋಗ್ಯ ಸೇವಾ ಪ್ರವೇಶ ಘಟನೆಗಳು ಇನ್ನೂ ದಾಖಲಾಗಿಲ್ಲ'
                    )}
                    description={tr(
                      'Reveal a confidential callback, update a referral status, or verify/add a Support Directory service to see live audit entries.',
                      'ನೇರ ಲೆಕ್ಕಪರಿಶೋಧನಾ ದಾಖಲೆಗಳನ್ನು ನೋಡಲು ಗೌಪ್ಯ ಸಂಪರ್ಕವನ್ನು ಬಹಿರಂಗಪಡಿಸಿ, ಶಿಫಾರಸು ಸ್ಥಿತಿಯನ್ನು ನವೀಕರಿಸಿ ಅಥವಾ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ ಸೇವೆಯನ್ನು ದೃಢೀಕರಿಸಿ/ಸೇರಿಸಿ.'
                    )}
                  />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Timestamp (IST)', 'ಸಮಯ ಮುದ್ರೆ (IST)')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Action', 'ಕ್ರಿಯೆ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Operator', 'ಆಪರೇಟರ್')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Summary', 'ಸಾರಾಂಶ')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {filteredAuditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-charcoal-600 dark:text-sage-300">
                              {formatIst(log.created_at)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className="inline-block whitespace-normal break-words rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold leading-snug text-forest-800 dark:bg-forest-900/50 dark:text-sage-200"
                                title={log.action}
                              >
                                {localizeAuditAction(log.action, lang)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-charcoal-700 dark:text-sage-200">
                              {log.actor_email || tr('system', 'ವ್ಯವಸ್ಥೆ')}
                            </td>
                            <td className="px-4 py-3">{translateBackendMessage(log.summary, lang)}</td>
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
