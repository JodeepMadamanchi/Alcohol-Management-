import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  Edit3,
  Plus,
  Power,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from '../ui/StateViews';
import { COST_TYPES, SERVICE_MODES, SUPPORT_CATEGORIES, labelFor } from './constants';

const EMPTY_FORM = {
  title: '',
  category: 'helpline',
  district: 'Bengaluru Urban',
  zone: '',
  service_mode: 'phone',
  description: '',
  contact_info: '',
  availability_hours: 'Mon–Sat, 10:00 AM – 6:00 PM',
  languages: 'English, Kannada',
  cost_type: 'free',
  eligibility_note: 'Voluntary and confidential (fictional demo service).',
  verification_status: 'unverified',
};

export function HealthcareDirectoryManager({ userRole, refreshKey = 0 }) {
  const canManage = userRole === 'healthcare';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [resources, setResources] = useState([]);
  const [minThreshold, setMinThreshold] = useState(5);
  const [filters, setFilters] = useState({
    search: '',
    category: '',
    verification_status: '',
    include_inactive: true,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const loadResources = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (filters.search.trim()) qs.set('search', filters.search.trim());
      if (filters.category) qs.set('category', filters.category);
      if (filters.verification_status) qs.set('verification_status', filters.verification_status);
      qs.set('include_inactive', String(canManage ? filters.include_inactive : false));
      const res = await apiRequest(`/api/healthcare/resources?${qs.toString()}`);
      setResources(res.resources || []);
      setMinThreshold(res.min_cohort_threshold || 5);
    } catch (err) {
      setError(err.message || 'Could not load Support Directory.');
    } finally {
      setLoading(false);
    }
  }, [filters, canManage]);

  useEffect(() => {
    loadResources();
  }, [loadResources, refreshKey]);

  const openCreate = () => {
    setEditingId(null);
    setModalError('');
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (res) => {
    setEditingId(res.id);
    setModalError('');
    setForm({
      title: res.title,
      category: res.category,
      district: res.district,
      zone: res.zone || '',
      service_mode: res.service_mode,
      description: res.description,
      contact_info: res.contact_info,
      availability_hours: res.availability_hours,
      languages: (res.languages || []).join(', '),
      cost_type: res.cost_type,
      eligibility_note: res.eligibility_note,
      verification_status: res.verification_status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setModalError('');
    setSuccess('');
    try {
      const { verification_status: initialVerification, ...editableFields } = form;
      const languages = form.languages
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean);
      if (editingId) {
        await apiRequest(`/api/healthcare/resources/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...editableFields, languages }),
        });
        setSuccess('Support Directory entry updated.');
      } else {
        await apiRequest('/api/healthcare/resources', {
          method: 'POST',
          body: JSON.stringify({ ...editableFields, verification_status: initialVerification, languages }),
        });
        setSuccess(
          initialVerification === 'verified'
            ? 'Added & Marked Demo Verified — visible to citizens.'
            : 'Added & Hidden Until Verified'
        );
      }
      setModalOpen(false);
      setModalError('');
      loadResources();
    } catch (err) {
      setModalError(err.message || 'Could not save support service.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVerify = async (res) => {
    setError('');
    setSuccess('');
    const next = res.verification_status === 'verified' ? 'unverified' : 'verified';
    try {
      await apiRequest(`/api/healthcare/resources/${res.id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verification_status: next }),
      });
      setSuccess(
        `Marked "${res.title}" as ${next === 'verified' ? 'Demo Verified' : 'Unverified (Demo)'}.`
      );
      loadResources();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleActive = async (res) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/api/healthcare/resources/${res.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !res.is_active }),
      });
      setSuccess(
        `${res.is_active ? 'Deactivated' : 'Reactivated'} "${res.title}". Deactivated services cannot accept new referrals.`
      );
      loadResources();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="civic-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
              Shared Support Directory {canManage ? 'Management' : '(Read-Only View)'}
            </h2>
            <p className="text-xs text-charcoal-600 dark:text-sage-300">
              Demo Verified applies only inside this fictional prototype — citizens see active Demo
              Verified services only. Metrics below {minThreshold} referral requests/feedback
              entries are suppressed.
            </p>
          </div>
          {canManage && (
            <button type="button" onClick={openCreate} className="btn-primary px-4 py-2 text-xs">
              <Plus className="h-3.5 w-3.5" /> Add Demo Service
            </button>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-sage-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              placeholder="Search services..."
              className="w-full rounded-xl border border-sage-200 bg-white py-2 pl-8 pr-3 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
            />
          </div>
          <select
            value={filters.category}
            onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
            className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
          >
            <option value="">All Categories</option>
            {SUPPORT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={filters.verification_status}
            onChange={(e) => setFilters((p) => ({ ...p, verification_status: e.target.value }))}
            className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
          >
            <option value="">All Verification States</option>
            <option value="verified">Demo Verified</option>
            <option value="unverified">Unverified (Demo)</option>
          </select>
          {canManage && (
            <label className="flex items-center gap-2 rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900">
              <input
                type="checkbox"
                checked={filters.include_inactive}
                onChange={(e) => setFilters((p) => ({ ...p, include_inactive: e.target.checked }))}
                className="h-3.5 w-3.5 accent-forest-700"
              />
              Show Inactive
            </label>
          )}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadResources} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {loading ? (
        <LoadingState label="Loading Support Directory..." />
      ) : resources.length === 0 ? (
        <EmptyState title="No support directory entries match these filters" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resources.map((res) => (
            <div
              key={res.id}
              className={`civic-card flex flex-col justify-between p-5 ${
                !res.is_active ? 'opacity-70' : ''
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="civic-pill text-[10px] capitalize">
                    {labelFor(SUPPORT_CATEGORIES, res.category)}
                  </span>
                  {res.verification_status === 'verified' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold text-forest-800 dark:bg-forest-900/60 dark:text-sage-200">
                      <BadgeCheck className="h-3 w-3" /> Demo Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                      <ShieldAlert className="h-3 w-3" /> Unverified (Demo)
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      res.is_active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                    }`}
                  >
                    {res.is_active ? 'Active' : 'Inactive'}
                  </span>
                  {res.verification_status !== 'verified' && res.is_active && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200">
                      Hidden from citizens until verified
                    </span>
                  )}
                  <span className="rounded-full bg-cream-200 px-2 py-0.5 text-[10px] font-semibold text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200">
                    {res.data_origin === 'runtime_demo' ? 'New Demo' : 'Seeded Sample'}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-bold text-forest-900 dark:text-cream-50">
                  {res.title}
                </h3>
                <p className="mt-1.5 text-xs text-charcoal-600 dark:text-sage-200/85">
                  {res.description}
                </p>

                <div className="mt-3 space-y-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                  <div>
                    <strong>Area:</strong> {res.district}
                    {res.zone && res.zone.toLowerCase() !== labelFor(SERVICE_MODES, res.service_mode).toLowerCase()
                      ? ` · ${res.zone}`
                      : ''}{' '}
                    · {labelFor(SERVICE_MODES, res.service_mode)}
                  </div>
                  <div>
                    <strong>Hours:</strong> {res.availability_hours} ·{' '}
                    {labelFor(COST_TYPES, res.cost_type)}
                  </div>
                  <div>{res.contact_info}</div>
                </div>

                {/* Suppressed aggregate resource metrics (no subtraction leaks) */}
                {res.metrics && (
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-sage-50 p-2.5 text-[10px] dark:bg-charcoal-900">
                    <div>
                      <div className="font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                        Referral Requests
                      </div>
                      <div className="mt-0.5 font-bold tabular-nums">
                        {res.metrics.referral_metrics_suppressed
                          ? `Suppressed (<${res.metrics.threshold})`
                          : res.metrics.active_referral_count_suppressed ||
                              res.metrics.active_referral_count === null
                            ? `${res.metrics.total_referrals} total`
                            : `${res.metrics.total_referrals} (${res.metrics.active_referral_count} active)`}
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                        Avg Rating
                      </div>
                      <div className="mt-0.5 font-bold tabular-nums">
                        {res.metrics.feedback_metrics_suppressed
                          ? `Suppressed (<${res.metrics.threshold})`
                          : `${res.metrics.avg_rating}/5 (${res.metrics.feedback_count})`}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {canManage && (
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-sage-200 pt-3 dark:border-charcoal-700">
                  <button
                    type="button"
                    onClick={() => openEdit(res)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-sage-200 px-2.5 py-1 text-[11px] font-semibold hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleVerify(res)}
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      res.verification_status === 'verified'
                        ? 'border-sage-200 hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700'
                        : 'border-[#0B3423] bg-[#0B3423] text-white hover:bg-[#144732] dark:border-marigold-400 dark:bg-marigold-400 dark:text-charcoal-950'
                    }`}
                  >
                    <BadgeCheck className="h-3 w-3" />
                    {res.verification_status === 'verified' ? 'Mark Unverified' : 'Verify (Demo)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(res)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-sage-200 px-2.5 py-1 text-[11px] font-semibold hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700"
                  >
                    <Power className="h-3 w-3" />
                    {res.is_active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Real Public Support Helplines in India (Reference Only) */}
      <div className="civic-card border-forest-600/30 bg-[#FAF9F5] p-5 dark:border-charcoal-700 dark:bg-charcoal-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0B3423] dark:text-cream-50">
            Real Public Support Helplines in India (Reference Only — Not Demo Data)
          </h3>
          <span className="rounded-full bg-sage-100 px-2.5 py-0.5 text-[10px] font-semibold text-forest-800 dark:bg-forest-900/50 dark:text-sage-200">
            Verified Public Helplines
          </span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-sage-200 bg-white p-3.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-800">
            <div className="font-bold text-[#0B3423] dark:text-cream-50">
              Tele-MANAS <span className="font-normal text-charcoal-600 dark:text-sage-300">(24/7, MoHFW / NIMHANS)</span>
            </div>
            <div className="mt-1 font-mono text-sm font-extrabold text-forest-800 dark:text-marigold-300">
              14416 <span className="font-sans text-xs font-normal text-charcoal-600 dark:text-sage-300">or</span> 1-800-891-4416
            </div>
            <div className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
              Free mental-health &amp; substance-use support in Kannada, Telugu, Hindi, English &amp; more.
            </div>
          </div>
          <div className="rounded-xl border border-sage-200 bg-white p-3.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-800">
            <div className="font-bold text-[#0B3423] dark:text-cream-50">
              National De-addiction Helpline <span className="font-normal text-charcoal-600 dark:text-sage-300">(MoSJE)</span>
            </div>
            <div className="mt-1 font-mono text-sm font-extrabold text-forest-800 dark:text-marigold-300">
              1800-11-0031 <span className="font-sans text-xs font-normal text-charcoal-600 dark:text-sage-300">(plus 14446)</span>
            </div>
            <div className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
              Toll-free counselling &amp; referral guidance · Mon–Sat, 9:30 AM – 6:00 PM.
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="civic-card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                {editingId ? 'Edit Demo Support Service' : 'Add Fictional Demo Support Service'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setModalOpen(false);
                }}
                className="rounded-lg p-1 hover:bg-sage-100 dark:hover:bg-charcoal-700"
                aria-label="Close service modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3">
              {modalError && <ErrorBanner message={modalError} />}
              <div>
                <label className="mb-1 block text-xs font-semibold">Service Title</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g., Jayanagar Community Wellness Desk (Demo)"
                  className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {SUPPORT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Service Mode</label>
                  <select
                    value={form.service_mode}
                    onChange={(e) => setForm((p) => ({ ...p, service_mode: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {SERVICE_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Cost Type</label>
                  <select
                    value={form.cost_type}
                    onChange={(e) => setForm((p) => ({ ...p, cost_type: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {COST_TYPES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">District</label>
                  <input
                    type="text"
                    required
                    value={form.district}
                    onChange={(e) => setForm((p) => ({ ...p, district: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Zone / Locality (Optional)</label>
                  <input
                    type="text"
                    value={form.zone}
                    onChange={(e) => setForm((p) => ({ ...p, zone: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Description</label>
                <textarea
                  rows={2}
                  required
                  minLength={10}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Demo Contact Info</label>
                <input
                  type="text"
                  required
                  value={form.contact_info}
                  onChange={(e) => setForm((p) => ({ ...p, contact_info: e.target.value }))}
                  placeholder="Demo Helpline: 1800-000-0303 (fictional)"
                  className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Availability Hours</label>
                  <input
                    type="text"
                    value={form.availability_hours}
                    onChange={(e) => setForm((p) => ({ ...p, availability_hours: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Languages (comma-separated)</label>
                  <input
                    type="text"
                    value={form.languages}
                    onChange={(e) => setForm((p) => ({ ...p, languages: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
              </div>
              {!editingId && (
                <div>
                  <label className="mb-1 block text-xs font-semibold">Initial Verification Status</label>
                  <select
                    value={form.verification_status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, verification_status: e.target.value }))
                    }
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    <option value="unverified">Unverified (Demo) — hidden from citizens until verified</option>
                    <option value="verified">Demo Verified — visible to citizens immediately</option>
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalError('');
                    setModalOpen(false);
                  }}
                  className="btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2 text-xs">
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
