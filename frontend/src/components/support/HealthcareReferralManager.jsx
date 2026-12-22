import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import {
  localizeWaitDays,
  translateAgeBand,
  translateBackendMessage,
  translateDistrict,
  translateStatus,
  translateSupportCategory,
  translateSupportText,
  translateTimeWindow,
  translateVerificationLabel,
  translateZone,
  useLanguage,
} from '../../i18n';
import { EmptyState, ErrorBanner, LoadingState, StatCard, SuccessBanner } from '../ui/StateViews';
import {
  PREFERRED_MODES,
  REFERRAL_STATUS_META,
  SUPPORT_CATEGORIES,
  SUPPORT_TOPICS,
  labelFor,
} from './constants';

function ReferralStatusBadge({ status }) {
  const { lang } = useLanguage();
  const meta = REFERRAL_STATUS_META[status];
  const label = meta
    ? lang === 'kn'
      ? meta.labelKn || translateStatus(status, lang)
      : meta.label
    : translateStatus(status, lang);
  const cls =
    meta?.cls || 'bg-sage-100 text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200';
  return (
    <span className={`inline-flex items-center whitespace-normal break-words rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-snug ${cls}`}>
      {label}
    </span>
  );
}

const TRANSITION_LABELS = {
  acknowledged: { en: 'Acknowledge', kn: 'ಸ್ವೀಕರಿಸಿ' },
  in_progress: { en: 'Start Processing', kn: 'ಪ್ರಕ್ರಿಯೆ ಪ್ರಾರಂಭಿಸಿ' },
  support_offered: { en: 'Mark Support Offered', kn: 'ಬೆಂಬಲ ನೀಡಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ' },
  closed: { en: 'Close Request', kn: 'ವಿನಂತಿಯನ್ನು ಮುಚ್ಚಿ' },
};

function translateMode(mode, lang) {
  if (lang !== 'kn') return mode;
  if (mode === 'anonymous') return 'ಅನಾಮಧೇಯ';
  if (mode === 'confidential') return 'ಗೌಪ್ಯ';
  return mode;
}

function translateContactMethod(method, lang) {
  if (lang !== 'kn') return method;
  const m = String(method || '').toLowerCase();
  if (m === 'phone') return 'ದೂರವಾಣಿ';
  if (m === 'sms') return 'ಎಸ್‌ಎಂಎಸ್';
  if (m === 'email') return 'ಇಮೇಲ್';
  if (m === 'whatsapp') return 'ವಾಟ್ಸಾಪ್';
  return method;
}

function translateTimelineEvent(eventType, lang) {
  if (lang !== 'kn') return String(eventType || '').replace(/_/g, ' ');
  const map = {
    created: 'ರಚಿಸಲಾಗಿದೆ',
    acknowledged: 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ',
    in_progress: 'ಪ್ರಗತಿಯಲ್ಲಿದೆ',
    support_offered: 'ಬೆಂಬಲ ನೀಡಲಾಗಿದೆ',
    confirmed_received: 'ಬೆಂಬಲ ಸ್ವೀಕರಿಸಲಾಗಿದೆ',
    needs_more_help: 'ಹೆಚ್ಚಿನ ಸಹಾಯ ಬೇಕು',
    closed: 'ಮುಚ್ಚಲಾಗಿದೆ',
    withdrawn: 'ಹಿಂತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ',
    healthcare_reply: 'ಆರೋಗ್ಯ ತಂಡದ ಪ್ರತಿಕ್ರಿಯೆ',
    requester_follow_up: 'ವಿನಂತಿದಾರರ ಮುಂದುವರಿದ ಸಂದೇಶ',
    contact_deleted: 'ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಅಳಿಸಲಾಗಿದೆ',
    feedback_submitted: 'ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಲಾಗಿದೆ',
  };
  return map[eventType] || String(eventType || '').replace(/_/g, ' ');
}

