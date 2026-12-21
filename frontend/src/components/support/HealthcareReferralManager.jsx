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
import { EmptyState, ErrorBanner, LoadingState, StatCard, SuccessBanner } from '../ui/StateViews';
import {
  PREFERRED_MODES,
  REFERRAL_STATUS_META,
  SUPPORT_CATEGORIES,
  SUPPORT_TOPICS,
  labelFor,
} from './constants';

function ReferralStatusBadge({ status }) {
  const meta = REFERRAL_STATUS_META[status] || {
    label: String(status || '').replace(/_/g, ' '),
    cls: 'bg-sage-100 text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

const TRANSITION_LABELS = {
  acknowledged: 'Acknowledge',
  in_progress: 'Start Processing',
  support_offered: 'Mark Support Offered',
  closed: 'Close Request',
};

export function HealthcareReferralManager({ userRole, onDemoReset }) {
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
      setError('Please enter a short callback access reason (at least 3 characters).');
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
      setSuccess('Confidential contact revealed and logged in Access Audit Log (without saving contact text).');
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
      setSuccess(`Referral ${res.referral.referral_code} updated to ${nextStatus.replace(/_/g, ' ')}.`);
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
      setSuccess('Reply posted to the requester’s private tracking timeline.');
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
      setSuccess('Simulated Support Directory and referral demo data reset to initial seed state.');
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
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                subTab === 'queue'
                  ? 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-sage-200 bg-cream-50 text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Actionable Queue ({queueData.counts?.total ?? 0})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('summary')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              subTab === 'summary'
                ? 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                : 'border border-sage-200 bg-cream-50 text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Aggregated Summary (Suppressed)
          </button>
        </div>

        {isHealthcare && (
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="btn-secondary px-3.5 py-2 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Referral Data
          </button>
        )}
      </div>

      {!isHealthcare && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs text-forest-900 dark:border-forest-500/40 dark:bg-forest-900/30 dark:text-sage-100">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Government Admin View (Aggregate Only):</strong> Aggregated summary view (demo
            simulation — breakdowns under 5 requests are suppressed). Individual referral IDs,
            tracking codes, timelines, messages, confidential contacts, and feedback comments are
            strictly restricted to authorised healthcare personnel.
          </span>
        </div>
      )}

      <ErrorBanner message={error} onRetry={loadAll} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {loading ? (
        <LoadingState label="Loading referral management..." />
      ) : (
        <>
          {/* SUB-TAB: Healthcare-only Actionable Queue */}
          {subTab === 'queue' && isHealthcare && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <StatCard
                  label="Requested / New & Ack"
                  value={(queueData.counts?.requested ?? 0) + (queueData.counts?.acknowledged ?? 0)}
                  helper={`${queueData.counts?.requested ?? 0} new · ${queueData.counts?.acknowledged ?? 0} acknowledged`}
                />
                <StatCard label="In Progress" value={queueData.counts?.in_progress ?? 0} helper="Active coordination" />
                <StatCard label="Needs More Help" value={queueData.counts?.needs_more_help ?? 0} helper="Follow-up requested" />
                <StatCard label="Support Offered" value={queueData.counts?.support_offered ?? 0} helper="Awaiting confirmation" />
                <StatCard
                  label="Closed / Confirmed"
                  value={(queueData.counts?.closed ?? 0) + (queueData.counts?.confirmed_received ?? 0)}
                  helper={`${queueData.counts?.closed ?? 0} closed · ${queueData.counts?.confirmed_received ?? 0} confirmed received · ${queueData.counts?.withdrawn ?? 0} withdrawn`}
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
                    placeholder="Code (REF-...)"
                    className="w-full rounded-xl border border-sage-200 bg-white py-2 pl-8 pr-2 text-xs font-mono uppercase dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <select
                  value={filters.status}
                  onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
                  className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                >
                  <option value="">All Statuses</option>
                  {Object.entries(REFERRAL_STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={filters.referral_mode}
                  onChange={(e) => setFilters((p) => ({ ...p, referral_mode: e.target.value }))}
                  className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                >
                  <option value="">All Modes</option>
                  <option value="anonymous">Anonymous</option>
                  <option value="confidential">Confidential</option>
                </select>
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
                  value={filters.data_origin}
                  onChange={(e) => setFilters((p) => ({ ...p, data_origin: e.target.value }))}
                  className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                >
                  <option value="">All Demo Origins</option>
                  <option value="runtime_demo">New Demo Requests</option>
                  <option value="seeded_demo">Seeded Fictional Samples</option>
                </select>
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                {/* List */}
                <div className="max-h-[680px] space-y-2.5 overflow-y-auto pr-1 lg:col-span-5">
                  {queueLoading && queueData.items.length === 0 ? (
                    <LoadingState label="Filtering referral queue..." />
                  ) : queueData.items.length === 0 ? (
                    <EmptyState title="No referrals match these filters" />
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
                          {item.resource_title}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded-full bg-sage-100 px-2 py-0.5 font-semibold capitalize dark:bg-charcoal-700">
                            {item.referral_mode}
                          </span>
                          <span className="rounded-full bg-cream-200 px-2 py-0.5 font-semibold dark:bg-charcoal-700">
                            {item.data_origin === 'seeded_demo' ? 'Seeded Sample' : 'New Demo'}
                          </span>
                          <span className="text-charcoal-600 dark:text-sage-300">
                            {item.district || 'Prefer not to say'}
                          </span>
                          {['requested', 'acknowledged', 'in_progress', 'support_offered', 'needs_more_help'].includes(item.status) &&
                            typeof item.waiting_days === 'number' && (
                              <span className="rounded-full bg-sage-100 px-2 py-0.5 font-semibold text-forest-800 dark:bg-forest-900/50 dark:text-sage-200">
                                Waiting {item.waiting_days}d
                              </span>
                            )}
                          {item.follow_up_count > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                              {item.follow_up_count} follow-up{item.follow_up_count > 1 ? 's' : ''}
                            </span>
                          )}
                          {item.feedback_submitted && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                              Feedback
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
                    <LoadingState label="Loading referral case..." />
                  ) : !detail ? (
                    <EmptyState
                      title="Select a referral from the queue"
                      description="Acknowledge requests, reply via private timeline, update status, or reveal confidential callback info."
                    />
                  ) : (
                    <div className="civic-card space-y-4 p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-extrabold">{detail.referral_code}</span>
                            <ReferralStatusBadge status={detail.status} />
                            <span className="rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold capitalize dark:bg-charcoal-700">
                              {detail.referral_mode}
                            </span>
                            <span className="rounded-full bg-cream-200 px-2 py-0.5 text-[10px] font-semibold dark:bg-charcoal-700">
                              {detail.data_origin === 'seeded_demo'
                                ? 'Seeded Fictional Sample'
                                : 'New Demo Request'}
                            </span>
                          </div>
                          <h3 className="mt-2 text-base font-bold text-forest-900 dark:text-cream-50">
                            {detail.resource?.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
                            Topic: {labelFor(SUPPORT_TOPICS, detail.support_topic)} · Preferred:{' '}
                            {labelFor(PREFERRED_MODES, detail.preferred_mode)} ({detail.preferred_time_window})
                            · District: {detail.district || 'Prefer not to say'}
                            {detail.zone ? ` / ${detail.zone}` : ''}
                            {detail.age_band ? ` · Age Band: ${detail.age_band}` : ''}
                          </p>
                        </div>
                      </div>

                      {detail.request_summary && (
                        <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                          <strong>Optional requester note:</strong> {detail.request_summary}
                        </div>
                      )}

                      {/* Anonymous vs Confidential Contact Block */}
                      {detail.referral_mode === 'anonymous' ? (
                        <div className="flex items-start gap-2 rounded-xl border border-forest-600/30 bg-sage-50 px-3 py-2.5 text-xs dark:bg-forest-900/20">
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
                          <span>
                            <strong>Anonymous Request:</strong> Zero identifying fields, names,
                            phones, or emails exist. Respond solely through the private timeline
                            below.
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-2 rounded-xl border border-sage-200 bg-sage-50/70 p-3.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-900">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold">
                              <Lock className="h-3.5 w-3.5 text-forest-700 dark:text-marigold-300" />
                              Confidential Contact Vault (Healthcare Only)
                            </span>
                            {detail.contact_retained && !revealedContact && !revealOpen && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setRevealOpen(true)}
                                className="btn-secondary inline-flex items-center gap-1 px-3 py-1 text-[11px]"
                              >
                                <Eye className="h-3 w-3" /> Reveal Contact (Audited)
                              </button>
                            )}
                          </div>
                          {!detail.contact_retained ? (
                            <p className="text-charcoal-600 dark:text-sage-300">
                              Contact details were deleted by the requester.
                            </p>
                          ) : revealedContact ? (
                            <div className="grid gap-1 rounded-lg bg-white p-2.5 text-xs dark:bg-charcoal-800 sm:grid-cols-2">
                              <div><strong>Alias:</strong> {revealedContact.preferred_name || 'Not provided'}</div>
                              <div><strong>Method:</strong> {revealedContact.contact_method}</div>
                              <div><strong>Value:</strong> {revealedContact.contact_value}</div>
                              <div><strong>Best Time:</strong> {revealedContact.best_time_to_reach || 'Anytime'}</div>
                            </div>
                          ) : revealOpen ? (
                            <form onSubmit={handleRevealContact} className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-700/50 dark:bg-amber-950/20">
                              <div className="font-semibold text-amber-950 dark:text-amber-200">
                                Reason required before viewing callback details (logged in Access Audit Log):
                              </div>
                              <input
                                type="text"
                                required
                                minLength={3}
                                maxLength={240}
                                value={revealReason}
                                onChange={(e) => setRevealReason(e.target.value)}
                                placeholder="e.g., Scheduled evening callback per requester preference"
                                className="w-full rounded-lg border border-sage-200 bg-white px-2.5 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="submit"
                                  disabled={busy || revealReason.trim().length < 3}
                                  className="btn-primary px-3 py-1 text-[11px] disabled:opacity-50"
                                >
                                  Confirm &amp; Reveal (Logged)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRevealOpen(false);
                                    setRevealReason('');
                                  }}
                                  className="btn-secondary px-3 py-1 text-[11px]"
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          ) : (
                            <p className="text-charcoal-600 dark:text-sage-300">
                              Hidden by default ({detail.contact_method}: {detail.masked_contact_summary}).
                              Requires a short reason and confirmation before viewing; the access
                              event is recorded in the Access Audit Log without saving contact text.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Status transitions */}
                      {detail.allowed_next_statuses?.length > 0 && (
                        <div className="space-y-2 rounded-xl border border-sage-200 p-3.5 dark:border-charcoal-700">
                          <div className="text-xs font-bold">Update Status</div>
                          <input
                            type="text"
                            value={transitionNote}
                            onChange={(e) => setTransitionNote(e.target.value)}
                            placeholder="Optional timeline note for status update..."
                            className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                          />
                          <div className="flex flex-wrap gap-2">
                            {detail.allowed_next_statuses.map((nextSt) => (
                              <button
                                key={nextSt}
                                type="button"
                                disabled={busy}
                                onClick={() => handleTransition(nextSt)}
                                className="btn-primary px-4 py-1.5 text-xs"
                              >
                                {TRANSITION_LABELS[nextSt] || nextSt.replace(/_/g, ' ')}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {detail.status === 'support_offered' && (
                        <div className="rounded-xl bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                          Awaiting requester confirmation (<em>Support Received</em> or{' '}
                          <em>Need More Help</em>). Optional feedback unlocks after confirmation.
                        </div>
                      )}

                      {detail.feedback && (
                        <div className="rounded-xl border border-marigold-400/40 bg-marigold-300/15 p-3 text-xs">
                          <div className="inline-flex items-center gap-1 font-bold">
                            <Star className="h-3.5 w-3.5 text-marigold-500" />
                            Post-Receipt Feedback: {detail.feedback.rating}/5 ·{' '}
                            {detail.feedback.helpful ? 'Helpful' : 'Needs improvement'}
                          </div>
                          {detail.feedback.comment && (
                            <p className="mt-1">{detail.feedback.comment}</p>
                          )}
                        </div>
                      )}

                      {/* Private timeline & reply */}
                      <div className="space-y-2.5 border-t border-sage-200 pt-4 dark:border-charcoal-700">
                        <div className="text-xs font-bold">
                          Private Tracking Timeline ({detail.timeline.length})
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
                              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                                <span>
                                  {ev.actor_type === 'healthcare' ? 'Healthcare Team' : 'Requester'} ·{' '}
                                  {ev.event_type.replace(/_/g, ' ')}
                                </span>
                                <span className="tabular-nums">
                                  {formatIst(ev.created_at)}
                                </span>
                              </div>
                              <p className="mt-1">{ev.message}</p>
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
                              placeholder="Send non-PII response to requester's private timeline..."
                              className="flex-1 rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                            />
                            <button
                              type="submit"
                              disabled={busy || replyText.trim().length < 3}
                              className="btn-secondary px-4 py-2 text-xs disabled:opacity-50"
                            >
                              <Send className="h-3.5 w-3.5" /> Reply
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
              <div className="rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs text-forest-900 dark:bg-forest-900/25 dark:text-sage-100">
                <strong>Important Metric Label:</strong> {summary.metric_label}.{' '}
                {summary.privacy_note}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  accent
                  label="Total Referral Requests"
                  value={
                    summary.totals.totals_suppressed || summary.totals.total_referrals === null
                      ? 'Suppressed'
                      : summary.totals.total_referrals
                  }
                  helper={
                    summary.totals.totals_suppressed
                      ? `< ${summary.min_referral_threshold} requests (privacy threshold)`
                      : 'NOT distinct citizens'
                  }
                />
                <StatCard
                  label="Active Requests"
                  value={
                    summary.totals.totals_suppressed || summary.totals.active_referrals === null
                      ? 'Suppressed'
                      : summary.totals.active_referrals
                  }
                  helper={
                    summary.totals.totals_suppressed || summary.totals.closed_referrals === null
                      ? `Suppressed (< ${summary.min_referral_threshold} requests)`
                      : `${summary.totals.closed_referrals} closed · ${summary.totals.confirmed_received ?? 0} confirmed received${summary.totals.withdrawn_referrals > 0 ? ` · ${summary.totals.withdrawn_referrals} withdrawn` : ''}`
                  }
                />
                <StatCard
                  label="Seeded vs New Demo"
                  value={
                    !summary.totals.by_origin_suppressed && summary.totals.by_origin
                      ? `${summary.totals.by_origin.seeded_demo} / ${summary.totals.by_origin.runtime_demo}`
                      : 'Suppressed'
                  }
                  helper="Seeded samples / new runtime requests"
                />
                <StatCard
                  label="Mode Split (Requests)"
                  value={
                    !summary.totals.by_mode_suppressed && summary.totals.by_mode
                      ? `${summary.totals.by_mode.anonymous} / ${summary.totals.by_mode.confidential}`
                      : 'Suppressed'
                  }
                  helper="Anonymous / confidential requests"
                />
              </div>

              {/* Feedback aggregate summary */}
              {feedbackSummary && (
                <div className="civic-card p-5">
                  <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                    Aggregate Post-Receipt Feedback (Threshold: ≥ {feedbackSummary.min_feedback_threshold} responses)
                  </h3>
                  {feedbackSummary.overall.suppressed ? (
                    <p className="mt-2 text-xs text-charcoal-600 dark:text-sage-300">
                      Overall feedback metrics are suppressed (fewer than{' '}
                      {feedbackSummary.min_feedback_threshold} responses).
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-4">
                      <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase">Responses</div>
                        <div className="mt-1 text-xl font-extrabold tabular-nums">
                          {feedbackSummary.overall.feedback_count}
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase">Avg Rating</div>
                        <div className="mt-1 text-xl font-extrabold tabular-nums">
                          {feedbackSummary.overall.avg_rating} / 5
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase">Helpful</div>
                        <div className="mt-1 text-xl font-extrabold tabular-nums">
                          {feedbackSummary.overall.helpful_percent}%
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 text-xs dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase">Response Rate</div>
                        <div className="mt-1 text-xl font-extrabold tabular-nums">
                          {feedbackSummary.overall.response_rate_percent}%
                        </div>
                      </div>
                    </div>
                  )}
                  <p className="mt-3 text-[11px] text-charcoal-600 dark:text-sage-300">
                    {feedbackSummary.suppressed_resource_groups} service(s) and{' '}
                    {feedbackSummary.suppressed_category_groups} category group(s) suppressed (&lt;{' '}
                    {feedbackSummary.min_feedback_threshold} responses). Free-text comments are
                    never included in aggregate summaries.
                  </p>
                </div>
              )}

              {/* Resource-level suppressed table */}
              <div className="civic-card overflow-x-auto p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                    Referral Requests by Service (≥ {summary.min_referral_threshold} requests)
                  </h3>
                  <span className="text-[11px] text-charcoal-600 dark:text-sage-300">
                    {summary.suppressed_resource_groups} service group(s) suppressed
                  </span>
                </div>
                {summary.by_resource.length === 0 ? (
                  <p className="text-xs text-charcoal-600 dark:text-sage-300">
                    No service groups meet the minimum request threshold.
                  </p>
                ) : (
                  <table className="w-full min-w-[580px] text-left text-xs">
                    <thead className="border-b border-sage-200 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:text-sage-300">
                      <tr>
                        <th className="py-2 pr-3">Service</th>
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Referral Requests</th>
                        <th className="py-2">Active Requests</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                      {summary.by_resource.map((r) => (
                        <tr key={r.resource_id}>
                          <td className="py-2.5 pr-3 font-medium">{r.resource_title}</td>
                          <td className="py-2.5 pr-3 capitalize">{r.category.replace(/_/g, ' ')}</td>
                          <td className="py-2.5 pr-3">{r.verification_label}</td>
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
                    Demographic Request Buckets (≥ {summary.min_referral_threshold} requests; NOT distinct citizens)
                  </h3>
                  <span className="text-[11px] text-charcoal-600 dark:text-sage-300">
                    {summary.suppressed_demographic_groups} group(s)
                    {summary.suppressed_demographic_referrals !== null
                      ? ` (${summary.suppressed_demographic_referrals} requests)`
                      : ''}{' '}
                    suppressed
                  </span>
                </div>
                {summary.demographic_groups.length === 0 ? (
                  <p className="text-xs text-charcoal-600 dark:text-sage-300">
                    No demographic buckets meet the minimum request threshold.
                  </p>
                ) : (
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="border-b border-sage-200 text-[10px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:text-sage-300">
                      <tr>
                        <th className="py-2 pr-3">District</th>
                        <th className="py-2 pr-3">Zone</th>
                        <th className="py-2 pr-3">Age Band</th>
                        <th className="py-2 pr-3">Requests</th>
                        <th className="py-2 pr-3">Anonymous</th>
                        <th className="py-2">Confidential</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                      {summary.demographic_groups.map((row, i) => (
                        <tr key={`${row.district}-${row.zone}-${row.age_band}-${i}`}>
                          <td className="py-2.5 pr-3 font-medium">{row.district}</td>
                          <td className="py-2.5 pr-3">{row.zone}</td>
                          <td className="py-2.5 pr-3">{row.age_band}</td>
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
              Reset Simulated Referral &amp; Directory Data?
            </h3>
            <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
              This safely resets only the in-memory Support Directory, referrals, confidential demo
              contacts, timelines, and feedback back to their initial fictional seed state. Users,
              transactions, policies, ML models, and application code are <strong>never</strong>{' '}
              modified.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleResetDemo}
                className="btn-primary px-4 py-2 text-xs"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
