import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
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
} from '../components/ui/StateViews';

const NAV_ITEMS = [
  { id: 'overview', label: 'Aggregated Trends', icon: LayoutDashboard },
  { id: 'areas', label: 'Area Cohorts', icon: MapPin },
  { id: 'planning', label: 'Demand Planning', icon: TrendingUp },
  { id: 'referrals', label: 'Voluntary Referrals', icon: HeartHandshake },
  { id: 'resources', label: 'Support Directory', icon: BarChart3 },
];

export default function HealthcarePortal() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [trends, setTrends] = useState(null);
  const [areasRes, setAreasRes] = useState({ areas: [], min_cohort_size: 5, privacy_note: '' });
  const [planning, setPlanning] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [resources, setResources] = useState([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tr, ar, pl, rf, rs] = await Promise.all([
        apiRequest('/api/healthcare/trends'),
        apiRequest('/api/healthcare/areas'),
        apiRequest('/api/healthcare/demand-planning'),
        apiRequest('/api/healthcare/referrals'),
        apiRequest('/api/healthcare/resources'),
      ]);
      setTrends(tr);
      setAreasRes(ar);
      setPlanning(pl.planning || []);
      setReferrals(rf.referrals_summary || []);
      setResources(rs.resources || []);
    } catch (err) {
      setError(err.message || 'Could not load healthcare analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  return (
    <PortalShell
      title="Healthcare & Support Portal"
      subtitle="Strict aggregate-only public-health analytics — zero identifiable citizen purchase histories"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs font-medium text-forest-900 dark:border-forest-500/40 dark:bg-forest-900/30 dark:text-sage-100">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
          <span>
            <strong>Privacy Enforced Server-Side:</strong> Healthcare accounts cannot access
            individual citizen IDs, names, or purchase histories. Any cohort with fewer than{' '}
            <strong>{areasRes.min_cohort_size}</strong> distinct citizens is suppressed.
          </span>
        </div>

        <ErrorBanner message={error} onRetry={loadAll} />

        {loading ? (
          <LoadingState />
        ) : (
          <>
            {tab === 'overview' && trends && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    accent
                    label="Qualifying Cohorts"
                    value={trends.summary.qualifying_cohorts}
                    helper={`>= ${areasRes.min_cohort_size} distinct citizens`}
                    icon={EyeOff}
                  />
                  <StatCard
                    label="Aggregated Volume"
                    value={`${trends.summary.total_units} u`}
                    helper="Simulated demo totals"
                    icon={BarChart3}
                  />
                  <StatCard
                    label="Aggregated Events"
                    value={trends.summary.total_transactions}
                    helper="Anonymised counts only"
                  />
                  <StatCard
                    label="Anonymous Referrals"
                    value={trends.summary.anonymous_referrals}
                    helper="No linked citizen IDs"
                    icon={HeartHandshake}
                  />
                </div>

                <div className="civic-card p-6">
                  <h2 className="mb-4 text-base font-bold text-forest-900 dark:text-cream-50">
                    Total Units by Anonymised Age Band
                  </h2>
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={trends.by_age_band || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                        <XAxis dataKey="age_band" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Bar dataKey="total_units" fill="#2D6A4F" radius={[6, 6, 0, 0]} name="Total Units" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {tab === 'areas' && (
              <>
                {areasRes.areas.length === 0 ? (
                  <EmptyState title="No qualifying cohorts yet" />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[660px] text-left text-sm">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-4 py-3">District</th>
                          <th className="px-4 py-3">Zone</th>
                          <th className="px-4 py-3">Age Band</th>
                          <th className="px-4 py-3">Cohort Size</th>
                          <th className="px-4 py-3">Total Units</th>
                          <th className="px-4 py-3">Avg / Txn</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {areasRes.areas.map((row, idx) => (
                          <tr key={`${row.district}-${row.zone}-${row.age_band}-${idx}`}>
                            <td className="px-4 py-3 text-xs font-medium">{row.district}</td>
                            <td className="px-4 py-3 text-xs">{row.zone}</td>
                            <td className="px-4 py-3 text-xs">{row.age_band}</td>
                            <td className="px-4 py-3 text-xs font-bold tabular-nums">
                              {row.cohort_size}
                            </td>
                            <td className="px-4 py-3 text-xs tabular-nums">{row.total_units}</td>
                            <td className="px-4 py-3 text-xs tabular-nums">
                              {row.avg_units_per_transaction}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {tab === 'planning' && (
              <div className="civic-card p-6">
                <h2 className="mb-1 text-base font-bold text-forest-900 dark:text-cream-50">
                  Support Capacity &amp; Demand Planning (Simulated Forecast)
                </h2>
                <p className="mb-4 text-xs text-charcoal-600 dark:text-sage-300">
                  Helps public-health teams allocate voluntary outreach by zone without tracking individuals.
                </p>
                {planning.length === 0 ? (
                  <EmptyState title="No demand planning forecasts yet" />
                ) : (
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={planning}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                        <XAxis dataKey="zone" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar
                          dataKey="predicted_total_units"
                          fill="#D99326"
                          radius={[6, 6, 0, 0]}
                          name="Predicted Units"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}

            {tab === 'referrals' && (
              <>
                {referrals.length === 0 ? (
                  <EmptyState title="No anonymous referrals recorded" />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-4 py-3">District</th>
                          <th className="px-4 py-3">Zone</th>
                          <th className="px-4 py-3">Age Band</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Count</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {referrals.map((r, idx) => (
                          <tr key={`${r.zone}-${r.age_band}-${r.status}-${idx}`}>
                            <td className="px-4 py-3 text-xs">{r.district}</td>
                            <td className="px-4 py-3 text-xs font-medium">{r.zone}</td>
                            <td className="px-4 py-3 text-xs">{r.age_band}</td>
                            <td className="px-4 py-3">
                              <StatusBadge value={r.status} />
                            </td>
                            <td className="px-4 py-3 text-xs font-bold tabular-nums">{r.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {tab === 'resources' && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {resources.map((res) => (
                  <div key={res.id} className="civic-card p-5">
                    <div className="civic-pill text-[10px] capitalize">{res.category}</div>
                    <h3 className="mt-3 text-base font-bold text-forest-900 dark:text-cream-50">
                      {res.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-charcoal-600 dark:text-sage-200/85">
                      {res.description}
                    </p>
                    <div className="mt-3 text-xs font-semibold text-forest-700 dark:text-marigold-300">
                      {res.district}
                    </div>
                    <div className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                      {res.contact_info}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </PortalShell>
  );
}