export function HealthcareReferralManager({ userRole, onDemoReset }) {
  const { lang, tr } = useLanguage();
  const isHealthcare = userRole === 'healthcare';
  const [subTab, setSubTab] = useState(isHealthcare ? 'queue' : 'summary');

  const [loading, setLoading] = useState(true);
  const [queueLoading, setQueueLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Queue state (healthcare only)
  const [queueData, setQueueData] = useState({ items: [], counts: {}, privacy_note: '' });
  const [filters, setFilters] = useState({
    status: '',
    referral_mode: '',
    category: '',
    data_origin: '',
    search: '',
  });
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [revealedContact, setRevealedContact] = useState(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [revealReason, setRevealReason] = useState('');
  const [replyText, setReplyText] = useState('');
  const [transitionNote, setTransitionNote] = useState('');
  const [busy, setBusy] = useState(false);

  const formatIst = (iso) => {
    if (!iso) return '—';
    try {
      return (
        new Date(iso).toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }) + ' IST'
      );
    } catch {
      return iso;
    }
  };

  // Aggregate summary state (healthcare & government_admin)
  const [summary, setSummary] = useState(null);
  const [feedbackSummary, setFeedbackSummary] = useState(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const loadSummary = useCallback(async () => {
    const endpoint =
      userRole === 'government_admin' ? '/api/admin/referrals/summary' : '/api/healthcare/referrals';
    const [sumRes, fbRes] = await Promise.all([
      apiRequest(endpoint),
      userRole === 'government_admin'
        ? Promise.resolve(null)
        : apiRequest('/api/healthcare/referrals/feedback-summary'),
    ]);
    setSummary(sumRes);
    setFeedbackSummary(userRole === 'government_admin' ? sumRes.feedback_summary : fbRes);
  }, [userRole]);

  const loadQueue = useCallback(async () => {
    if (!isHealthcare) return;
    setQueueLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filters.status) qs.set('status', filters.status);
      if (filters.referral_mode) qs.set('referral_mode', filters.referral_mode);
      if (filters.category) qs.set('category', filters.category);
      if (filters.data_origin) qs.set('data_origin', filters.data_origin);
      if (filters.search.trim()) qs.set('search', filters.search.trim());
      const data = await apiRequest(`/api/healthcare/referrals/queue?${qs.toString()}`);
      setQueueData(data);
    } catch (err) {
      setError(err.message || 'Could not load referral queue.');
    } finally {
      setQueueLoading(false);
    }
  }, [isHealthcare, filters]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await Promise.all([loadSummary(), loadQueue()]);
    } catch (err) {
      setError(err.message || 'Could not load referral management data.');
    } finally {
      setLoading(false);
    }
  }, [loadSummary, loadQueue]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadSummary()
      .catch((err) => {
        if (active) setError(err.message || 'Could not load referral summary data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadSummary]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const openDetail = async (id) => {
    setSelectedId(id);
    setRevealedContact(null);
    setRevealOpen(false);
    setRevealReason('');
    setTransitionNote('');
    setReplyText('');
    setSuccess('');
    setDetailLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/api/healthcare/referrals/${id}`);
      setDetail(res.referral);
    } catch (err) {
      setError(err.message);
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRevealContact = async (e) => {
    if (e) e.preventDefault();
    if (!detail) return;
    if (revealReason.trim().length < 3) {
      setError(
        tr(
          'Please enter a short callback access reason (at least 3 characters).',
          'ದಯವಿಟ್ಟು ಸಣ್ಣ ಸಂಪರ್ಕ ಪ್ರವೇಶ ಕಾರಣವನ್ನು ನಮೂದಿಸಿ (ಕನಿಷ್ಠ 3 ಅಕ್ಷರಗಳು).'
        )
      );
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/api/healthcare/referrals/${detail.id}/contact`, {
        method: 'POST',
        body: JSON.stringify({ reason: revealReason.trim() }),
      });
      setRevealedContact(res.contact);
      setRevealOpen(false);
      setRevealReason('');
      setSuccess(
        tr(
          'Confidential contact revealed and logged in Access Audit Log (without saving contact text).',
          'ಗೌಪ್ಯ ಸಂಪರ್ಕವನ್ನು ಬಹಿರಂಗಪಡಿಸಿ ಪ್ರವೇಶ ಲೆಕ್ಕಪರಿಶೋಧನಾ ಲಾಗ್‌ನಲ್ಲಿ ದಾಖಲಿಸಲಾಗಿದೆ (ಸಂಪರ್ಕ ಪಠ್ಯವನ್ನು ಉಳಿಸದೆ).'
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (nextStatus) => {
    if (!detail) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/api/healthcare/referrals/${detail.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, message: transitionNote.trim() }),
      });
      setDetail(res.referral);
      setTransitionNote('');
      setSuccess(
        lang === 'kn'
          ? `ಶಿಫಾರಸು ${res.referral.referral_code} ಅನ್ನು "${translateStatus(nextStatus, lang)}" ಸ್ಥಿತಿಗೆ ನವೀಕರಿಸಲಾಗಿದೆ.`
          : `Referral ${res.referral.referral_code} updated to ${nextStatus.replace(/_/g, ' ')}.`
      );
      await Promise.all([loadQueue(), loadSummary()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (e) => {
    e.preventDefault();
    if (!detail || !replyText.trim()) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/api/healthcare/referrals/${detail.id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ message: replyText.trim() }),
      });
      setDetail(res.referral);
      setReplyText('');
      setSuccess(
        tr(
          'Reply posted to the requester’s private tracking timeline.',
          'ವಿನಂತಿದಾರರ ಖಾಸಗಿ ಟ್ರ್ಯಾಕಿಂಗ್ ಸಮಯರೇಖೆಗೆ ಪ್ರತಿಕ್ರಿಯೆಯನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ.'
        )
      );
      loadQueue();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest('/api/healthcare/demo/reset', {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      });
      setResetConfirmOpen(false);
      setSelectedId(null);
      setDetail(null);
      setRevealedContact(null);
      setSuccess(
        tr(
          'Simulated Support Directory and referral demo data reset to initial seed state.',
          'ಪ್ರದರ್ಶನ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ ಮತ್ತು ಶಿಫಾರಸು ಡೇಟಾವನ್ನು ಆರಂಭಿಕ ಸ್ಥಿತಿಗೆ ಮರುಹೊಂದಿಸಲಾಗಿದೆ.'
        )
      );
      await loadAll();
      if (onDemoReset) onDemoReset();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {isHealthcare && (
            <button
              type="button"
              onClick={() => setSubTab('queue')}
              className={`inline-flex items-center gap-2 whitespace-normal break-words rounded-full px-4 py-2 text-xs font-semibold leading-snug transition ${
                subTab === 'queue'
                  ? 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-sage-200 bg-cream-50 text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5 shrink-0" />
              {tr('Actionable Queue', 'ಕ್ರಿಯಾಶೀಲ ಸರದಿ')} ({queueData.counts?.total ?? 0})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('summary')}
            className={`inline-flex items-center gap-2 whitespace-normal break-words rounded-full px-4 py-2 text-xs font-semibold leading-snug transition ${
              subTab === 'summary'
                ? 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                : 'border border-sage-200 bg-cream-50 text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 shrink-0" />
            {tr('Aggregated Summary (Suppressed)', 'ಒಟ್ಟು ಸಾರಾಂಶ (ಮರೆಮಾಡಿದ)')}
          </button>
        </div>

        {isHealthcare && (
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="btn-secondary whitespace-normal break-words px-3.5 py-2 text-xs leading-snug"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            {tr('Reset Demo Referral Data', 'ಪ್ರದರ್ಶನ ಶಿಫಾರಸು ಡೇಟಾ ಮರುಹೊಂದಿಸಿ')}
          </button>
        )}
      </div>

      {!isHealthcare && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs leading-relaxed text-forest-900 dark:border-forest-500/40 dark:bg-forest-900/30 dark:text-sage-100">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>{tr('Government Admin View (Aggregate Only):', 'ಸರ್ಕಾರಿ ಆಡಳಿತ ನೋಟ (ಒಟ್ಟು-ಮಾತ್ರ):')}</strong>{' '}
            {tr(
              'Aggregated summary view (demo simulation — breakdowns under 5 requests are suppressed). Individual referral IDs, tracking codes, timelines, messages, confidential contacts, and feedback comments are strictly restricted to authorised healthcare personnel.',
              'ಒಟ್ಟು ಸಾರಾಂಶ ನೋಟ (ಪ್ರದರ್ಶನ — 5 ಕ್ಕಿಂತ ಕಡಿಮೆ ವಿನಂತಿಗಳ ವಿಭಜನೆಯನ್ನು ಮರೆಮಾಡಲಾಗಿದೆ). ವೈಯಕ್ತಿಕ ಶಿಫಾರಸು ID ಗಳು, ಟ್ರ್ಯಾಕಿಂಗ್ ಕೋಡ್‌ಗಳು, ಸಮಯರೇಖೆಗಳು, ಸಂದೇಶಗಳು, ಗೌಪ್ಯ ಸಂಪರ್ಕಗಳು ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆ ಕಾಮೆಂಟ್‌ಗಳು ಅಧಿಕೃತ ಆರೋಗ್ಯ ಸಿಬ್ಬಂದಿಗೆ ಮಾತ್ರ ಸೀಮಿತವಾಗಿವೆ.'
            )}
          </span>
        </div>
      )}

      <ErrorBanner message={error ? translateBackendMessage(error, lang) : ''} onRetry={loadAll} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {loading ? (
        <LoadingState label={tr('Loading referral management...', 'ಶಿಫಾರಸು ನಿರ್ವಹಣೆ ಲೋಡ್ ಆಗುತ್ತಿದೆ...')} />
      ) : (
        <>
          {/* SUB-TAB: Healthcare-only Actionable Queue */}
          {subTab === 'queue' && isHealthcare && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <StatCard
                  label={tr('Requested / New & Ack', 'ವಿನಂತಿಸಿದ / ಹೊಸ ಮತ್ತು ಸ್ವೀಕೃತ')}
                  value={(queueData.counts?.requested ?? 0) + (queueData.counts?.acknowledged ?? 0)}
                  helper={
                    lang === 'kn'
                      ? `${queueData.counts?.requested ?? 0} ಹೊಸ · ${queueData.counts?.acknowledged ?? 0} ಸ್ವೀಕೃತ`
                      : `${queueData.counts?.requested ?? 0} new · ${queueData.counts?.acknowledged ?? 0} acknowledged`
                  }
                />
                <StatCard
                  label={tr('In Progress', 'ಪ್ರಗತಿಯಲ್ಲಿದೆ')}
                  value={queueData.counts?.in_progress ?? 0}
                  helper={tr('Active coordination', 'ಸಕ್ರಿಯ ಸಮನ್ವಯ')}
                />
                <StatCard
                  label={tr('Needs More Help', 'ಹೆಚ್ಚಿನ ಸಹಾಯ ಬೇಕು')}
                  value={queueData.counts?.needs_more_help ?? 0}
                  helper={tr('Follow-up requested', 'ಮುಂದಿನ ಕ್ರಮ ಕೋರಲಾಗಿದೆ')}
                />
                <StatCard
                  label={tr('Support Offered', 'ಬೆಂಬಲ ನೀಡಲಾಗಿದೆ')}
                  value={queueData.counts?.support_offered ?? 0}
                  helper={tr('Awaiting confirmation', 'ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ')}
                />
                <StatCard
                  label={tr('Closed / Confirmed', 'ಮುಚ್ಚಿದ / ದೃಢೀಕೃತ')}
                  value={(queueData.counts?.closed ?? 0) + (queueData.counts?.confirmed_received ?? 0)}
                  helper={
                    lang === 'kn'
                      ? `${queueData.counts?.closed ?? 0} ಮುಚ್ಚಿದ · ${queueData.counts?.confirmed_received ?? 0} ದೃಢೀಕೃತ · ${queueData.counts?.withdrawn ?? 0} ಹಿಂತೆಗೆದ`
                      : `${queueData.counts?.closed ?? 0} closed · ${queueData.counts?.confirmed_received ?? 0} confirmed received · ${queueData.counts?.withdrawn ?? 0} withdrawn`
                  }
                />
              </div>

              {/* Filters */}
              <div className="civic-card grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-sage-400" />
                  <input
                    type="text"
                    value={filters.search}
                    onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                    placeholder={tr('Code (REF-...)', 'ಕೋಡ್ (REF-...)')}
                    className="w-full rounded-xl border border-sage-200 bg-white py-2 pl-8 pr-2 font-mono text-xs uppercase dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <select
                  value={filters.status}
                  onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
                  className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                >
                  <option value="">{tr('All Statuses', 'ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು')}</option>
                  {Object.entries(REFERRAL_STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {lang === 'kn' ? v.labelKn || v.label : v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={filters.referral_mode}
                  onChange={(e) => setFilters((p) => ({ ...p, referral_mode: e.target.value }))}
                  className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                >
                  <option value="">{tr('All Modes', 'ಎಲ್ಲಾ ವಿಧಾನಗಳು')}</option>
                  <option value="anonymous">{tr('Anonymous', 'ಅನಾಮಧೇಯ')}</option>
                  <option value="confidential">{tr('Confidential', 'ಗೌಪ್ಯ')}</option>
                </select>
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
                  value={filters.data_origin}
                  onChange={(e) => setFilters((p) => ({ ...p, data_origin: e.target.value }))}
                  className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                >
                  <option value="">{tr('All Demo Origins', 'ಎಲ್ಲಾ ಪ್ರದರ್ಶನ ಮೂಲಗಳು')}</option>
                  <option value="runtime_demo">{tr('New Demo Requests', 'ಹೊಸ ಪ್ರದರ್ಶನ ವಿನಂತಿಗಳು')}</option>
                  <option value="seeded_demo">{tr('Seeded Fictional Samples', 'ಮಾದರಿ ಕಾಲ್ಪನಿಕ ನಮೂನೆಗಳು')}</option>
                </select>
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                {/* List */}
                <div className="max-h-[680px] space-y-2.5 overflow-y-auto pr-1 lg:col-span-5">
                  {queueLoading && queueData.items.length === 0 ? (
                    <LoadingState label={tr('Filtering referral queue...', 'ಶಿಫಾರಸು ಸರದಿಯನ್ನು ಫಿಲ್ಟರ್ ಮಾಡಲಾಗುತ್ತಿದೆ...')} />
                  ) : queueData.items.length === 0 ? (
                    <EmptyState
                      title={tr(
                        'No referrals match these filters',
                        'ಈ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಹೊಂದುವ ಶಿಫಾರಸುಗಳಿಲ್ಲ'
                      )}
                    />
                  ) : (
                    queueData.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openDetail(item.id)}
                        className={`civic-card w-full p-4 text-left transition hover:border-forest-600/50 ${
                          selectedId === item.id
                            ? 'border-forest-700 ring-1 ring-forest-700/30 dark:border-marigold-400'
                            : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold">{item.referral_code}</span>
                          <ReferralStatusBadge status={item.status} />
                        </div>
                        <div className="mt-1.5 text-xs font-semibold text-forest-900 dark:text-cream-50">
                          {translateSupportText(item.resource_title, lang)}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded-full bg-sage-100 px-2 py-0.5 font-semibold capitalize dark:bg-charcoal-700">
                            {translateMode(item.referral_mode, lang)}
                          </span>
                          <span className="rounded-full bg-cream-200 px-2 py-0.5 font-semibold dark:bg-charcoal-700">
                            {item.data_origin === 'seeded_demo'
                              ? tr('Seeded Sample', 'ಮಾದರಿ ನಮೂನೆ')
                              : tr('New Demo', 'ಹೊಸ ಪ್ರದರ್ಶನ')}
                          </span>
                          <span className="text-charcoal-600 dark:text-sage-300">
                            {item.district
                              ? translateDistrict(item.district, lang)
                              : tr('Prefer not to say', 'ಹೇಳಲು ಇಚ್ಛಿಸುವುದಿಲ್ಲ')}
                          </span>
                          {['requested', 'acknowledged', 'in_progress', 'support_offered', 'needs_more_help'].includes(item.status) &&
                            typeof item.waiting_days === 'number' && (
                              <span className="rounded-full bg-sage-100 px-2 py-0.5 font-semibold text-forest-800 dark:bg-forest-900/50 dark:text-sage-200">
                                {localizeWaitDays(item.waiting_days, lang)}
                              </span>
                            )}
                          {item.follow_up_count > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                              {lang === 'kn'
                                ? `${item.follow_up_count} ಮುಂದುವರಿದ ಸಂದೇಶ`
                                : `${item.follow_up_count} follow-up${item.follow_up_count > 1 ? 's' : ''}`}
                            </span>
                          )}
                          {item.feedback_submitted && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                              {tr('Feedback', 'ಪ್ರತಿಕ್ರಿಯೆ')}
                            </span>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {/* Detail panel */}
                <div className="lg:col-span-7">
                  {detailLoading ? (
                    <LoadingState label={tr('Loading referral case...', 'ಶಿಫಾರಸು ವಿವರ ಲೋಡ್ ಆಗುತ್ತಿದೆ...')} />
                  ) : !detail ? (
                    <EmptyState
                      title={tr(
                        'Select a referral from the queue',
                        'ಸರದಿಯಿಂದ ಶಿಫಾರಸನ್ನು ಆಯ್ಕೆಮಾಡಿ'
                      )}
                      description={tr(
                        'Acknowledge requests, reply via private timeline, update status, or reveal confidential callback info.',
                        'ವಿನಂತಿಗಳನ್ನು ಸ್ವೀಕರಿಸಿ, ಖಾಸಗಿ ಸಮಯರೇಖೆಯ ಮೂಲಕ ಪ್ರತಿಕ್ರಿಯಿಸಿ, ಸ್ಥಿತಿ ನವೀಕರಿಸಿ ಅಥವಾ ಗೌಪ್ಯ ಸಂಪರ್ಕ ಮಾಹಿತಿಯನ್ನು ಬಹಿರಂಗಪಡಿಸಿ.'
                      )}
                    />
                  ) : (
                    <div className="civic-card space-y-4 p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-extrabold">{detail.referral_code}</span>
                            <ReferralStatusBadge status={detail.status} />
                            <span className="rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold capitalize dark:bg-charcoal-700">
                              {translateMode(detail.referral_mode, lang)}
                            </span>
                            <span className="rounded-full bg-cream-200 px-2 py-0.5 text-[10px] font-semibold dark:bg-charcoal-700">
                              {detail.data_origin === 'seeded_demo'
                                ? tr('Seeded Fictional Sample', 'ಮಾದರಿ ಕಾಲ್ಪನಿಕ ನಮೂನೆ')
                                : tr('New Demo Request', 'ಹೊಸ ಪ್ರದರ್ಶನ ವಿನಂತಿ')}
                            </span>
                          </div>
                          <h3 className="mt-2 text-base font-bold text-forest-900 dark:text-cream-50">
                            {translateSupportText(detail.resource?.title, lang)}
                          </h3>
                          <p className="mt-0.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                            {tr('Topic:', 'ವಿಷಯ:')} {labelFor(SUPPORT_TOPICS, detail.support_topic, lang)} ·{' '}
                            {tr('Preferred:', 'ಆದ್ಯತೆ:')} {labelFor(PREFERRED_MODES, detail.preferred_mode, lang)} (
                            {translateTimeWindow(detail.preferred_time_window, lang)}) ·{' '}
                            {tr('District:', 'ಜಿಲ್ಲೆ:')}{' '}
                            {detail.district
                              ? translateDistrict(detail.district, lang)
                              : tr('Prefer not to say', 'ಹೇಳಲು ಇಚ್ಛಿಸುವುದಿಲ್ಲ')}
                            {detail.zone ? ` / ${translateZone(detail.zone, lang)}` : ''}
                            {detail.age_band
                              ? ` · ${tr('Age Band:', 'ವಯೋಮಾನ:')} ${translateAgeBand(detail.age_band, lang)}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      {detail.request_summary && (
                        <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                          <strong>{tr('Optional requester note:', 'ವಿನಂತಿದಾರರ ಐಚ್ಛಿಕ ಟಿಪ್ಪಣಿ:')}</strong>{' '}
                          {translateBackendMessage(detail.request_summary, lang)}
                        </div>
                      )}

                      {/* Anonymous vs Confidential Contact Block */}
                      {detail.referral_mode === 'anonymous' ? (
                        <div className="flex items-start gap-2 rounded-xl border border-forest-600/30 bg-sage-50 px-3 py-2.5 text-xs leading-relaxed dark:bg-forest-900/20">
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
                          <span>
                            <strong>{tr('Anonymous Request:', 'ಅನಾಮಧೇಯ ವಿನಂತಿ:')}</strong>{' '}
                            {tr(
                              'Zero identifying fields, names, phones, or emails exist. Respond solely through the private timeline below.',
                              'ಯಾವುದೇ ಗುರುತಿಸುವ ವಿವರಗಳು, ಹೆಸರುಗಳು, ದೂರವಾಣಿ ಸಂಖ್ಯೆಗಳು ಅಥವಾ ಇಮೇಲ್‌ಗಳು ಅಸ್ತಿತ್ವದಲ್ಲಿಲ್ಲ. ಕೆಳಗಿನ ಖಾಸಗಿ ಸಮಯರೇಖೆಯ ಮೂಲಕ ಮಾತ್ರ ಪ್ರತಿಕ್ರಿಯಿಸಿ.'
                            )}
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-2 rounded-xl border border-sage-200 bg-sage-50/70 p-3.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-900">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold">
                              <Lock className="h-3.5 w-3.5 shrink-0 text-forest-700 dark:text-marigold-300" />
                              {tr(
                                'Confidential Contact Vault (Healthcare Only)',
                                'ಗೌಪ್ಯ ಸಂಪರ್ಕ ವಾಲ್ಟ್ (ಆರೋಗ್ಯ ಸೇವೆ ಮಾತ್ರ)'
                              )}
                            </span>
                            {detail.contact_retained && !revealedContact && !revealOpen && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setRevealOpen(true)}
                                className="btn-secondary inline-flex items-center gap-1 whitespace-normal break-words px-3 py-1 text-[11px] leading-snug"
                              >
                                <Eye className="h-3 w-3 shrink-0" /> {tr('Reveal Contact (Audited)', 'ಸಂಪರ್ಕ ಬಹಿರಂಗಪಡಿಸಿ (ದಾಖಲಾಗುತ್ತದೆ)')}
                              </button>
                            )}
                          </div>
                          {!detail.contact_retained ? (
                            <p className="text-charcoal-600 dark:text-sage-300">
                              {tr(
                                'Contact details were deleted by the requester.',
                                'ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ವಿನಂತಿದಾರರು ಅಳಿಸಿದ್ದಾರೆ.'
                              )}
                            </p>
                          ) : revealedContact ? (
                            <div className="grid gap-1 rounded-lg bg-white p-2.5 text-xs dark:bg-charcoal-800 sm:grid-cols-2">
                              <div><strong>{tr('Alias:', 'ಉಪನಾಮ:')}</strong> {revealedContact.preferred_name ? translateBackendMessage(revealedContact.preferred_name, lang) : tr('Not provided', 'ನೀಡಲಾಗಿಲ್ಲ')}</div>
                              <div><strong>{tr('Method:', 'ವಿಧಾನ:')}</strong> {translateContactMethod(revealedContact.contact_method, lang)}</div>
                              <div><strong>{tr('Value:', 'ವಿವರ:')}</strong> {translateBackendMessage(revealedContact.contact_value, lang)}</div>
                              <div><strong>{tr('Best Time:', 'ಸೂಕ್ತ ಸಮಯ:')}</strong> {revealedContact.best_time_to_reach ? translateBackendMessage(translateTimeWindow(revealedContact.best_time_to_reach, lang), lang) : tr('Anytime', 'ಯಾವಾಗ ಬೇಕಾದರೂ')}</div>
                            </div>
                          ) : revealOpen ? (
                            <form onSubmit={handleRevealContact} className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-700/50 dark:bg-amber-950/20">
                              <div className="font-semibold leading-snug text-amber-950 dark:text-amber-200">
                                {tr(
                                  'Reason required before viewing callback details (logged in Access Audit Log):',
                                  'ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ನೋಡುವ ಮೊದಲು ಕಾರಣ ಅಗತ್ಯವಿದೆ (ಪ್ರವೇಶ ಲೆಕ್ಕಪರಿಶೋಧನಾ ಲಾಗ್‌ನಲ್ಲಿ ದಾಖಲಾಗುತ್ತದೆ):'
                                )}
                              </div>
                              <input
                                type="text"
                                required
                                minLength={3}
                                maxLength={240}
                                value={revealReason}
                                onChange={(e) => setRevealReason(e.target.value)}
                                placeholder={tr(
                                  'e.g., Scheduled evening callback per requester preference',
                                  'ಉದಾ., ವಿನಂತಿದಾರರ ಆದ್ಯತೆಯ ಪ್ರಕಾರ ಸಂಜೆ ಕರೆ'
                                )}
                                className="w-full rounded-lg border border-sage-200 bg-white px-2.5 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="submit"
                                  disabled={busy || revealReason.trim().length < 3}
                                  className="btn-primary whitespace-normal break-words px-3 py-1 text-[11px] leading-snug disabled:opacity-50"
                                >
                                  {tr('Confirm & Reveal (Logged)', 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ಬಹಿರಂಗಪಡಿಸಿ (ದಾಖಲಾಗುತ್ತದೆ)')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRevealOpen(false);
                                    setRevealReason('');
                                  }}
                                  className="btn-secondary whitespace-normal break-words px-3 py-1 text-[11px] leading-snug"
                                >
                                  {tr('Cancel', 'ರದ್ದುಗೊಳಿಸಿ')}
                                </button>
                              </div>
                            </form>
                          ) : (
                            <p className="leading-relaxed text-charcoal-600 dark:text-sage-300">
                              {lang === 'kn' ? (
                                <>
                                  ಪೂರ್ವನಿಯೋಜಿತವಾಗಿ ಮರೆಮಾಡಲಾಗಿದೆ ({translateContactMethod(detail.contact_method, lang)}: {detail.masked_contact_summary}). ನೋಡುವ ಮೊದಲು ಸಣ್ಣ ಕಾರಣ ಮತ್ತು ದೃಢೀಕರಣ ಅಗತ್ಯವಿದೆ; ಸಂಪರ್ಕ ಪಠ್ಯವನ್ನು ಉಳಿಸದೆ ಪ್ರವೇಶ ಘಟನೆಯನ್ನು ಪ್ರವೇಶ ಲೆಕ್ಕಪರಿಶೋಧನಾ ಲಾಗ್‌ನಲ್ಲಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ.
                                </>
                              ) : (
                                <>
                                  Hidden by default ({detail.contact_method}: {detail.masked_contact_summary}).
                                  Requires a short reason and confirmation before viewing; the access
                                  event is recorded in the Access Audit Log without saving contact text.
                                </>
                              )}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Status transitions */}
                      {detail.allowed_next_statuses?.length > 0 && (
                        <div className="space-y-2 rounded-xl border border-sage-200 p-3.5 dark:border-charcoal-700">
                          <div className="text-xs font-bold">{tr('Update Status', 'ಸ್ಥಿತಿಯನ್ನು ನವೀಕರಿಸಿ')}</div>
                          <input
                            type="text"
                            value={transitionNote}
                            onChange={(e) => setTransitionNote(e.target.value)}
                            placeholder={tr(
                              'Optional timeline note for status update...',
                              'ಸ್ಥಿತಿ ನವೀಕರಣಕ್ಕೆ ಐಚ್ಛಿಕ ಸಮಯರೇಖೆ ಟಿಪ್ಪಣಿ...'
                            )}
                            className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                          />
                          <div className="flex flex-wrap gap-2">
                            {detail.allowed_next_statuses.map((nextSt) => (
                              <button
                                key={nextSt}
                                type="button"
                                disabled={busy}
                                onClick={() => handleTransition(nextSt)}
                                className="btn-primary whitespace-normal break-words px-4 py-1.5 text-xs leading-snug"
                              >
                                {TRANSITION_LABELS[nextSt]
                                  ? tr(TRANSITION_LABELS[nextSt].en, TRANSITION_LABELS[nextSt].kn)
                                  : translateStatus(nextSt, lang)}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {detail.status === 'support_offered' && (
                        <div className="rounded-xl bg-emerald-50/70 px-3 py-2 text-xs leading-relaxed text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                          {lang === 'kn' ? (
                            <>
                              ವಿನಂತಿದಾರರ ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ (<em>ಬೆಂಬಲ ಸ್ವೀಕರಿಸಲಾಗಿದೆ</em> ಅಥವಾ{' '}
                              <em>ಹೆಚ್ಚಿನ ಸಹಾಯ ಬೇಕು</em>). ದೃಢೀಕರಣದ ನಂತರ ಐಚ್ಛಿಕ ಪ್ರತಿಕ್ರಿಯೆ ಲಭ್ಯವಾಗುತ್ತದೆ.
                            </>
                          ) : (
                            <>
                              Awaiting requester confirmation (<em>Support Received</em> or{' '}
                              <em>Need More Help</em>). Optional feedback unlocks after confirmation.
                            </>
                          )}
                        </div>
                      )}

                      {detail.feedback && (
                        <div className="rounded-xl border border-marigold-400/40 bg-marigold-300/15 p-3 text-xs">
                          <div className="inline-flex flex-wrap items-center gap-1 font-bold">
                            <Star className="h-3.5 w-3.5 shrink-0 text-marigold-500" />
                            {tr('Post-Receipt Feedback:', 'ಸೇವೆಯ ನಂತರದ ಪ್ರತಿಕ್ರಿಯೆ:')} {detail.feedback.rating}/5 ·{' '}
                            {detail.feedback.helpful
                              ? tr('Helpful', 'ಸಹಾಯಕವಾಗಿದೆ')
                              : tr('Needs improvement', 'ಸುಧಾರಣೆ ಅಗತ್ಯವಿದೆ')}
                          </div>
                          {detail.feedback.comment && (
                            <p className="mt-1">{detail.feedback.comment}</p>
                          )}
                        </div>
                      )}

                      {/* Private timeline & reply */}
                      <div className="space-y-2.5 border-t border-sage-200 pt-4 dark:border-charcoal-700">
                        <div className="text-xs font-bold">
                          {tr('Private Tracking Timeline', 'ಖಾಸಗಿ ಟ್ರ್ಯಾಕಿಂಗ್ ಸಮಯರೇಖೆ')} ({detail.timeline.length})
                        </div>
                        <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                          {detail.timeline.map((ev) => (
                            <div
                              key={ev.id}
                              className={`rounded-xl border p-2.5 text-xs ${
                                ev.actor_type === 'healthcare'
                                  ? 'border-forest-600/30 bg-sage-50 dark:bg-forest-900/25'
                                  : 'border-sage-200 bg-white dark:border-charcoal-700 dark:bg-charcoal-900'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                                <span>
                                  {ev.actor_type === 'healthcare'
                                    ? tr('Healthcare Team', 'ಆರೋಗ್ಯ ತಂಡ')
                                    : tr('Requester', 'ವಿನಂತಿದಾರ')}{' '}
                                  · {translateTimelineEvent(ev.event_type, lang)}
                                </span>
                                <span className="tabular-nums">
                                  {formatIst(ev.created_at)}
                                </span>
                              </div>
                              <p className="mt-1 leading-relaxed">
                                {translateBackendMessage(ev.message, lang)}
                              </p>
                            </div>
                          ))}
                        </div>

                        {detail.status !== 'withdrawn' && detail.status !== 'closed' && (
                          <form onSubmit={handleRespond} className="flex flex-col gap-2 pt-1 sm:flex-row">
                            <input
                              type="text"
                              required
                              minLength={3}
                              maxLength={500}
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder={tr(
                                "Send non-PII response to requester's private timeline...",
                                'ವಿನಂತಿದಾರರ ಖಾಸಗಿ ಸಮಯರೇಖೆಗೆ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿಯಿಲ್ಲದ ಪ್ರತಿಕ್ರಿಯೆ ಕಳುಹಿಸಿ...'
                              )}
                              className="flex-1 rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                            />
                            <button
                              type="submit"
                              disabled={busy || replyText.trim().length < 3}
                              className="btn-secondary whitespace-normal break-words px-4 py-2 text-xs leading-snug disabled:opacity-50"
                            >
                              <Send className="h-3.5 w-3.5 shrink-0" /> {tr('Reply', 'ಪ್ರತಿಕ್ರಿಯಿಸಿ')}
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB: Suppressed Aggregate Summary (Healthcare + Government Admin) */}
          {subTab === 'summary' && summary && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs leading-relaxed text-forest-900 dark:bg-forest-900/25 dark:text-sage-100">
                <strong>{tr('Important Metric Label:', 'ಮುಖ್ಯ ಮಾನದಂಡ ಸೂಚನೆ:')}</strong>{' '}
                {translateBackendMessage(summary.metric_label, lang)}.{' '}
                {translateBackendMessage(summary.privacy_note, lang)}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  accent
                  label={tr('Total Referral Requests', 'ಒಟ್ಟು ಶಿಫಾರಸು ವಿನಂತಿಗಳು')}
                  value={
                    summary.totals.totals_suppressed || summary.totals.total_referrals === null
                      ? tr('Suppressed', 'ಮರೆಮಾಡಲಾಗಿದೆ')
                      : summary.totals.total_referrals
                  }
                  helper={
                    summary.totals.totals_suppressed
                      ? lang === 'kn'
                        ? `< ${summary.min_referral_threshold} ವಿನಂತಿಗಳು (ಗೌಪ್ಯತಾ ಮಿತಿ)`
                        : `< ${summary.min_referral_threshold} requests (privacy threshold)`
                      : tr('NOT distinct citizens', 'ವಿಭಿನ್ನ ನಾಗರಿಕರ ಸಂಖ್ಯೆಯಲ್ಲ')
                  }
                />
                <StatCard
                  label={tr('Active Requests', 'ಸಕ್ರಿಯ ವಿನಂತಿಗಳು')}
                  value={
                    summary.totals.totals_suppressed || summary.totals.active_referrals === null
                      ? tr('Suppressed', 'ಮರೆಮಾಡಲಾಗಿದೆ')
                      : summary.totals.active_referrals
                  }
                  helper={
                    summary.totals.totals_suppressed || summary.totals.closed_referrals === null
                      ? lang === 'kn'
                        ? `ಮರೆಮಾಡಲಾಗಿದೆ (< ${summary.min_referral_threshold} ವಿನಂತಿಗಳು)`
                        : `Suppressed (< ${summary.min_referral_threshold} requests)`
                      : lang === 'kn'
                        ? `${summary.totals.closed_referrals} ಮುಚ್ಚಿದ · ${summary.totals.confirmed_received ?? 0} ದೃಢೀಕೃತ${summary.totals.withdrawn_referrals > 0 ? ` · ${summary.totals.withdrawn_referrals} ಹಿಂತೆಗೆದ` : ''}`
                        : `${summary.totals.closed_referrals} closed · ${summary.totals.confirmed_received ?? 0} confirmed received${summary.totals.withdrawn_referrals > 0 ? ` · ${summary.totals.withdrawn_referrals} withdrawn` : ''}`
                  }
                />
                <StatCard
                  label={tr('Seeded vs New Demo', 'ಮಾದರಿ ಮತ್ತು ಹೊಸ ಪ್ರದರ್ಶನ')}
                  value={
                    !summary.totals.by_origin_suppressed && summary.totals.by_origin
                      ? `${summary.totals.by_origin.seeded_demo} / ${summary.totals.by_origin.runtime_demo}`
                      : tr('Suppressed', 'ಮರೆಮಾಡಲಾಗಿದೆ')
                  }
                  helper={tr(
                    'Seeded samples / new runtime requests',
                    'ಮಾದರಿ ನಮೂನೆಗಳು / ಹೊಸ ವಿನಂತಿಗಳು'
                  )}
                />
                <StatCard
                  label={tr('Mode Split (Requests)', 'ವಿಧಾನ ವಿಭಜನೆ (ವಿನಂತಿಗಳು)')}
                  value={
                    !summary.totals.by_mode_suppressed && summary.totals.by_mode
                      ? `${summary.totals.by_mode.anonymous} / ${summary.totals.by_mode.confidential}`
                      : tr('Suppressed', 'ಮರೆಮಾಡಲಾಗಿದೆ')
                  }
                  helper={tr(
                    'Anonymous / confidential requests',
                    'ಅನಾಮಧೇಯ / ಗೌಪ್ಯ ವಿನಂತಿಗಳು'
                  )}
                />
              </div>

              {/* Feedback aggregate summary */}
              {feedbackSummary && (
                <div className="civic-card p-5">
                  <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                    {lang === 'kn'
                      ? `ಸೇವೆಯ ನಂತರದ ಒಟ್ಟು ಪ್ರತಿಕ್ರಿಯೆ (ಮಿತಿ: ≥ ${feedbackSummary.min_feedback_threshold} ಪ್ರತಿಕ್ರಿಯೆಗಳು)`
                      : `Aggregate Post-Receipt Feedback (Threshold: ≥ ${feedbackSummary.min_feedback_threshold} responses)`}
                  </h3>
                  {feedbackSummary.overall.suppressed ? (
                    <p className="mt-2 text-xs text-charcoal-600 dark:text-sage-300">
                      {lang === 'kn'
                        ? `ಒಟ್ಟು ಪ್ರತಿಕ್ರಿಯೆ ಅಂಕಿಅಂಶಗಳನ್ನು ಮರೆಮಾಡಲಾಗಿದೆ (${feedbackSummary.min_feedback_threshold} ಕ್ಕಿಂತ ಕಡಿಮೆ ಪ್ರತಿಕ್ರಿಯೆಗಳು).`
                        : `Overall feedback metrics are suppressed (fewer than ${feedbackSummary.min_feedback_threshold} responses).`}
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-4">
                      <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase">{tr('Responses', 'ಪ್ರತಿಕ್ರಿಯೆಗಳು')}</div>
                        <div className="mt-1 text-xl font-extrabold tabular-nums">
                          {feedbackSummary.overall.feedback_count}
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase">{tr('Avg Rating', 'ಸರಾಸರಿ ರೇಟಿಂಗ್')}</div>
                        <div className="mt-1 text-xl font-extrabold tabular-nums">
                          {feedbackSummary.overall.avg_rating} / 5
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase">{tr('Helpful', 'ಸಹಾಯಕವಾಗಿದೆ')}</div>
                        <div className="mt-1 text-xl font-extrabold tabular-nums">
                          {feedbackSummary.overall.helpful_percent}%
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase">{tr('Response Rate', 'ಪ್ರತಿಕ್ರಿಯೆ ದರ')}</div>
                        <div className="mt-1 text-xl font-extrabold tabular-nums">
                          {feedbackSummary.overall.response_rate_percent}%
                        </div>
                      </div>
                    </div>
                  )}
                  <p className="mt-3 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                    {lang === 'kn'
                      ? `${feedbackSummary.suppressed_resource_groups} ಸೇವೆ(ಗಳು) ಮತ್ತು ${feedbackSummary.suppressed_category_groups} ವರ್ಗ ಗುಂಪು(ಗಳನ್ನು) ಮರೆಮಾಡಲಾಗಿದೆ (< ${feedbackSummary.min_feedback_threshold} ಪ್ರತಿಕ್ರಿಯೆಗಳು). ಮುಕ್ತ-ಪಠ್ಯ ಕಾಮೆಂಟ್‌ಗಳನ್ನು ಒಟ್ಟು ಸಾರಾಂಶದಲ್ಲಿ ಎಂದಿಗೂ ಸೇರಿಸಲಾಗುವುದಿಲ್ಲ.`
                      : `${feedbackSummary.suppressed_resource_groups} service(s) and ${feedbackSummary.suppressed_category_groups} category group(s) suppressed (< ${feedbackSummary.min_feedback_threshold} responses). Free-text comments are never included in aggregate summaries.`}
                  </p>
                </div>
              )}

              {/* Resource-level suppressed table */}
              <div className="civic-card overflow-x-auto p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                    {lang === 'kn'
                      ? `ಸೇವೆಯ ಪ್ರಕಾರ ಶಿಫಾರಸು ವಿನಂತಿಗಳು (≥ ${summary.min_referral_threshold} ವಿನಂತಿಗಳು)`
                      : `Referral Requests by Service (≥ ${summary.min_referral_threshold} requests)`}
                  </h3>
                  <span className="text-[11px] text-charcoal-600 dark:text-sage-300">
                    {lang === 'kn'
                      ? `${summary.suppressed_resource_groups} ಸೇವಾ ಗುಂಪು(ಗಳನ್ನು) ಮರೆಮಾಡಲಾಗಿದೆ`
                      : `${summary.suppressed_resource_groups} service group(s) suppressed`}
                  </span>
                </div>
                {summary.by_resource.length === 0 ? (
                  <p className="text-xs text-charcoal-600 dark:text-sage-300">
                    {tr(
                      'No service groups meet the minimum request threshold.',
                      'ಯಾವುದೇ ಸೇವಾ ಗುಂಪುಗಳು ಕನಿಷ್ಠ ವಿನಂತಿ ಮಿತಿಯನ್ನು ತಲುಪಿಲ್ಲ.'
                    )}
                  </p>
                ) : (
                  <table className="w-full min-w-[580px] text-left text-xs">
                    <thead className="border-b border-sage-200 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:text-sage-300">
                      <tr>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('Service', 'ಸೇವೆ')}</th>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('Category', 'ವರ್ಗ')}</th>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('Status', 'ಸ್ಥಿತಿ')}</th>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('Referral Requests', 'ಶಿಫಾರಸು ವಿನಂತಿಗಳು')}</th>
                        <th className="whitespace-normal break-words py-2 leading-snug">{tr('Active Requests', 'ಸಕ್ರಿಯ ವಿನಂತಿಗಳು')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                      {summary.by_resource.map((r) => (
                        <tr key={r.resource_id}>
                          <td className="py-2.5 pr-3 font-medium">{translateSupportText(r.resource_title, lang)}</td>
                          <td className="py-2.5 pr-3">{translateSupportCategory(r.category, lang)}</td>
                          <td className="py-2.5 pr-3">{translateVerificationLabel(r.verification_label, lang)}</td>
                          <td className="py-2.5 pr-3 font-bold tabular-nums">{r.referral_count}</td>
                          <td className="py-2.5 tabular-nums">{r.active_referral_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Demographic suppressed table */}
              <div className="civic-card overflow-x-auto p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                    {lang === 'kn'
                      ? `ಜನಸಂಖ್ಯಾ ವಿನಂತಿ ಗುಂಪುಗಳು (≥ ${summary.min_referral_threshold} ವಿನಂತಿಗಳು; ವಿಭಿನ್ನ ನಾಗರಿಕರಲ್ಲ)`
                      : `Demographic Request Buckets (≥ ${summary.min_referral_threshold} requests; NOT distinct citizens)`}
                  </h3>
                  <span className="text-[11px] text-charcoal-600 dark:text-sage-300">
                    {lang === 'kn'
                      ? `${summary.suppressed_demographic_groups} ಗುಂಪು(ಗಳು)${summary.suppressed_demographic_referrals !== null ? ` (${summary.suppressed_demographic_referrals} ವಿನಂತಿಗಳು)` : ''} ಮರೆಮಾಡಲಾಗಿದೆ`
                      : `${summary.suppressed_demographic_groups} group(s)${summary.suppressed_demographic_referrals !== null ? ` (${summary.suppressed_demographic_referrals} requests)` : ''} suppressed`}
                  </span>
                </div>
                {summary.demographic_groups.length === 0 ? (
                  <p className="text-xs text-charcoal-600 dark:text-sage-300">
                    {tr(
                      'No demographic buckets meet the minimum request threshold.',
                      'ಯಾವುದೇ ಜನಸಂಖ್ಯಾ ಗುಂಪುಗಳು ಕನಿಷ್ಠ ವಿನಂತಿ ಮಿತಿಯನ್ನು ತಲುಪಿಲ್ಲ.'
                    )}
                  </p>
                ) : (
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="border-b border-sage-200 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:text-sage-300">
                      <tr>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('District', 'ಜಿಲ್ಲೆ')}</th>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('Zone', 'ವಲಯ')}</th>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('Age Band', 'ವಯೋಮಾನ')}</th>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('Requests', 'ವಿನಂತಿಗಳು')}</th>
                        <th className="whitespace-normal break-words py-2 pr-3 leading-snug">{tr('Anonymous', 'ಅನಾಮಧೇಯ')}</th>
                        <th className="whitespace-normal break-words py-2 leading-snug">{tr('Confidential', 'ಗೌಪ್ಯ')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                      {summary.demographic_groups.map((row, i) => (
                        <tr key={`${row.district}-${row.zone}-${row.age_band}-${i}`}>
                          <td className="py-2.5 pr-3 font-medium">{translateDistrict(row.district, lang)}</td>
                          <td className="py-2.5 pr-3">{translateZone(row.zone, lang)}</td>
                          <td className="py-2.5 pr-3">{translateAgeBand(row.age_band, lang)}</td>
                          <td className="py-2.5 pr-3 font-bold tabular-nums">{row.referral_count}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{row.anonymous_count}</td>
                          <td className="py-2.5 tabular-nums">{row.confidential_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Safe demo reset modal */}
      {resetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="civic-card max-w-md space-y-4 p-6">
            <h3 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
              {tr(
                'Reset Simulated Referral & Directory Data?',
                'ಪ್ರದರ್ಶನ ಶಿಫಾರಸು ಮತ್ತು ಡೈರೆಕ್ಟರಿ ಡೇಟಾವನ್ನು ಮರುಹೊಂದಿಸುವುದೇ?'
              )}
            </h3>
            <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
              {lang === 'kn' ? (
                <>
                  ಇದು ಮೆಮೊರಿಯಲ್ಲಿರುವ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ, ಶಿಫಾರಸುಗಳು, ಗೌಪ್ಯ ಪ್ರದರ್ಶನ ಸಂಪರ್ಕಗಳು, ಸಮಯರೇಖೆಗಳು ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆಗಳನ್ನು ಅವುಗಳ ಆರಂಭಿಕ ಕಾಲ್ಪನಿಕ ಸ್ಥಿತಿಗೆ ಸುರಕ್ಷಿತವಾಗಿ ಮರುಹೊಂದಿಸುತ್ತದೆ. ಬಳಕೆದಾರರು, ವಹಿವಾಟುಗಳು, ನೀತಿಗಳು ಮತ್ತು ಅಪ್ಲಿಕೇಶನ್ ಕೋಡ್ ಅನ್ನು <strong>ಎಂದಿಗೂ</strong> ಬದಲಾಯಿಸಲಾಗುವುದಿಲ್ಲ.
                </>
              ) : (
                <>
                  This safely resets only the in-memory Support Directory, referrals, confidential demo
                  contacts, timelines, and feedback back to their initial fictional seed state. Users,
                  transactions, policies, and application code are <strong>never</strong> modified.
                </>
              )}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="btn-secondary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
              >
                {tr('Cancel', 'ರದ್ದುಗೊಳಿಸಿ')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleResetDemo}
                className="btn-primary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
              >
                {tr('Confirm Reset', 'ಮರುಹೊಂದಿಕೆಯನ್ನು ದೃಢೀಕರಿಸಿ')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
