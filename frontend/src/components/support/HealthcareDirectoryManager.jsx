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
import {
  translateBackendMessage,
  translateDistrict,
  translateSupportText,
  translateZone,
  useLanguage,
} from '../../i18n';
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
  const { lang, tr } = useLanguage();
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
        setSuccess(
          tr('Support Directory entry updated.', 'ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ ದಾಖಲೆಯನ್ನು ನವೀಕರಿಸಲಾಗಿದೆ.')
        );
      } else {
        await apiRequest('/api/healthcare/resources', {
          method: 'POST',
          body: JSON.stringify({ ...editableFields, verification_status: initialVerification, languages }),
        });
        setSuccess(
          initialVerification === 'verified'
            ? tr(
                'Added & Marked Demo Verified — visible to citizens.',
                'ಸೇರಿಸಲಾಗಿದೆ ಮತ್ತು ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ — ನಾಗರಿಕರಿಗೆ ಕಾಣಿಸುತ್ತದೆ.'
              )
            : tr(
                'Added & Hidden Until Verified',
                'ಸೇರಿಸಲಾಗಿದೆ ಮತ್ತು ದೃಢೀಕರಣಗೊಳ್ಳುವವರೆಗೆ ಮರೆಮಾಡಲಾಗಿದೆ'
              )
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
        lang === 'kn'
          ? `"${res.title}" ಅನ್ನು ${next === 'verified' ? 'ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ' : 'ದೃಢೀಕರಿಸಿಲ್ಲ (ಪ್ರದರ್ಶನ)'} ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ.`
          : `Marked "${res.title}" as ${next === 'verified' ? 'Demo Verified' : 'Unverified (Demo)'}.`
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
        lang === 'kn'
          ? `"${res.title}" ಅನ್ನು ${res.is_active ? 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ' : 'ಮತ್ತೆ ಸಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ'}. ನಿಷ್ಕ್ರಿಯ ಸೇವೆಗಳು ಹೊಸ ಶಿಫಾರಸುಗಳನ್ನು ಸ್ವೀಕರಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.`
          : `${res.is_active ? 'Deactivated' : 'Reactivated'} "${res.title}". Deactivated services cannot accept new referrals.`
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
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
              {canManage
                ? tr('Shared Support Directory Management', 'ಹಂಚಿದ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ ನಿರ್ವಹಣೆ')
                : tr('Shared Support Directory (Read-Only View)', 'ಹಂಚಿದ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ (ಓದಲು-ಮಾತ್ರ ನೋಟ)')}
            </h2>
            <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
              {lang === 'kn'
                ? `ಪ್ರದರ್ಶನ ದೃಢೀಕರಣವು ಈ ಕಾಲ್ಪನಿಕ ಮಾದರಿಯಲ್ಲಿ ಮಾತ್ರ ಅನ್ವಯಿಸುತ್ತದೆ — ನಾಗರಿಕರಿಗೆ ಸಕ್ರಿಯ ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ ಸೇವೆಗಳು ಮಾತ್ರ ಕಾಣಿಸುತ್ತವೆ. ${minThreshold} ಕ್ಕಿಂತ ಕಡಿಮೆ ಶಿಫಾರಸು ವಿನಂತಿಗಳು/ಪ್ರತಿಕ್ರಿಯೆ ದಾಖಲೆಗಳ ಅಂಕಿಅಂಶಗಳನ್ನು ಮರೆಮಾಡಲಾಗುತ್ತದೆ.`
                : `Demo Verified applies only inside this fictional prototype — citizens see active Demo Verified services only. Metrics below ${minThreshold} referral requests/feedback entries are suppressed.`}
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="btn-primary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" /> {tr('Add Demo Service', 'ಪ್ರದರ್ಶನ ಸೇವೆ ಸೇರಿಸಿ')}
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
              placeholder={tr('Search services...', 'ಸೇವೆಗಳನ್ನು ಹುಡುಕಿ...')}
              className="w-full rounded-xl border border-sage-200 bg-white py-2 pl-8 pr-3 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
            />
          </div>
          <select
            value={filters.category}
            onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
            className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
          >
            <option value="">{tr('All Categories', 'ಎಲ್ಲಾ ವರ್ಗಗಳು')}</option>
            {SUPPORT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {lang === 'kn' ? c.labelKn || c.label : c.label}
              </option>
            ))}
          </select>
          <select
            value={filters.verification_status}
            onChange={(e) => setFilters((p) => ({ ...p, verification_status: e.target.value }))}
            className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
          >
            <option value="">{tr('All Verification States', 'ಎಲ್ಲಾ ದೃಢೀಕರಣ ಸ್ಥಿತಿಗಳು')}</option>
            <option value="verified">{tr('Demo Verified', 'ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ')}</option>
            <option value="unverified">{tr('Unverified (Demo)', 'ದೃಢೀಕರಿಸಿಲ್ಲ (ಪ್ರದರ್ಶನ)')}</option>
          </select>
          {canManage && (
            <label className="flex items-center gap-2 rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900">
              <input
                type="checkbox"
                checked={filters.include_inactive}
                onChange={(e) => setFilters((p) => ({ ...p, include_inactive: e.target.checked }))}
                className="h-3.5 w-3.5 shrink-0 accent-forest-700"
              />
              {tr('Show Inactive', 'ನಿಷ್ಕ್ರಿಯ ಸೇವೆಗಳನ್ನೂ ತೋರಿಸಿ')}
            </label>
          )}
        </div>
      </div>

      <ErrorBanner message={error ? translateBackendMessage(error, lang) : ''} onRetry={loadResources} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {loading ? (
        <LoadingState label={tr('Loading Support Directory...', 'ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ...')} />
      ) : resources.length === 0 ? (
        <EmptyState
          title={tr(
            'No support directory entries match these filters',
            'ಈ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಹೊಂದುವ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ ದಾಖಲೆಗಳಿಲ್ಲ'
          )}
        />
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
                  <span className="civic-pill whitespace-normal break-words text-[10px] leading-snug">
                    {labelFor(SUPPORT_CATEGORIES, res.category, lang)}
                  </span>
                  {res.verification_status === 'verified' ? (
                    <span className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold leading-snug text-forest-800 dark:bg-forest-900/60 dark:text-sage-200">
                      <BadgeCheck className="h-3 w-3 shrink-0" /> {tr('Demo Verified', 'ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold leading-snug text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                      <ShieldAlert className="h-3 w-3 shrink-0" /> {tr('Unverified (Demo)', 'ದೃಢೀಕರಿಸಿಲ್ಲ (ಪ್ರದರ್ಶನ)')}
                    </span>
                  )}
                  <span
                    className={`whitespace-normal break-words rounded-full px-2 py-0.5 text-[10px] font-semibold leading-snug ${
                      res.is_active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                    }`}
                  >
                    {res.is_active ? tr('Active', 'ಸಕ್ರಿಯ') : tr('Inactive', 'ನಿಷ್ಕ್ರಿಯ')}
                  </span>
                  {res.verification_status !== 'verified' && res.is_active && (
                    <span className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold leading-snug text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200">
                      {tr('Hidden from citizens until verified', 'ದೃಢೀಕರಿಸುವವರೆಗೆ ನಾಗರಿಕರಿಂದ ಮರೆಮಾಡಲಾಗಿದೆ')}
                    </span>
                  )}
                  <span className="whitespace-normal break-words rounded-full bg-cream-200 px-2 py-0.5 text-[10px] font-semibold leading-snug text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200">
                    {res.data_origin === 'runtime_demo'
                      ? tr('New Demo', 'ಹೊಸ ಪ್ರದರ್ಶನ')
                      : tr('Seeded Sample', 'ಮಾದರಿ ನಮೂನೆ')}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-bold text-forest-900 dark:text-cream-50">
                  {translateSupportText(res.title, lang)}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-200/85">
                  {translateSupportText(res.description, lang)}
                </p>

                <div className="mt-3 space-y-1 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                  <div>
                    <strong>{tr('Area:', 'ಪ್ರದೇಶ:')}</strong> {translateDistrict(res.district, lang)}
                    {res.zone && res.zone.toLowerCase() !== labelFor(SERVICE_MODES, res.service_mode, 'en').toLowerCase()
                      ? ` · ${translateZone(res.zone, lang)}`
                      : ''}{' '}
                    · {labelFor(SERVICE_MODES, res.service_mode, lang)}
                  </div>
                  <div>
                    <strong>{tr('Hours:', 'ಸಮಯ:')}</strong> {translateSupportText(res.availability_hours, lang)} ·{' '}
                    {labelFor(COST_TYPES, res.cost_type, lang)}
                  </div>
                  <div>{translateSupportText(res.contact_info, lang)}</div>
                </div>

                {/* Suppressed aggregate resource metrics (no subtraction leaks) */}
                {res.metrics && (
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-sage-50 p-2.5 text-[10px] dark:bg-charcoal-900">
                    <div>
                      <div className="font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                        {tr('Referral Requests', 'ಶಿಫಾರಸು ವಿನಂತಿಗಳು')}
                      </div>
                      <div className="mt-0.5 font-bold tabular-nums">
                        {res.metrics.referral_metrics_suppressed
                          ? lang === 'kn'
                            ? `ಮರೆಮಾಡಲಾಗಿದೆ (<${res.metrics.threshold})`
                            : `Suppressed (<${res.metrics.threshold})`
                          : res.metrics.active_referral_count_suppressed ||
                              res.metrics.active_referral_count === null
                            ? lang === 'kn'
                              ? `${res.metrics.total_referrals} ಒಟ್ಟು`
                              : `${res.metrics.total_referrals} total`
                            : lang === 'kn'
                              ? `${res.metrics.total_referrals} (${res.metrics.active_referral_count} ಸಕ್ರಿಯ)`
                              : `${res.metrics.total_referrals} (${res.metrics.active_referral_count} active)`}
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                        {tr('Avg Rating', 'ಸರಾಸರಿ ರೇಟಿಂಗ್')}
                      </div>
                      <div className="mt-0.5 font-bold tabular-nums">
                        {res.metrics.feedback_metrics_suppressed
                          ? lang === 'kn'
                            ? `ಮರೆಮಾಡಲಾಗಿದೆ (<${res.metrics.threshold})`
                            : `Suppressed (<${res.metrics.threshold})`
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
                    className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full border border-sage-200 px-2.5 py-1 text-[11px] font-semibold leading-snug hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700"
                  >
                    <Edit3 className="h-3 w-3 shrink-0" /> {tr('Edit', 'ತಿದ್ದುಪಡಿ')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleVerify(res)}
                    className={`inline-flex items-center gap-1 whitespace-normal break-words rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-snug transition ${
                      res.verification_status === 'verified'
                        ? 'border-sage-200 hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700'
                        : 'border-[#0B3423] bg-[#0B3423] text-white hover:bg-[#144732] dark:border-marigold-400 dark:bg-marigold-400 dark:text-charcoal-950'
                    }`}
                  >
                    <BadgeCheck className="h-3 w-3 shrink-0" />
                    {res.verification_status === 'verified'
                      ? tr('Mark Unverified', 'ದೃಢೀಕರಿಸಿಲ್ಲ ಎಂದು ಗುರುತಿಸಿ')
                      : tr('Verify (Demo)', 'ದೃಢೀಕರಿಸಿ (ಪ್ರದರ್ಶನ)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(res)}
                    className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full border border-sage-200 px-2.5 py-1 text-[11px] font-semibold leading-snug hover:bg-sage-100 dark:border-charcoal-600 dark:hover:bg-charcoal-700"
                  >
                    <Power className="h-3 w-3 shrink-0" />
                    {res.is_active ? tr('Deactivate', 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ') : tr('Reactivate', 'ಮತ್ತೆ ಸಕ್ರಿಯಗೊಳಿಸಿ')}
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
            {tr(
              'Real Public Support Helplines in India (Reference Only — Not Demo Data)',
              'ಭಾರತದಲ್ಲಿನ ನೈಜ ಸಾರ್ವಜನಿಕ ಬೆಂಬಲ ಸಹಾಯವಾಣಿಗಳು (ಉಲ್ಲೇಖಕ್ಕಾಗಿ ಮಾತ್ರ — ಪ್ರದರ್ಶನ ಡೇಟಾ ಅಲ್ಲ)'
            )}
          </h3>
          <span className="whitespace-normal break-words rounded-full bg-sage-100 px-2.5 py-0.5 text-[10px] font-semibold leading-snug text-forest-800 dark:bg-forest-900/50 dark:text-sage-200">
            {tr('Verified Public Helplines', 'ದೃಢೀಕೃತ ಸಾರ್ವಜನಿಕ ಸಹಾಯವಾಣಿಗಳು')}
          </span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-sage-200 bg-white p-3.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-800">
            <div className="font-bold text-[#0B3423] dark:text-cream-50">
              {tr('Tele-MANAS', 'ಟೆಲಿ-ಮಾನಸ್ (Tele-MANAS)')}{' '}
              <span className="font-normal text-charcoal-600 dark:text-sage-300">(24/7, MoHFW / NIMHANS)</span>
            </div>
            <div className="mt-1 font-mono text-sm font-extrabold text-forest-800 dark:text-marigold-300">
              14416 <span className="font-sans text-xs font-normal text-charcoal-600 dark:text-sage-300">{tr('or', 'ಅಥವಾ')}</span> 1-800-891-4416
            </div>
            <div className="mt-1 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
              {tr(
                'Free mental-health & substance-use support in Kannada, Telugu, Hindi, English & more.',
                'ಕನ್ನಡ, ತೆಲುಗು, ಹಿಂದಿ, ಇಂಗ್ಲಿಷ್ ಮತ್ತು ಇನ್ನಷ್ಟು ಭಾಷೆಗಳಲ್ಲಿ ಉಚಿತ ಮಾನಸಿಕ ಆರೋಗ್ಯ ಮತ್ತು ವ್ಯಸನ ಮುಕ್ತಿ ಬೆಂಬಲ.'
              )}
            </div>
          </div>
          <div className="rounded-xl border border-sage-200 bg-white p-3.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-800">
            <div className="font-bold text-[#0B3423] dark:text-cream-50">
              {tr('National De-addiction Helpline', 'ರಾಷ್ಟ್ರೀಯ ವ್ಯಸನ ಮುಕ್ತಿ ಸಹಾಯವಾಣಿ')}{' '}
              <span className="font-normal text-charcoal-600 dark:text-sage-300">(MoSJE)</span>
            </div>
            <div className="mt-1 font-mono text-sm font-extrabold text-forest-800 dark:text-marigold-300">
              1800-11-0031 <span className="font-sans text-xs font-normal text-charcoal-600 dark:text-sage-300">({tr('plus', 'ಮತ್ತು')} 14446)</span>
            </div>
            <div className="mt-1 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
              {tr(
                'Toll-free counselling & referral guidance · Mon–Sat, 9:30 AM – 6:00 PM.',
                'ಉಚಿತ ಸಮಾಲೋಚನೆ ಮತ್ತು ಶಿಫಾರಸು ಮಾರ್ಗದರ್ಶನ · ಸೋಮ–ಶನಿ, 9:30 AM – 6:00 PM.'
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="civic-card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                {editingId
                  ? tr('Edit Demo Support Service', 'ಪ್ರದರ್ಶನ ಬೆಂಬಲ ಸೇವೆಯನ್ನು ತಿದ್ದುಪಡಿ ಮಾಡಿ')
                  : tr('Add Fictional Demo Support Service', 'ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಬೆಂಬಲ ಸೇವೆಯನ್ನು ಸೇರಿಸಿ')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setModalOpen(false);
                }}
                className="rounded-lg p-1 hover:bg-sage-100 dark:hover:bg-charcoal-700"
                aria-label={tr('Close service modal', 'ಸೇವಾ ಕಿಟಕಿಯನ್ನು ಮುಚ್ಚಿ')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3">
              {modalError && <ErrorBanner message={translateBackendMessage(modalError, lang)} />}
              <div>
                <label className="mb-1 block text-xs font-semibold">{tr('Service Title', 'ಸೇವೆಯ ಶೀರ್ಷಿಕೆ')}</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder={tr(
                    'e.g., Jayanagar Community Wellness Desk (Demo)',
                    'ಉದಾ., ಜಯನಗರ ಸಮುದಾಯ ಆರೋಗ್ಯ ಕೇಂದ್ರ (ಪ್ರದರ್ಶನ)'
                  )}
                  className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Category', 'ವರ್ಗ')}</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {SUPPORT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {lang === 'kn' ? c.labelKn || c.label : c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Service Mode', 'ಸೇವಾ ವಿಧಾನ')}</label>
                  <select
                    value={form.service_mode}
                    onChange={(e) => setForm((p) => ({ ...p, service_mode: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {SERVICE_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {lang === 'kn' ? m.labelKn || m.label : m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Cost Type', 'ಶುಲ್ಕದ ಪ್ರಕಾರ')}</label>
                  <select
                    value={form.cost_type}
                    onChange={(e) => setForm((p) => ({ ...p, cost_type: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {COST_TYPES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {lang === 'kn' ? c.labelKn || c.label : c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('District', 'ಜಿಲ್ಲೆ')}</label>
                  <input
                    type="text"
                    required
                    value={form.district}
                    onChange={(e) => setForm((p) => ({ ...p, district: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Zone / Locality (Optional)', 'ವಲಯ / ಪ್ರದೇಶ (ಐಚ್ಛಿಕ)')}</label>
                  <input
                    type="text"
                    value={form.zone}
                    onChange={(e) => setForm((p) => ({ ...p, zone: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">{tr('Description', 'ವಿವರಣೆ')}</label>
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
                <label className="mb-1 block text-xs font-semibold">{tr('Demo Contact Info', 'ಪ್ರದರ್ಶನ ಸಂಪರ್ಕ ಮಾಹಿತಿ')}</label>
                <input
                  type="text"
                  required
                  value={form.contact_info}
                  onChange={(e) => setForm((p) => ({ ...p, contact_info: e.target.value }))}
                  placeholder={tr(
                    'Demo Helpline: 1800-000-0303 (fictional)',
                    'ಪ್ರದರ್ಶನ ಸಹಾಯವಾಣಿ: 1800-000-0303 (ಕಾಲ್ಪನಿಕ)'
                  )}
                  className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Availability Hours', 'ಲಭ್ಯತೆಯ ಸಮಯ')}</label>
                  <input
                    type="text"
                    value={form.availability_hours}
                    onChange={(e) => setForm((p) => ({ ...p, availability_hours: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Languages (comma-separated)', 'ಭಾಷೆಗಳು (ಅಲ್ಪವಿರಾಮದಿಂದ ಬೇರ್ಪಡಿಸಿ)')}</label>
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
                  <label className="mb-1 block text-xs font-semibold">{tr('Initial Verification Status', 'ಆರಂಭಿಕ ದೃಢೀಕರಣ ಸ್ಥಿತಿ')}</label>
                  <select
                    value={form.verification_status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, verification_status: e.target.value }))
                    }
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    <option value="unverified">
                      {tr(
                        'Unverified (Demo) — hidden from citizens until verified',
                        'ದೃಢೀಕರಿಸಿಲ್ಲ (ಪ್ರದರ್ಶನ) — ದೃಢೀಕರಿಸುವವರೆಗೆ ನಾಗರಿಕರಿಂದ ಮರೆಮಾಡಲಾಗುತ್ತದೆ'
                      )}
                    </option>
                    <option value="verified">
                      {tr(
                        'Demo Verified — visible to citizens immediately',
                        'ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ — ತಕ್ಷಣ ನಾಗರಿಕರಿಗೆ ಕಾಣಿಸುತ್ತದೆ'
                      )}
                    </option>
                  </select>
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalError('');
                    setModalOpen(false);
                  }}
                  className="btn-secondary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
                >
                  {tr('Cancel', 'ರದ್ದುಗೊಳಿಸಿ')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary whitespace-normal break-words px-5 py-2 text-xs leading-snug"
                >
                  {saving
                    ? tr('Saving...', 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...')
                    : editingId
                      ? tr('Save Changes', 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ')
                      : tr('Create Service', 'ಸೇವೆಯನ್ನು ರಚಿಸಿ')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
